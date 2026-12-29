// Run against the V2 preview only. All inputs are synthetic and requests stay on loopback.
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
const host="http://127.0.0.1:4284";
const build=readFileSync(".next/BUILD_ID","utf8").trim();
const folder="build/v2-qa/"+build;
mkdirSync(folder,{recursive:true});
const results=[], errors=[];
function check(name,pass,detail=""){
  results.push({name,pass:!!pass,detail});
  if(!pass)console.log("FAIL",name,JSON.stringify(detail).slice(0,280));
}
const browser=await chromium.launch({headless:true});
const slug="/blog/ad-performance-diagnosis";
function replacement(meta,next){
  const lines=[meta
    ?"보고 시작,보고 종료,캠페인 이름,광고 세트 이름,광고 이름,광고 ID,게재 위치,결과,결과 지표,지출 금액 (KRW),노출,링크 클릭,3초 동영상 조회,ThruPlay,기본 문구"
    :"일,캠페인,광고그룹,광고 ID,광고 제목 1,광고 상태,캠페인 유형,기기,통화 코드,비용,노출수,클릭수,전환수"];
  for(let i=next?14:0;i<(next?21:14);i++){
    const date=new Date(Date.UTC(2026,10,2+i)).toISOString().slice(0,10);
    for(const id of ["765432","765433"]){
      const n=id==="765433"||i<7?12:i<14?6:9;
      lines.push((meta?[date,date,"private-shop","private-set","private-"+id,id,"Instagram Reels",n,"actions:offsite_conversion.fb_pixel_purchase",60000,4000,10*n,100*n,25*n,"do-not-log"]
        :[date,"private-shop","private-set",id,"private-"+id,"사용 설정됨","검색","휴대전화","KRW",60000,4000,10*n,n]).join(","));
    }
  }
  return {name:"do-not-log.csv",mimeType:"text/csv",buffer:Buffer.from("\ufeff"+lines.join("\r\n"))};
}
const widths=process.argv.slice(2).map(Number);
for(const width of widths.length ? widths : [390,320,980,1440]){
  const touch=width<600, height=width===320?568:touch?844:950;
  const context=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch,colorScheme:width===320||width===980?"dark":"light",locale:"ko-KR"});
  await context.route("**/*",r=>new URL(r.request().url()).origin===host?r.continue():r.abort());
  await context.addInitScript(light=>{
    if(light)localStorage.setItem("mkt-library-theme","light");
  },width===390||width===1440);
  const page=await context.newPage();
  page.setDefaultTimeout(22000);
  page.on("pageerror",e=>errors.push([width,e.message.slice(0,180)]));
  const button=name=>page.getByRole("button",{name,exact:true});
  const lang=()=>page.locator('header a[hreflang]').first();
  const stable=async()=>{
    await button("TO-BE").waitFor();
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))});
  };
  const open=async path=>{await page.goto(host+path,{waitUntil:"networkidle"});await stable()};
  const test=(name,yes,value)=>check(width+" "+name,yes,value);
  const press=async (locator,forceKeys=false)=>{
    if(touch&&!forceKeys)await locator.tap();
    else {await locator.focus();await locator.press("Enter")}
  };
  const screenshot=async name=>page.screenshot({path:folder+"/"+width+"-"+name+".png",animations:"disabled"});
  const layout=async(name,shot=false)=>{
    await stable();
    const sizes=await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth,document.querySelector("header")?.getBoundingClientRect().height]);
    test(name+" fits",sizes[0]===width&&sizes[1]===width,sizes);
    const box=await lang().boundingBox();
    test(name+" language target",box&&box.width>=43&&box.height>=43&&box.x>=0&&box.x+box.width<=width+1,box);
    if(shot)await screenshot(name);
  };
  const swap=async (path,keys)=>{
    const link=lang();
    test("href "+path,await link.getAttribute("href")===path,await link.getAttribute("href"));
    if(keys){
      await page.locator("header:has(a[hreflang]) nav a").last().focus();
      await page.keyboard.press("Tab");
      test("tab language "+path,await link.evaluate(el=>el===document.activeElement));
    }
    await press(link,keys);
    await page.waitForURL(host+path,{waitUntil:"networkidle"});
    await stable();
    test("routed "+path,await page.locator("html").getAttribute("lang")=== (path.startsWith("/en")?"en":"ko"));
  };
  const start=async (en,kind)=>{
    const name=kind==="meta"?(en?"Meta video example":"메타 영상 예시"):(en?"Google Ads example · conversions":"구글 검색광고 예시 · 전환");
    const b=button(name);
    const row=await b.boundingBox();
    test(name+" available",row&&row.height>=39,row);
    if(width===390&&!en && !page.url().includes("blog"))test(name+" above fold",row&&row.y+row.height<=height,row);
    await press(b);
    const table=page.getByRole("table",{name:en?"Weekly results by scope":"범위별 주간 성과"});
    await table.waitFor();
    const content=await table.innerText();
    const meta=kind==="meta";
    const figures=meta?["224 → 182","112 → 70","-42"]:["157.5 → 122.5","87.5 → 52.5","-35"];
    test(name+" overall and ad",figures.every(x=>content.includes(x)),content);
    const report=await page.locator("main").innerText();
    test(name+" dates and denominator",report.includes("2026-11-02")&&report.includes("2026-11-15")&&report.includes("56")&&report.includes(meta?(en?"Purchase":"구매"):(en?"Conversion":"전환")),report.slice(0,240));
    await layout(kind+(en?"-en":"-ko"),width===390&&meta&&!en||width===320&&en&&!meta||width===1440&&!en&&!meta);
    const picker=page.getByRole("combobox",{name:en?"Focus":"분석 대상"});
    await picker.selectOption({index:1});
    const second=await table.innerText();
    test(name+" change focus",second.includes(figures[0])&&second.includes(meta?"112 → 112":"70 → 70"),second);
    await picker.selectOption({index:0});
    test(name+" restore", (await table.innerText()).includes(figures[1]));
    const events=await page.evaluate(()=>(window.dataLayer||[]).filter(e=>e[0]==="event"&&/^(guided_|week_check)/.test(e[1])).map(e=>[e[1],e[2]]));
    test(name+" counted once",["guided_result_viewed","guided_example_started"].every(key=>events.filter(([e])=>e===key).length===1),events);
    test(name+" no raw fields",!/91101|870001|도시락|unboxing|\.csv|Work bags|가방/.test(JSON.stringify(events)));
    return table;
  };
  try{
    await open("/");
    await layout("home",true);
    for (const name of ["메타 CSV 받는 법","구글 CSV 받는 법"]){
      const summary=page.locator("summary").getByText(name,{exact:true});
      const trigger=await summary.count()?summary:page.getByText(name,{exact:true});
      await press(trigger,true);
      test(name+" expands",await trigger.evaluate(el=>el.closest("details").open));
      await layout(name);
      await press(trigger,true);
    }
    await page.evaluate(()=>window.scrollTo(0,0));
    const figure=await page.locator("figure").first().innerText();
    test("teaser from reel",["224 → 182","-18.75%","11/02","11/08","11/09","11/15"].every(x=>figure.includes(x)),figure);
    const daily=button("지금");
    await press(daily);
    test("old comparison kept",(await page.locator("figure").first().innerText()).includes("140 → 112"));
    await press(button("TO-BE"));
    const alert=button("지출 이상 감지 예시");
    const alertBox=await alert.boundingBox();
    test("alert outside menus",alertBox&&(width===320||alertBox.y+alertBox.height<=height)&&await alert.evaluate(el=>!el.closest("details")),alertBox);
    const first=await button("메타 영상 예시").boundingBox();
    test("first practice fits",first.height>=44&&first.y>=0&&first.y+first.height<=height,first);
    await swap("/en",!touch);
    await layout("en-home",width===320);
    const firstEn=await button("Meta video example").boundingBox();
    test("first English practice fits",firstEn.height>=44&&firstEn.y>=0&&firstEn.y+firstEn.height<=height,firstEn);
    await swap("/",true);
    const table=await start(false,"meta");
    let warned="";
    page.once("dialog",async d=>{warned=d.message();await d.dismiss()});
    await press(lang(),!touch);
    test("cancel retains report",!!warned&&await table.isVisible()&&page.url()===host+"/",warned);
    page.once("dialog",async d=>{await d.accept()});
    await swap("/en",false);
    await start(true,"google");
    await open(slug);
    await layout("article",width===390);
    for(const en of [false,true]){
      if(en)await swap("/en"+slug,!touch);
      const marks=page.locator("li svg[data-task-status]");
      test("list "+en,await marks.count()===6 && await marks.first().getAttribute("aria-label")===(en?"Unchecked":"미완료"));
      if(width===390||width===1440){
        const audit=await new AxeBuilder({page}).withRules(["label"]).analyze();
        test("axe label "+en,!audit.violations.length,audit.violations.map(v=>[v.id,v.nodes.length]));
      }
    }
    await start(true,"meta");
    await open(slug);
    await start(false,"google");
    if(width===390||width===1440){
      await press(button("같은 기간 검색어 예시 연결"));
      await press(button("판매해요"));
      test("Google draft",await page.getByLabel("시험할 제목").inputValue()==="15인치 노트북 가방");
      await press(button("다음 주 예시 결과 보기"));
      await page.getByText("+33.33%",{exact:true}).first().waitFor();
      await layout("week");
    }
    await open("/");
    if(width===390)await start(false,"google");
    await open("/");
    await press(alert);
    await page.getByText("₩195,000",{exact:true}).first().waitFor();
    test("spend check runs",true);
    if(width===390||width===1440){
      const meta=width===390;
      await open(slug);
      await start(false,meta?"meta":"google");
      const attach=async (label,data)=>{
        const chooser=page.waitForEvent("filechooser");
        await press(button(label));
        await (await chooser).setFiles(data);
      };
      const replace="내 CSV로 같은 분석하기";
      await attach(replace,{name:"empty.csv",mimeType:"text/csv",buffer:Buffer.alloc(0)});
      await page.getByText(/빈 파일이에요/).first().waitFor();
      test("empty file preserves example",await page.getByRole("table",{name:"범위별 주간 성과"}).isVisible());
      await attach(replace,replacement(meta,false));
      await button("지금 기준 저장").waitFor();
      const funnel=async()=>page.evaluate(()=>window.dataLayer.filter(e=>e[0]==="event"&&/^(guided_|week_check)/.test(e[1])).map(e=>[e[1],e[2]]));
      const events=await funnel();
      test("demo replaced by valid upload",events.filter(([e])=>e==="guided_result_viewed").length===2&&events.some(([e,v])=>e==="guided_result_viewed"&&v.state==="after_demo"&&v.interaction_source==="upload"));
      await press(button("지금 기준 저장"));
      await page.getByLabel("이번에 해볼 일").fill("private-note");
      page.once("dialog",d=>d.dismiss());
      await press(lang());
      test("cancel retains note",await page.getByLabel("이번에 해볼 일").inputValue()==="private-note");
      await press(button("다음 주 비교 저장"));
      await page.getByText("이 브라우저에 기준 저장됨").first().waitFor();
      await open("/");
      await attach("지난 질문에 새 CSV 넣기",replacement(meta,true));
      await press(page.getByRole("button",{name:/같은 대상이에요/}));
      await page.getByRole("table",{name:"최근 두 기간 비교"}).waitFor();
      const end=await funnel();
      test("week compare event once",end.filter(([e])=>e==="week_check_compared").length===1);
      test("no private tracking",!/private-|765432|do-not-log/.test(JSON.stringify([...events,...end])));
      test("no CSV in storage",!await page.evaluate(()=>/do-not-log|기여 설정,|광고 제목 1,/.test(JSON.stringify(localStorage))));
    }
  }catch(e){
    test("exception",false,e.message.slice(0,550));
    await screenshot("failure");
    writeFileSync(folder+"/"+width+"-failure.txt",await page.locator("body").innerText());
  }finally{
    await context.close();
    console.log(width,results.filter(x=>x.pass).length,"passed",results.filter(x=>!x.pass).length,"failed");
    writeFileSync(folder+"/journey-"+(widths.join("-")||"all")+".json",JSON.stringify({results,errors},null,2));
  }
}
await browser.close();
if(errors.length)console.log("browser errors",errors.slice(0,3));
if(errors.length||results.some(x=>!x.pass))process.exitCode=1;
