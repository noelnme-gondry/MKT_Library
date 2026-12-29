// Collect the practice result and replace its input without losing the original. Capture analytics in memory and block external requests.
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const host = "http://127.0.0.1:4284";
const dir = "build/v2-qa/" + readFileSync(".next/BUILD_ID", "utf8").trim();
mkdirSync(dir, { recursive: true });
const controlsBefore = Boolean(process.env.CONTROLS_BASELINE);
const widthBefore = Boolean(process.env.WIDTH_BASELINE);
const checks = [], before = Boolean(process.env.BASELINE);
const browser = await chromium.launch();
const scenarios = [["ko", 320, false], ["en", 1440, false], ["ko", 1440, true], ["en", 320, true]];
for (const [lang, width, reverse] of scenarios) {
  const root = host + (lang === "en" ? "/en" : "");
  const p = await browser.newPage({ viewport: { width, height: width === 320 ? 568 : 900 },
    isMobile: width === 320, hasTouch: width === 320, serviceWorkers: "block" });
  p.setDefaultTimeout(4800);
  const check = (key, pass, evidence) => {
    checks.push({ lang, width, key, pass: Boolean(pass), evidence });
    if (!pass) console.log("FAIL", lang, width, key, JSON.stringify(evidence)?.slice(0, 215));
  };
  p.on("pageerror", e => check("page error", false, e.message));
  await p.route("**/*", r => new URL(r.request().url()).origin === host && r.request().method() === "GET" ? r.continue() : r.abort());
  const settle = () => p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 150)))));
  try {
    await p.goto(root + "/blog/ad-creative-testing", { waitUntil: "networkidle" });
    await p.locator('main a[href$="/templates/freshness"]:visible').first().press("Enter");
    await p.waitForURL(root + "/templates/freshness");
    await p.locator('main a[href$="/content/freshness"]:visible').first().press("Enter");
    await p.waitForURL(root + "/content/freshness");
    await p.waitForFunction(() => document.querySelector("#tab-creative input[type=file]:enabled"));
    const download = p.waitForEvent("download");
    await p.locator("#tab-creative .tool-template-action button").first().press("Enter");
    const practice = await download;
    const name = practice.suggestedFilename();
    const demo = readFileSync(await practice.path(), "utf8").trim().split(/\r?\n/);
    check("practice", demo.length === 9 && name === "template_5-6.csv" && demo[1].includes("EXAMPLE"));
    const synth = (id, clicks) => demo.map((row, i) => {
      if (!i) return row;
      const fields = row.split(",");
      fields[2] = id;
      fields[4] = String(clicks(i));
      return fields.join(",");
    });
    const A = synth("QA23_A", i => 90 - 10 * i);
    const B = synth("QA23_B", () => 48);
    const files = { demo, A, B, renamed: B, retry: A, reject: [demo[0], demo[1], ...A.slice(2)] };
    await p.evaluate(() => {
      window.capture = [];
      window.privacyFailure = false;
      window.gtag = (type, event, payload) => {
        if (type !== "event") return;
        if (/QA23_|EXAMPLE|template_5-6|different\.csv|creative_id|import_serial|input_signature|raw_rows|dedupe_key/.test(JSON.stringify(payload))) window.privacyFailure = true;
        window.capture.push([event, payload?.interaction_source, payload?.tool_id, payload?.analysis_type, payload?.result_state]);
      };
    });
    const heading = p.locator("#tab-creative .result-action-card__headline").first();
    const report = root + "/weekly-report";
    const tool = root + "/content/freshness";
    const entries = p.locator("main.weekly-report-page article");
    const go = async (forward, url) => {
      if (forward) await p.goForward(); else await p.goBack();
      await p.waitForURL(url);
      await settle();
    };
    const run = async id => {
      await p.evaluate(() => { window.capture.length = 0; });
      await p.locator("input[type=file]").first().setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from("\uFEFF" + files[id].join("\r\n")) });
      if (id === "reject") {
        await p.locator(".csv-upload-error").first().waitFor();
        return;
      }
      await p.waitForFunction(() => window.capture.some(ev => ev[0] === "data_import_success"));
      await p.locator("#tab-creative button.csv-analysis-action").first().press("Enter");
      await heading.waitFor();
      const conclusion = await heading.innerText();
      check(id + " alert", /즉시 교체 경고 1개|1 immediate replacement alert/i.test(conclusion) === (id === "A"), conclusion);
      return conclusion;
    };
    const add = async () => {
      await p.getByRole("button", { name: /^(보고서에 추가|Add to report)$/ }).first().press("Enter");
      await p.locator('main a[href$="/weekly-report"]:visible').first().press("Enter");
      await p.waitForURL(report);
      await entries.first().waitFor();
      await settle();
    };
    const verify = async (stage, index, sample, prior, headline) => {
      const item = entries.nth(index);
      const label = item.locator(".weekly-report-page__input");
      const status = (await label.count()) ? await label.innerText() : "";
      check(stage + " source", (sample ? /예시 데이터|Sample data/i : /사용자 입력|User input/i).test(status), status);
      check(stage + " age", (prior ? /이전 입력|Earlier input/i : /현재 입력|Current input/i).test(status), status);
      check(stage + " keeps original", await item.locator("h2").innerText() === headline, await item.locator("h2").innerText());
      check(stage + " no filename", !(await item.innerText()).includes(name));
      check(stage + " fits", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await p.emulateMedia({ media: "print" });
      check(stage + " print status", await label.isVisible() && status.length > 0 && await item.locator("h2").isVisible());
      check(stage + " print hides actions", !(await item.getByRole("link").count()));
      await p.emulateMedia({ media: "screen" });
    };
    const original = await run(reverse ? "A" : "demo");
    await add();
    await verify("first", 0, !reverse, false, original);
    await go(false, tool);
    await run("reject");
    await go(true, report);
    await verify("rejected", 0, !reverse, false, original);
    await go(false, tool);
    const replacement = await run(reverse ? "B" : "A");
    await go(true, report);
    await verify("swapped", 0, !reverse, true, original);
    check("no auto-add or overwrite", await entries.count() === 1);
    const reopen = entries.first().locator('a[href$="/content/freshness"]');
    check("refresh path", await reopen.isVisible());
    if (!before) {
      await reopen.press("Enter");
      await p.waitForURL(tool);
      await heading.waitFor();
      check("current result on return", await heading.innerText() === replacement);
      await add();
      check("adds a distinct conclusion", await entries.count() === 2);
      await verify("retained", 0, !reverse, true, original);
      await verify("added", 1, false, false, replacement);
      check("no origin identifiers sent", await p.evaluate(() => !window.privacyFailure));
      const current = entries.first().getByRole("button", { name: /현재 입력의 결론 보기|View current conclusion/ });
      check("replaces refresh hint", await current.isVisible() && !await reopen.isVisible());
      if (width === 320) {
        await entries.first().evaluate(el => el.scrollIntoView({ block: "start", behavior: "instant" }));
        await p.screenshot({ path: dir + "/" + lang + "-weekly-input.png" });
      }
      await current.press("Enter");
      await settle();
      check("keyboard to current entry", await entries.nth(1).evaluate(el => el === document.activeElement));
      await p.waitForFunction(() => {
        const label = document.activeElement.querySelector(".weekly-report-page__input");
        if (!label) return false;
        const { x, y, width, height } = label.getBoundingClientRect();
        return document.elementFromPoint(x + width / 2, y + height / 2) === label;
      });
      await p.keyboard.press("Tab");
      check("tab stays in current entry", await entries.nth(1).evaluate(el => el.contains(document.activeElement)));

      const dates = p.locator('main input[type="date"]');
      const outputs = p.locator("main .weekly-review-page__toolbar > button");
      const period = async (key, start, end, invalid) => {
        await dates.nth(0).fill(start);
        await dates.nth(1).fill(end);
        await dates.nth(1).press("Tab");
        const states = await outputs.evaluateAll(nodes => nodes.map(node => node.disabled));
        check(key + " output gate", states.length === 3 && states.every(value => value === invalid), states);
        const errors = await dates.evaluateAll(nodes => nodes.filter(node => node.getAttribute("aria-invalid") === "true")
          .map(node => document.getElementById(node.getAttribute("aria-describedby"))?.innerText));
        check(key + " accessible error", invalid ? errors.length && errors.every(Boolean) : !errors.length, errors);
      };
      await period("unset", "", "", false);
      await period("end missing", "2026-12-08", "", true);
      await period("start missing", "", "2026-12-08", true);
      await period("reversed", "2026-12-08", "2026-12-01", true);
      await period("single day", "2026-12-08", "2026-12-08", false);
      await period("normal", "2026-12-08", "2026-12-15", false);
      await p.locator("main textarea").last().fill("local test note");
      const controls = p.locator("main article .weekly-report-page__order button");
      const names = await controls.evaluateAll(nodes => nodes.map(node => node.getAttribute("aria-label") || node.innerText));
      check("six distinct named controls", names.length === 6 && new Set(names).size === 6 &&
        names.every((name, i) => name.includes(String(i < 3 ? 1 : 2)) && /소재|Creative/i.test(name) && /입력|예시|sample|input/i.test(name)), names);
      const change = async (index, action, expectedCount) => {
        await entries.nth(index).locator(".weekly-report-page__order button").nth(action).press("Enter");
        await settle();
        check("action length " + expectedCount, await entries.count() === expectedCount);
        const message = await p.locator("main .weekly-report-page__announcement").allInnerTexts();
        check("announced " + expectedCount, Boolean(message[0]?.trim()), message);
      };
      await change(0, 1, 2);
      check("moved original", (await entries.last().locator("h2").innerText()) === original);
      check("focus after down", await entries.last().evaluate(node => node.contains(document.activeElement) && !document.activeElement.disabled));
      await change(1, 0, 2);
      check("focus after up", await entries.first().evaluate(node => node.contains(document.activeElement) && !document.activeElement.disabled));
      await change(0, 1, 2);
      await p.emulateMedia({ media: "print" });
      const printed = await p.locator("main").innerText();
      check("print reporting period", printed.includes("2026-12-08 ~ 2026-12-15") && printed.includes("local test note"));
      check("print controls hidden", await p.locator("main article button:visible,main .weekly-report-page__announcement:visible").count() === 0 &&
        !/Move up|위로|Move down|아래로|Return to analysis|분석으로 돌아가기/.test(printed));
      await p.emulateMedia({ media: "screen" });
      await change(1, 2, 1);
      check("focus on remaining entry", await entries.first().evaluate(node => node.contains(document.activeElement)));
      await p.keyboard.press("Tab");
      check("tab into remaining controls", await entries.first().evaluate(node => node.contains(document.activeElement)));
      const titleField = p.locator('main .weekly-review-page__toolbar input:not([type])').first();
      const note = p.locator("main .weekly-report-page__note textarea");
      const campaign = "KR_20261226_Meta_Paid_Social_Retargeting_Christmas_Archive_A_V03";
      const plain = lang === "ko" ? "다음 주에 같은 소재의 CTR을 확인합니다." : "Check the same ads again next week.";
      const utm = "https://example.invalid/weekly/2026?utm_source=feed&utm_campaign=" + campaign;
      const code = "QA26_" + "A".repeat(124);
      const short = lang === "ko" ? "주간 보고서" : "Weekly summary";
      for (const [kind, title, text] of [["plain", short, plain], ["campaign", campaign, plain],
        ["URL", short, utm], ["unbroken", code, code]]) {
        await titleField.fill(title);
        await note.fill(text);
        for (const media of ["screen", "print"]) {
          await p.emulateMedia({ media });
          await p.evaluate(() => document.fonts.ready);
          const dims = await p.evaluate(() => {
            const rows = [...document.querySelectorAll("main .weekly-review-page__ledger, main article, main article button, main .weekly-report-page__note, main textarea, main blockquote, main .weekly-report-page__print-title")].filter(el => el.getClientRects().length);
            return { innerWidth, full: document.documentElement.scrollWidth, rects: rows.map(el => {
              const r = el.getBoundingClientRect();
              return [el.tagName, Math.round(r.x), Math.round(r.right), el.scrollWidth - el.clientWidth];
            }) };
          });
          check(kind + " " + media + " fixed viewport", dims.innerWidth <= width && dims.full <= width &&
            dims.rects.every(([, x, right, overflow]) => x >= 0 && right <= width && overflow <= 1), dims);
          check(kind + " " + media + " intact", await titleField.inputValue() === title && await note.inputValue() === text &&
            await p.locator("main blockquote").textContent() === text &&
            (media !== "print" || (await p.locator(".weekly-report-page__print-title").innerText()) === title));
        }
        await p.emulateMedia({ media: "screen" });
      }
      await titleField.fill(short);
      await note.fill("QA26 note");
      await change(0, 2, 0);
      const empty = p.locator('main .weekly-review-page__empty a[href$="/dashboard"]');
      check("focus after empty", await empty.evaluate(el => el === document.activeElement));
      const linkHit = async key => {
        await p.waitForTimeout(900);
        const actual = await empty.evaluate(el => {
          const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
          const hit = document.elementFromPoint(x, y), style = getComputedStyle(el);
          return { x, y, top: r.top, bottom: r.bottom, visible: el.contains(hit),
            focused: document.activeElement === el, ring: el.matches(":focus-visible") && style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0,
            hit: hit?.className, height: innerHeight };
        });
        check(key, actual.visible && actual.focused && actual.ring && actual.top >= 0 && actual.bottom <= actual.height, actual);
      };
      await linkHit("empty link unobstructed");
      await p.keyboard.press("Shift+Tab");
      await p.keyboard.press("Tab");
      await linkHit("return link unobstructed");
      check("empty note retained", await note.isVisible() && (await note.inputValue()) === "QA26 note");
      if (!widthBefore) {
        await p.keyboard.press("Tab");
        check("direct search follows dashboard", await p.locator('main .weekly-review-page__empty a[href$="/start"]').evaluate(el => el === document.activeElement));
        await p.keyboard.press("Tab");
        check("empty draft editable", await note.evaluate(el => el === document.activeElement));
        await note.fill(utm);
        check("empty draft fits", await p.evaluate(w => document.documentElement.scrollWidth <= w && innerWidth <= w, width));
        if (width === 320) await p.screenshot({ path: dir + "/" + lang + "-empty-note.png" });
        if (reverse) {
          await p.getByRole("button", { name: /메모 비우기|Clear note/ }).press("Enter");
          check("explicit clear restores focus", await note.inputValue() === "" && await note.evaluate(el => el === document.activeElement));
        }
        check("other fields retained", await titleField.inputValue() === short && await dates.first().inputValue() === "2026-12-08" &&
          await dates.last().inputValue() === "2026-12-15");
      }
      await empty.press("Enter");
      await p.waitForURL(root + "/dashboard");
      check("keyboard to dashboard", p.url() === root + "/dashboard");
      if (!widthBefore) {
        await go(false, report);
        check("note after dashboard", await note.inputValue() === (reverse ? "" : utm));
        await go(false, tool);
        await add();
        check("draft reapplied on add", await note.inputValue() === (reverse ? "" : utm) && await titleField.inputValue() === short);
        await p.emulateMedia({ media: "print" });
        const finalPrint = await p.locator("main").innerText();
        check("only retained draft prints", finalPrint.includes(utm) === !reverse && !finalPrint.includes("QA26 note") &&
          finalPrint.includes("2026-12-08 ~ 2026-12-15") && !/메모 비우기|Clear note/.test(finalPrint));
        await p.emulateMedia({ media: "screen" });
      }
      check("no paid attempt", await p.evaluate(() => !window.capture.some(([name]) => name === "result_download_attempted")));
    }
  } catch (error) {
    check("journey", false, error.message.slice(0, 375));
  } finally {
    await p.close();
  }
}
await browser.close();
writeFileSync(dir + "/weekly-input" + (widthBefore ? "-width-before" : controlsBefore ? "-controls-before" : before ? "-before" : "") + ".json", JSON.stringify(checks, null, 2));
console.log(checks.length, "checks", checks.filter(x => !x.pass).length, "failures");
if (checks.some(x => !x.pass)) process.exitCode = 1;
