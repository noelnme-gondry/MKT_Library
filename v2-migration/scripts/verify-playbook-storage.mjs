import {chromium} from "@playwright/test";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";

const origin="http://127.0.0.1:4284",dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch(),checks=[];
const file={name:"sample-holdout.csv",mimeType:"text/csv",buffer:Buffer.from([
  "date,holdout_group,numerator,denominator,spend,revenue_d7",...[9,10,11].flatMap(d=>{
    const day="2026-12-"+String(d).padStart(2,"0");
    return [day+",exposed,"+(d>9?200:100)+",1000,100000,200000",day+",holdout,100,1000,0,0"];
  })].join("\r\n"))};
for(const [lang,width] of [["ko",320],["en",1440],["en",320],["ko",1440]]){
  const en=lang==="en",base=origin+(en?"/en":""),url=base+"/tools/incrementality";
  const p=await browser.newPage({viewport:{width,height:width===320?568:900},isMobile:width===320,hasTouch:width===320,serviceWorkers:"block"});
  p.setDefaultTimeout(4400);
  await p.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  const check=(key,ok,actual)=>{
    checks.push({lang,width,key,pass:!!ok,actual});
    if(!ok)console.log("FAIL",lang,width,key,JSON.stringify(actual)?.slice(0,161));
  };
  p.on("pageerror",e=>check("browser error",false,e.message.slice(0,130)));
  const settle=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(1)))));
  const dialog=p.getByRole("dialog").last(),toggle=dialog.getByRole("switch").first();
  const start=async(restored=false)=>{
    if(!restored){
      await p.locator("#tab-incr input[type=file]").first().setInputFiles(file);
      await p.locator("[data-incr-feedback]:focus").first().waitFor();
    }
    const dates=p.locator("select.map-select:visible");
    await dates.first().selectOption("2026-12-10");await dates.last().selectOption("2026-12-11");
    await p.locator(".declared-conditions__open").first().press("Enter");
    for(const [i,v] of ["person","randomized","planned","none","unique"].entries())await dialog.locator("select").nth(i).selectOption(v);
    await p.keyboard.press("Escape");await dialog.waitFor({state:"hidden"});
    await p.locator(".decision-review-launch").first().press("Enter");await dialog.waitFor();
  };
  const goal=dialog.getByLabel(/목표 \(성공의 정의\)|Goal \(what counts as success\)/);
  const fields=[/무엇을 바꿀까요|What will change/,/왜 효과가 날까요|Why should it work/,/검토일에 답할 질문|Question to answer on review day/].map(r=>dialog.getByLabel(r));
  const read=async()=>{
    const values=[];for(const f of fields)values.push(await f.inputValue());
    return values;
  };
  const baseline=dialog.getByLabel(/현재 기준값 \(선택\)|Current baseline \(optional\)/);
  const note=dialog.locator(".decision-review__privacy");
  const privacy=async(stage,on)=>{
    const text=await note.innerText();
    check(stage,await toggle.isChecked()===on&&/현재 세션|이번 세션|this session|session only/i.test(text)&&
      /다시 (올|열|선택)|upload.*again|re-upload|reopen/i.test(text)&&!/저장 중입니다|are stored on this device/.test(text),text);
  };
  const verifyReload=async stage=>{
    await p.keyboard.press("Escape");await dialog.waitFor({state:"hidden"});
    await p.reload({waitUntil:"networkidle"});
    check(stage+" no file after reload",!(await p.locator("#tab-incr").innerText()).includes(file.name)&&!await p.locator(".result-action-card").count());
    await p.goto(base+"/storage",{waitUntil:"networkidle"});
    const saved=p.locator(".workspace-storage-page__list");
    check(stage+" storage list empty",await saved.locator("article").count()===0&&await saved.locator(".workspace-storage-page__empty").count()===1,await saved.innerText());
    check(stage+" preference",await p.locator(".workspace-storage-page__toggle input").isChecked()===(stage==="default"));
  };
  try{
    await p.goto(url,{waitUntil:"networkidle"});await start();
    await privacy("default session",true);
    await note.scrollIntoViewIfNeeded();await settle();
    await p.screenshot({path:dir+"/"+lang+"-"+width+"-storage.png"});
    const original=await read(),originalKey=await goal.inputValue();
    const next=["rerun:incremental_conversions","rerun:incremental_lift",""];
    for(const key of next){
      await goal.selectOption(key);const generated=await read();
      check("changed "+key,!generated.some(x=>x.includes("iROAS"))&&await baseline.inputValue()==="",generated);
    }
    check("manual has no old metric",await dialog.getByLabel(/검증 지표|Metric to review/).inputValue()==="");
    await goal.selectOption(originalKey);
    check("restore original automatic copy",JSON.stringify(original)===JSON.stringify(await read())&&await baseline.inputValue()==="1.00×");
    const mine=["my own action","my own hypothesis","my own question"];
    await fields[0].fill(mine[0]);await goal.selectOption(next[0]);const partial=await read();
    check("mixed edits",partial[0]===mine[0]&&!partial.slice(1).some(x=>x.includes("iROAS")),partial);
    await fields[1].fill(mine[1]);await fields[2].fill(mine[2]);
    for (const key of [next[1],"",originalKey,next[0]]) {
      await goal.selectOption(key);
      check("preserve typed "+key,JSON.stringify(mine)===JSON.stringify(await read()));
    }
    await verifyReload("default");
    await p.goto(url,{waitUntil:"networkidle"});await start();
    await toggle.press("Space");await privacy("off session",false);
    await toggle.press("Space");await privacy("reenabling does not store",true);
    await toggle.press("Space");await verifyReload("off");
    // Isolated browser profile only. Seed a pre-existing local copy to check
    // restoration without buying a plan, saving a project or changing access.
    await p.locator(".workspace-storage-page__toggle input").press("Space");
    await p.evaluate(({name,csv})=>new Promise((resolve,reject)=>{
      const open=indexedDB.open("mkt_workspace");
      open.onerror=()=>reject(open.error);
      open.onsuccess=()=>{
        const db=open.result;
        if (!db.objectStoreNames.contains("datasets")) { db.close();reject(new Error("No storage schema"));return; }
        const tx=db.transaction("datasets","readwrite");
        const headers=csv.split("\r\n")[0].split(",");
        const sourceBlob=new Blob([csv],{type:"text/csv"});
        tx.objectStore("datasets").add({group:"incrementality",dataGroup:"incrementality",projectId:"default",
          fileName:name,sourceBlob,sourceKind:"csv",headers,rowCount:6,byteSize:sourceBlob.size,
          mapping:Object.fromEntries(headers.map(key=>[key,key])),mappingBindingsV2:[],schemaVersion:1,savedAt:Date.now(),lastUsedAt:Date.now()});
        tx.oncomplete=()=>{db.close();resolve();};
        tx.onabort=()=>{db.close();reject(tx.error);};
      };
    }),{name:file.name,csv:file.buffer.toString()});
    await p.reload({waitUntil:"networkidle"});
    const record=p.locator(".workspace-storage-page__list article").filter({hasText:file.name});
    check("restored list",await record.count()===1);
    await p.goto(url,{waitUntil:"networkidle"});
    await start(true);
    const retained=await note.innerText();
    check("stored source",/이 기기에 저장됐어요|saved on this device/.test(retained),retained);
    await toggle.press("Space");await privacy("stored then disabled",false);
    await verifyReload("off");
  }catch(e){check("exception",false,e.message.slice(0,410));}
  await p.close();writeFileSync(dir+"/storage.json",JSON.stringify(checks,null,2));
}
await browser.close();
console.log(checks.filter(row=>row.pass).length+"/"+checks.length);
if(checks.some(row=>!row.pass))process.exitCode=1;
