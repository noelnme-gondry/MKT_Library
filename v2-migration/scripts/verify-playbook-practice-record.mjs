import {chromium} from "@playwright/test";
import Papa from "papaparse";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";

const before=!!process.env.BASELINE, host="http://127.0.0.1:4284";
const dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch(),checks=[];
for(const [lang,width] of [["ko",320],["en",1440],["en",320],["ko",1440]]){
  const en=lang==="en",mobile=width===320;
  if(before&&en===mobile)continue;
  const t=(a,b)=>en?b:a;
  const p=await browser.newPage({viewport:{width,height:mobile?568:900},isMobile:mobile,hasTouch:mobile,serviceWorkers:"block"});
  p.setDefaultTimeout(12000);
  await p.route("**/*",r=>new URL(r.request().url()).origin===host&&r.request().method()==="GET"?r.continue():r.abort());
  let scenario="";
  const check=(step,pass,actual)=>{
    checks.push({lang,width,scenario,step,pass:!!pass,actual});
    if(!pass)console.log("FAIL",lang,width,scenario,step,JSON.stringify(actual)?.slice(0,160));
  };
  p.on("pageerror",e=>check("runtime",false,e.message));
  const btn=(ko,eng)=>p.getByRole("button",{name:t(ko,eng),exact:true}).first();
  const report=p.getByRole("region",{name:t("메타 리포트 확인","Meta report check")});
  const desk=p.getByRole("region",{name:t("광고비 점검","Spend check")});
  const records=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("gop:learning:decisions:1")||"[]"));
  try{
    for(const mode of before?["reopen8"]:["builtin8","builtin9","reopen8","reopen9","personal"]){
      scenario=mode;
      const later=mode.endsWith("9"),demo=mode!=="personal";
      await p.goto(host+(en?"/en":"")+"/blog/ad-performance-diagnosis",{waitUntil:"networkidle"});
      const old=await records();
      await p.locator('aside button[data-placement="guided-spend"]').first().press("Enter");
      if(later){
        await btn("7일 뒤 결과 보기","See the next week").press("Enter");
        await p.locator("#watch-follow").waitFor();
      }
      if(!mode.startsWith("builtin")){
        const wait=p.waitForEvent("download");
        await desk.locator('a[download$=".csv"]').press("Enter");
        const rows=Papa.parse(readFileSync(await (await wait).path(),"utf8"),{skipEmptyLines:true}).data;
        for(const [i,row] of rows.entries()){
          if(i&&!demo)row[2]="880052";
          [row[2],row[3]]=[row[3],row[2]];
        }
        const upload=p.getByLabel(t("모니터 CSV","Watch CSV"));
        await upload.setInputFiles({name:"synthetic.csv",mimeType:"text/csv",buffer:Buffer.from(Papa.unparse(rows))});
        await desk.locator('a[download$=".csv"]').waitFor({state:"detached"});
      }
      check("source on monitor",(await desk.innerText()).includes(demo?t("실습 데이터","Sample data"):t("내 CSV ·","My CSV ·")));
      await desk.getByRole("button",{name:/91073/}).first().press("Enter");
      await btn("이 대상의 2주 지표 분해","Break down two weeks").press("Enter");
      for(const step of ["drill","plan"]){
        if(step==="plan")await btn("다음 행동","Next check").press("Enter");
        const text=await report.innerText();
        const heading=text.slice(0,155);
        check(step+" source",heading.includes(demo?t("실습 데이터","Sample data"):"synthetic.csv"),heading);
        const period=later?"2026-10-26 – 2026-11-08":"2026-10-19 – 2026-11-01";
        check(step+" period and rows",text.includes(period)&&text.includes((later?252:224)+t("행"," rows")));
        check(step+" scope",await report.locator("select").evaluateAll(nodes=>nodes.some(n=>n.selectedOptions[0]?.textContent.includes("91073"))));
        check(step+" width",await p.evaluate(w=>document.documentElement.scrollWidth<=w,width));
      }
      const practice=btn("실습 결정 기록하기","Save practice decision");
      const personal=p.getByRole("button",{name:/^(다음 주 비교 저장|이 기준으로 결정 기록하기|Save for next week|Save this baseline)$/}).first();
      check("before save",await practice.isVisible()===demo&&await personal.isVisible()!==demo);
      if(before)continue;
      await (demo?practice:personal).press("Enter");
      await p.waitForFunction(n=>JSON.parse(localStorage.getItem("gop:learning:decisions:1")||"[]").length===n,old.length+1);
      const [saved,...prior]=await records();
      check("saved type and scope",saved.demo===demo&&saved.scope.includes("91073")&&saved.period.end===(later?"2026-11-08":"2026-11-01"));
      check("separate records",JSON.stringify(prior)===JSON.stringify(old)&&await p.evaluate(()=>!localStorage.getItem("gop:spend-monitor:1")));
      if(demo)check("practice journal",(await p.locator("main").innerText()).includes(t("가상 실습","Practice")));
    }
  }catch(e){check("journey",false,e.message.slice(0,300));}
  finally{await p.context().close();}
}
await browser.close();
writeFileSync(dir+"/practice-record"+(before?"-before":"")+".json",JSON.stringify(checks,null,2),{flag:"wx"});
console.log(checks.length,"checks",checks.filter(c=>!c.pass).length,"failures");
if(checks.some(c=>!c.pass))process.exitCode=1;
