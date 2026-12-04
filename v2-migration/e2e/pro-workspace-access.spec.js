import { test, expect } from "@playwright/test";
import { expectNoSeriousAccessibilityViolations } from "./support/quality";

async function storedProjects(page) {
  return page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("mkt_workspace");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const request = db.transaction("meta").objectStore("meta").getAll();
        request.onsuccess = () => resolve(request.result.filter(item => item.key === `project:${item.id}`));
        request.onerror = () => reject(request.error);
      });
    } finally { db.close(); }
  });
}
for (const locale of ["ko", "en"]) {
  test(`free analysis → first free save → next CSV needs Pro → read-only project (${locale})${locale === "en" ? " @light-en" : ""}`, async ({ page }) => {
    const en = locale === "en", prefix = en ? "/en" : "";
    let used = false, consumed = 0;
    const sentMemos = [];
    const pageErrors = []; page.on("pageerror", error => pageErrors.push(error.message));
    await page.route("**/api/payments/config", route => route.fulfill({ json: { enabled: false, mode: "test" } }));
    await page.route("**/api/payments/access", route => route.fulfill({ json: { entitlement: null } }));
    await page.route("**/api/account/session", route => route.fulfill({ json: {
      enabled: true, mailEnabled: false,
      account: { id: "starter-test", email: "starter@example.com", starterAvailable: !used },
      // 첫 무료 저장은 서버가 권한을 주지 않는다 — 저장 하나에만 브라우저가 쓰기를 연다(§5.1.3).
      entitlement: null,
    } }));
    await page.route("**/api/account/memos", route => {
      if (route.request().method() === "POST") { sentMemos.push(route.request().postDataJSON()); return route.fulfill({ json: { memo: {} } }); }
      return route.fulfill({ json: { memos: [] } });
    });
    await page.route("**/api/account/starter", route => {
      used = true; consumed += 1;
      return route.fulfill({ json: { starterAvailable: false, consumed: true, entitlement: null } });
    });
    await page.addInitScript(() => {
      window.__saveFailures = [];
      window.dataLayer = [];
      const push = window.dataLayer.push.bind(window.dataLayer);
      window.dataLayer.push = (...items) => { for (const item of items) if (item?.[0] === "event" && item[1] === "weekly_review_save_failed") window.__saveFailures.push(item[1]); return push(...items); };
    });
    await page.goto(`${prefix}/weekly-review#weekly-performance`);
    // 프로젝트가 없으면 업로더가 아니라 관문이 먼저 선다. 관문은 아무것도 소진하지 않고
    // 첫 무료 저장이 남은 계정을 통과시킨다 — 소진은 기기 저장이 끝난 뒤 저장 창이 한다.
    //
    // 하이드레이션 전에 누른 클릭은 핸들러가 아직 없어 먹지 않는다. 버튼은 SSR
    // HTML에 이미 있으므로 Playwright는 바로 누를 수 있고, 그래서 재시도해야 한다.
    const createProject = page.getByRole("button", { name: en ? "Create a project" : "새 프로젝트 만들기", exact: true });
    const rows = Array.from({ length: 14 }, (_, day) => `${new Date(Date.UTC(2026, 7, 24 + day)).toISOString().slice(0, 10)},PrivateCampaign,Google,${day < 7 ? 1000 : 1500},100,1000,10000`);
    const uploader = page.locator('.csv-uploader[data-hydrated="true"]').first();
    // 이미 로그인돼 있으면 관문은 로그인 버튼을 다시 누르게 하지 않고 바로 통과시킨다.
    // 그래서 기다릴 것은 모달 제목이 아니라 업로더다.
    await expect(async () => {
      await createProject.click();
      await expect(uploader).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 25000 });
    await uploader.locator('input[type="file"][accept*="csv"]').first().setInputFiles({ name: "private-source.csv", mimeType: "text/csv", buffer: Buffer.from(`Date,Campaign,Channel,Cost,Actions,Clicks,Impressions\r\n${rows.join("\r\n")}`) });
    await expect(uploader.locator(".file-state")).toContainText("private-source.csv");
    // 분석을 돌리면 결과 화면으로 바뀌며 업로더가 사라진다("다음 주 CSV" 접기를 없앴다).
    // 그래서 "몰래 저장하지 않는다" 확인은 업로더가 살아 있는 지금 한다.
    await expect(uploader).not.toContainText(en ? "Saving on this device" : "이 기기에 저장하는 중");
    await uploader.locator('[data-currency-scope="declare"]').getByRole("button", { name: /^(원 ₩|KRW ₩)$/ }).click();
    await uploader.getByRole("button", { name: en ? "Analyze data" : "데이터 분석하기", exact: true }).click();
    await expect(page.locator("#wr-verdict")).toBeVisible();
    // 프로젝트 자체는 사용자가 "새 프로젝트 만들기"로 명시적으로 만든 것이라 있어도 된다.
    // 지켜야 할 계약은 **저장을 누르기 전에는 결정이 담기지 않는다**는 쪽이다.
    expect((await storedProjects(page)).flatMap((project) => project.decisions || [])).toEqual([]);
    await page.getByRole("button", { name: en ? "Record decision for: Google / PrivateCampaign" : "결정 기록: Google / PrivateCampaign", exact: true }).click();
    await page.getByRole("button", { name: en ? "Save this decision" : "이 결정 저장", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: en ? /^(Save to My projects|Make it my next marketing project)$/ : /^(내 프로젝트에 저장|다음 마케팅 프로젝트로 만들기)$/ });
    await expect(dialog.getByRole("heading", { name: en ? "This first save is free" : "이번 첫 저장은 무료입니다" })).toBeVisible();
    await dialog.getByRole("textbox", { name: en ? "Project name" : "프로젝트 이름", exact: true }).fill("First project");
    const localSave = dialog.getByRole("button", { name: en ? "Create project and save free" : "프로젝트 만들고 무료로 저장", exact: true });
    await expect(localSave).toBeEnabled();
    expect(consumed).toBe(0);
    expect(sentMemos).toEqual([]);
    await expectNoSeriousAccessibilityViolations(page);
    expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
    await localSave.click();
    await expect(dialog.getByRole("heading", { name: en ? "Saved to My projects" : "내 프로젝트에 저장했습니다" })).toBeVisible();
    // 기기에 실제로 기록된 뒤에만 서버에 소진을 적는다.
    await expect.poll(() => consumed).toBe(1);

    // 계정 보관은 저장 이후에 별개 동의로 제안된다 — 이 기기 저장과 다른 결정이다.
    await dialog.getByText(en ? "Keep a memo in my account (optional)" : "계정에 메모 보관 (선택)", { exact: true }).click();
    const accountSave = dialog.getByRole("button", { name: en ? "Save decision to account" : "결정 메모 계정에 저장", exact: true });
    await expect(accountSave).toBeDisabled();
    expect(sentMemos).toEqual([]);
    await dialog.getByRole("checkbox", { name: en ? "Store this selected memo in my account." : "선택한 메모를 계정에 보관합니다.", exact: true }).check();
    await accountSave.click();
    await expect.poll(() => sentMemos.length).toBe(1);
    // 원본 CSV·매핑·집계는 계정으로 보내지 않는다(§2.2).
    expect(JSON.stringify(sentMemos)).not.toMatch(/private-source.csv|"raw"|"mapping"|"snapshots"/);
    await dialog.getByRole("button", { name: en ? "Done" : "닫기", exact: true }).click();
    // 결정이 담긴 프로젝트는 방금 이름 붙인 하나뿐이다.
    await expect.poll(async () => (await storedProjects(page)).filter((project) => (project.decisions || []).length).length).toBe(1);
    expect(await page.evaluate(() => window.__saveFailures)).toEqual([]);
    const saved = (await storedProjects(page)).find((project) => (project.decisions || []).length);
    expect(saved.decisions).toHaveLength(1);
    await expect.poll(async () => ((await storedProjects(page)).find((project) => (project.decisions || []).length)?.snapshots || []).length).toBeGreaterThan(0);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("First project");
    await expect(page.locator(".file-state").first()).toContainText("private-source.csv");
    // 그 다음 행동 — 같은 프로젝트에 다음 CSV를 넣는 것 — 이 유료다. 분석은 막지 않고 길을 둘로 나눈다.
    // 다음 파일로 가는 첫걸음은 "CSV 변경"이다 — 프로젝트 파일을 지우기 전에 관문이 선다.
    await page.locator('.csv-uploader[data-hydrated="true"]').first().getByRole("button", { name: en ? /Change CSV/ : /CSV 변경/ }).click();
    const continuation = page.getByRole("dialog", { name: en ? "Continuing this project requires Pro" : "이 프로젝트에 이어 보려면 Pro가 필요합니다" });
    await expect(continuation).toBeVisible();
    await expect(continuation.getByRole("link", { name: en ? "View Pro plans" : "Pro 이용권 보기" })).toHaveAttribute("href", `${prefix}/subscription#purchase`);
    await expectNoSeriousAccessibilityViolations(page);
    await continuation.getByRole("button", { name: en ? "Cancel" : "취소", exact: true }).click();
    await expect(continuation).toHaveCount(0);
    await expect(page.locator(".file-state").first()).toContainText("private-source.csv");
    await page.goto(`${prefix}/weekly-review#project-management`);
    const project = page.locator(".project-card").filter({ has: page.getByRole("heading", { name: /First project/ }) });
    await expect(project).toBeVisible();
    const download = page.waitForEvent("download");
    await project.getByRole("button", { name: en ? "Export backup" : "백업 내보내기", exact: true }).click();
    expect((await download).suggestedFilename()).toBe("growthopt-project-backup.json");
    const backupPanel = page.locator("#project-backup");
    await backupPanel.getByRole("button", { name: en ? "Create project" : "프로젝트 만들기", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${prefix}/subscription$`));
    const after = (await storedProjects(page)).filter((project) => (project.decisions || []).length);
    expect(after).toHaveLength(1);
    expect(after[0].decisions).toEqual(saved.decisions);
    expect(pageErrors).toEqual([]);
  });
}
