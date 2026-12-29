// Re-upload the actual practice CSV. Capture analytics in memory and block external requests.
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const host = "http://127.0.0.1:4284";
const dir = "build/v2-qa/" + readFileSync(".next/BUILD_ID", "utf8").trim();
mkdirSync(dir, { recursive: true });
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
    const snapshot = () => p.evaluate(() => window.capture.splice(0));
    const metrics = ["analysis_started", "analysis_completed", "analysis_result_viewed", "real_result_viewed"];
    const onlyMetrics = logs => logs.filter(([event]) => metrics.includes(event));
    const card = p.locator("#tab-creative .result-action-card").first();
    const heading = card.locator(".result-action-card__headline");
    const sequence = reverse ? ["A", "demo", "reject", "B", "renamed"] : ["demo", "A", "B", "renamed", "reject", "retry"];
    let activated = false, previous;
    for (const id of sequence) {
      const file = p.locator("input[type=file]").first();
      await file.setInputFiles({ name: id === "renamed" ? "different.csv" : name, mimeType: "text/csv",
        buffer: Buffer.from("\uFEFF" + files[id].join("\r\n")) });
      if (id === "reject") {
        await p.locator(".csv-upload-error").first().waitFor();
        await settle();
        const events = await snapshot();
        check("failed import preserves result", previous === await heading.innerText());
        check("failed import emits no analysis", !onlyMetrics(events).length && events.filter(e => e[0] === "data_import_failed").length === 1, events);
        continue;
      }
      const source = id === "demo" ? "demo" : "csv";
      await p.waitForFunction(() => window.capture.some(([event]) => event === "data_import_success"));
      const run = p.locator("#tab-creative button.csv-analysis-action").first();
      await run.waitFor();
      const pending = await snapshot();
      check(id + " awaits manual confirmation", !onlyMetrics(pending).length && pending.some(e => e[0] === "data_import_success" && e[1] === source), pending);
      await run.press("Enter");
      await heading.waitFor();
      await heading.evaluate(el => el.scrollIntoView({ block: "center" }));
      await settle();
      previous = await heading.innerText();
      check(id + " alert matches data", /즉시 교체 경고 1개|1 immediate replacement alert/i.test(previous) === (files[id] === A), previous);
      const events = await snapshot();
      const measured = onlyMetrics(events);
      check(id + " mapping confirmed", events.filter(e => e[0] === "mapping_confirmed" && e[1] === source).length === 1, events);
      check(id + " one start, completion and view", metrics.slice(0, 3).every(event => measured.filter(e => e[0] === event).length === 1), measured);
      check(id + " first visible ready only", measured.filter(e => e[0] === "real_result_viewed").length === Number(!activated && source === "csv"), measured);
      check(id + " source, ID and ready state", measured.every(([event, origin, tool, kind, state]) =>
        origin === source && tool === "9-6" && kind === "creative" && (event === "analysis_started" || state === "ready")), measured);
      if (source === "csv") activated = true;
      if (id === "A" || id === "demo") {
        const preview = p.getByRole("button", { name: /보고서 미리보기|Preview (my |your )?report/i }).first();
        await preview.press("Enter");
        await p.locator('[role=dialog]:visible,dialog[open]').first().waitFor();
        await p.keyboard.press("Escape");
        await settle();
        const selected = p.locator('[id^="creative-problem-tab-"][aria-selected=true]').first();
        await selected.press("ArrowRight");
        await settle();
        check(id + " tab changed", await selected.getAttribute("id") !== "creative-problem-tab-swaps");
        await selected.press("Home");
        await heading.evaluate(el => el.scrollIntoView({ block: "center" }));
        await settle();
        const replay = onlyMetrics(await snapshot());
        check(id + " rerender, tabs, report and re-exposure deduped", replay.length === 0, replay);
      }
    }
    check("no raw identifiers or file keys in events", await p.evaluate(() => !window.privacyFailure));
    check("no overflow", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  } catch (error) {
    check("journey", false, error.message.slice(0, 460));
  } finally {
    await p.close();
  }
}
await browser.close();
writeFileSync(dir + "/import-events" + (before ? "-before" : "") + ".json", JSON.stringify(checks, null, 2));
console.log(checks.length, "checks", checks.filter(x => !x.pass).length, "failures");
if (checks.some(x => !x.pass)) process.exitCode = 1;
