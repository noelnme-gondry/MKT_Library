// Local, synthetic fixtures only. No export, account actions or external requests.
import { chromium } from "@playwright/test";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const root="http://127.0.0.1:4284",dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const checks=[], browser=await chromium.launch();
const cases=[[false,320],[true,320],[false,390],[true,390],[false,1440],[true,1440]];
for(const [en,width] of cases){
  const lang=en?"en":"ko",url=root+(en?"/en":"")+"/tools/experiment-analysis";
  const page=await browser.newPage({viewport:{width,height:width===320?568:890},hasTouch:width<600,isMobile:width<600,serviceWorkers:"block"});
  page.setDefaultTimeout(5500);
  await page.route("**/*",r=>new URL(r.request().url()).origin===root?r.continue():r.abort());
  const check=(test,pass,actual)=>{
    checks.push({lang,width,test,pass:Boolean(pass),actual});
    if(!pass)console.log("FAIL",lang,width,test,JSON.stringify(actual)?.slice(0,138));
  };
  page.on("pageerror",e=>check("browser exception",false,e.message.slice(0,144)));
  const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(1)))));
  const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
  const snap=async(el,name)=>{
    if(width!==320)return;
    await el.evaluate(node=>node.scrollIntoView({block:"center",behavior:"instant"}));
    await settle();
    await page.screenshot({path:dir+"/"+lang+"-cross-"+name+".png",animations:"disabled"});
  };
  const pp=en?" pp":"%p";
  const panel=page.locator("#ab-primary-panel");
  try{
    await page.goto(url,{waitUntil:"networkidle"});
    const power=page.locator("#s-powercurve");
    const rate=power.locator("input").first();
    const names=await power.locator("input,select").evaluateAll(nodes=>nodes.map(el=>el.labels?.[0]?.textContent));
    check("three curve labels",names.length===3&&names.every(Boolean),names);
    for(const value of ["","0","100","0.001","5.003"]){
      await rate.fill(value);await settle();
      const error=await rate.evaluate(el=>el.getAttribute("aria-invalid")==="true"&&document.getElementById(el.getAttribute("aria-describedby"))?.textContent);
      check("invalid curve "+value,error&&error.includes("99.99")&&await power.getByRole("alert").count()===1&&
        !await power.locator("canvas,[role=img],.figure-png-button").count()&&await fits(),error);
    }
    await rate.fill("5");await settle();
    const summary=await power.locator("canvas").evaluate(el=>document.getElementById(el.getAttribute("aria-describedby"))?.textContent);
    check("chart restored",summary?.includes("MDE")&&summary.includes("200,000")&&await power.getByRole("img").count()===1&&await power.locator(".figure-png-button").count()===1&&await fits(),summary);
    await power.locator("select").last().selectOption("0.90");await settle();
    check("summary follows power",summary!==await power.locator("#ab-pc-summary").innerText(),await power.locator("#ab-pc-summary").innerText());
    await page.getByText(en?"Manual readout":"수동 결과 판독",{exact:true}).first().press("Enter");
    const fields=page.locator(".ab-form-grid-2col:has(.ab-arm-title) input:visible");
    const update=async values=>{
      for(const [i,v] of values.entries())if(await fields.nth(i).inputValue()!==v)await fields.nth(i).fill(v);
      await settle();
    };
    const manual=page.locator("#ab-an-result .ab-result-block").first();
    await update(["10","0","10","4"]);
    let text=await manual.innerText();
    check("manual sparse",text.includes("Fisher")&&text.includes("0.0867")&&!/0\.0253|z-score/.test(text)&&/정규근사|normal approximation/.test(text)&&await fits(),text);
    await update(["1000","100","1000","120"]);text=await manual.innerText();
    check("manual normal",text.includes("z-test")&&text.includes("0.1529"),text);
    await page.getByText(en?"Average value":"평균값 (CPR·ARPPU·매출)",{exact:true}).first().press("Enter");
    const means=page.locator("#ab-anc-result");
    for (const [a,b] of [["1000","1200"],["1200","1000"],["0.1","0.2"]]){
      const sd=a==="0.1"?"0.01":"100";
      await update(["1000",a,sd,"1000",b,sd]);
      const mean=await means.innerText(),inc=Number(a)<Number(b);
      const fractional=a!=="0.1"||(/0\.1.*0\.2/.test(mean)&&mean.includes("0.01")&&mean.includes("100.00%")&&/0\.09\d+/.test(mean)&&/0\.10\d+/.test(mean));
      check("Welch "+a+" to "+b,mean.includes("CPR")&&(inc?/유의한 증가|significant increase/i:/유의한 감소|significant decrease/i).test(mean)&&
        !/개선|악화|improvement|decline/i.test(mean)&&mean.includes("<0.0001")&&fractional&&await fits(),mean);
      if(a==="0.1")await snap(means,"mean");
    }
    await page.locator("#ab-primary-tab-readout").press("Enter");
    let seq=0;
    const send=async(rows,named=false)=>{
      const csv=[(named?"arm_id,":"")+"is_control,numerator,denominator",...rows].join("\r\n");
      const name="synthetic-"+(++seq)+".csv";
      await page.locator('input[type=file]').first().setInputFiles({name,mimeType:"text/csv",buffer:Buffer.from("\ufeff"+csv)});
      return name;
    };
    const errors=[
      [["1,100,1000","unknown,950,1000"],"is_control"],[["1,100,1000",",950,1000"],"is_control"],
      [["1,100,1000","0,100.9,1000"],"numerator"],[["1,100,1000","0,100,1000.5"],"denominator"],
      [["1,100,1000","0,100,0"],"denominator"],[["1,100,1000","0,1001,1000"],"numerator"],
      [["1,100,1000","0,125,1000","1,100,1000","0,125,1000"],"is_control",false,3],
      [["A,1,100,1000","B,0,125,1000","A,1,100,1000","B,0,125,1000"],"arm_id",true,3],
      [["A,1,50,500","A,1,45,500","B,0,125,1000"],"arm_id",true],
      [["A,1,100,1000",",0,125,1000"],"arm_id",true],
      [["A,1,100,1000","A,0,125,1000"],"arm_id",true],
      [["A,1,100,1000","B,1,125,1000","C,0,20,1000"],"arm_id",true],
    ];
    const alert=page.locator(".csv-upload-error:visible").first();
    for(const [rows,key,named=false,row=2] of errors){
      await send(rows,named);
      await alert.waitFor();await settle();
      const msg=await alert.innerText();
      const repeated=rows.length>2&&rows[1].startsWith("A,")||row===3;
      check("refused "+rows.join("|"),msg.includes(key)&&msg.includes(en?"Data row "+row:"데이터 "+row+"행")&&
        (!repeated||/독립된 표본|independent observations/.test(msg))&&!await panel.locator("#s-readout-sig, #ab-bar, #s-readout-mass, .result-action-card, .figure-png-button").count()&&await fits(),msg);
      if(named&&row===3)await snap(alert,"duplicate");
    }
    const openSettings=async()=>{
      await panel.locator(".report-context__edit").press("Enter");
      await page.getByRole("dialog").locator("input[type=file]").first().waitFor({state:"attached"});
    };
    const close=async()=>{
      await page.keyboard.press("Escape");await page.getByRole("dialog").first().waitFor({state:"hidden"});await settle();
    };
    const swap=async(rows,named=false)=>{
      await openSettings();
      const name=await send(rows,named);
      await panel.locator(".report-context__line").filter({hasText:name}).waitFor();
      await close();
      return panel.locator("#s-readout-sig").innerText();
    };
    const preview=async(test,fn)=>{
      const btn=panel.getByRole("button",{name:/보고서 미리보기|Preview my report/}).first();
      await btn.press("Enter");
      const dlg=page.getByRole("dialog").last();
      const txt=await dlg.innerText();
      check(test,fn(txt)&&await dlg.evaluate(el=>el.scrollWidth<=el.clientWidth+1),txt.slice(0,920));
      if(test==="mixed preview")await snap(dlg.locator("dl").first(),"preview");
      await close();
      check(test+" focus",await btn.evaluate(el=>el===document.activeElement));
    };
    const good=["A,1,100,1000","B,0,125,1000"];
    const name=await send(good,true);
    const sig=panel.locator("#s-readout-sig");
    await sig.waitFor();text=await sig.innerText();
    check("recovered",text.includes("0.0769")&&!await alert.count()&&await fits(),text.slice(0,368));
    await openSettings();
    for(const rows of [[...good,...good],["A,1,100,1000","B,unknown,950,1000"]]){
      await send(rows,true);await alert.waitFor();await settle();
      const message=await alert.innerText();
      const prev=await sig.textContent();
      check("replacement rejected "+rows.length,/기존 결과|Previous results/.test(message)&&prev.includes("0.0769")&&!prev.includes("0.0124")&&
        (await panel.locator(".report-context__line").textContent()).includes(name),message);
    }
    await close();
    await preview("preserved preview",txt=>txt.includes("0.0769")&&!txt.includes("0.0124"));
    text=await swap(["1,0,10","0,4,10"]);
    check("CSV sparse",text.includes("Fisher")&&text.includes("0.0867")&&!/0\.0253|NaN|Infinity/.test(text)&&/보류|Inconclusive/.test(text)&&await fits(),text);
    await snap(sig.locator(".result-action-card__stats"),"sparse");
    await preview("sparse preview",txt=>txt.includes("0.0867")&&txt.includes("Fisher")&&/정규근사|normal approximation/.test(txt)&&!/NaN|Infinity/.test(txt));
    text=await swap(['Y,100,"1,000"','no,120,"1,000"']);
    check("CSV normal",text.includes("0.1529")&&text.includes("z-test")&&await fits(),text);
    for(const [a,b,expected] of [[0,10,"+1.00"+pp],[0,0,"0.00"+pp],[10,0,"-100.00%"]]){
      text=await swap(["1,"+a+",1000","0,"+b+",1000"]);
      check("CSV "+a+" to "+b,text.includes(expected)&&!(/NaN|Infinity/.test(text))&&(a||/계산할 수 없|undefined/.test(text))&&await fits(),text);
    }
    text=await swap(["A,1,0,1000","B,0,10,1000","C,0,0,1000"],true);
    const mass=await panel.locator("#s-readout-mass").innerText();
    check("zero mass",mass.includes("+1.00"+pp)&&mass.includes("Fisher")&&!/NaN|Infinity/.test(mass+text)&&await fits(),mass);
    await preview("zero preview",txt=>txt.includes("+1.00"+pp)&&!/NaN|Infinity/.test(txt)&&/계산할 수 없|undefined/.test(txt));
    await swap(["A,1,100,1000","B,0,300,1000","C,0,3,1000"],true);
    await preview("mixed preview",txt=>["15.15%","30.00%","0.30%","+20.00"+pp,"-9.70"+pp,"Holm","<0.0001"].every(s=>txt.includes(s))&&!/아래 Holm|table below/.test(txt));
    await page.goto(url+"?example=1",{waitUntil:"networkidle"});
    await panel.locator("#s-readout-mass").waitFor();
    check("built-in daily demo preserved",/Variant A/.test(await panel.innerText())&&await fits());
  }catch(e){
    check("exception",false,e.message.slice(0,400));
    console.log((await page.locator("body").innerText()).slice(-700));
  }finally{await page.close();}
  writeFileSync(dir+"/ab-crosscheck.json",JSON.stringify(checks,null,2));
  if(process.env.AB_FIRST==="1")break;
}
await browser.close();
console.log(checks.length,"checks",checks.filter(x=>!x.pass).length,"failures");
if(checks.some(x=>!x.pass))process.exitCode=1;
