import {chromium} from "@playwright/test";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
const root="http://127.0.0.1:4284",dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const checks=[],browser=await chromium.launch();
for (const [en,width] of [[false,320],[true,390],[true,1440],[false,1440]]){
  const lang=en?"en":"ko",pre=en?"/en":"";
  const check=(test,pass,actual)=>{
    checks.push({lang,width,test,pass:!!pass,actual});
    if(!pass)console.log("FAIL",lang,width,test);
  };
  const page=await browser.newPage({viewport:{width,height:width===320?568:890},hasTouch:width<600,isMobile:width<600,serviceWorkers:"block"});
  page.setDefaultTimeout(14500);
  page.on("pageerror",e=>check("page error",false,e.message.slice(0,160)));
  await page.route("**/*",r=>new URL(r.request().url()).origin===root?r.continue():r.abort());
  const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(1)))));
  const fits=()=>page.evaluate(()=>innerWidth===document.documentElement.scrollWidth);
  const snap=async(el,name)=>{
    if(width<600){
      await el.evaluate(node=>{document.activeElement?.blur();node.scrollIntoView({behavior:"instant",block:"center"});});
      await settle();
      await page.screenshot({path:dir+"/"+lang+"-ab-"+name+".png",animations:"disabled"});
    }
  };
  try{
    await page.goto(root+pre+"/tools/experiment-analysis",{waitUntil:"networkidle"});
    const budget=page.locator("#ab-plan-budget-result");
    const costs=budget.locator("xpath=preceding-sibling::div[1]").locator("input");
    const baseline=page.locator("#ab-primary-panel input[type=number]").first();
    const price=async(a,b)=>{
      if(await costs.first().inputValue()!==a)await costs.first().fill(a);
      if(await costs.last().inputValue()!==b)await costs.last().fill(b);
      await settle();return budget.innerText();
    };
    const names=els=>els.evaluateAll(nodes=>nodes.map(n=>n.labels?.[0]?.textContent||""));
    check("participant labels",(await names(costs)).every(x=>/참여자|participant/.test(x)),await names(costs));
    const total=async(test,a,b,value)=>{
      const text=await price(a,b);
      check(test,text.includes(value)&&await fits(),text);
    };
    await total("blank B","1000","","62,470,000");
    await total("zero B","1000","0","31,235,000");
    await total("equal prices","1000","1000","62,470,000");
    await total("zero A","0","1000","31,235,000");
    for(const [a,b] of [["1000","-2000"],["-2000","1000"],["","1000"]]){
      const text=await price(a,b);
      check("invalid cost "+a+"/"+b,!await budget.locator(".ab-stats-grid").count()&&
        (a===""?/A의 참여자|cost per participant for A/.test(text):/0 이상|zero or more/.test(text))&&await fits(),text);
    }
    await price("1000","1000");await baseline.fill("95");await settle();
    const invalidDesign=await budget.innerText();
    check("distinguishes invalid design",!await budget.locator(".ab-stats-grid").count()&&/설계 조건|Fix the design/.test(invalidDesign),invalidDesign);
    await baseline.fill("5");await total("restored budget","1000","1000","62,470,000");
    await snap(costs.first(),"budget");
    await page.getByText(en?"Manual readout":"수동 결과 판독",{exact:true}).first().press("Enter");
    const fields=page.locator(".ab-form-grid-2col:has(.ab-arm-title) input:visible");
    const binary=page.locator("#ab-an-result");
    const update=async(values)=>{
      for(let i=0;i<values.length;i++)if(await fields.nth(i).inputValue()!==values[i])await fields.nth(i).fill(values[i]);
      await settle();
    };
    const checkNames=async(n)=>{
      const labels=await names(fields);
      check("accessible inputs "+n,labels.length===n&&new Set(labels).size===n&&labels.every((x,i)=>x.startsWith(i<n/2?"A":"B")),labels);
    };
    await checkNames(4);
    const parse=async(a,b,nA="1000",nB="1000")=>{
      await update([nA,a,nB,b]);
      return binary.locator(".ab-stat").evaluateAll(nodes=>Object.fromEntries(nodes.map(node=>[node.children[0].innerText,node.children[1].innerText])));
    };
    const base=await parse("100","100");
    const sci=await parse("1e2","100","1e3");
    check("1e2 = 100",JSON.stringify(base)===JSON.stringify(sci)&&JSON.stringify(sci).includes("10.00% / 10.00%"),sci);
    for (const [i,value] of [[1,"100.9"],[1,"1000.5"],[1,"1001"],[2,"0"],[3,"-3"],[3,""],[0,"9007199254740992"]]){
      const values=["1000","100","1000","100"];values[i]=value;
      await update(values);
      const reason=await fields.nth(i).evaluate(el=>el.getAttribute("aria-invalid")==="true"&&document.getElementById(el.getAttribute("aria-describedby"))?.textContent);
      check("blocked "+i+" "+value,reason&&!await binary.locator(".ab-result-split").count()&&await binary.getByRole("alert").count()===1&&await fits(),reason);
      if(value==="100.9")await snap(fields.nth(1),"invalid");
    }
    for(const a of ["0","100","1000"]){
      const data=await parse(a,a), text=JSON.stringify(data);
      check("tie "+a,/우세 방향 없음|No directional preference/.test(text)&&text.includes("50.00%")&&!/NaN|Infinity/.test(text)
        &&(a!=="0"||/기준 전환율 A가 0%|undefined because A/.test(text)),data);
    }
    for(const [a,b,arm,p] of [["100","120","B","92.32%"],["120","100","A","7.68%"]]){
      const data=await parse(a,b), text=JSON.stringify(data);
      check("mirror "+arm,text.includes(p)&&text.includes(arm+(en?" favored (moderate evidence)":" 우세 (보통 증거)")),data);
    }
    const up=await parse("0","10");
    const text=JSON.stringify(up);
    const pp=en?" pp":"%p";
    check("zero to ten",text.includes("0.00% / 1.00%")&&text.includes("+1.00"+pp)&&/기준 전환율 A가 0%|undefined because A/.test(text)
      &&!text.includes("NaN")&&await fits(),up);
    check("CI units",Object.entries(up).filter(([k])=>/신용구간|credible interval/.test(k)).filter(([,v])=>(v.match(/%/g)||[]).length===2).length===2
      &&up[en?"Absolute difference 95% CI":"절대 차이 95% CI"]?.split(pp).length===3);
    await snap(binary.locator(".ab-result-block").first(),"zero");
    const down=await parse("10","0");
    check("ten to zero",JSON.stringify(down).includes("-100.00%")&&JSON.stringify(down).includes("-1.00"+pp),down);
    await page.getByText(en?"Average value":"평균값 (CPR·ARPPU·매출)",{exact:true}).first().press("Enter");
    await checkNames(6);
    const means=page.locator("#ab-anc-result");
    for(const n of ["1","100.9","","9007199254740992"]){
      await update([n,"34","2","100","41","2"]);
      check("Welch n "+n,!await means.locator(".ab-result-split").count()&&await fields.first().getAttribute("aria-invalid")==="true");
    }
    await update(["100","0","2","100","41","2"]);
    check("Welch restored",await means.locator(".ab-result-split").isVisible()&&!/NaN|Infinity/.test(await means.innerText())&&await fits());
    if(width<600){
      await page.goto(root+pre+"/blog/ad-creative-testing",{waitUntil:"networkidle"});
      await page.locator('#blog-practice button[type="submit"]').press("Enter");
      await page.locator(".creative-control-room__queue").waitFor();
      const target=pre+"/tools/experiment-analysis";
      const handoff=page.locator('a[href="'+target+'"]:visible').last();
      await handoff.waitFor();
      const caption=await handoff.innerText();
      await handoff.press("Enter");
      await page.waitForURL(url=>url.pathname===target);
      await page.getByText(en?"Manual readout":"수동 결과 판독",{exact:true}).first().press("Enter");
      await binary.waitFor();
      const restored=await parse("1e2","100");
      check("creative example to manual readout",JSON.stringify(restored)===JSON.stringify(base),caption);
    }
  }catch(e){check("exception",false,e.message.slice(0,280));console.log(lang,width,e.message.slice(0,145));}
  finally{await page.close();}
}
await browser.close();
writeFileSync(dir+"/experiment.json",JSON.stringify(checks,null,2));
console.log(checks.length,"checks",checks.filter(x=>!x.pass).length,"failures");
if(checks.some(x=>!x.pass))process.exitCode=1;
