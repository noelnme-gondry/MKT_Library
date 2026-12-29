import { chromium } from "@playwright/test";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
const host="http://127.0.0.1:4284";
const build=readFileSync(".next/BUILD_ID","utf8").trim(), folder="build/v2-qa/"+build;
mkdirSync(folder,{recursive:true});
const checks=[];
const day=i=>new Date(Date.UTC(2026,8,7+i)).toISOString().slice(0,10);
function input(mode){
  const lines=["보고 시작,보고 종료,계정 ID,캠페인 이름,광고 이름,광고 ID,결과,결과 지표,지출 금액 (KRW),노출,링크 클릭,기여 설정"];
  for(let i=0;i<56;i++){
    if(mode==="missing"&&i===54||mode==="many"&&[42,43,46,50,52,54].includes(i)||mode==="thin"&&i<49)continue;
    if(mode==="range"&&i>0||mode==="week"&&i!==49||mode==="weeks"&&![42,49].includes(i))continue;
    const end=mode==="range"?day(55):mode.startsWith("week")?day(i+6):day(i);
    const count=mode==="zero"?0:mode==="unsteady"&&i===54?0:["low","mixed","alertMixed"].includes(mode)?2:mode==="normal"?24:12;
    const row=(id,n,c)=>lines.push([day(i),end,830818,"매장","Ad "+id,id,n,"actions:offsite_conversion.fb_pixel_purchase",c,12000,240,"7d_click"].join(","));
    row(87661,i<53?24:count,mode==="hold"&&i<53?60000:120000);
    if(["mixed","alertMixed"].includes(mode))row(87662,i>=53&&mode==="alertMixed"?12:24,120000);
  }
  return {name:mode+".csv",mimeType:"text/csv",buffer:Buffer.from("\ufeff"+lines.join("\r\n"))};
}
const cases={
  normal:[["3일 연속","없어요"],["No three-day"]],
  signal:[["Ad 87661","20%"],["Ad 87661","20%"]],
  zero:[["0건","집계"],["no results","tracking"]],
  low:[["판단 보류","6건","30건","60,000","5,000"],["on hold","6 results","30","60,000","5,000"]],
  hold:[["판단 보류","지출","목표 단가"],["on hold","spend","target"]],
  unsteady:[["판단 보류","10/31","0건"],["on hold","10/31","zero"]],
  mixed:[["일부","보류","1개","경보"],["on hold","1","alert"]],
  alertMixed:[["Ad 87662","보류","20%"],["Ad 87662","hold","20%"]],
  missing:[["2026-10-19","2026-11-01","2026-10-31","일별"],["2026-10-19","2026-11-01","2026-10-31","daily"]],
  many:[["6일","2026-10-19","2026-10-31"],["6 days","2026-10-19","2026-10-31"]],
  thin:[["7일","2026-10-19","2026-10-25"],["7 days","2026-10-19","2026-10-25"]],
  week:[["주","2026-10-19","2026-10-25"],["week","2026-10-19","2026-10-25"]],
  weeks:[["주별","일별"],["weekly","daily"]],
  range:[["기간 합계","일별"],["range totals","Breakdown → Day","export a CSV"]],
  recovered:[["Ad 87661","20%"],["Ad 87661","20%"]]
};
const b=await chromium.launch();
for(const en of [false,true]){
  const lang=en?"en":"ko", width=en?320:390;
  const page=await b.newPage({viewport:{width,height:en?568:844},hasTouch:true,isMobile:true,serviceWorkers:"block"});
  page.setDefaultTimeout(18000);
  await page.route("**/*",r=>new URL(r.request().url()).origin===host?r.continue():r.abort());
  page.on("pageerror",e=>checks.push({lang,pass:false,err:e.message.slice(0,170)}));
  try {
    await page.goto(host+(en?"/en":"/"),{waitUntil:"networkidle"});
    await page.getByRole("button",{name:en?"Spend alert example":"지출 이상 감지 예시"}).tap();
    const file=page.getByLabel(en?"Watch CSV":"모니터 CSV");
    for(const [mode,expectations] of Object.entries(cases)){
      if(mode==="missing"){
        // Check first-entry guidance without replacing an already valid private report.
        await page.reload({waitUntil:"networkidle"});
        await page.getByRole("button",{name:en?"Spend alert example":"지출 이상 감지 예시"}).tap();
      }
      const count=await page.evaluate(()=>window.dataLayer.filter(e=>e[1]==="monitor_file_read").length);
      await file.setInputFiles(input(mode));
      await page.waitForFunction(n=>window.dataLayer.filter(e=>e[1]==="monitor_file_read").length>n,count);
      await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))});
      const result=await page.locator("main h1").first().evaluate(el=>({headline:el.innerText,body:el.closest("section").innerText,width:document.documentElement.scrollWidth,alerts:document.querySelectorAll("main [role=alert]").length}));
      const pass=expectations[+en].every(key=>result.body.toLowerCase().includes(key.toLowerCase()))
        && result.width===width && !result.body.includes("1 periods")
        && (!["low","hold","unsteady","mixed"].includes(mode)||/보류|hold/i.test(result.headline))
        && (mode!=="recovered"||result.alerts===0);
      checks.push({lang,mode,pass,...result});
      if(!pass)console.log("FAIL",lang,mode,result.headline.slice(0,63));
      if(["low","missing","mixed"].includes(mode)){
        await page.evaluate(()=>window.scrollTo(0,0));
        await page.screenshot({path:folder+"/"+lang+"-"+mode+".png",animations:"disabled"});
      }
    }
  }catch(e){checks.push({lang,pass:false,error:e.message.slice(0,250)});console.log(lang,e.message.slice(0,180))}
  finally {await page.close()}
}
await b.close();
writeFileSync(folder+"/monitor.json",JSON.stringify(checks,null,2));
console.log("checks",checks.length,"failures",checks.filter(x=>!x.pass).length);
if(checks.some(c=>!c.pass))process.exitCode=1;
