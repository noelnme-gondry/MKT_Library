// The sample download has its own fixed data. Never request the gated workbook.
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { read } from "xlsx";
import { monitorFile } from "./playbook-monitor-fixture.mjs";
const home = "http://127.0.0.1:4284";
const folder = "build/v2-qa/" + readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(folder,{recursive:true});
const csv = monitorFile("initial",0,55);
csv.buffer = Buffer.from(csv.buffer.toString().split("\r\n").map((line,i)=>{
  if (!i) return line.replace("KRW","USD");
  const fields = line.split(",");
  fields[0] = fields[1] = new Date(Date.UTC(2025,10,i+2)).toISOString().slice(0,10);
  fields[6] = i > 53 ? 1200 : 2400;
  fields.splice(8,3,"3.60",1200000,24000);
  return fields.join(",");
}).join("\r\n"));
const browser = await chromium.launch();
const checks = [];
const longNotes = process.env.LONG_NOTES === "1";
const notes = process.env.NOTES === "1" || longNotes;
const boundary = process.env.BOUNDARY === "1";
const names = process.env.NAMES === "1" || boundary;
for (const width of [320,1440]) for (const en of [false,true]) for (const kind of names ? ["monitor"] : notes ? ["daily"] : ["monitor","daily","basic"]) {
  const mobile = width===320, t = (ko,eng)=>en?eng:ko;
  const page = await browser.newPage({viewport:{width,height:mobile?568:900},isMobile:mobile,hasTouch:mobile,serviceWorkers:"block"});
  await page.route("**/*",r=>new URL(r.request().url()).origin===home && r.request().method()==="GET"?r.continue():r.abort());
  page.setDefaultTimeout(5500);
  const check = (key,pass,actual)=>{
    checks.push({kind,width,en,key,pass:!!pass,actual});
    if(!pass)console.log("FAIL",width,en,kind,key,JSON.stringify(actual)?.slice(0,175));
  };
  page.on("pageerror",e=>check("runtime",false,e.message));
  const btn=(ko,eng)=>page.getByRole("button",{name:t(ko,eng),exact:true}).first();
  const enter=async button=>button.press("Enter");
  try {
    await page.goto(home+(en?"/en":"/"),{waitUntil:"networkidle"});
    if (kind==="monitor") {
      const demo=btn("지출 이상 감지 예시","Spend alert example");
      if(mobile)await demo.tap(); else await enter(demo);
      await page.getByLabel(t("모니터 CSV","Watch CSV")).setInputFiles(csv);
      await page.getByRole("heading",{name:"Original",exact:true}).waitFor();
      if (names) {
        await page.getByLabel(t("이번 결정","Decision")).first().selectOption("creative");
        await enter(btn("이번 기준과 결정 저장","Save review"));
        const report=btn("회의 보고서","Report"), watch=btn("광고비 점검","Spend check");
        const upload=async mode=>{
          const [header,...rows]=csv.buffer.toString().split("\r\n");
          for(let i=0;i<7;i++) {
            if(mode==="missing"&&i===2)continue;
            const fields=rows[0].split(",");
            fields[0]=fields[1]=new Date(Date.UTC(2025,11,29+i)).toISOString().slice(0,10);
            fields[3]="New campaign";
            fields[4]="Renamed";
            if(mode==="other")fields[5]="76542";
            rows.push(fields.join(","));
          }
          if(mode==="after") {
            const fields=rows.at(-1).split(",");
            fields[0]=fields[1]="2026-01-05";
            fields[4]="After window";
            rows.push(fields.join(","));
          }
          if(mode.startsWith("conflict")) {
            const fields=rows.pop().split(",");
            fields[6]=1200;
            fields.splice(8,3,"1.80",600000,12000);
            rows.push(fields.join(","));
            fields[4]="Conflicting";
            rows.push(fields.join(","));
          }
          if(mode.endsWith("reverse"))rows.reverse();
          const events=()=>page.evaluate(()=>window.dataLayer.filter(e=>/^monitor_file_(read|failed)$/.test(e[1])).length);
          const n=await events();
          await page.getByLabel(t("모니터 CSV","Watch CSV")).setInputFiles({...csv,buffer:Buffer.from([header,...rows].join("\r\n"))});
          await page.waitForFunction(k=>window.dataLayer.filter(e=>/^monitor_file_(read|failed)$/.test(e[1])).length>k,n);
          await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(1)))));
        };
        const follow=page.locator("#watch-follow").locator("xpath=ancestor::section[1]");
        if (boundary) {
          const drill=btn("이 대상의 2주 지표 분해","Break down two weeks");
          const note=page.getByRole("textbox",{name:t("다음 회의에서 확인할 일","Next meeting note")});
          const marker="QA47-private-note";
          await enter(drill);
          await enter(report);
          await note.fill(marker);
          await enter(watch);
          await enter(drill);
          await enter(report);
          check("same drill",await note.inputValue()===marker);
          await enter(watch);
          await upload("after");
          const current=await follow.innerText();
          check("frozen window",current.includes("2026-01-04")&&current.includes("Original → Renamed")&&!current.includes("After window"),current);
          check("current label",await page.getByRole("heading",{name:"After window",exact:true}).isVisible());
          await enter(drill);
          await enter(report);
          check("new file",!(await note.inputValue()).includes(marker));
          check("current analysis",(await note.locator("xpath=ancestor::div[1]").innerText()).includes("After window"));
          continue;
        }
        let prior;
        for (const mode of ["normal","reverse","conflict","conflict-reverse","other","missing","recovered"]) {
          await upload(mode);
          const current=await follow.innerText();
          if(mode==="other"||mode==="missing"){
            check(mode+" unmatched",current.includes(t("대조 불가","Unmatched"))||current.includes("76542")&&!current.includes("16,800"),current.slice(0,350));
            check(mode+" warning",!!await page.locator("main").getByRole("alert").count()===(mode==="missing"));
            continue;
          }
          const conflict=mode.startsWith("conflict");
          const warning=t("같은 날 이름 불일치","Conflicting names on one day");
          check(mode+" current",current.includes("16,800") && current.includes("76541") && current.includes(conflict?warning:"Original → Renamed"),current.slice(0,330));
          const info=page.locator("main details").filter({hasText:t("날짜별 근거","Evidence and exclusions")}).first();
          if(!await info.evaluate(d=>d.open))await enter(info.locator("summary"));
          const event=await info.innerText();
          check(mode+" event",event.includes("2025-12-28 · Original")&&!event.includes("2025-12-28 · Renamed"),event.slice(0,350));
          await enter(btn("이 대상의 2주 지표 분해","Break down two weeks"));
          await report.waitFor();
          const drivers=await page.locator("main").innerText();
          const expected=["shop → New campaign","Original → "+(conflict?warning:"Renamed"),"76541"];
          check(mode+" drivers",expected.every(s=>drivers.includes(s)),drivers.slice(0,410));
          await enter(report);
          const note=page.getByRole("textbox",{name:t("다음 회의에서 확인할 일","Next meeting note")});
          const text=await note.locator("xpath=ancestor::div[1]").innerText();
          check(mode+" report",expected.every(s=>text.includes(s)) && text.includes("16,800"),text.slice(0,420));
          check(mode+" fits",await page.evaluate(w=>document.documentElement.scrollWidth<=w,width));
          if(mode.endsWith("reverse"))check(mode+" order",prior===text);
          prior=text;
          await enter(watch);
        }
        continue;
      }
      await enter(btn("이 대상의 2주 지표 분해","Break down two weeks"));
    } else {
      await page.getByText(t("다른 분석 예시","More examples"),{exact:true}).first().press("Enter");
      await enter(kind==="daily"?btn("14일 예시로 해보기","Try a 14-day report"):btn("기본 리포트로 실습","Try a basic report"));
      const all = btn("전체 분석 도구","All analyses");
      if(await all.isVisible()) await enter(all);
    }
    const report = btn("회의 보고서","Report");
    await enter(report);
    const note = page.getByRole("textbox",{name:t("다음 회의에서 확인할 일","Next meeting note")});
    const brief = note.locator("xpath=ancestor::div[1]");
    if (notes) {
      const launch = async () => {
        const all=btn("전체 분석 도구","All analyses");
        if (await all.isVisible()) await enter(all);
        await enter(report);
        await note.waitFor();
      };
      const select = async id => {
        await enter(btn("전체 비교","Compare"));
        await enter(page.locator("main button[aria-pressed]").filter({hasText:id}).first());
        await launch();
        check("selected "+id,(await brief.innerText()).includes(id));
      };
      const marker = "QA46-private-";
      const fill = async value=>{await note.fill(value);await note.press("Tab");};
      const assertPrivate = async stage=>check(stage,await page.evaluate(key=>
        ![location.href,JSON.stringify(history.state),JSON.stringify(window.dataLayer),...Object.values(localStorage),...Object.values(sessionStorage)]
          .some(value=>value?.includes(key)),marker));
      const a=marker+"A", b=marker+"B";
      await fill(a);
      const downloading=page.waitForEvent("download");
      await enter(btn("무료 예시 엑셀 받기","Free sample workbook"));
      const book=read(readFileSync(await (await downloading).path()),{type:"buffer"});
      check("sample isolated",!JSON.stringify(book.Sheets).includes(marker)&&await note.inputValue()===a);
      await enter(btn("분석으로 돌아가기","Back to analysis"));
      await launch();
      check("basic return",await note.inputValue()===a);
      await select("8801");
      check("same group",await note.inputValue()===a);
      await fill(a);
      await select("8800");
      check("new group",!(await note.inputValue()).includes(marker));
      await fill(b);
      await select("8801");
      check("restored A",await note.inputValue()===a);
      await select("8800");
      check("restored B",await note.inputValue()===b);
      await fill(b);
      await enter(btn("다음 행동","Next check"));
      const next=page.getByRole("textbox",{name:t("검증할 가설과 행동","Your next check")});
      check("next check reads note",await next.inputValue()===b);
      await next.fill(b+"-edited");
      await enter(report);
      check("report reads next check",await note.inputValue()===b+"-edited");
      await select("8801");
      await fill("");
      await select("8801");
      check("empty stays empty",await note.inputValue()==="");
      await select("8800");
      check("changed B",await note.inputValue()===b+"-edited");
      await select("8801");
      check("empty restored",await note.inputValue()==="");
      await assertPrivate("private example");
      const upload = async account => {
        const lines = csv.buffer.toString().split("\r\n");
        const rows = lines.slice(-14).flatMap(line=>["8801","8800"].map(id=>{
          const cells=line.split(",");
          cells[2]=account;
          cells[5]=id;
          if(id==="8800")cells[6]=2400;
          return cells.join(",");
        }));
        const input=page.locator("main input[type=file]").first();
        await input.setInputFiles({name:"identical.csv",mimeType:"text/csv",buffer:Buffer.from([lines[0],...rows].join("\r\n"))});
        await note.waitFor({state:"hidden"});
        await launch();
      };
      await upload(71234);
      check("fresh upload",!(await note.inputValue()).includes(marker));
      await select("8801");
      if (longNotes) {
        const original = marker.padEnd(280,t("안","A"))+"1";
        const plan=page.getByRole("textbox",{name:t("이번에 해볼 일","What you will try")});
        const drafts=()=>page.evaluate(()=>Object.keys(localStorage)
          .filter(k=>k.startsWith("gop:plan-draft:1:")).map(k=>JSON.parse(localStorage.getItem(k)).fields.weekDraft.value));
        const saved=async value=>{
          const all=await drafts();
          return all.length===1 && all[0]===value && await plan.inputValue()===value &&
            await plan.evaluate(el=>el.validity.valid && !el.closest("section").querySelector('[role="alert"]'));
        };
        await fill(original);
        await enter(btn("다음 행동","Next check"));
        check("import full",await plan.inputValue()===original && !(await drafts()).length);
        await plan.evaluate(el=>{el.focus();el.setSelectionRange(el.value.length,el.value.length);});
        await page.keyboard.press("Backspace");
        check("edit 281 to 280",await saved(original.slice(0,-1)));
        await page.keyboard.type("1");
        check("retype last",await saved(original));
        const final="  "+marker+"🧪\n"+t("검토","test").repeat(1500)+"\n✅ "+t("끝","end")+"  ";
        for (const value of [original.slice(0,239),original.slice(0,240),original.slice(0,241),"a".repeat(239)+"📌","",final]) {
          await plan.selectText();
          if(value) await page.keyboard.insertText(value);
          else await page.keyboard.press("Backspace");
          check("input "+value.length,await saved(value),await plan.evaluate(el=>[el.value.length,el.maxLength,el.validity.valid]));
        }
        check("fits",await page.evaluate(w=>document.documentElement.scrollWidth<=w,width));
        await page.evaluate(()=>{
          const set=Storage.prototype.setItem;
          Storage.prototype.setItem=function(key,value){
            if(key.startsWith("gop:plan-draft:1:")){
              Storage.prototype.setItem=set;
              throw new DOMException("quota","QuotaExceededError");
            }
            return set.call(this,key,value);
          };
        });
        await plan.fill("retry");
        check("quota preserves last edit",(await drafts())[0]===final && await plan.inputValue()==="retry" &&
          (await page.getByRole("alert").allTextContents()).join("").includes(t("저장 공간","storage space")));
        await plan.fill(final);
        check("retry",await saved(final));
        await enter(btn("다음 주 비교 저장","Save for next week"));
        check("full weekly entry",await page.evaluate(expected=>{
          const entries=JSON.parse(localStorage.getItem("gop:learning:decisions:1")||"[]");
          return entries.length===1 && entries[0].note===expected;
        },final) && !(await drafts()).length);
        check("no telemetry",await page.evaluate(key=>![location.href,JSON.stringify(history.state),JSON.stringify(window.dataLayer)]
          .some(value=>value?.includes(key)),marker));
        await enter(report);
        check("unchanged original",await note.inputValue()===original);
        await select("8800");
        check("other id",!(await note.inputValue()).includes(marker));
        await upload(71234);
        check("new file",!(await note.inputValue()).includes(marker));
        await upload(71235);
        check("different account",!(await note.inputValue()).includes(marker));
        await select("8801");
        await enter(btn("다음 행동","Next check"));
        check("independent plan",!(await plan.inputValue()).includes(marker));
        await plan.fill(final);
        if (!(await drafts()).length) {
          check("reload restores long plan",false,"No draft saved");
          continue;
        }
        check("summary only",await page.evaluate(()=>!Object.values(localStorage).some(s=>s.includes("identical.csv")||s.includes("ad_id,ad_name"))));
        await page.reload({waitUntil:"networkidle"});
        await enter(btn("이어서 작성","Continue editing"));
        check("reload restores long plan",await plan.inputValue()===final);
        check("recovered editor fits",await page.evaluate(w=>document.documentElement.scrollWidth<=w,width));
        continue;
      }
      await fill(a);
      await select("8800");
      check("same name isolated",!(await note.inputValue()).includes(marker));
      await fill(b);
      await select("8801");
      check("same name restored",await note.inputValue()===a);
      await enter(btn("다음 행동","Next check"));
      const plan=page.getByRole("textbox",{name:t("이번에 해볼 일","What you will try")});
      check("private file next check",await plan.inputValue()===a);
      await enter(report);
      await assertPrivate("private file");
      await upload(71234);
      check("same name and account reimport",!(await note.inputValue()).includes(marker));
      await fill(a);
      await upload(71235);
      check("new account",!(await note.inputValue()).includes(marker));
      await assertPrivate("private after replacement");
      continue;
    }
    const text = (await brief.innerText()).replace(/\s+/g," ");
    const full = await page.locator("main").innerText();
    const isMonitor = kind==="monitor", single = kind==="basic";
    const current = isMonitor?"2025-12-22 – 2025-12-28":single?"2026-11-02 – 2026-11-15":"2026-11-09 – 2026-11-15";
    const previous = isMonitor?"2025-12-15 – 2025-12-21":"2026-11-02 – 2026-11-08";
    check("scope",text.includes(current) && (single ? !text.includes(previous) && !text.includes(t("직전 7일","Previous 7 days")) : text.includes(previous)), text);
    const table=brief.getByRole("table");
    const grid=(await table.allInnerTexts()).join(" ").replace(/\s+/g," ");
    const labels=single?[t("집계 기간","Reporting period"),t("나머지 대비","vs other groups")]:[t("최근 7일","Latest 7 days"),t("직전 7일","Previous 7 days")];
    check("table scope", [current,...labels,t("지출","Spend"),t("구매","Purchases"),t("단가","Unit cost")].every(x=>grid.includes(x))&&(single||grid.includes(previous)),grid);
    check("group count",en ? full.includes(isMonitor?"Workbook covering 1 group\n":"Workbook covering 2 groups\n"):full.includes(isMonitor?"1개를":"2개를"));
    if(isMonitor) check("latest values",["13,200","USD 25.2","USD 0.0015","USD 0.001909","+27.27%"].every(v=>grid.includes(v))&&!/30,000|USD 50\.4/.test(grid),grid);
    check("fits",await brief.evaluate((el,w)=>document.documentElement.scrollWidth<=w && [el,...el.querySelectorAll("table,th,td,button")].every(n=>n.getBoundingClientRect().right<=w+1 && n.scrollWidth<=n.clientWidth+1),width));
    if (en) check("purchase label intact",await table.getByRole("rowheader",{name:"Purchases",exact:true}).evaluate(el=>{
      const r=document.createRange();
      r.selectNodeContents(el);
      return r.getClientRects().length===1;
    }));
    await page.emulateMedia({media:"print"});
    const printTable=(await table.innerText()).replace(/\s+/g," ");
    check("print periods",printTable.includes(current) && (single || printTable.includes(previous)));
    await page.emulateMedia({media:"screen"});
    if (!process.env.BASELINE && mobile) await brief.screenshot({path:folder+"/meeting-"+(en?"en":"ko")+"-"+kind+".png"});
    if(kind==="daily") {
      const file=page.waitForEvent("download");
      await enter(btn("무료 예시 엑셀 받기","Free sample workbook"));
      const bytes=readFileSync(await (await file).path());
      const book=read(bytes,{type:"buffer",cellFormula:true});
      const [summary,comparison]=book.SheetNames.map(name=>book.Sheets[name]);
      const headers="BCDEF".split("").map(c=>comparison[c+"1"].v);
      check("sample dates",summary.B1.v.includes(current)&&summary.B9.v.includes(previous)&&headers.slice(0,3).every(h=>h.includes(current))&&headers[3].includes(previous),[summary.B1.v,summary.B9.v,...headers]);
      check("sample values",comparison.B2.v===525000&&comparison.C2.v===42&&comparison.D2.v===12500&&comparison.E2.v===7500&&!!comparison.F2.f);
    }
    await note.fill("QA meeting");
    await enter(btn("분석으로 돌아가기","Back to analysis"));
    if(await btn("전체 분석 도구","All analyses").isVisible())await enter(btn("전체 분석 도구","All analyses"));
    await enter(report);
    check("return",await note.inputValue()==="QA meeting" && (await brief.innerText()).includes(current));
  } catch(e) { check("journey",false,e.message.slice(0,320)); }
  finally {await page.close();}
}
await browser.close();
writeFileSync(folder+(longNotes?"/meeting-long-notes":boundary?"/meeting-boundary":names?"/meeting-names":notes?"/meeting-notes":"/meeting")+(process.env.BASELINE?"-before":"")+".json",JSON.stringify(checks,null,2));
console.log(checks.length,"checks",checks.filter(x=>!x.pass).length,"failures");
if(checks.some(x=>!x.pass))process.exitCode=1;
