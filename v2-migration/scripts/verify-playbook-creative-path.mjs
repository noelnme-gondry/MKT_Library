// Read the local article, use both example buttons, then inspect the fatigue example.
import {chromium} from "@playwright/test";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
const host="http://127.0.0.1:4284",dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const b=await chromium.launch(),checks=[];
for(const [lang,width] of [["ko",320],["en",1440],["en",320],["ko",1440]]){
  const en=lang==="en",base=host+(en?"/en":""),article=base+"/blog/creative-attribute-regression";
  const p=await b.newPage({viewport:{width,height:width===320?568:900},isMobile:width===320,hasTouch:width===320,serviceWorkers:"block"});
  p.setDefaultTimeout(5200);
  await p.route("**/*",r=>new URL(r.request().url()).origin===host?r.continue():r.abort());
  const check=(key,ok,actual)=>{
    checks.push({lang,width,key,pass:!!ok,actual});
    if(!ok)console.log("FAIL",lang,width,key,JSON.stringify(actual)?.slice(0,145));
  };
  p.on("pageerror",e=>check("browser exception",false,e.message.slice(0,175)));
  const tick=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(1))))));
  const fits=()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
  const view=async el=>{await el.evaluate(x=>x.scrollIntoView({block:"center",behavior:"instant"}));await tick();};
  const shot=async name=>p.screenshot({path:dir+"/"+lang+"-"+width+"-"+name+".png",animations:"disabled"});
  const dialog=p.getByRole("dialog").last();
  const preview=async card=>{
    await card.getByRole("button",{name:/보고서 미리보기|preview my report|preview report|report preview/i}).first().press("Enter");
    await dialog.waitFor();await tick();const text=await dialog.innerText();
    await p.keyboard.press("Escape");await dialog.waitFor({state:"hidden"});await tick();return text;
  };
  const evidence=t=>/1\.47\s*(%p|pp)/i.test(t)&&/1\.35\s*(%p|pp)/i.test(t)&&/제목.*숫자|number.*title|title.*number/i.test(t)&&
    /BH p\s*<\s*0\.001/.test(t)&&!/p=0\.000|drive performance|성과를 끌어올리/i.test(t);
  try{
    for(const [place,explicit] of [["article_entry",false],["article_inline",true],["article_inline",false],["article_entry",true]]){
      await p.goto(article,{waitUntil:"networkidle"});
      const cta=p.locator('button[data-placement="'+place+'"]:visible').first();
      await cta.waitFor();await view(cta);
      await p.waitForFunction(spot=>{const el=document.querySelector('button[data-placement="'+spot+'"]');if(!el)return false;const r=el.getBoundingClientRect();return r.top>0&&r.bottom<innerHeight;},place);
      await tick();
      const tag=place+(explicit?" link":" back");
      check(tag+" direct",!await cta.evaluate(x=>document.activeElement===x));
      const y=await cta.evaluate(x=>x.getBoundingClientRect().top);
      await cta.press("Enter");await p.waitForURL(base+"/content/element-analysis");
      const card=p.locator("#s-content-result .result-action-card").first();await card.waitFor();await tick();
      if(place==="article_entry"&&!explicit){
        await view(card.locator("h2").first());const text=await card.innerText();
        check("coefficient and contrast",evidence(text)&&await fits(),text.slice(0,455));
        await shot("elements");
        const cells=await p.locator("tr").filter({hasText:"title_has_number"}).evaluateAll(rs=>rs.map(row=>row.textContent));
        check("expert table",cells.some(s=>s.includes("1.347")&&s.split("<0.001").length>=3&&s.includes("1.27")&&s.includes("1.42")),cells.slice(0,2));
        const report=await preview(card);check("coefficient report",evidence(report),report.slice(0,630));
      }
      if(explicit){
        await p.locator('a[href="#s-content-result"]:visible').first().press("Enter");await tick();
        await p.locator(".blog-arrival__back").first().press("Enter");
      }else await p.goBack();
      await p.waitForURL(article);await cta.waitFor();await tick();
      await p.waitForFunction(spot=>document.activeElement.dataset.placement===spot,place,{timeout:850}).catch(()=>{});await tick();
      const last=await cta.evaluate(x=>({active:x===document.activeElement,y:x.getBoundingClientRect().top,visible:x.getBoundingClientRect().bottom<=innerHeight&&x.getBoundingClientRect().top>=0}));
      check(tag+" focus",last.active&&last.visible&&Math.abs(last.y-y)<35&&await fits(),{y,...last});
      const next=await cta.evaluate(el=>Array.from(document.querySelectorAll('a[href],button:not(:disabled),summary,input,select,textarea,[tabindex="0"]')).filter(x=>x.tabIndex>=0&&x.checkVisibility()&&!x.closest("[inert]")).find(x=>el.compareDocumentPosition(x)&Node.DOCUMENT_POSITION_FOLLOWING)?.outerHTML.slice(0,80));
      await p.keyboard.press("Tab");await tick();
      const active=await p.evaluate(()=>document.activeElement.outerHTML.slice(0,80));
      check(tag+" Tab",active===next,{active,next});
    }
    await p.goto(base+"/content/freshness",{waitUntil:"networkidle"});
    await p.evaluate(()=>{window.qa=[];window.gtag=(event,name,params)=>{if(event==="event")window.qa.push([name,params?.tool_id,params?.analysis_type]);};});
    await p.locator(".csv-guide-example-btn").first().press("Enter");
    const card=p.locator(".result-action-card").first();await card.waitFor();await view(card.locator("h2").first());
    const four=t=>["480","417","63","30","0"].every(n=>new RegExp("(^|\\D)"+n+"(\\D|$)").test(t))&&/부족|insufficient|not assessed|held|excluded/i.test(t);
    const text=await card.innerText();
    check("fatigue verdict",four(text.split(/다음 액션|Next action/i)[0])&&await fits(),text.slice(0,365));
    const log=await p.evaluate(()=>window.qa.filter(([n,,a])=>n==="example_run_started"||a==="creative"));
    check("9-6 funnel",["example_run_started","analysis_completed","analysis_result_viewed"].every(n=>log.filter(([name,id])=>name===n&&id==="9-6").length===1)&&!log.some(x=>x[1]==="5-6"),log);
    await shot("freshness");const marks=card.locator("button.issue-mark");
    const names=await marks.evaluateAll(list=>list.map(el=>el.getAttribute("aria-label")));
    check("unique names",names.length>0&&names.every(Boolean)&&new Set(names).size===names.length,names);
    let notes="";
    for(let i=0;i<names.length;i++){
      const mark=marks.nth(i);await view(mark);await mark.press("Enter");const tip=p.locator(".info-popover-content");await tip.waitFor();await tick();
      notes+=await tip.innerText();
      const bounds=await tip.evaluate(x=>{const r=x.getBoundingClientRect();return r.left>=0&&r.top>=0&&r.bottom<=innerHeight+1&&r.right<=innerWidth+1&&document.elementFromPoint(r.left+8,r.top+8)?.closest(".info-popover-content")!=null;});
      if(i===0)await shot("notes");
      await p.keyboard.press("Escape");await tip.waitFor({state:"hidden"});await tick();
      check("Esc "+i,bounds&&await mark.evaluate(el=>document.activeElement===el)&&await fits(),{bounds});
    }
    check("both warnings",/모형 한계|Model limits/i.test(notes)&&/입력값 점검|Input check/i.test(notes)&&/공선|collinear/i.test(notes)&&notes.includes("4"),notes);
    const report=await preview(card);
    check("scope in preview",four(report.split(/분석 범위|Analysis scope/)[0]),report.slice(0,635));
  }catch(e){check("exception",false,e.message.slice(0,400));}
  await p.close();writeFileSync(dir+"/creative-path.json",JSON.stringify(checks,null,2));
  if(process.env.FIRST_CASE)break;
}
await b.close();console.log(checks.filter(c=>c.pass).length+"/"+checks.length);
if(checks.some(c=>!c.pass))process.exitCode=1;
