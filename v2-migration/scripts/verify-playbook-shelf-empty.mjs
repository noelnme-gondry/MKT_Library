import { chromium } from "@playwright/test";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const host = "http://127.0.0.1:4284";
const dir = "build/v2-qa/" + readFileSync(".next/BUILD_ID", "utf8").trim();
mkdirSync(dir, { recursive: true });
const checks = [], before = Boolean(process.env.BASELINE);
const browser = await chromium.launch();
for (const [lang,width] of [["ko",320],["en",320],["ko",1440],["en",1440]]) {
  const mobile = width === 320, en = lang === "en";
  const p = await browser.newPage({viewport:{width,height:mobile?568:900}, isMobile:mobile,hasTouch:mobile, serviceWorkers:"block"});
  p.setDefaultTimeout(3900);
  await p.route("**/*", route => new URL(route.request().url()).origin === host && route.request().method()==="GET" ? route.continue() : route.abort());
  const check = (key,pass,value) => {
    checks.push({lang,width,key,pass:!!pass,value});
    if (!pass) console.log("FAIL",lang,width,key,JSON.stringify(value)?.slice(0,120));
  };
  const main = p.locator("main"), search = main.getByLabel(en?"Search analyses":"분석 검색",{exact:true});
  const goal = id => main.locator('[data-shelf-filter="'+id+'"]');
  const control = name => main.getByRole("button",{name,exact:true});
  const all = control(en?"Show all tools":"모든 분석 보기");
  const clear = control(en?"Clear search":"검색어 지우기");
  const relax = control(en?"Clear filter":"필터만 해제");
  const status = main.getByRole("status").first();
  const noQuery = "qa28-unlisted-sensitive";
  const settle = () => p.waitForTimeout(165);
  const focused = el => el.evaluate(node=>node===document.activeElement);
  const visible = el => el.evaluate(node=>{
    const {left,top,width,height} = node.getBoundingClientRect();
    return top>=0 && top+height<=innerHeight && node.contains(document.elementFromPoint(left+width/2,top+height/2));
  });
  const activate = async el => {
    await el.scrollIntoViewIfNeeded();
    if(mobile)await el.tap();else await el.press("Enter");
    await settle();
  };
  const result = async (key,count) => {
    const text = await status.innerText();
    const nodes = await main.locator("details,section[aria-label]").count();
    check(key,parseInt(text)===count && nodes===count && await status.getAttribute("aria-atomic")==="true" && !text.includes(noQuery),{text,nodes});
  };
  try {
    await p.goto(host+(en?"/en":"")+"/start",{waitUntil:"networkidle"});
    await p.evaluate(()=>{window.qa=[];window.gtag=(...input)=>window.qa.push(input);});
    await search.fill(noQuery);
    await result("no match count",0);
    check("unmatched reason",/검색어|search/i.test(await status.innerText()));
    check("no invented match",!await relax.isVisible() && await all.isVisible());
    await activate(goal("commerce"));
    check("only clear query",await clear.isVisible() && !await relax.isVisible() && await all.isVisible());
    if (await clear.isVisible()) {
      await clear.press("Enter");await settle();
      const after = { selected: await goal("commerce").getAttribute("aria-pressed"), cleared: !(await search.inputValue()),
        focus: await focused(search), visible: await visible(search), count: parseInt(await status.innerText()), top: (await search.boundingBox())?.y };
      check("clear retains goal",after.selected==="true" && after.cleared && after.focus && after.visible && after.count>0, after);
    }
    await goal("").press("Enter");
    await search.fill("CPRR");await result("CPRR all",1);
    await activate(goal("commerce"));
    await result("filter count",0);
    const text = await status.innerText();
    check("filter explains matching count",/전체.*1개|1 (matching )?result/i.test(text),text);
    check("filter recovery",await relax.isVisible() && await all.isVisible());
    check("search and selected filter visible",await visible(search) && await visible(goal("commerce")),await search.boundingBox());
    if(mobile)await p.screenshot({path:dir+"/"+lang+"-empty-filter.png"});
    if (await relax.isVisible()) {
      await relax.press("Enter");await settle();
      check("filter clears, search retained",await search.inputValue()==="CPRR" && await goal("").getAttribute("aria-pressed")==="true"
        && await focused(search) && await visible(search));
      await result("CPRR recovered",1);
      check("monitor recovered",await control(en?"Spend alert example":"지출 이상 감지 예시").isVisible());
    } else await all.press("Enter");
    await search.fill("CPA");
    const bookmark = main.getByRole("button",{name:en?/ bookmark$/:/ 즐겨찾기$/}).first();
    await bookmark.press("Enter");await savedOnly();
    async function savedOnly() {await goal("saved").press("Enter");await settle();}
    await result("one favorite",1);
    await search.fill(noQuery);
    check("saved but no match",await clear.isVisible() && !await relax.isVisible() && !/북마크|bookmark/i.test(await status.innerText()));
    if(await clear.isVisible())await clear.press("Enter");else await search.fill("");
    await bookmark.press("Enter");await settle();
    check("last pin restores filter",await focused(goal("saved")));
    await result("no saved tools",0);
    check("save hint",/북마크|bookmark/i.test(await status.innerText()) && !await relax.isVisible(),await status.innerText());
    await search.fill("CPRR");
    check("empty saved with match",await relax.isVisible() && /북마크|bookmark/i.test(await status.innerText()));
    await all.press("Enter");await settle();
    await result("full reset",34);
    check("reset input",await focused(search) && await visible(search) && !await search.inputValue());
    check("width",await p.evaluate(w=>innerWidth<=w && document.documentElement.scrollWidth<=w,width));
    check("private search",await p.evaluate(q=>!JSON.stringify([location.href,history.state,localStorage,sessionStorage,window.qa,window.dataLayer]).includes(q),noQuery));
  } catch(e) {check("journey",false,e.message.slice(0,330));}
  await p.close();
}
await browser.close();
writeFileSync(dir+"/shelf-empty"+(before?"-before":"")+".json",JSON.stringify(checks,null,2));
console.log(checks.length,"checks",checks.filter(x=>!x.pass).length,"failures");
if(checks.some(x=>!x.pass))process.exitCode=1;
