// Only synthetic, local imports. Exercise lag-adjusted driver analysis and the return path.
import {chromium} from "@playwright/test";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {monitorFile} from "./playbook-monitor-fixture.mjs";
const host="http://127.0.0.1:4284",dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch(),results=[];
const before=!!process.env.BASELINE;
for(const [en,width] of [[false,320],[true,1440],[false,1440],[true,320]]){
 const locale=en?"en":"ko",url=host+(en?"/en":"/"),p=await browser.newPage({viewport:{width,height:844},isMobile:width===320,hasTouch:width===320,serviceWorkers:"block"});
 await p.route("**/*",r=>new URL(r.request().url()).origin===host?r.continue():r.abort());
 p.setDefaultTimeout(5000);
 const check=(name,ok,actual)=>{results.push({locale,width,name,pass:!!ok,actual});if(!ok)console.log("FAIL",locale,width,name,String(actual).slice(0,95));};
 p.on("pageerror",error=>check("page error",false,error.message));
 const tick=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(1)))));
 const btn=(ko,eng)=>p.getByRole("button",{name:en?eng:ko,exact:true}).first();
 const field=(ko,eng)=>p.getByLabel(en?eng:ko).first();
 const cost=field("목표 단가","Target cost"),lag=field("집계 지연","Reporting lag"),pct=field("기준보다","Alert above");
 const cap=field("이 파일에 포함된 대상의 지출 한도","Spending cap for this report");
 const save=btn("이번 기준과 결정 저장","Save review"),drill=btn("이 대상의 2주 지표 분해","Break down two weeks"),action=field("이번 결정","Decision");
 const text=()=>p.locator("main").innerText();
 const snapshot=()=>p.evaluate(()=>localStorage.getItem("gop:spend-monitor:1"));
 const valid=input=>input.evaluate(x=>x.validity.valid&&x.getAttribute("aria-invalid")!=="true");
 const fits=()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
 async function read(first,last,currency="KRW",rename=false){
   const file=monitorFile("full",first,last);
   const lines=file.buffer.toString().split("\r\n").map((line,j)=>{
     if(!j)return line.replace("KRW",currency);
     const a=line.split(","),day=first+j-1;
     if(day>=56)a[6]=day<=62?"20":"1";
     if(rename&&day>=56)a[4]="Renamed";
     return a.join(",");
   });
   const count=await p.evaluate(()=>window.dataLayer.filter(e=>e[1]==="monitor_file_read").length);
   await field("모니터 CSV","Watch CSV").setInputFiles({...file,buffer:Buffer.from(lines.join("\r\n"))});
   await p.waitForFunction(n=>window.dataLayer.filter(e=>e[1]==="monitor_file_read").length>n,count);
   await tick();
 }
 async function enter(){
   await p.goto(url,{waitUntil:"networkidle"});
   await btn("지출 이상 감지 예시","Spend alert example").press("Enter");
 }
 try{
   await enter();await read(0,55);
   await action.selectOption("creative");await save.press("Enter");await tick();
   const frozen=await snapshot();
   await read(0,62);await pct.selectOption("50");
   await cost.fill("3000");check("integer",await valid(cost));
   await cost.press("ArrowUp");check("KRW step",(await cost.inputValue())==="3001",await cost.inputValue());
   await cost.fill("3000.25");check("fractional KRW on hold",!await valid(cost)&&!await save.count()&&!await drill.count());
   await cost.fill("0");check("zero blocked",!await valid(cost)&&!await save.count());
   await cost.fill("");check("empty reference",await valid(cost)&&await drill.count());
   await cost.fill("3000");await cap.fill("840000.25");check("fractional cap",!await valid(cap)&&!await save.count());
   await cap.fill("840000");await cap.press("ArrowUp");check("cap step",await cap.inputValue()==="840001",await cap.inputValue());
   for(const offset of (before?[3]:[3,2,1,0])){
     await lag.selectOption(String(offset));await read(0,62+offset,"KRW",offset===2);
     await action.selectOption("landing");
     const prior=await text();
     check("saved week "+offset,prior.includes("₩10,000 → ₩6,000")&&prior.includes("2026-11-08")&&prior.includes("140"),prior.slice(0,280));
     await drill.press("Enter");await btn("뒤로","Back").waitFor();await tick();
     const review=await text();
     check("effective cutoff "+offset,["2026-10-26","2026-11-08","₩6,364","₩6,000","76541","364"].every(x=>review.includes(x))&&!review.includes("10,120")&&await fits(),review.slice(0,660));
     if(offset===2)check("renamed",review.includes("Renamed"),review.slice(0,280));
     await btn("뒤로","Back").press("Enter");await tick();
     await btn("광고비 점검","Spend check").press("Enter");await lag.waitFor();await tick();
     const form=await p.locator("main select,main input[type=number]").evaluateAll(els=>els.map(x=>x.value));
     check("restore "+offset,await pct.inputValue()==="50"&&await lag.inputValue()===String(offset)&&await cost.inputValue()==="3000"&&await cap.inputValue()==="840001"&&await action.inputValue()==="landing",form);
     check("frozen untouched "+offset,(await snapshot())===frozen&&(await text()).includes("₩10,000 → ₩6,000"));
   }
   if(!before){
     await lag.selectOption("3");await read(52,65);
     const partial=await text();
     check("partial still follows",partial.includes("₩10,000 → ₩6,000")&&partial.includes("140"));
     check("no short drill",!await drill.count()||!await drill.isEnabled());
     check("extended range",["2026-10-26","2026-10-28","2026-11-11"].every(x=>partial.includes(x))&&await fits(),partial.slice(-1120));
     await read(49,65);check("retry",await drill.isEnabled()&&await action.inputValue()==="watch");
     await read(0,65,"USD");check("currency reset",await cost.inputValue()===""&&await lag.inputValue()==="0"&&await action.inputValue()==="watch");
     await btn("저장 기준 삭제","Delete baseline").evaluate(el=>el.focus());
     p.once("dialog",d=>d.accept());await btn("저장 기준 삭제","Delete baseline").press("Enter");await tick();
     for(const [name,input,value] of [["target",cost,"3000.25"],["cap",cap,"840000.25"]]){
       await input.fill(value);check("decimal USD "+name,await valid(input)&&await save.count());
       await input.press("ArrowUp");check("USD step "+name,await input.inputValue()===value.replace(".25",".26"),await input.inputValue());
       await input.fill(value+"5");check("precision "+name,!await valid(input)&&!await save.count());
       await input.fill(value);
     }
     await save.press("Enter");await tick();const rules=JSON.parse(await snapshot())?.rules;
     check("USD stored",rules?.target==="3000.25"&&rules?.cap==="840000.25"&&await fits(),rules);
   }
 }catch(e){check("flow",false,e.message);console.log((await text()).slice(-345));}
 await p.close();
 if(before&&en)break;
}
await browser.close();
writeFileSync(dir+(before?"/monitor-drill-before.json":"/monitor-drill.json"),JSON.stringify(results,null,2));
console.log(results.length,"checks",results.filter(r=>!r.pass).length,"failures");
if(results.some(r=>!r.pass))process.exitCode=1;
