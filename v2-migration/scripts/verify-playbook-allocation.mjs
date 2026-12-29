// Local preview only. Exercise the blog example and the visible allocation controls.
import {chromium} from "@playwright/test";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
const host="http://127.0.0.1:4284";
const dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const checks=[],browser=await chromium.launch(),before=!!process.env.BASELINE;
const views=[["ko",320],["en",1440],["en",320],["ko",1440]];
if(process.env.WEEKLY_RETURN)views.push(["ko",390],["en",390]);
for(const [lang,width] of views) {
  const en=lang==="en",small=width===320, tr=(ko,eng)=>en?eng:ko;
  const p=await browser.newPage({viewport:{width,height:small?568:width===390?844:900},isMobile:width<500,hasTouch:width<500,serviceWorkers:"block"});
  if(process.env.WEEKLY_RETURN&&width===390)await p.addInitScript(()=>Object.defineProperty(window,"navigation",{value:undefined}));
  p.setDefaultTimeout(5000);
  const presets=[];
  await p.route("**/*",r=>{
    const req=r.request(),url=new URL(req.url());
    if(url.origin!==host)return r.abort();
    if((process.env.PRESET_ONLY||process.env.FIXED_ONLY)&&url.pathname==="/api/account/recipes"){
      if(req.method()==="POST")presets.push(req.postDataJSON().recipe);
      return r.fulfill({json:{recipes:presets,canApply:true}});
    }
    return req.method()==="GET"?r.continue():r.abort();
  });
  const check=(key,condition,actual)=>{
    checks.push({lang,width,key,pass:!!condition,actual});
    if(!condition)console.log("FAIL",lang,width,key,JSON.stringify(actual)?.slice(0,155));
  };
  p.on("pageerror",e=>check("runtime",false,e.message));
  const act=async el=>{
    await el.evaluate(n=>n.scrollIntoView({block:"center",behavior:"instant"}));
    if(small)await el.tap();else await el.press("Enter");
  };
  const section=p.locator("#s-table"), main=p.locator("main"), dialog=p.getByRole("dialog");
  const settings=section.getByRole("button",{name:tr("예산·목표 조정","Adjust budget or target")});
  const pressed=name=>section.getByRole("radio",{name,exact:true});
  const settle=()=>p.waitForTimeout(220);
  const openSettings=async()=>{
    await act(await settings.count()?settings:p.locator("#s-controls .alloc-condition__edit"));
    await dialog.waitFor();
  };
  const close=async()=>{await p.keyboard.press("Escape");await dialog.waitFor({state:"hidden"});await settle();};
  try{
    const base=host+(en?"/en":"");
    await p.goto(base+"/blog/budget-allocation-tool-guide",{waitUntil:"networkidle"});
    const entry=p.getByRole("button",{name:tr("일예산을 바꾼 두 안 비교하기","Compare daily installs under both allocations"),exact:true}).first();
    await entry.press("Enter");await p.waitForURL(base+"/tools/budget-allocation");
    await p.locator(".alloc-plan__why").first().waitFor();await settle();
    if(process.env.WEEKLY_ONLY||process.env.WEEKLY_TEXT_AX||process.env.WEEKLY_RETURN){
      const card=p.locator("#s-result .result-action-card").first();
      const add=card.getByRole("button",{name:tr("보고서에 추가","Add to report"),exact:true});
      const open=card.locator('a[href$="/weekly-report"]');
      const amount=async value=>{
        await p.locator("#s-controls .alloc-condition__edit").press("Enter");await dialog.waitFor();
        const input=dialog.locator("#prism-total-budget-exact");
        await input.fill(value);await input.press("Tab");await close();
      };
      const collect=async name=>{
        check(name+" offered",await add.isVisible());
        if(await add.isVisible())await add.press("Enter");
        await open.waitFor();await settle();
        check(name+" collected",!(await add.count()));
        check(name+" report link focus",await open.evaluate(el=>el===document.activeElement));
      };
      const rows=p.locator("main.weekly-report-page article");
      const note=p.locator("#weekly-sharing-note"),memo="private-only-39";
      const dialogs=[];
      let accept=false;
      p.on("dialog",async d=>{dialogs.push(d.type());if(accept)await d.accept();else await d.dismiss();});
      const reload=async(label,shouldWarn,proceed=false)=>{
        dialogs.length=0;accept=proceed;
        try{await p.reload({waitUntil:"domcontentloaded"});}catch(err){
          if(!dialogs.includes("beforeunload")||proceed)throw err;
        }
        await settle();
        check(label,shouldWarn?dialogs.length===1&&dialogs[0]==="beforeunload":!dialogs.length,[...dialogs]);
      };
      const ledger=async()=>{await open.press("Enter");await p.waitForURL(base+"/weekly-report");await rows.first().waitFor();await settle();};
      if(process.env.WEEKLY_RETURN){
        await checkWeeklyReturn({p,base,card,add,open,collect,ledger,note,rows,check,settle,width});
        await p.close();continue;
      }
      await amount("35000000");await collect("first");
      if(process.env.WEEKLY_TEXT_AX){
        await amount("35000001");await collect("one won higher");
        await settle();
        await p.locator(".result-period-picker__trigger").first().press("Enter",{timeout:12000});
        const box=p.locator(".result-period-picker__popover");
        await box.locator("input").first().fill("2024-01-02");
        await box.locator("button[type=submit]").press("Enter");await box.waitFor({state:"hidden"});await settle();
        await amount("35000010");await collect("new period");await ledger();
        await verifyWeeklyTextAndNames({p,rows,note,tr,check,width,settle});
        await p.close();continue;
      }
      await reload("analysis page protects collected blocks",true);
      if(!await open.count()){await p.close();continue;}
      await p.locator(".result-period-picker__trigger").first().press("Enter");
      const box=p.locator(".result-period-picker__popover");
      await box.locator("input").first().fill("2024-01-15");
      await box.locator("button[type=submit]").press("Enter");await box.waitFor({state:"hidden"});await settle();
      await collect("same budget, new dates");
      await amount("31000000");await collect("same dates, new budget");
      await amount("34000000");await collect("third budget");
      await amount("35000000");
      check("same plan reused",await open.isVisible());
      if(await add.isVisible())await add.press("Enter");
      await ledger();
      const compare=async mode=>{
        const texts=await rows.allInnerTexts();
        const dates=["01","15","15","15"],budgets=["35,000,000","35,000,000","31,000,000","34,000,000"];
        check(mode+" date and amount",texts.length===4&&texts.every((t,i)=>t.includes("2024-01-"+dates[i])&&t.includes("2024-03-30")&&t.includes(budgets[i])),
          texts.map(t=>t.slice(0,366)));
        check(mode+" fits",await rows.evaluateAll((list,w)=>list.every(x=>x.getBoundingClientRect().right<=w+1),width));
      };
      await compare("screen");await p.emulateMedia({media:"print"});await compare("print");
      check("print excludes controls",!await rows.first().locator("button").first().isVisible());
      await p.emulateMedia({media:"screen"});
      if(await rows.count()>1)await rows.first().locator('[data-order="down"]').press("Enter");
      await note.fill(memo);await note.press("Tab");await settle();
      check("memo private",await p.evaluate(t=>![location.href,history.state,localStorage,sessionStorage,window.dataLayer].some(x=>JSON.stringify(x)?.includes(t)),memo));
      await reload("draft reload cancelled",true);
      check("rows, order and memo retained",await rows.count()===4&&(await rows.nth(1).innerText()).includes("2024-01-01")&&await note.inputValue()===memo);
      while(await rows.count())await rows.first().locator(".weekly-report-page__order button:last-child").press("Enter");
      await note.fill(memo);await note.press("Tab");
      await reload("memo alone protected",true);
      check("memo retained",await note.inputValue()===memo);
      if(await note.inputValue())await p.getByRole("button",{name:tr("메모 비우기","Clear note")}).press("Enter");
      await reload("empty draft does not prompt",false);
      await note.click();await note.fill(memo);await note.press("Tab");
      await reload("confirmed reload",true,true);
      check("no persistent draft",await note.inputValue()===""&&await rows.count()===0);
      await p.close();continue;
    }
    const labels=await p.locator(".alloc-plan__why").allInnerTexts();
    const body=await main.innerText(), intro=body.split(tr("채널별 조정안","Changes by target"))[0];
    check("golden",["1,576","1,541","26,429","26,220"].every(v=>body.includes(v)),intro.slice(0,860));
    check("no unsupported claim",!/검증된 지출 범위 초과|above (the )?tested spend/i.test(body),labels);
    const evidence=labels.filter(t=>t.includes(tr("최근 일 지출 중앙값","Recent median daily spend")));
    check("range reason",evidence.length>0&&evidence.every(t=>/최저|최고|범위 밖|below|above|outside/i.test(t)),labels);
    check("next action agrees",evidence.length>0&&intro.includes(evidence[0]),intro.slice(-460));
    const top=p.locator("#s-controls .alloc-condition__edit");
    await top.press("Enter");await dialog.waitFor();await settle();
    const measure=()=>dialog.evaluate(panel=>{
      const el=document.activeElement, r=el.getBoundingClientRect(), b=panel.getBoundingClientRect();
      return {text:el.innerText?.slice(0,36),y:r.y,top:panel.scrollTop,background:scrollY,
        inPanel:panel.contains(el),visible:r.top>=b.top&&r.bottom<=b.bottom&&
          el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
    });
    const entryFocus=await measure();
    check("dialog entry",entryFocus.visible&&entryFocus.text===tr("닫기","Close"),entryFocus);
    for(const [label,key] of [["reverse wrap","Shift+Tab"],["penultimate","Shift+Tab"],["last","Tab"],["forward wrap","Tab"],["first again","Shift+Tab"]]){
      await p.keyboard.press(key);await settle();
      const m=await measure();
      check(label,m.inPanel&&m.visible&&m.background===entryFocus.background&&
        (label!=="forward wrap"||m.text===entryFocus.text)&&
        (label!=="reverse wrap"||m.text!==entryFocus.text),m);
    }
    await close();check("escape top",await top.evaluate(n=>n===document.activeElement));
    if (process.env.FIXED_ONLY) {
      const usd=(small===en),symbol=usd?"$":"₩";
      const amount=p.locator("#prism-total-budget-exact"),picker=p.locator(".result-period-picker__trigger").first();
      const box=p.locator(".result-period-picker__popover");
      const preview=p.getByRole("button",{name:tr("내 보고서 미리보기 · 무료","Preview my report · free"),exact:true});
      const card=p.locator("#s-result .result-action-card").first();
      const saveReport=card.getByRole("button",{name:/보고서에 추가|보고서에 담기|Add to report/i});
      const openAmount=async()=>{if(!await amount.count()){await top.press("Enter");await dialog.waitFor();}};
      const closeAmount=async()=>{if(await dialog.count())await close();};
      const dates=async from=>{
        await picker.press("Enter");await box.waitFor();
        await box.locator("input").first().fill(from);await box.locator("input").last().fill("2024-03-30");
        await box.locator("button[type=submit]").press("Enter");await box.waitFor({state:"hidden"});await settle();
      };
      const toggle=async month=>{
        await p.locator(".prism-driver__exact .budget-period-toggle").getByRole("button",{name:month?tr("월","Monthly"):tr("일","Daily"),exact:true}).press("Enter");await settle();
      };
      const save=async name=>{
        await p.locator(".recipe-command__save").first().press("Enter");
        const form=p.locator(".recipe-command__save-form");
        await form.locator("input").fill(name);await form.locator("button[type=submit]").press("Enter");await settle();
      };
      const load=async name=>{
        const search=p.locator(".recipe-command [role=combobox]").first();
        await search.fill(name);await settle();await search.press("Enter");await settle();await search.press("Escape");await settle();
      };
      const fixed=async()=>p.locator(".prism-driver__control .prism-driver__empty").first().innerText();
      const checkAmount=async(label,expected)=>{
        await openAmount();
        const shown=await fixed(),value=await amount.inputValue();
        check(label,shown.includes(symbol+value)&&await amount.getAttribute("aria-invalid")==="false"&&(!expected||value===expected),{shown,value});
      };
      await openAmount();
      if(usd)await dialog.getByRole("button",{name:tr("달러 $","USD $"),exact:true}).press("Enter");
      await amount.fill("35000000");await amount.press("Tab");await closeAmount();
      check("weekly initially offered",!!await saveReport.count());
      const weekly=card.locator('a[href$="/weekly-report"]');
      // AllocationHeadline renders the two moves on separate lines. The ledger joins them with a middle dot.
      const original=(await card.locator("h2.result-action-card__headline").textContent()).replace(/[\s·]/g,"");
      await saveReport.press("Enter");await weekly.waitFor();
      await save("TestDaily");await openAmount();await toggle(true);await closeAmount();await save("TestMonth");
      await openAmount();await toggle(false);await closeAmount();
      for(const [date,daily,monthly] of [["2024-03-29","5,973,769","179,213,061"],["2024-03-25","29,791,640","893,749,209"]]){
        await dates(date);await openAmount();
        const input=(await fixed()).split(symbol).at(-1);
        await amount.fill(input);await amount.press("Tab");await closeAmount();await settle();
        const text=await p.locator("#s-result").innerText();
        check(date+" insufficient",text.includes(tr("비교 보류","Comparison on hold"))&&!/현 배분 유지|Keep the current split|운영 변수 하나|one operating variable/i.test(text),text.slice(0,370));
        check(date+" no weekly block",!await saveReport.count());
        check(date+" no recommendation outputs",!await preview.count()&&!await card.locator(".result-action-card__utilities,.result-next-action__sample,.result-next-action__button").count());
        check(date+" observations",text.includes(tr("관측","Observed"))&&text.includes(tr("추정 불가","Unavailable")),text.slice(0,210));
        await checkAmount(date+" daily",usd?null:daily);
        await toggle(true);await checkAmount(date+" monthly",usd?null:monthly);
        await toggle(false);await checkAmount(date+" back",input);await closeAmount();
        await load("TestMonth");await checkAmount(date+" recalled monthly",usd?null:monthly);await closeAmount();
        await load("TestDaily");await checkAmount(date+" recalled daily",input);
        await amount.fill("35000000");await amount.press("Tab");await toggle(true);
        check(date+" no snap",await amount.inputValue()==="1,050,000,000"&&await amount.getAttribute("aria-invalid")==="true");
        await toggle(false);await closeAmount();
      }
      await dates("2024-01-01");await preview.waitFor();
      check("90 day outputs restored",!!await weekly.count()||!!await saveReport.count());
      if(!await weekly.count())await saveReport.press("Enter");
      await weekly.press("Enter");await p.waitForURL(base+"/weekly-report");
      const rows=p.locator("main.weekly-report-page article");
      await rows.first().waitFor();
      const stored=await rows.locator("h2").allTextContents();
      check("only comparable weekly conclusions",stored.length===1&&stored[0].replace(/[\s·]/g,"")===original&&
        !/현 배분 유지|Keep the current split|추정 불가|Unavailable/.test((await rows.allInnerTexts()).join(" ")),stored);
      await p.close();continue;
    }
    if (process.env.SHORT_ONLY) {
      const amount=p.locator("#prism-total-budget-exact"),slider=p.locator("#prism-total-budget");
      const picker=p.locator(".result-period-picker__trigger").first(),box=p.locator(".result-period-picker__popover");
      const preview=p.getByRole("button",{name:tr("내 보고서 미리보기 · 무료","Preview my report · free"),exact:true});
      const dates=async from=>{
        await picker.press("Enter");await box.waitFor();
        await box.locator("input").first().fill(from);await box.locator("input").last().fill("2024-03-30");
        await box.locator("button[type=submit]").press("Enter");await box.waitFor({state:"hidden"});await settle();
      };
      await top.press("Enter");await dialog.waitFor();await amount.fill("35000000");await amount.press("Tab");await close();
      await dates("2024-03-30");
      for(const text of ["35,000,000","67,000,000","1,200,000","","35,000,000"]){
        await amount.fill(text);await amount.press("Tab");await settle();
        const info=await p.locator("#s-controls .prism-driver__control").innerText();
        check("no fabricated range "+text,!await slider.count()&&!/배분 상한|allocation ceiling/i.test(info),info);
        check("extend dates "+text,info.includes(tr("분석 기간","analysis period"))&&!/0개 채널|0 channel\(s\)/i.test(info),info);
        check("held without loss "+text,await amount.inputValue()===text&&!await preview.count()&&
          (await amount.getAttribute("aria-invalid")==="true")===!text);
      }
      await dates("2024-01-01");await preview.waitFor();await top.press("Enter");await dialog.waitFor();
      check("90 days restored",await slider.getAttribute("max")==="40392705"&&await amount.inputValue()==="35,000,000");
      await close();await preview.press("Enter");await dialog.waitFor();
      check("restored preview",(await dialog.innerText()).includes("24,925"));await close();
      await p.close();continue;
    }
    if (process.env.PRESET_ONLY) {
      const monthly=!en,usd=(small===en),name="QA37Period";
      const exact=p.locator("#prism-total-budget-exact"),search=p.locator(".recipe-command [role=combobox]").first();
      const preview=p.getByRole("button",{name:tr("내 보고서 미리보기 · 무료","Preview my report · free"),exact:true});
      const toggle=async month=>{
        await dialog.locator(".budget-period-toggle").getByRole("button",{name:month?tr("월","Monthly"):tr("일","Daily"),exact:true}).press("Enter");
        await settle();
      };
      const edit=async value=>{await exact.fill(value);await exact.press("Tab");await settle();};
      const loadPreset=async()=>{
        await search.fill(name);await settle();await search.press("Enter");await settle();await search.press("Escape");await settle();
      };
      const report=async()=>{
        if(!await preview.count())return null;
        await preview.press("Enter");await dialog.waitFor();await settle();
        const data=await dialog.locator(".analysis-report-preview__metrics,.analysis-report-preview__headline").allInnerTexts();
        await close();return data;
      };
      const getState=async()=>{
        const folded=!(await exact.count());
        if(folded){await top.press("Enter");await dialog.waitFor();}
        const data=await exact.evaluate(n=>{
          const control=n.closest(".prism-driver__control");
          return {amount:n.value,invalid:n.getAttribute("aria-invalid"),period:control.querySelector(".budget-period-toggle [aria-pressed=true]").textContent,readout:control.querySelector("output").textContent};
        });
        if(folded)await close();
        return data;
      };
      await top.press("Enter");await dialog.waitFor();
      if(usd)await dialog.getByRole("button",{name:tr("달러 $","USD $"),exact:true}).press("Enter");
      await edit("35000000");await toggle(monthly);await close();
      await p.locator(".recipe-command__save").first().press("Enter");
      const form=p.locator(".recipe-command__save-form");
      await form.locator("input").fill(name);await form.locator("button[type=submit]").press("Enter");await settle();
      const steps=presets[0]?.steps||[];
      check("no amount in preset",presets.length===1&&steps.length&&!steps.some(s=>s.id==="allocation.budget")&&
        !/35000000|1050000000/.test(JSON.stringify(presets).replaceAll(",",""))&&
        steps.find(s=>s.id==="allocation.budgetPeriod")?.params.value===(monthly?"monthly":"daily"),steps.map(s=>s.id));
      await top.press("Enter");await dialog.waitFor();
      await toggle(false);await edit(usd?"34000000.25":"34000000");await toggle(monthly);
      await close();
      const manual=await getState(),expected=await report();
      check("manual baseline",expected&&manual.amount===(monthly?(usd?"1,020,000,007.5":"1,020,000,000"):(usd?"34,000,000.25":"34,000,000")),manual);
      await top.press("Enter");await dialog.waitFor();await toggle(!monthly);await close();
      await loadPreset();
      const loaded=await getState();
      check("restored local amount",JSON.stringify(loaded)===JSON.stringify(manual),loaded);
      check("identical report",JSON.stringify(expected)===JSON.stringify(await report()));
      await loadPreset();const repeated=await getState();
      check("same period stable",JSON.stringify(repeated)===JSON.stringify(manual),repeated);
      if(!await preview.count()){await p.close();continue;}
      for(const raw of ["","-35x000000","350000.00"]){
        await top.press("Enter");await dialog.waitFor();await toggle(!monthly);await edit(raw);await close();
        await loadPreset();
        const bad=await getState();
        check("held "+raw,bad.invalid==="true"&&!await preview.count()&&bad.period===manual.period&&
          (raw==="350000.00"?bad.amount===(monthly?"10,500,000":usd?"11,666.67":"11,667"):bad.amount===raw),bad);
        await edit(manual.amount);await search.focus();await settle();
        check("recovery "+raw,!!await preview.count());
      }
      await p.close();continue;
    }
    if (process.env.SCOPE_ONLY) {
      const preview=p.getByRole("button",{name:tr("내 보고서 미리보기 · 무료","Preview my report · free"),exact:true});
      const scope=p.locator(".allocation-scope .recipe-scope-trigger");
      const panel=p.locator(".allocation-scope-panel"),verify=p.locator("#s-verify");
      const focusCheck=async(key,selector)=>{
        await settle();
        const data=await p.evaluate(s=>{
          const n=document.activeElement,r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
          return {tag:n.tagName,id:n.id,control:n.innerText?.slice(0,44),x,y,right:r.right,
            matches:n.matches(s),visible:r.top>=0&&r.bottom<=innerHeight&&r.left>=-1&&r.right<=innerWidth+1&&n.contains(document.elementFromPoint(x,y))};
        },selector);
        check(key,data.matches&&data.visible&&data.right<=width+1,data);
      };
      const report=async()=>{
        if(!await preview.count())return null;
        await preview.press("Enter");await dialog.waitFor();await settle();
        const result=await dialog.locator(".analysis-report-preview__scope,.analysis-report-preview__headline,.analysis-report-preview__metrics").allInnerTexts();
        await close();return result;
      };
      const applyScope=async os=>{
        await scope.press("Enter");await panel.waitFor();
        if(os)await panel.getByLabel("OS",{exact:true}).selectOption(os);
        const submit=panel.locator(".btn.primary");
        for(let i=0;i<7&&!await submit.evaluate(el=>el===document.activeElement);i++)await p.keyboard.press("Tab");
        await focusCheck("apply "+os,".allocation-scope-panel .btn.primary");
        await p.keyboard.press("Enter");await panel.waitFor({state:"hidden"});await settle();
      };
      const finish=async label=>{
        await verify.waitFor();
        await focusCheck(label+" verify","#s-verify h2, #s-verify .btn.primary");
        const layout=await verify.evaluate(el=>[...el.querySelectorAll(".allocation-verification-grid > .card")].map(n=>n.getBoundingClientRect().right));
        check(label+" cards visible",layout.length===2&&layout.every(right=>right<=width+1),layout);
        if(small)await p.screenshot({path:dir+"/"+lang+"-verify"+(before?"-before":"")+".png"});
        await p.keyboard.press("Tab");await focusCheck(label+" next","#s-verify button");
        await p.keyboard.press("Shift+Tab");await settle();
        await verify.locator(".btn.primary").first().press("Enter");await settle();
      };
      await top.press("Enter");await dialog.waitFor();
      await dialog.locator("#prism-total-budget-exact").fill("35000000");await p.keyboard.press("Tab");await close();
      const start=await report(),initial=await scope.innerText();
      check("starts with plan",start?.join(" ").includes("24,925"),start);
      for(const cancel of ["Escape","cancel"]){
        await scope.press("Enter");await panel.waitFor();
        await panel.getByLabel("OS",{exact:true}).selectOption("ios");
        if(cancel==="Escape")await p.keyboard.press("Escape");else await panel.locator(".btn.ghost").press("Enter");
        await panel.waitFor({state:"hidden"});await focusCheck(cancel,".allocation-scope .recipe-scope-trigger");
        check(cancel+" unchanged",await scope.innerText()===initial&&await preview.count()===1);
      }
      await applyScope("all");
      if(await verify.count())await finish("same");
      await focusCheck("same plan","#s-result .result-action-card__headline, .allocation-scope .recipe-scope-trigger");
      check("pending fits inline",await p.locator(".allocation-workspace [role=status].allocation-review-note").count()===1);
      check("same scope",await scope.innerText()===initial,await scope.innerText());
      await p.keyboard.press("Tab");await focusCheck("result Tab","#s-result button, #s-result a");
      const again=await report();
      check("same preview",start&&JSON.stringify(start)===JSON.stringify(again),again);
      if(!again){await p.close();continue;}
      await applyScope("all");
      check("verified preserved",!(await verify.count())&&await preview.count()===1);
      await focusCheck("verified again",".allocation-scope .recipe-scope-trigger, #s-result .result-action-card__headline");
      await applyScope("ios");await finish("ios");
      check("old fit notice removed",!(await p.locator("#toast-container .toast").count()));
      const field=p.locator("#s-controls #prism-total-budget-exact");
      await focusCheck("held field","#prism-total-budget-exact");
      check("over limit",await field.inputValue()==="35,000,000"&&await field.getAttribute("aria-invalid")==="true"&&!(await preview.count()),await scope.innerText());
      check("correct OS",/US.*iOS/.test(await scope.innerText()));
      await p.keyboard.press("Shift+Tab");await focusCheck("previous slider","#prism-total-budget");
      await p.keyboard.press("Tab");await focusCheck("back to field","#prism-total-budget-exact");
      await p.keyboard.press("Tab");await focusCheck("next period","#s-controls .budget-period-toggle button");
      const mid=await p.locator("#prism-total-budget").evaluate(n=>Math.round((+n.min+ +n.max)/2));
      await field.fill(String(mid));await field.press("Tab");await settle();
      const recovered=await report();
      check("OS corrected",recovered?.join(" ").includes("iOS"),recovered);
      await p.close();continue;
    }
    if (process.env.PREVIEW_ONLY) {
      const preview=p.getByRole("button",{name:tr("내 보고서 미리보기 · 무료","Preview my report · free"),exact:true});
      await top.press("Enter");await dialog.waitFor();
      const amount=dialog.locator("#prism-total-budget-exact");
      await amount.fill("350000.00");await amount.press("Tab");await settle();
      await amount.fill("35000000");await amount.press("Tab");await close();
      for(const [os,name] of [["all",tr("전체","All")],["ios","iOS"],["android","Android"]]){
        if(os!=="all"){
          await p.locator(".allocation-scope .recipe-scope-trigger").press("Enter");
          const panel=p.locator(".allocation-scope-panel");
          await panel.getByLabel("OS",{exact:true}).selectOption(os);
          await panel.getByRole("button",{name:tr("적용 후 곡선 검토","Apply and review curves")}).press("Enter");
          await p.locator("#s-verify .btn.primary").first().press("Enter");await settle();
          if(!await preview.count()){
            const slider=p.locator("#s-controls #prism-total-budget");
            const mid=await slider.evaluate(n=>Math.round((Number(n.min)+Number(n.max))/2));
            const inline=p.locator("#s-controls #prism-total-budget-exact");
            await inline.fill(String(mid));await inline.press("Tab");await settle();
          }
        }
        await preview.press("Enter");await dialog.waitFor();await settle();
        const entries=await dialog.locator(".analysis-report-preview__scope > div").evaluateAll(rows=>rows.map(r=>[r.querySelector("dt").innerText,r.querySelector("dd").innerText]));
        check("report "+os,entries.some(([k,v])=>k===tr("플랫폼","Platform")&&v===name),entries);
        if(os==="all"){
          const entry=await measure();
          check("preview first",entry.visible&&entry.text===tr("닫기","Close"),entry);
          for(const [id,key] of [["reverse","Shift+Tab"],["forward","Tab"],["reverse again","Shift+Tab"],["previous","Shift+Tab"],["last","Tab"],["wrap","Tab"]]){
            await p.keyboard.press(key);await settle();
            const m=await measure();
            check("preview "+id,m.visible&&m.inPanel&&m.background===entry.background&&
              (/forward|wrap/.test(id)?m.text===entry.text:/previous/.test(id)?/Word/.test(m.text):/Excel/.test(m.text)),m);
          }
        }
        await close();
        check("preview return "+os,await preview.evaluate(el=>el===document.activeElement));
      }
      await p.close();continue;
    }
    if (process.env.RANGE_ONLY) {
      await top.press("Enter");await dialog.waitFor();
      const range=dialog.locator("#prism-total-budget"),amount=dialog.locator("#prism-total-budget-exact");
      const verify=async(key,want)=>{
        await settle();
        const r=await range.evaluate(n=>({
          min:+n.min,max:+n.max,step:+n.step,value:n.valueAsNumber,valid:n.validity.valid,
          aria:n.getAttribute("aria-valuetext"),readout:n.closest(".prism-driver__control").querySelector("output").innerText,
          exact:document.getElementById("prism-total-budget-exact").value,
        }));
        check(key,r.valid&&r.aria===r.readout&&r.value===Number(r.exact.replaceAll(",",""))&&r.value===Number(r.aria.replace(/[$₩,]/g,""))&&
          r.value===(r[want]??want)&&r.step===(r.aria.startsWith("$")?0.01:1),r);
      };
      const ends=async(label)=>{
        for(const key of ["Home","End"]){
          await range.press(key);await verify(label+" "+key,key==="Home"?"min":"max");
        }
        await range.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
        const box=await range.boundingBox();
        for(const end of ["min","max"]){
          const x=box.x+(end==="min"?2:box.width-2),y=box.y+box.height/2;
          const hit=await range.evaluate((el,{x,y})=>document.elementFromPoint(x,y)===el,{x,y});
          check(label+" stable "+end,hit,await range.boundingBox());
          if(small)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);
          await verify(label+" pointer "+end,end);
        }
      };
      await verify("initial",40392705);
      await p.screenshot({path:dir+"/"+lang+"-"+width+"-budget.png"});
      await range.press("ArrowLeft");await verify("KRW arrow",40392704);
      await range.press("End");await verify("KRW ceiling",40392705);
      await amount.fill("35000000");await amount.press("Tab");await verify("manual",35000000);
      await ends("daily");
      await act(dialog.getByRole("button",{name:tr("월","Monthly"),exact:true}));
      await verify("monthly ceiling",40392705*30);await ends("monthly");
      await act(dialog.getByRole("button",{name:tr("일","Daily"),exact:true}));
      await act(dialog.getByRole("radio",{name:/^CPA/}).first());await settle();
      check("over new CPA limit",await amount.getAttribute("aria-invalid")==="true"&&!await section.count());
      await ends("CPA");
      await act(dialog.getByRole("button",{name:tr("달러 $","USD $"),exact:true}));
      await amount.fill("35000000.25");await amount.press("Tab");await verify("USD manual",35000000.25);
      await range.press("ArrowRight");await verify("USD arrow",35000000.26);await ends("USD");
      await act(dialog.getByRole("radio",{name:/^CPI/}).first());await settle();
      await range.press("End");await verify("USD daily ceiling",40392705);
      await act(dialog.getByRole("button",{name:tr("월","Monthly"),exact:true}));
      await verify("USD monthly ceiling",1211781150);await ends("USD monthly");
      await close();await p.close();continue;
    }
    if (process.env.EXACT_ONLY) {
      await top.press("Enter");await dialog.waitFor();
      const amount=dialog.locator("#prism-total-budget-exact");
      const result=async()=>{
        const field=await amount.evaluate(n=>({
          raw:n.value,invalid:n.getAttribute("aria-invalid")==="true",
          message:document.getElementById(n.getAttribute("aria-describedby"))?.innerText,
          readout:n.closest(".prism-driver__control").querySelector("output").innerText,
        }));
        return {...field,card:await p.locator("#s-result .result-action-card").count(),table:await section.count()};
      };
      const inspect=async(raw,want,held=false)=>{
        await amount.fill(raw);await amount.press("Tab");await settle();
        const state=await result();
        check("readout "+raw,state.readout===want,state);
        check("input "+raw,held?state.invalid&&!!state.message:!state.invalid&&!state.message,state);
        check("plan "+raw,held?state.card===0&&state.table===0:state.card===1,state);
        if(want==="—")check("text preserved "+raw,state.raw===raw,state);
      };
      await inspect("350000.00","₩350,000",true);
      await inspect("3,500,000.0","₩3,500,000",true);
      for(const raw of ["-35,000,000","35x000000","35,00,0000","35000000.5","0","","35,000,000."])await inspect(raw,"—",true);
      await inspect("₩35,000,000","₩35,000,000");
      await inspect("35000000.00","₩35,000,000");
      const period=async(monthly,want)=>{
        await act(dialog.getByRole("button",{name:monthly?tr("월","Monthly"):tr("일","Daily"),exact:true}));
        await settle();const state=await result();
        check("period "+want,state.readout===want&&state.card===1&&!state.invalid,state);
      };
      await period(true,"₩1,050,000,000");await period(false,"₩35,000,000");
      const currency=async name=>{await act(dialog.getByRole("button",{name,exact:true}));await settle();};
      await currency(tr("달러 $","USD $"));
      for(const raw of ["-35000000","35000000.1.2","35000000.105"])await inspect(raw,"—",true);
      await inspect("$35,000,000.25","$35,000,000.25");
      await inspect("35000000.255","—",true);
      await inspect("35,000,000.25","$35,000,000.25");
      await period(true,"$1,050,000,007.5");await period(false,"$35,000,000.25");
      await currency(tr("원 ₩","KRW ₩"));
      const changed=await result();
      check("no rounding after USD to KRW",changed.invalid&&changed.card===0&&changed.readout==="—",changed);
      await inspect("35000000","₩35,000,000");
      await inspect("-35000000","—",true);
      await close();
      const inline=p.locator("#s-controls #prism-total-budget-exact");
      const preview=p.getByRole("button",{name:tr("내 보고서 미리보기 · 무료","Preview my report · free"),exact:true});
      check("no stale preview",!(await preview.count()));
      check("invalid after escape",await inline.getAttribute("aria-invalid")==="true"&&await inline.inputValue()==="-35000000");
      await inline.fill("35,000,000");await inline.press("Tab");await settle();
      check("recovered",await p.locator("#s-result .result-action-card").count()===1);
      await preview.press("Enter");await dialog.waitFor();await settle();
      const report=await dialog.innerText();
      check("preview after correction",report.includes("1,404")&&report.includes("24,925"),report.slice(0,450));
      await close();
      await top.press("Enter");await dialog.waitFor();
      await amount.fill("350000.00");await amount.press("Tab");await close();
      check("decimal held after Escape",await inline.inputValue()==="350,000"&&!(await preview.count()));
      await p.close();continue;
    }
    if(!await section.isVisible())await act(p.getByRole("radio",{name:tr("전체 배분표","Full table"),exact:true}));
    for(const [metric,unit] of [["CPI",tr("설치","installs")],["CPA",tr("액션","actions")],["ROAS",tr("매출","revenue")]]){
      if(metric!=="CPI"){
        await openSettings();
        const option=dialog.getByRole("radio",{name:new RegExp("^"+metric)}).first();
        await act(option);await settle();
        check(metric+" selected",await option.getAttribute("aria-checked")==="true");
        const slider=dialog.locator("#prism-total-budget");
        const range=await slider.evaluate(n=>[Number(n.min),Number(n.max)]);
        // Changing the metric changes feasible spending. Choose a feasible amount explicitly.
        const budget=Math.round((range[0]+range[1])/2);
        check(metric+" budget in bounds",budget>=range[0]&&budget<=range[1],{budget,range});
        await dialog.locator("#prism-total-budget-exact").fill(String(budget));
        await settle();
        await close();
      }
      await section.waitFor();
      const label=metric+" ";
      const detail=await section.innerText();
      check(label+"controls",await settings.count()===1&&!/목표 슬라이더|slider above/i.test(detail));
      check(label+"fit",!/검증 통과|\(verified\)/i.test(detail)&&detail.includes(tr("적합도","Curve fit")),detail.slice(0,326));
      check(label+"marginal explanation",detail.includes("10%")&&detail.includes(tr("한계 "+metric,"Marginal "+metric)));
      for(const level of ["detail","country","all"]){
        if(level!=="detail")await act(pressed(level==="country"?tr("국가","Country"):tr("전체","All")));
        const hdrs=await section.locator("thead th").allInnerTexts();
        const total=await section.locator("tbody tr").last().locator("td").allInnerTexts();
        check(label+level+" headers",hdrs.includes(tr("예상 "+metric,"Projected "+metric))&&hdrs.includes(tr("예상 "+unit,"Projected "+unit))
          &&!hdrs.some(t=>t.includes("CPR"))&&(level!=="detail"||hdrs.includes(tr("한계 "+metric,"Marginal "+metric))),hdrs);
        check(label+level+" units",metric==="ROAS"?total[2].includes("₩")&&total[3].includes("%"):!total[2].includes("₩")&&total[3].includes("₩"),total);
        const box=await section.locator(".table-wrap").evaluate(el=>({left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right,
          tab:el.tabIndex,screen:document.documentElement.scrollWidth,overflow:el.scrollWidth>el.clientWidth}));
        check(label+level+" fit viewport",box.screen<=width&&box.left>=0&&box.right<=width+1&&(!box.overflow||box.tab===0),box);
        if(level==="detail"){
          await section.evaluate(el=>el.scrollIntoView({block:"start",behavior:"instant"}));
          if(metric===(small?"CPI":"ROAS"))await p.screenshot({path:dir+"/"+lang+"-"+width+"-allocation.png"});
          if(box.overflow){
            const viewport=section.locator(".table-wrap");
            await viewport.focus();await p.keyboard.press("ArrowRight");await settle();
            check(label+"keyboard scroll",await viewport.evaluate(n=>n.scrollLeft>0));
          }
        }
      }
      await act(pressed(tr("상세","Detail")));
    }
    await openSettings();
    const headings=await dialog.getByRole("heading",{name:tr("배분 조건","Allocation settings"),exact:true}).count();
    check("one dialog title",headings===1,headings);
    check("budget accessible",await dialog.locator("#prism-total-budget-exact").isVisible());
    await act(dialog.getByRole("button",{name:tr("효율 목표","Efficiency target"),exact:true}));
    await settle();
    check("goal accessible",await dialog.locator("#prism-efficiency-target").isVisible(),(await dialog.innerText()).slice(0,250));
    await act(dialog.getByRole("button",{name:tr("총 예산","Total budget"),exact:true}));
    await close();
    check("focus restored",await settings.count()===1&&await settings.evaluate(n=>n===document.activeElement));
  }catch(e){check("journey",false,e.message.slice(0,420));}
  await p.close();
}
await browser.close();
const run=process.env.WEEKLY_ONLY?"weekly":process.env.FIXED_ONLY?"fixed":process.env.SHORT_ONLY?"short":process.env.PRESET_ONLY?"preset":process.env.SCOPE_ONLY?"scope":process.env.PREVIEW_ONLY?"preview":process.env.RANGE_ONLY?"range":process.env.EXACT_ONLY?"amount":"allocation";
const output=process.env.WEEKLY_RETURN?"weekly-return":process.env.WEEKLY_TEXT_AX?"weekly-text-ax":run;
writeFileSync(dir+"/"+output+(before?"-before":"")+".json",JSON.stringify(checks,null,2));
console.log(checks.length,"checks",checks.filter(x=>!x.pass).length,"failures");
if(checks.some(x=>!x.pass))process.exitCode=1;

async function checkWeeklyReturn({p,base,card,add,open,collect,ledger,note,rows,check,settle,width}){
  const tool=base+"/tools/budget-allocation",report=base+"/weekly-report",memo="QA42-note-PRIVATE";
  const selected=el=>el.evaluate(n=>n===document.activeElement);
  const privacy=()=>p.evaluate(text=>[location.href,history.state,localStorage,sessionStorage,window.dataLayer]
    .every(item=>!JSON.stringify(item)?.includes(text)),memo);
  const read=el=>el.evaluate(n=>{
    const r=n.getBoundingClientRect();
    return {active:document.activeElement===n,tag:document.activeElement.tagName,y:Math.round(r.y),
      bottom:Math.round(r.bottom),h:innerHeight,hit:n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
  });
  const back=async(label,target)=>{
    await p.goBack();await p.waitForURL(tool);await target.waitFor();await p.waitForTimeout(700);
    const position=await read(target);
    check(label+" focus",position.active,position);
    check(label+" visible",position.hit&&position.y>=0&&position.bottom<=position.h,position);
    check(label+" privacy",await privacy());
    await p.keyboard.press("Tab");await settle();
    check(label+" Tab in analysis",await p.evaluate(()=>!!document.activeElement.closest("main")&&
      !document.activeElement.closest("header nav,.skip-link")),await p.evaluate(()=>document.activeElement.outerHTML.slice(0,104)));
  };
  const forward=async()=>{
    await p.goForward();await p.waitForURL(report);await note.waitFor();await settle();
    check("forward note intact",await note.inputValue()===memo);
    check("forward privacy",await privacy());
  };
  check("initial not seized",!await selected(add));
  await collect("open");
  await open.evaluate(n=>n.scrollIntoView({block:"center",behavior:"instant"}));await settle();
  if(width===390){await open.tap();await p.waitForURL(report);await note.waitFor();}else await ledger();
  await note.fill(memo);await note.press("Tab");await settle();
  await back("edit",open);await forward();await back("repeat",open);
  await forward();
  await rows.first().locator(".weekly-report-page__order button").last().press("Enter");await settle();
  await back("removed",add);await forward();
  // A real control chosen before the return work runs must keep focus.
  await p.evaluate(()=>{
    window.addEventListener("popstate",()=>{
      const observer=new MutationObserver(()=>{
        const next=document.querySelector("#s-controls .alloc-condition__edit");
        if(next?.getClientRects().length){observer.disconnect();next.focus();window.earlyFocus=next;}
      });
      observer.observe(document.body,{subtree:true,childList:true,attributes:true});
    },{once:true,capture:true});
  });
  await p.goBack();await p.waitForURL(tool);await add.waitFor();await p.waitForTimeout(650);
  check("early focus wins",await p.evaluate(()=>Boolean(window.earlyFocus&&window.earlyFocus===document.activeElement)));
  await p.goBack();await p.waitForURL(base+"/blog/budget-allocation-tool-guide");
  await p.goForward();await p.waitForURL(tool);await card.waitFor();await p.waitForTimeout(500);
  check("ordinary forward not seized",!await selected(add));
}

async function verifyWeeklyTextAndNames({p,rows,note,tr,check,width,settle}){
  const title=p.getByRole("textbox",{name:tr("보고서 제목","Report title"),exact:true});
  const outputs=p.locator("main .weekly-review-page__toolbar > button");
  const inspect=async(field,limit,invalid)=>{
    const info=await field.evaluate(el=>({
      invalid:el.getAttribute("aria-invalid")==="true",
      description:(el.getAttribute("aria-describedby")||"").split(" ").map(id=>document.getElementById(id)?.textContent).join(" "),
      validLabel:el.labels?.length===1,
    }));
    check("described "+limit,info.validLabel&&info.invalid===invalid&&info.description.replaceAll(",","").includes(String(limit)),info);
  };
  await inspect(title,160,false);await inspect(note,2000,false);
  const gate=async(key,disabled)=>{
    const states=await outputs.evaluateAll(list=>list.map(el=>el.disabled));
    check(key,states.length===3&&states.every(v=>v===disabled),states);
  };
  const one=tr("한","Q"),emoji="👩🏽‍💻";
  const longTitle=one.repeat(169)+"END-41",longNote=one.repeat(2007)+"END-42";
  const insert=async(field,text)=>{
    await field.focus();await p.keyboard.insertText(text);await field.press("Tab");
    check("whole input",await field.inputValue()===text);
  };
  await insert(title,longTitle);await gate("title alone",true);await inspect(title,160,true);
  await insert(note,longNote);await gate("both invalid",true);await inspect(note,2000,true);
  const titleOk=one.repeat(159)+emoji,noteOk=one.repeat(1999)+emoji;
  await title.fill(titleOk);await gate("note alone",true);await inspect(title,160,false);
  const fix=p.locator('[aria-controls="weekly-sharing-note"]');
  if(await fix.count())await fix.press("Enter");
  await settle();
  check("jump to long note",await note.evaluate(el=>el===document.activeElement&&el.getBoundingClientRect().top>=0&&el.getBoundingClientRect().bottom<=innerHeight));
  await note.fill(noteOk);await gate("at emoji limit",false);await inspect(note,2000,false);
  await title.fill(titleOk+"X");await gate("one too many",true);
  await title.fill(titleOk);await gate("corrected",false);
  for(const media of ["screen","print"]){
    await p.emulateMedia({media});
    check(media+" full text",(media==="print"||await title.inputValue()===titleOk&&await note.inputValue()===noteOk)&&
      await p.locator(".weekly-report-page__print-title").textContent()===titleOk&&await p.locator("main blockquote").textContent()===noteOk);
    check(media+" viewport",await p.evaluate(w=>document.documentElement.scrollWidth<=w&&[...document.querySelectorAll("main article,main blockquote,main textarea,.weekly-report-page__print-title")].every(el=>el.getBoundingClientRect().right<=w+1),width));
    if(media==="print")check("no counters on paper",!(await p.locator("main .weekly-report-page__count:visible").count()));
  }
  await p.emulateMedia({media:"screen"});
  const a="35,000,000",b="35,000,001",c="35,000,010";
  const verify=async(label,amounts,announced,focus)=>{
    await settle();
    const tree=await p.locator("main .weekly-review-page__ledger").ariaSnapshot();
    const names=tree.split("\n").filter(line=>/^- article |^\s+- article /.test(line));
    const buttons=tree.split("\n").filter(line=>line.includes("button ")&&/위로|아래로|제거|Move up|Move down|Remove/.test(line));
    check(label+" AX articles",names.length===amounts.length&&names.every((line,i)=>line.includes(amounts[i])),names);
    check(label+" AX controls",buttons.length===3*amounts.length&&buttons.every((line,i)=>line.includes(amounts[Math.floor(i/3)])),buttons);
    if(announced){
      const status=await p.locator(".weekly-report-page__announcement").textContent();
      check(label+" live region",status.includes(announced),status);
      const active=await p.evaluate(()=>{const el=document.activeElement,r=(el.querySelector(".weekly-report-page__input")||el).getBoundingClientRect();return [el.closest("article")?.id,el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))];});
      check(label+" focus",active[0]==="weekly-conclusion-"+focus&&active[1],active);
    }
  };
  await verify("original",[a,b,c]);
  await rows.first().locator('[data-order="down"]').press("Enter");await verify("move",[b,a,c],a,1);
  await rows.nth(1).locator('[data-order="up"]').press("Enter");await verify("restore",[a,b,c],a,0);
  await rows.first().locator(".weekly-report-page__order button").last().press("Enter");await verify("remove",[b,c],a,0);
  await rows.first().locator(".weekly-report-page__order button").last().press("Enter");await verify("next",[c],b,0);
}
