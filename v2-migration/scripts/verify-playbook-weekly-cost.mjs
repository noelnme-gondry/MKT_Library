// Synthetic accounts. Each currency gets an isolated context and its own frozen rule.
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { monitorFile } from "./playbook-monitor-fixture.mjs";
const base = "http://127.0.0.1:4284";
const folder = "build/v2-qa/" + readFileSync(".next/BUILD_ID", "utf8").trim();
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch(), checks = [];
const current = process.env.CURRENT_COST === "1";
function fixture(usd, scenario) {
  const first = scenario === "save";
  const csv = monitorFile("initial", 0, first ? 55 : 62);
  const delta = Number.isInteger(scenario) ? scenario : 0;
  const rows = csv.buffer.toString().split("\r\n").map((line, pos) => {
    if (!pos) return usd ? line.replace("KRW", "USD") : line;
    const cells = line.split(","), i = pos - 1;
    cells[0] = cells[1] = new Date(Date.UTC(2025, 10, 3 + i)).toISOString().slice(0, 10);
    const spend = (i < 56 ? 120000 : 144000) + (i === 62 ? delta : 0);
    cells[8] = usd ? ((i < 56 ? 5 : 6) + (i === 62 ? delta : 0)) / 100 : spend;
    if (current && usd) {
      cells[6] = i >= 53 ? 1200 : 2400;
      cells[8] = "3.60";
      cells[9] = 1200000;
      cells[10] = 24000;
    }
    if (i >= 56 && scenario === "zero") cells[6] = "0";
    if (i >= 56 && scenario === "empty") cells[6] = "";
    return cells.join(",");
  });
  return { ...csv, buffer: Buffer.from(rows.join("\r\n")) };
}
for (const width of current ? [320,1440] : [320]) for (const en of [false, true]) for (const usd of [false,true]) {
  const mobile = width === 320;
  const page = await browser.newPage({ viewport: { width, height: mobile ? 568 : 900 }, isMobile: mobile, hasTouch: mobile, serviceWorkers: "block" });
  await page.route("**/*", r => new URL(r.request().url()).origin === base && r.request().method() === "GET" ? r.continue() : r.abort());
  page.setDefaultTimeout(6000);
  const check = (key, pass, actual) => {
    checks.push({ en, usd, width, key, pass: !!pass, actual });
    if (!pass) console.log("FAIL", en, usd, key, JSON.stringify(actual)?.slice(0,140));
  };
  page.on("pageerror", e => check("runtime", false, e.message));
  const frozen = () => page.evaluate(() => localStorage.getItem("gop:spend-monitor:1"));
  const alerts = page.locator("main").getByRole("alert");
  const read = async scenario => {
    const events = () => page.evaluate(() => window.dataLayer.filter(e => /^monitor_file_(read|failed)$/.test(e[1])).length);
    const count = await events();
    await page.getByLabel(en ? "Watch CSV" : "모니터 CSV").setInputFiles(fixture(usd,scenario));
    await page.waitForFunction(n => window.dataLayer.filter(e => /^monitor_file_(read|failed)$/.test(e[1])).length > n, count);
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(1)))));
  };
  try {
    await page.goto(base+(en?"/en":"/"),{waitUntil:"networkidle"});
    const btn = (ko, english) => page.getByRole("button",{name:en ? english : ko, exact:true}).first();
    const demo = btn("지출 이상 감지 예시","Spend alert example");
    if (mobile) await demo.tap(); else await demo.press("Enter");
    await read("save");
    if (current) {
      const detail = page.getByRole("heading",{name:"Original",exact:true}).locator("xpath=ancestor::section[1]");
      const text = (await detail.innerText()).replace(/\s+/g," ");
      const main = await page.locator("main").innerText();
      const [ref, recent, cpm, zero, gap] = usd
        ? ["USD 0.0015","USD 0.003","USD 0.003","USD 0","USD 5.4"]
        : ["₩5,000","₩10,000","₩10,000","₩0","₩180,000"];
      check("decision",main.includes("+100%") && main.includes(gap) && !await alerts.count(),gap);
      check("reference and latest",text.includes((en?"Reference ":"기준 단가 ")+ref+" "+(en?"Last 3 days ":"최근 3일 단가 ")+recent), text.slice(0,115));
      check("dates",[26,27,28].every(d=>text.includes("12/"+d+" "+recent)),text.slice(92,211));
      check("CVR contribution",text.includes("10% → 5% +"+ref),text.slice(-230));
      check("CPM and zero",text.includes(cpm+" → "+cpm+" "+zero+" "),text.slice(-196));
      check("CTR unsigned zero",text.includes("2% → 2% "+zero+" "),text.slice(-120));
      const titles = await detail.locator("svg title").allTextContents();
      check("chart titles",titles.length===14 && titles.every((s,i)=>s==="2025-12-"+(15+i)+" · "+(i<11?ref:recent)+" / "+ref), titles);
      const heights = await detail.locator("svg rect").evaluateAll(rs=>rs.map(r=>Number(r.getAttribute("height"))));
      check("chart scale",heights.length===14 && heights.every((v,i)=>Math.abs(v-(i<11?45:90))<1e-6),heights);
      check("fits",await detail.evaluate((s,w)=>document.documentElement.scrollWidth<=w && s.getBoundingClientRect().right<=w+1 && s.scrollWidth<=s.clientWidth+1,width));
      await btn("이 대상의 2주 지표 분해","Break down two weeks").press("Enter");
      const back = btn("뒤로","Back");
      await back.waitFor();
      const review = await page.locator("main").innerText();
      check("two weeks", [ref,cpm,usd?"USD 0.001909":"₩6,364",usd?"+USD 0.0004091":"+₩1,364"].every(v=>review.includes(v)),review.slice(0,540));
      await back.press("Enter");
      await btn("광고비 점검","Spend check").press("Enter");
      check("round trip", (await detail.innerText()).replace(/\s+/g," ")===text && !await frozen());
      continue;
    }
    await page.getByLabel(en?"Decision":"이번 결정").first().selectOption("creative");
    await page.getByRole("button",{name:en?"Save review":"이번 기준과 결정 저장"}).press("Enter");
    const saved = await frozen();
    check("frozen date", saved?.includes("2025-12-28"));
    const section = page.locator("#watch-follow").locator("xpath=ancestor::section[1]");
    for (const scenario of [-1,0,1,"zero","empty",-1]) {
      await read(scenario);
      const text = await section.innerText();
      const cost = text.split("\n").find(line => line.includes(en ? "Frozen limit" : "고정 경보선"));
      const kind = await section.locator("b[data-kind]").first().getAttribute("data-kind");
      if (typeof scenario === "number") {
        const actual = (usd ? ["USD 0.00244","USD 0.0025","USD 0.00256"] : ["₩5,999.994","₩6,000","₩6,000.006"])[scenario+1];
        const expected = actual+" "+["<","=",">"][scenario+1]+" "+(en?"Frozen limit ":"고정 경보선 ")+(usd?"USD 0.0025":"₩6,000");
        check("visible comparison "+scenario,cost?.includes(expected),cost);
        check("rule "+scenario, kind===(scenario<0?"inside":"high") && text.includes("168") &&
          text.includes("2025-12-29") && text.includes("2026-01-04") && !await alerts.count(),kind);
      } else {
        check(scenario,kind==="zero" && cost?.includes("→ —") && !/ [=<>] /.test(cost),cost);
        check(scenario+" validation",!!await alerts.count()===(scenario==="empty"));
      }
      check("preserved "+scenario,await frozen()===saved);
      check("fits "+scenario,await section.evaluate((s,w)=>document.documentElement.scrollWidth<=w&&s.getBoundingClientRect().right<=w+1,width));
    }
  } catch (error) { check("journey",false,error.message.slice(0,250)); }
  finally { await page.close(); }
}
await browser.close();
writeFileSync(folder+(current?"/current-cost":"/weekly-cost")+(process.env.BASELINE?"-before":"")+".json",JSON.stringify(checks,null,2));
console.log(checks.length,"checks",checks.filter(x=>!x.pass).length,"failures");
if(checks.some(x=>!x.pass)) process.exitCode=1;
