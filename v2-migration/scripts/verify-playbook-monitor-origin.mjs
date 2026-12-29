import {chromium} from "@playwright/test";
import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import Papa from "papaparse";

const before=!!process.env.BASELINE, host="http://127.0.0.1:4284";
const dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const checks=[],browser=await chromium.launch();
for(const [lang,width] of [["ko",320],["en",1440],["en",320],["ko",1440]]){
  const en=lang==="en",mobile=width===320;
  if(before && en===mobile)continue;
  const t=(ko,eng)=>en?eng:ko;
  const p=await browser.newPage({viewport:{width,height:mobile?568:900},isMobile:mobile,hasTouch:mobile,serviceWorkers:"block"});
  await p.route("**/*",r=>new URL(r.request().url()).origin===host&&r.request().method()==="GET"?r.continue():r.abort());
  p.setDefaultTimeout(13000);
  const check=(step,pass,actual)=>{
    checks.push({lang,width,step,pass:!!pass,actual});
    if(!pass)console.log("FAIL",lang,width,step,JSON.stringify(actual)?.slice(0,135));
  };
  p.on("pageerror",e=>check("runtime",false,e.message));
  const btn=(ko,eng)=>p.getByRole("button",{name:t(ko,eng),exact:true}).first();
  const region=p.getByRole("region",{name:t("광고비 점검","Spend check")});
  const save=btn("이번 기준과 결정 저장","Save review"),link=btn("CSV 연결","Link CSV");
  const file=p.getByLabel(t("모니터 CSV","Watch CSV"));
  const storage=()=>p.evaluate(()=>localStorage.getItem("gop:spend-monitor:1"));
  const events=()=>p.evaluate(()=>window.monitorEvents.map(([name,params])=>name+"-"+params.interaction_source));
  const reset=()=>p.evaluate(()=>{window.monitorEvents=[];});
  const settle=async()=>{
    await p.waitForFunction(()=>window.monitorEvents.some(([event])=>/^monitor_file_(read|failed)$/.test(event)));
    await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))));
  };
  async function download(){
    const done=p.waitForEvent("download");
    await region.locator('a[download$=".csv"]').press("Enter");
    const path=await (await done).path();
    return Papa.parse(readFileSync(path,"utf8"),{skipEmptyLines:true}).data;
  }
  function edit(rows,mode){
    return Papa.unparse(rows.map((row,i)=>{
      const cells=[...row];
      if(i && ["normal","name","mixed"].includes(mode) && (mode!=="mixed"||i===1))cells[2]="880052";
      if(i && mode==="name")cells[3]="DEMO-6723";
      if(mode==="missing")cells.splice(2,1);
      if(mode==="blank" && i===3)cells[2]="";
      if(mode==="duplicate")cells.push(i?"880052":row[2]);
      if(mode==="alias")cells.push(i?"880052":t("광고 계정 ID","Ad account ID"));
      if(mode==="prefix")cells.unshift(i?"x":"extra");
      if(mode==="ad")[cells[4],cells[5]]=[cells[5],cells[4]];
      if(mode==="first")cells.unshift(cells.splice(2,1)[0]);
      if(["fourth","normal","name"].includes(mode))[cells[2],cells[3]]=[cells[3],cells[2]];
      return cells;
    }));
  }
  async function apply(rows,mode){
    await reset();
    await file.setInputFiles({name:"DEMO-6723-private.csv",mimeType:"text/csv",buffer:Buffer.from("\ufeff"+edit(rows,mode))});
    await settle();
  }
  async function verify(rows,mode,kind){
    await apply(rows,mode);
    const tag=rows.length+" "+mode, actual=await events();
    const user=kind==="upload",text=await region.innerText();
    check(tag+" source",text.includes(user?t("내 CSV ·","My CSV ·"):t("실습 데이터 ·","Sample data ·"))&&text.includes(rows.length===225?"2026-11-01":"2026-11-08"));
    check(tag+" save/link",await save.isVisible()===user && await link.isVisible()===user);
    check(tag+" events",actual.includes("monitor_file_read-"+kind)&&actual.includes("monitor_reviewed-"+kind)&&actual.length===2,actual);
  }
  try{
    await p.goto(host+(en?"/en":"")+"/blog/ad-performance-diagnosis",{waitUntil:"networkidle"});
    await p.evaluate(()=>{
      window.monitorEvents=[];window.privateLeak=false;
      window.gtag=(type,name,params)=>{
        if(type!=="event"||!name.startsWith("monitor_"))return;
        if(/DEMO-6723|private.csv|880052|91073|첫 구매 쿠폰|Welcome coupon/.test(JSON.stringify(params)))window.privateLeak=true;
        window.monitorEvents.push([name,params]);
      };
      // Browser-only file picker fixture. No OS file access or persistent permission.
      window.showOpenFilePicker=async()=>[{getFile:async()=>new File([window.pickerText],"local.csv",{type:"text/csv"})}];
    });
    await p.locator('aside button[data-placement="guided-spend"]').first().press("Enter");
    const early=await download();
    check("builtin demo",(await events()).includes("monitor_reviewed-demo"),await events());
    await btn("7일 뒤 결과 보기","See the next week").press("Enter");
    await p.locator("#watch-follow").waitFor();
    const late=await download();
    check("download",early.length===225&&late.length===253);
    for(const rows of [early,late])for(const mode of ["original","ad","first","prefix","fourth"])
      await verify(rows,mode,"demo");
    if(await save.isVisible())await save.press("Enter");
    check("practice never persisted",!await storage()&&!(await events()).includes("monitor_baseline-upload"));
    for(const mode of ["name","normal"])await verify(early,mode,"upload");
    if(before) continue;
    await save.press("Enter");
    const original=await storage();
    check("personal save",JSON.parse(original)?.scope.account==="880052"&&(await events()).includes("monitor_baseline-upload"));
    for(const mode of ["mixed","blank","duplicate","alias"]){
      await apply(early,mode);
      check(mode+" rejected",await region.getByRole("alert").first().isVisible()&&await save.isVisible()&&
        (await events()).length===1&&(await events())[0].startsWith("monitor_file_failed-")&&await storage()===original,await events());
    }
    const pick=async mode=>{
      await reset();
      await p.evaluate(csv=>{window.pickerText=csv;},edit(early,mode));
      await link.press("Enter");await settle();
    };
    for(const mode of ["fourth","missing","alias","mixed"]){
      await pick(mode);
      check(mode+" link held",await link.isVisible()&&await region.getByRole("alert").first().isVisible()&&
        (await events())[0]?.startsWith("monitor_file_failed-")&&await storage()===original,await events());
    }
    await pick("normal");
    check("personal link",await btn("연결 끊기","Disconnect").isVisible()&&(await events()).includes("monitor_reviewed-upload"),await events());
    await p.evaluate(csv=>{window.pickerText=csv;},edit(early,"first"));
    await reset();await btn("지금 확인","Refresh").press("Enter");await settle();
    check("stop on sample",await link.isVisible()&&(await events())[0]==="monitor_file_failed-demo"&&await storage()===original,await events());
    await apply(early,"missing");
    check("preview only",!await save.isVisible()&&!await link.isVisible()&&(await region.innerText()).includes(t("계정 ID 미확인","Account ID unverified"))&&
      !(await events()).some(s=>s.endsWith("-upload"))&&await storage()===original,await events());
    await verify(late,"fourth","demo");
    check("no crossover",!(await p.locator("#watch-follow").count())&&await storage()===original);
    await verify(late,"normal","upload");
    check("recovered",!!await p.locator("#watch-follow").count()&&await storage()===original);
    check("event privacy",await p.evaluate(()=>!window.privateLeak));
    await p.reload({waitUntil:"networkidle"});
    check("storage retained",await storage()===original);
  }catch(err){check("journey",false,err.message.slice(0,250));}
  finally{await p.context().close();}
}
await browser.close();
writeFileSync(dir+"/monitor-origin"+(before?"-before":"")+".json",JSON.stringify(checks,null,2),{flag:"wx"});
console.log(checks.length,"checks",checks.filter(c=>!c.pass).length,"failures");
if(checks.some(c=>!c.pass))process.exitCode=1;
