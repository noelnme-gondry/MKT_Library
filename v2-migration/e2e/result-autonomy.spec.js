import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

for (const locale of ["ko", "en"]) {
  for (const tool of ["campaign-variance", "budget-allocation?view=headroom"]) {
    test(`recipe header inner alignment ${tool} (${locale})`, async ({ page }) => {
      await page.goto(`${locale === "en" ? "/en" : ""}/tools/${tool}${tool.includes("?") ? "&" : "?"}example=1`);
      const header = page.locator(".tool-instrument-header");
      await expect(header.getByRole("combobox")).toBeVisible();
      const measure = () => header.evaluate(element => {
        const box = element.getBoundingClientRect();
        const bounds = selector => {
          const node = element.querySelector(selector);
          const rect = node.getBoundingClientRect();
          return { left: rect.left - box.left, right: box.right - rect.right };
        };
        return {
          pageLeft: box.left,
          pageRight: innerWidth - box.right,
          background: getComputedStyle(element).backgroundColor,
          border: parseFloat(getComputedStyle(element).borderLeftWidth),
          heading: bounds(".tool-instrument-header__heading"),
          label: bounds(".recipe-command__label"),
          input: bounds(".recipe-command__input"),
          scope: bounds(".recipe-scope-trigger"),
        };
      });
      const closed = await measure();
      // 결과 위 제목의 중복 상자는 제거했다. 바깥 페이지 여백과 내부 기준선은 보존한다.
      expect(closed.background).toBe("rgba(0, 0, 0, 0)");
      expect(closed.border).toBe(0);
      // 공용 모바일 셸의 12px 페이지 gutter를 포함한다.
      expect(closed.pageLeft).toBeGreaterThanOrEqual(12);
      expect(closed.pageRight).toBeGreaterThanOrEqual(12);
      expect(closed.heading.left).toBeGreaterThanOrEqual(0);
      expect(closed.input.right).toBeGreaterThanOrEqual(0);
      expect(Math.abs(closed.input.left - closed.input.right)).toBeLessThanOrEqual(1);
      for (const part of [closed.label, closed.input]) expect(Math.abs(part.left - closed.heading.left)).toBeLessThanOrEqual(1);
      // 5-22는 같은 행에 날짜가 먼저 있다. 다음 행으로 접혀도 컨테이너 밖으로 나가면 안 된다.
      expect(closed.scope.left).toBeGreaterThanOrEqual(closed.heading.left);
      if (tool === "campaign-variance") expect(Math.abs(closed.scope.left - closed.heading.left)).toBeLessThanOrEqual(1);
      const trigger = header.locator(".recipe-scope-trigger");
      await trigger.click();
      const panel = page.getByRole("dialog", { name: locale === "en" ? "Data scope" : "분석 대상", exact: true });
      await expect(panel).toBeVisible();
      const box = await panel.boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width);
      expect(await header.locator("details").count()).toBe(0);
      const audit = await new AxeBuilder({ page }).include(".recipe-scope-panel").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
      expect(audit.violations).toEqual([]);
      const periodsBefore = await page.locator(".result-period-picker time").allTextContents();
      const channel = panel.getByRole("group", { name: locale === "en" ? "Channel" : "채널", exact: true });
      await channel.getByRole("button", { name: "Meta AAP", exact: true }).click();
      await expect(channel.getByRole("button", { name: "Meta AAP", exact: true })).toHaveAttribute("aria-pressed", "true");
      await expect(channel.getByRole("button", { name: "Google UAC", exact: true })).toHaveAttribute("aria-pressed", "false");
      await expect(trigger).toContainText(locale === "en" ? "1 selected" : "조건 1개");
      if (tool === "campaign-variance") await expect(page.locator("#s-pvm-result .result-split__entity")).toHaveCount(1);
      await panel.getByRole("button", { name: locale === "en" ? "Reset scope" : "대상 초기화" }).click();
      await expect(trigger).toContainText(locale === "en" ? "All" : "전체");
      expect(await page.locator(".result-period-picker time").allTextContents()).toEqual(periodsBefore);
      if (tool === "campaign-variance") await expect(page.locator("#s-pvm-result .result-split__entity")).toHaveCount(5);
      await panel.press("Escape");
      await expect(trigger).toBeFocused();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    });
  }
}

test.describe("direct periods in light mode", () => {
  test.use({ colorScheme: "light" });
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("mkt-library-theme", "light"));
  });
  for (const locale of ["ko", "en"]) {
    for (const tool of ["campaign-variance", "budget-allocation?view=headroom"]) {
      test(`${tool} date dialog contrast and apply (${locale})`, async ({ page }) => {
        const en = locale === "en";
        await page.goto(`${en ? "/en" : ""}/tools/${tool}${tool.includes("?") ? "&" : "?"}example=1`);
        await expect(page.locator("body")).toHaveClass(/light-mode/);
        await expect(page.locator(".result-action-card").first()).toBeVisible();
        // 결과가 나오면 기간은 맥락 한 줄 + 조건 바꾸기 창 안에 있다(product-ssot §1.1c 결정 4).
        await expect(page.getByRole("button", { name: en ? /^Analysis period/ : /^분석 기간/ })).toHaveCount(0);
        await page.getByRole("button", { name: en ? "Change settings" : "조건 바꾸기", exact: true }).click();
        const trigger = page.getByRole("button", { name: en ? /^Analysis period/ : /^분석 기간/ });
        const start = await trigger.locator("time").first().getAttribute("datetime");
        const nextDay = new Date(Date.parse(`${start}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
        await trigger.click();
        const dialog = page.getByRole("dialog", { name: en ? "Analysis period" : "분석 기간", exact: true });
        await expect(dialog).toBeVisible();
        const audit = await new AxeBuilder({ page }).include(".result-period-picker__popover").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
        expect(audit.violations).toEqual([]);
        await dialog.getByLabel(en ? "Start date" : "시작일").fill(nextDay);
        await dialog.getByRole("button", { name: en ? "Apply" : "적용", exact: true }).click();
        await expect(trigger.locator("time").first()).toHaveAttribute("datetime", nextDay);
        await expect(page.locator(".result-action-card").first()).toBeVisible();
        if (tool.startsWith("budget-allocation")) {
          await expect(page.locator("#s-scale-map")).toBeVisible();
          await expect(page.locator("#s-sat-curve canvas")).toBeVisible();
          await expect(page.getByRole("button", { name: en ? /^Comparison period/ : /^비교 기간/ })).toHaveCount(0);
        }
      });
    }
  }
});

for (const locale of ["ko", "en"]) {
  test(`independent direct date filters, keyboard and layout (${locale})`, async ({ page }) => {
    const en = locale === "en";
    await page.goto(`${en ? "/en" : ""}/tools/campaign-variance?example=1`);
    await expect(page.locator("#s-pvm-result .result-action-card")).toBeVisible();
    await page.getByRole("button", { name: en ? "Change settings" : "조건 바꾸기", exact: true }).click();
    const analysis = page.getByRole("button", { name: en ? /^Analysis period/ : /^분석 기간/ });
    const comparison = page.getByRole("button", { name: en ? /^Comparison period/ : /^비교 기간/ });
    const prior = await comparison.innerText();
    const dates = await analysis.locator("time").evaluateAll(nodes => nodes.map(node => node.dateTime));
    expect((await analysis.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await analysis.click();
    const dialog = page.getByRole("dialog", { name: en ? "Analysis period" : "분석 기간", exact: true });
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width);
    await dialog.getByLabel(en ? "Start date" : "시작일").fill(dates[1]);
    await dialog.getByRole("button", { name: en ? "Cancel" : "취소", exact: true }).click();
    await expect(analysis).toBeFocused();
    await expect(analysis.locator("time").first()).toHaveAttribute("datetime", dates[0]);
    await analysis.press("Enter");
    await dialog.getByLabel(en ? "Start date" : "시작일").fill(dates[1]);
    await dialog.getByRole("button", { name: en ? "Apply" : "적용", exact: true }).click();
    await expect(analysis.locator("time").first()).toHaveAttribute("datetime", dates[1]);
    await expect(comparison).toHaveText(prior);
    await expect(page.locator(".analysis-period-notes")).toContainText(en ? "1 days" : "1일");
    await comparison.click();
    const priorDialog = page.getByRole("dialog", { name: en ? "Comparison period" : "비교 기간", exact: true });
    await priorDialog.getByLabel(en ? "Start date" : "시작일").fill("");
    await priorDialog.getByRole("button", { name: en ? "Apply" : "적용", exact: true }).click();
    await expect(priorDialog.getByRole("alert")).toBeVisible();
    await priorDialog.getByLabel(en ? "Start date" : "시작일").press("Escape");
    await expect(comparison).toBeFocused();
    await expect(page.locator("#s-pvm-channels table")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });
}

for (const locale of ["ko", "en"]) {
  test(`recipe scope rejection and recovery (${locale})`, async ({ page }) => {
    const en = locale === "en";
    await page.goto(`${en ? "/en" : ""}/tools/campaign-variance?example=1`);
    const result = page.locator("#s-pvm-result .result-action-card");
    await expect(result).toBeVisible();
    const input = page.getByRole("combobox", { name: en ? "Analysis setup" : "분석 설정" });
    const choose = async (query, label) => {
      await input.fill(query);
      const option = page.getByRole("option").filter({ has: page.getByText(label, { exact: true }) });
      await expect(option).toHaveCount(1);
      await option.click();
    };

    await choose("Meta AAP", en ? "Analyze Meta AAP only" : "Meta AAP만 분석");
    const chip = page.getByRole("button", { name: en ? "Remove Channel: Meta AAP" : "채널: Meta AAP 빼기" });
    await expect(chip).toBeVisible();
    const rows = page.locator("#s-pvm-channels tbody tr");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("Meta AAP");

    await choose("Meta AAP", en ? "Analyze without Meta AAP" : "Meta AAP 제외하고 분석");
    const status = page.locator(".recipe-command [role=status]");
    await expect(status).toContainText(en ? "no values would remain" : "분석할 값이 남지 않아");
    await expect(status).toBeVisible();
    await expect(chip).toBeVisible();
    await expect(rows).toHaveCount(1);

    // 칩 삭제로 범위를 풀고, 같은 입력창에서 축 변경까지 정상적으로 이어진다.
    await chip.click();
    await expect(rows).not.toHaveCount(1);
    await choose("OS", en ? "By OS" : "OS별");
    await expect(page.locator("#s-pvm-channels h2")).toHaveText(en ? "By OS" : "OS별 결과");
    await expect(status).not.toContainText(en ? "no values would remain" : "분석할 값이 남지 않아");
  });
}


for (const locale of ["ko", "en"]) {
  test(`saturation recipe axis, scope, optional curve and PNG (${locale})`, async ({ page }) => {
    const en = locale === "en";
    // 결제는 실행하지 않는다. 실제 구매 이용권 API 응답만 fixture로 제공해 다운로드 경로를 검사한다.
    const entitlement = { plan: "paid", account: true, expiresAt: Date.now() + 86400000, offlineUntil: Date.now() + 3600000 };
    await page.route("**/api/account/session", (route) => route.fulfill({ json: { enabled: true, account: { id: "recipe-owner", email: "recipe@example.com" }, entitlement } }));
    await page.route("**/api/payments/access", (route) => route.fulfill({ json: { entitlement } }));
    await page.goto(`${en ? "/en" : ""}/tools/budget-allocation?view=headroom&example=1`);
    const result = page.locator("#s-sat-summary .result-action-card");
    await expect(result).toBeVisible();
    const input = page.getByRole("combobox", { name: en ? "Analysis setup" : "분석 설정" });
    const choose = async (query, label) => {
      await input.fill(query);
      const option = page.getByRole("option").filter({ has: page.getByText(label, { exact: true }) });
      await expect(option).toHaveCount(1);
      await option.click();
    };
    await choose("OS", en ? "By OS" : "OS별");
    await expect(page.locator("#s-sat th").nth(1)).toHaveText("OS");
    await expect(page.locator("#s-scale-map")).toContainText(en ? "by OS" : "OS별");
    const hide = en ? "Hide Response curve" : "응답곡선 숨기기";
    await choose(hide, hide);
    await expect(page.locator("#s-sat-curve")).toHaveCount(0);
    await expect(page.locator("#s-marginal-gap")).toBeVisible();
    await page.getByRole("button", { name: en ? `Remove ${hide}` : `${hide} 빼기`, exact: true }).click();
    await expect(page.locator("#s-sat-curve canvas")).toBeVisible();
    await choose("PNG", en ? "PNG without header" : "PNG에 머리글 넣지 않기");
    for (const section of ["s-sat-curve", "s-marginal-gap", "s-scale-map"]) {
      const downloadPromise = page.waitForEvent("download", { timeout: 10_000 });
      await page.locator(`#${section}`).getByRole("button", { name: en ? "Download PNG" : "PNG 받기" }).click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toMatch(/\.png$/);
      expect(await download.failure()).toBeNull();
      const png = await readFile(await download.path());
      expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
      expect(png.readUInt32BE(16)).toBeGreaterThan(200);
      expect(png.readUInt32BE(20)).toBeGreaterThan(200);
      if (section === "s-scale-map") await download.saveAs(`/tmp/saturation-map-${locale}-${page.viewportSize().width}.png`);
      if (section === "s-marginal-gap") await download.saveAs(`/tmp/saturation-marginal-${locale}-${page.viewportSize().width}.png`);
    }
    await input.fill("OS");
    // 실제 DOM 소유 관계와 키보드 선택을 함께 확인한다.
    const listId = await input.getAttribute("aria-controls");
    await expect(page.locator(`[id="${listId}"]`)).toHaveAttribute("role", "listbox");
    await input.press("Escape");
    await expect(input).toHaveAttribute("aria-expanded", "false");
    await expect(result).toBeVisible();
  });
}

for (const locale of ["ko", "en"]) {
  test(`grouped contributions and review workflow (${locale})`, async ({ page }) => {
    await page.goto(`${locale === "en" ? "/en" : ""}/tools/campaign-variance?example=1`);
    const result = page.locator("#s-pvm-result");
    await expect(result.locator(".result-split__entity").first()).toBeVisible();
    const cards = await result.locator(".result-split__entity").evaluateAll(nodes => nodes.map(node => {
      const box = node.getBoundingClientRect();
      const head = node.querySelector(".result-split__head").getBoundingClientRect();
      return { top: box.top, bottom: box.bottom, inset: head.left - box.left, border: getComputedStyle(node).borderTopWidth, bars: node.querySelectorAll(".result-split__bar").length };
    }));
    expect(cards.length).toBeGreaterThan(1);
    cards.forEach((card, index) => {
      expect(card.inset).toBeGreaterThanOrEqual(14);
      expect(parseFloat(card.border)).toBeGreaterThan(0);
      expect(card.bars).toBeGreaterThanOrEqual(2);
      if (index) expect(card.top - cards[index - 1].bottom).toBeGreaterThanOrEqual(10);
    });
    await expect(result.locator(".result-mix-guide__legend dt")).toHaveCount(2);
    await expect(result.locator(".decision-review-preview__steps li")).toHaveCount(3);
    await expect(result.locator(".pvm-supporting-evidence")).toHaveCount(0);
    await expect(result.locator(".pvm-observation-note")).toBeVisible();
    await expect(result.locator("details.result-action-card__details")).toHaveCount(0);
    await expect(result.locator('.decision-review-preview a[href$="/start"]')).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });
}

for (const locale of ["ko", "en"]) {
  test(`stage evidence, aligned utilities and compact next steps (${locale})`, async ({ page }) => {
    const en = locale === "en";
    await page.goto(`${en ? "/en" : ""}/tools/campaign-variance?example=1`);
    const stages = page.locator(".pvm-stage-analysis");
    await expect(stages.locator("li")).toHaveCount(3);
    await expect(stages).toContainText(en ? "Clicks → Installs" : "클릭 → 설치");
    await expect(stages).not.toContainText(en ? "Installs → Sign-ups" : "설치 → 가입");
    // 지표는 결과 뒤에는 조건 바꾸기 창 안에 있다(product-ssot §1.1c).
    await page.getByRole("button", { name: en ? "Change settings" : "조건 바꾸기", exact: true }).click();
    await page.getByRole("radio", { name: "CPA", exact: true }).click();
    await page.getByRole("button", { name: en ? "Close" : "닫기", exact: true }).click();
    await expect(stages.locator("li")).toHaveCount(4);
    await expect(stages).toContainText(en ? "Installs → Sign-ups" : "설치 → 가입");
    await expect(stages.locator(".pvm-stage-analysis__total")).not.toContainText("NaN");
    const utilities = page.locator("#s-pvm-result .result-action-card__utilities");
    const buttons = await utilities.getByRole("button").evaluateAll(nodes => nodes.map(node => {
      const r = node.getBoundingClientRect();
      return { y: r.y, height: r.height, width: r.width };
    }));
    expect(buttons).toHaveLength(2);
    buttons.forEach(button => expect(button.height).toBeGreaterThanOrEqual(44));
    if (page.viewportSize().width > 640) expect(buttons[0].y).toBe(buttons[1].y);
    const next = page.locator(".tool-next-step-panel");
    await expect(next.locator(".tool-connection-card")).toHaveCount(2);
    await expect(next.locator(".tool-connections__more")).toHaveCount(0);
    await expect(page.getByText(en ? "Additional variance evidence" : "추가 변동 근거", { exact: true })).toHaveCount(0);
    // 공개 검색 진입 도구는 같은 참고 자료를 본문에서 바로 읽을 수 있어야 한다.
    const reference = next.getByRole("region", { name: en ? "Method and references" : "분석 방법과 참고 자료", exact: true });
    await expect(reference.locator(".tool-longform")).toHaveCount(1);
    await expect(reference).toContainText(en ? "Required data:" : "필요한 데이터:");
    await expect(reference.locator(".tool-longform__faq")).toBeVisible();
    await expect(next.getByRole("button", { name: en ? "Method and references" : "분석 방법과 참고 자료", exact: true })).toHaveCount(0);
    const inlineAccessibility = await new AxeBuilder({ page }).include(".tool-outro__section--reference").analyze();
    expect(inlineAccessibility.violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);

    // 나머지 도구의 모달·키보드 복귀 계약도 계속 검증한다.
    await page.goto(`${en ? "/en" : ""}/tools/budget-allocation?view=headroom&example=1`);
    const trigger = page.locator(".tool-next-step-panel").getByRole("button", { name: en ? "Method and references" : "분석 방법과 참고 자료", exact: true });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: en ? "Method and references" : "분석 방법과 참고 자료", exact: true });
    await expect(dialog).toBeVisible();
    const rect = await dialog.boundingBox();
    expect(rect.x).toBeGreaterThanOrEqual(0);
    expect(rect.x + rect.width).toBeLessThanOrEqual(page.viewportSize().width + 1);
    const accessibility = await new AxeBuilder({ page }).include(".tool-reference-panel").analyze();
    expect(accessibility.violations).toEqual([]);
    await dialog.getByRole("button", { name: en ? "Close" : "닫기", exact: true }).press("Escape");
    await expect(trigger).toBeFocused();
    await expect(dialog).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });
}

for (const locale of ["ko", "en"]) {
  test(`saturation evidence order and curve selection (${locale})`, async ({ page }) => {
    const en = locale === "en";
    await page.goto(`${en ? "/en" : ""}/tools/budget-allocation?view=headroom&example=1`);
    await expect(page.locator("#s-sat-summary .result-action-card")).toBeVisible();
    await expect(page.locator(".analysis-setup__context")).toHaveCount(0);
    // 결과가 나오면 파일·매핑 요약은 맥락 줄이 말하고, 바꾸는 곳은 조건 바꾸기 창이다(product-ssot §1.1c).
    await expect(page.locator(".saturation-workspace .saturation-data")).toHaveCount(0);
    await expect(page.locator(".report-context__line")).toContainText(en ? "2,250 rows" : "2,250행");
    expect(await page.locator(".tool-instrument-header").evaluate(el => getComputedStyle(el).position)).toBe("static");
    await page.getByRole("button", { name: en ? "Change settings" : "조건 바꾸기", exact: true }).click();
    const conditions = page.getByRole("dialog", { name: en ? "Analysis settings" : "분석 조건", exact: true });
    await expect(conditions.locator(".saturation-data .csv-uploader--collapsed")).toHaveCount(1);
    const mappingTrigger = conditions.locator(".saturation-data").getByRole("button", { name: en ? "Change data or mapping" : "데이터·매핑 바꾸기", exact: true });
    await mappingTrigger.click();
    const mappingDialog = page.getByRole("dialog", { name: en ? "Edit data and mappings" : "데이터·매핑 편집", exact: true });
    await expect(mappingDialog).toBeVisible();
    await mappingDialog.getByRole("button", { name: en ? "Close" : "닫기", exact: true }).press("Escape");
    await expect(mappingTrigger).toBeFocused();
    await conditions.getByRole("button", { name: en ? "Close" : "닫기", exact: true }).first().click();
    await expect(conditions).toHaveCount(0);
    const ids = await page.locator(".saturation-workspace section[id^='s-']").evaluateAll(els => els.map(el => el.id));
    const order = ["s-sat-summary", "s-marginal-gap", "s-sat", "s-sat-curve", "s-scale-map", "s-sat-period"];
    expect(ids.filter(id => order.includes(id))).toEqual(order);
    const meta = page.locator(".marginal-gap__entity").getByRole("button", { name: "Meta AAP", exact: true });
    await meta.click();
    await expect(meta).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#s-sat-curve h2")).toContainText("Meta AAP");
    await expect(page.locator(".saturation-curve-evidence dd")).toHaveCount(3);
    await page.getByRole("button", { name: en ? "Check period sensitivity" : "기간 민감도 확인", exact: true }).click();
    await expect(page.locator("#s-sat-period [role='status'] li").first()).toBeVisible();
    await expect(page.locator(".tool-next-step-panel .tool-connection-card")).toHaveCount(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });
}

test.describe("analysis surfaces in light mode", () => {
  test.use({ colorScheme: "light" });
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("mkt-library-theme", "light"));
  });
  for (const locale of ["ko", "en"]) {
    test(`saturation content surfaces are open sections on the page (${locale})`, async ({ page }) => {
      await page.goto(`${locale === "en" ? "/en" : ""}/tools/budget-allocation?view=headroom&example=1`);
      await expect(page.locator("#s-sat-summary .result-action-card")).toBeVisible();
      const surfaces = page.locator(".saturation-surface, .saturation-data, .analysis-setup--actions, .tool-next-step-panel");
      // 2026-11 Paper & Ink: heading, evidence and actions share an open section on the
      // paper — transparent, opened by a top hairline and aligned to the body edge.
      const paint = await surfaces.evaluateAll(nodes => nodes.map(node => {
        const style = getComputedStyle(node);
        return { background: style.backgroundColor, top: parseFloat(style.borderTopWidth), padding: parseFloat(style.paddingLeft) };
      }));
      // 데이터 상자는 결과 뒤에는 조건 바꾸기 창 안으로 간다(§1.1c) — 페이지 위 구획은 일곱이다.
      expect(paint).toHaveLength(7);
      paint.forEach(surface => {
        expect(surface.background).toBe("rgba(0, 0, 0, 0)");
        expect(surface.top).toBeGreaterThanOrEqual(1);
        expect(surface.padding).toBe(0);
      });
      expect(await page.locator("body").evaluate(node => getComputedStyle(node).backgroundColor)).not.toBe("rgb(255, 255, 255)");
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    });
  }
});

for (const locale of ["ko", "en"]) {
  test(`saturation point labels follow markers and retain bottom axes (${locale})`, async ({ page }) => {
    const en = locale === "en";
    await page.goto(`${en ? "/en" : ""}/tools/budget-allocation?view=headroom&example=1`);
    const rows = page.locator(".marginal-gap__row");
    await expect(rows).toHaveCount(4);
    for (const metric of ["cpi", "roas"]) {
      if (metric === "roas") {
        await page.getByRole("button", { name: en ? "Change settings" : "조건 바꾸기", exact: true }).click();
        await page.getByRole("button", { name: /ROAS \(/ }).click();
        await page.getByRole("button", { name: en ? "Close" : "닫기", exact: true }).first().click();
      }
      await expect(rows.first().locator(".marginal-gap__label.is-average")).toBeVisible();
      const legendColor = await page.locator(".marginal-gap__legend .is-marginal").evaluate(el => getComputedStyle(el).borderColor);
      for (const row of await rows.all()) {
        const layout = await row.evaluate(el => {
          const box = selector => {
            const r = el.querySelector(selector).getBoundingClientRect();
            return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, center: r.x + r.width / 2 };
          };
          return {
            average: box(".marginal-gap__label.is-average"), marginal: box(".marginal-gap__label.is-marginal"),
            aDot: box(".marginal-gap__dot.is-average"), mDot: box(".marginal-gap__dot.is-marginal"),
            axis: box(".marginal-gap__axis"), track: box(".marginal-gap__track"),
            color: getComputedStyle(el.querySelector(".marginal-gap__dot.is-marginal")).borderColor,
          };
        });
        for (const [label, dot] of [[layout.average, layout.aDot], [layout.marginal, layout.mDot]]) {
          expect(label.y).toBeGreaterThan(dot.bottom);
          expect(dot.center).toBeGreaterThanOrEqual(label.x - 1);
          expect(dot.center).toBeLessThanOrEqual(label.right + 1);
          expect(label.x).toBeGreaterThanOrEqual(layout.track.x - 1);
          expect(label.right).toBeLessThanOrEqual(layout.track.right + 1);
          expect(layout.axis.y).toBeGreaterThanOrEqual(label.bottom);
        }
        const xOverlap = Math.min(layout.average.right, layout.marginal.right) - Math.max(layout.average.x, layout.marginal.x);
        const yOverlap = Math.min(layout.average.bottom, layout.marginal.bottom) - Math.max(layout.average.y, layout.marginal.y);
        expect(xOverlap <= 0 || yOverlap <= 0).toBe(true);
        expect(layout.color).toBe(legendColor);
        await expect(row.locator(".marginal-gap__axis")).toBeVisible();
        await expect(row.locator(".marginal-gap__axis span")).toHaveCount(3);
      }
      expect(new Set(await page.locator(".marginal-gap__axis").allTextContents()).size).toBeGreaterThan(1);
      if (metric === "cpi") {
        const tiktok = rows.filter({ has: page.getByRole("button", { name: "TikTok", exact: true }) });
        const gap = await tiktok.locator(".marginal-gap__track").evaluate(el => parseFloat(el.style.getPropertyValue("--gap-width")));
        expect(gap).toBeGreaterThan(20);
      }
    }
  });
}

for (const locale of ["ko", "en"]) {
  test(`saturation map separates quadrant captions from readable cost ticks (${locale})`, async ({ page }) => {
    // Record real canvas text after transforms: DOM-only checks missed the stacked axis labels.
    await page.addInitScript(() => {
      window.__mapText = [];
      const fillText = CanvasRenderingContext2D.prototype.fillText;
      const clearRect = CanvasRenderingContext2D.prototype.clearRect;
      const isMap = context => context.canvas.closest(".scale-decision-map__canvas");
      CanvasRenderingContext2D.prototype.clearRect = function (...args) {
        if (isMap(this)) window.__mapText = [];
        return clearRect.apply(this, args);
      };
      CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...args) {
        if (isMap(this)) {
          const m = this.getTransform();
          const ratio = this.canvas.width / this.canvas.getBoundingClientRect().width;
          window.__mapText.push({ text: String(text), x: (m.a*x+m.c*y+m.e)/ratio, y: (m.b*x+m.d*y+m.f)/ratio, width: this.measureText(String(text)).width });
        }
        return fillText.call(this, text, x, y, ...args);
      };
    });
    await page.goto(`${locale === "en" ? "/en" : ""}/tools/budget-allocation?view=headroom&example=1`);
    const canvas = page.locator(".scale-decision-map__canvas canvas");
    await expect(canvas).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__mapText.filter(t => t.text.startsWith("₩")).length)).toBeGreaterThan(1);
    // Compare the four captions and canvas in the same layout frame. Asynchronous
    // content above the plot can shift the entire grid between locator calls.
    const { canvasBox, captions } = await canvas.evaluate(node => {
      const plot = node.closest(".scale-decision-map__plot");
      const captions = ["topLeft", "topRight", "bottomLeft", "bottomRight"].map(position => {
        const label = plot.querySelector(`.scale-decision-map__quadrant.is-${position}`);
        return { position, box: label.getBoundingClientRect().toJSON() };
      });
      return { canvasBox: node.getBoundingClientRect().toJSON(), captions };
    });
    for (const { position, box } of captions) {
      expect(box.height).toBeGreaterThan(0);
      if (position.startsWith("top")) expect(box.y + box.height).toBeLessThanOrEqual(canvasBox.y);
      else expect(box.y).toBeGreaterThanOrEqual(canvasBox.y + canvasBox.height);
    }
    const ticks = await page.evaluate(() => {
      const text = window.__mapText.filter(t => t.text.startsWith("₩"));
      const bottom = Math.max(...text.map(t => t.y));
      return text.filter(t => Math.abs(t.y - bottom) < 1).sort((a,b) => a.x-b.x);
    });
    expect(ticks.length).toBeGreaterThanOrEqual(2);
    expect(ticks.length).toBeLessThanOrEqual(5);
    expect(new Set(ticks.map(t => t.text)).size).toBe(ticks.length);
    for (let i=1; i<ticks.length; i++) expect(ticks[i].x-ticks[i-1].x).toBeGreaterThan((ticks[i].width+ticks[i-1].width)/2 + 2);
    await expect(page.locator(".scale-decision-map__threshold strong")).toHaveCount(2);
  });
}
