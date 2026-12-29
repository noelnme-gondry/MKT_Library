import { chromium } from "@playwright/test";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";

const host = "http://127.0.0.1:4284";
const folder = "build/v2-qa/" + readFileSync(".next/BUILD_ID", "utf8").trim();
const before = Boolean(process.env.BASELINE);
mkdirSync(folder, {recursive: true});
const checks = [];
const browser = await chromium.launch();
for (const [lang, width] of [["ko",320],["en",1440],["en",320],["ko",1440]]) {
  const en = lang === "en", mobile = width === 320, base = host + (en ? "/en" : "");
  const context = await browser.newContext({viewport: {width, height: mobile ? 568 : 900},
    hasTouch: mobile, isMobile: mobile, serviceWorkers: "block"});
  await context.route("**/*", route => new URL(route.request().url()).origin === host && route.request().method() === "GET" ? route.continue() : route.abort());
  const p = await context.newPage();
  p.setDefaultTimeout(5500);
  const check = (key, ok, actual) => {
    checks.push({lang,width,key,pass:!!ok,actual});
    if (!ok) console.log("FAIL",lang,width,key,JSON.stringify(actual)?.slice(0,140));
  };
  p.on("pageerror", e => check("page error",false,e.message));
  const searchFor = page => page.getByLabel(en ? "Search analyses" : "분석 검색", { exact:true });
  const search = searchFor(p);
  const main = p.locator("main");
  const title = main.locator("h1").first();
  const details = main.locator("details");
  const status = main.getByRole("status").first();
  const tab = label => main.getByRole("button", {name:label, exact:true});
  const goal = tab(en ? "Performance moved. Why?" : "성과가 흔들렸다, 왜?");
  const saved = tab(en ? "Saved" : "즐겨찾기");
  const demo = tab(en ? "Spend alert example" : "지출 이상 감지 예시");
  const settle = async () => p.waitForTimeout(420);
  const open = async element => {
    await element.evaluate(el => el.scrollIntoView({behavior:"instant",block:"center"}));
    if (mobile) await element.tap(); else await element.press("Enter");
  };
  async function inspect(el) {
    if (!await el.count()) return {};
    return el.first().evaluate(node => {
      const r=node.getBoundingClientRect();
      return {focused:document.activeElement === node, top:Math.round(r.top),bottom:Math.round(r.bottom),
        visible:r.width>0 && r.top>=0 && r.bottom<=innerHeight && node.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))};
    });
  }
  const back = async url => {await p.goBack();await p.waitForURL(url);await settle();};
  const forward = async url => {await p.goForward();await p.waitForURL(url);await settle();};
  const shelf = base + "/start", dashboard = base + "/dashboard";
  const home = en ? base : base + "/";
  const toolQuery = en ? "creative" : "소재";
  const finder = main.locator('a[href$="/start"]').last();
  try {
    await p.goto(dashboard,{waitUntil:"networkidle"});
    await open(finder);
    await p.waitForURL(shelf);await search.waitFor();await p.waitForTimeout(1400);
    const h = await inspect(title), q = await inspect(search);
    check("new entry visible", h.visible && q.visible,{h,q});
    await p.keyboard.press("Tab");
    check("keyboard from heading", (await inspect(search)).focused,await p.evaluate(()=>document.activeElement.tagName));
    await back(dashboard);
    const previous = await inspect(finder);
    check("back to bottom panel",previous.visible,previous);
    await forward(shelf);
    await search.fill("CPRR");
    await goal.press("Enter");
    await open(demo);
    await p.waitForURL(home);await settle();
    const verifyMonitor = async tag => {
      const restored = await inspect(demo);
      const actual = {query:await search.inputValue(), count:parseInt(await status.innerText()),filter:await goal.getAttribute("aria-pressed"), restored};
      check(tag,actual.query==="CPRR" && actual.count===1 && actual.filter==="true" && restored.visible && restored.focused,actual);
    };
    await back(shelf);await verifyMonitor("monitor back");
    await forward(home);await back(shelf);await verifyMonitor("monitor forward and back");
    await tab(en?"All":"전체").press("Enter");
    await search.fill(toolQuery);
    const count = await details.count();
    await open(details.first().locator("summary"));
    const link = details.first().locator("a");
    const url = new URL(await link.getAttribute("href"),base).href;
    await open(link);await p.waitForURL(url);await settle();
    await back(shelf);
    const restored = await inspect(link);
    check("tool back",await search.inputValue()===toolQuery && await details.count()===count &&
      await main.locator("details[open]").count()===1 && restored.focused && restored.visible,{restored,count,actual:await details.count()});
    await p.keyboard.press("Tab");
    check("tab continues at bookmark", await p.evaluate(()=>document.activeElement.matches("main button[aria-pressed]") && !!document.activeElement.closest("div")?.querySelector("details")));
    await forward(url);await back(shelf);
    check("tool forward and back",(await inspect(link)).focused && await search.inputValue()===toolQuery);
    if (!before) {
      await open(details.nth(1).locator("summary"));
      const another = details.nth(1).locator("a");
      const destination = new URL(await another.getAttribute("href"),base).href;
      await open(another);await p.waitForURL(destination);await settle();
      await back(shelf);
      const second = await inspect(another);
      check("keeps two opened questions",await main.locator("details[open]").count()===2 && second.visible && second.focused,second);
    }
    await search.fill("CPA");
    const pin = main.getByRole("button",{name:en?/ bookmark$/:/ 즐겨찾기$/}).first();
    if (await pin.getAttribute("aria-pressed") !== "true") await pin.press("Enter");
    await saved.press("Enter");
    if (!await main.locator("details[open]").count()) await details.first().locator("summary").press("Enter");
    const pinUrl = new URL(await link.getAttribute("href"),base).href;
    await open(link);await p.waitForURL(pinUrl);await settle();
    const other = await context.newPage();
    await other.goto(shelf,{waitUntil:"networkidle"});
    check("new tab empty",await searchFor(other).inputValue()==="" && await other.locator("main details[open]").count()===0);
    await other.getByRole("button",{name:en?"Saved":"즐겨찾기",exact:true}).press("Enter");
    await other.getByRole("button",{name:en?/ bookmark$/:/ 즐겨찾기$/}).first().press("Enter");
    await other.close();await p.bringToFront();
    await back(shelf);
    const fallback = await inspect(search);
    check("removed target fallback",await search.inputValue()==="CPA" && await saved.getAttribute("aria-pressed")==="true" &&
      parseInt(await status.innerText())===0 && fallback.focused && fallback.visible,fallback);
    const privateQuery="local_find_27_private_319";
    await p.evaluate(()=>{window.finderLog=[];window.gtag=(...args)=>window.finderLog.push(args);});
    await search.fill(privateQuery);
    const alternate = en? host + "/start" : host + "/en/start";
    await p.locator('header a[hreflang]').first().press("Enter");
    await p.waitForURL(alternate);await settle();
    const otherSearch = p.getByLabel(en?"분석 검색":"Search analyses",{exact:true});
    check("language isolated",await otherSearch.inputValue()==="");
    await back(shelf);
    check("no query leak", await p.evaluate(value=>!JSON.stringify([location.href,history.state,localStorage,sessionStorage,window.finderLog,window.dataLayer]).includes(value),privateQuery));
    await p.reload({waitUntil:"networkidle"});
    check("reload discards search",await search.inputValue()==="" && parseInt(await status.innerText())===34);
    await p.goto(shelf,{waitUntil:"networkidle"});
    check("direct entry empty",await search.inputValue()==="" && parseInt(await status.innerText())===34);
    await p.goto(base + "/weekly-report",{waitUntil:"networkidle"});
    const empty = main.locator(".weekly-review-page__empty");
    check("separate dashboard link",await empty.getByRole("link",{name:/대시보드|dashboard/i}).getAttribute("href",{timeout:650}).catch(()=>null)===(en?"/en/dashboard":"/dashboard"));
    const direct = empty.locator('a[href$="/start"]');
    check("direct finder", await direct.count()===1);
    if(await direct.count()) {
      await open(direct);await p.waitForURL(shelf);await settle();
      check("report to search",(await inspect(title)).visible && (await inspect(search)).visible && await search.inputValue()==="");
      await p.keyboard.press("Tab");
      check("report to search Tab",(await inspect(search)).focused);
      await search.fill(toolQuery);
      await open(details.first().locator("summary"));
      await open(link);await p.waitForURL(url);await settle();
      const fresh = main.locator('a[href$="/start"]').last();
      if (await fresh.isVisible()) {
        await open(fresh);await p.waitForURL(shelf);await settle();
        check("fresh in same tab",await search.inputValue()==="" && await main.locator("details[open]").count()===0 && (await inspect(search)).visible);
        await back(url);await back(shelf);
        check("independent history entries",await search.inputValue()===toolQuery && (await inspect(link)).focused);
      }
    }
  } catch(error) { check("journey",false,error.message.slice(0,360)); }
  await context.close();
}
await browser.close();
writeFileSync(folder+"/finder"+(before?"-before":"")+".json",JSON.stringify(checks,null,2));
console.log(checks.length,"checks",checks.filter(c=>!c.pass).length,"failures");
if(checks.some(c=>!c.pass))process.exitCode=1;
