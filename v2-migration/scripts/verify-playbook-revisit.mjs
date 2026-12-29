import {chromium} from "@playwright/test";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";

const root="http://127.0.0.1:4284";
const dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch(),checks=[];
const rows=["date,group,conversions",...Array.from({length:24},(_,i)=>["1","0"].map((g,k)=>
  ["2026-12-"+String(i+1).padStart(2,"0"),g,100+i%3+(i>=12?(k?-20:20):0)].join(","))).flat()];
const prices=(spend,revenue)=>["date,holdout_group,numerator,denominator,spend,revenue_d7",
  "2026-12-09,exposed,100,1000,0,0","2026-12-09,holdout,100,1000,0,0",...[10,11].flatMap(day=>[
    "2026-12-"+day+",exposed,200,1000,"+spend+","+revenue,"2026-12-"+day+",holdout,100,1000,0,0"])];
for(const [lang,width] of [["ko",320],["en",1440],["en",320],["ko",1440]]){
  const en=lang==="en",base=root+(en?"/en":""),url=base+"/tools/incrementality";
  const page=await browser.newPage({viewport:{width,height:width===320?568:900},isMobile:width===320,hasTouch:width===320,serviceWorkers:"block"});
  page.setDefaultTimeout(4200);
  await page.route("**/*",r=>new URL(r.request().url()).origin===root?r.continue():r.abort());
  const check=(key,ok,actual)=>{
    checks.push({lang,width,key,pass:!!ok,actual});
    if(!ok)console.log("FAIL",lang,width,key,JSON.stringify(actual)?.slice(0,200));
  };
  page.on("pageerror",e=>check("browser error",false,e.message));
  const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(1)))));
  const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
  const open=async()=>{
    await page.goto(url,{waitUntil:"networkidle"});
    await page.evaluate(()=>{window.testLog=[];window.gtag=(...args)=>window.testLog.push(args);});
  };
  const card=page.locator("#tab-incr .result-action-card"),project=card.locator("[data-project-return]");
  const stats=card.locator(".result-action-card__stats"),history=page.locator("#wr-history");
  const setup=page.locator(".incr-prepost-setup select:visible");
  const values=()=>setup.evaluateAll(items=>items.map(el=>el.value));
  const upload=async(data)=>{
    await page.locator("#tab-incr input[type=file]").first().setInputFiles({name:"private-file.csv",mimeType:"text/csv",buffer:Buffer.from(data.join("\n"))});
    await page.locator("[data-incr-feedback]:focus").first().waitFor();
    await settle();
  };
  const enter=async()=>{
    await project.press("Enter");
    await page.waitForURL(base+"/weekly-review#wr-history");
    await history.locator("button").first().waitFor();
    await settle();
  };
  for(const method of ["on","off"]){
    try{
      await open();
      const tab=page.locator("#incrementality-tab-"+method);
      await tab.press("Enter");await upload(rows);
      for(const [i,v] of [[1,"2026-12-13"],[3,"0"],[4,"1"]])await setup.nth(i).selectOption(v);
      await tab.focus();await settle();
      const ref=await stats.innerText();
      check(method+" initial",ref.includes("+40.0")&&ref.includes("+480.0"),ref);
      for(const way of ["back","start","return"]){
        await enter();
        const summary=await history.innerText();
        check(method+" "+way+" guidance",/그룹 배정|assignment/.test(summary)&&await fits()&&await history.locator('a[href$="/start"]').count()===1,summary);
        if(way==="return"){
          await history.locator("button").first().press("Enter");
        }else{
          if(way==="start"){
            await history.locator('a[href$="/start"]').press("Enter");await page.waitForURL(base+"/start");
            await page.goBack();await history.locator("button").first().waitFor();
          }
          await page.goBack();
        }
        await page.waitForURL(url);await stats.waitFor();await settle();
        const target=way==="return"?".declared-conditions__open":"[data-project-return]";
        await page.locator("#tab-incr "+target+":focus").waitFor();
        const text=await stats.innerText();
        check(method+" "+way+" result and focus",text===ref&&await tab.getAttribute("aria-selected")==="true"&&await fits(),text);
        if(way==="return"&&method==="on")await page.screenshot({path:dir+"/"+lang+"-"+width+"-return.png"});
      }
      await page.locator("#tab-incr .report-context__edit").press("Enter");await setup.first().waitFor();
      const restored=await values();
      check(method+" inputs",JSON.stringify(restored)===JSON.stringify(["conversions","2026-12-13","group","0","1"]),restored);
      const dialog=page.getByRole("dialog").last();
      const pending=page.waitForEvent("filechooser");
      await dialog.getByRole("button",{name:/CSV 변경|Change CSV/}).press("Enter");
      await (await pending).setFiles({name:"private-file.csv",mimeType:"text/csv",buffer:Buffer.from(rows.join("\n").replace(",1,100",",1,108"))});
      await page.locator("[data-incr-feedback]:focus").first().waitFor();await settle();
      const reset=await values();
      check(method+" new file",JSON.stringify(reset)===JSON.stringify(["conversions","","group","",""])&&!await card.count(),reset);
      const privateData=await page.evaluate(()=>JSON.stringify([window.testLog,location.href,history.state]));
      check(method+" privacy",!/private-file|2026-12-13|selectedTreatment|selectedControl|group=|conversions,/.test(privateData));
    }catch(e){check(method+" exception",false,e.message.slice(0,320));}
  }
  try{
    await page.goto(base+"/weekly-review#wr-history",{waitUntil:"networkidle"});
    check("direct start",!await history.locator("button").count()&&await history.locator('a[href$="/start"]').count()===1,await history.innerText());
    await open();
    for(const [name,spend,rev,label,message] of [
      ["equal","100000","200000","1.00×",/같습니다|equals ad spend/],
      ["grouped",'"100,000"',"200000","1.00×",/같습니다|equals ad spend/],
      ["above","100000","200100",">1.00×",/큽니다|exceeds ad spend/],
      ["below","100000","199900","<1.00×",/작습니다|below ad spend/],
      ["invalid",'"1,00,00"',"200000","",/3행 · spend|row 3 · spend/],
      ["missing","100000","","",/3행 · revenue_d7|row 3 · revenue_d7/],
      ["zero","100000","0","0.00×",/작습니다|below ad spend/],
      ["recovery","100000","400000","2.00×",/큽니다|exceeds ad spend/],
    ]){
      await upload(prices(spend,rev));
      const fields=page.locator("select.map-select:visible");
      await fields.first().selectOption("2026-12-10");await fields.last().selectOption("2026-12-11");await settle();
      const validate=text=>message.test(text)&&text.includes("200")&&!/NaN|Infinity/.test(text)&&
        (label?text.includes(label):/iROAS 산출 불가|iROAS unavailable/.test(text)&&!/\d+\.\d+×/.test(text));
      const evidence=text=>text.split("\n").filter(x=>/iROAS|×|광고비|ad spend|200/.test(x)).slice(0,8);
      const detail=await card.innerText();
      check(name+" card",validate(detail)&&await fits(),evidence(detail));
      const preview=card.getByRole("button",{name:/보고서 미리보기|Preview my report/}).first();
      await preview.press("Enter");
      const dialog=page.getByRole("dialog").last();
      const report=await dialog.innerText();
      check(name+" preview",validate(report),evidence(report));
      await page.keyboard.press("Escape");await dialog.waitFor({state:"hidden"});await settle();
    }
  }catch(e){check("holdout exception",false,e.message.slice(0,350));}
  await page.close();
  writeFileSync(dir+"/revisit.json",JSON.stringify(checks,null,2));
}
await browser.close();
console.log(checks.filter(c=>c.pass).length+"/"+checks.length);
if(checks.some(c=>!c.pass))process.exitCode=1;
