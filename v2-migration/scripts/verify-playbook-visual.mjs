// Run in either local preview. Only the existing synthetic intent-qa fixtures are used.
import {chromium} from "@playwright/test";
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import assert from "node:assert/strict";
const port=process.argv[2]||"4284";
assert.ok(["4284","4184"].includes(port));
const base="http://127.0.0.1:"+port;
const id=readFileSync(".next/BUILD_ID","utf8").trim();
const dir="build/visual-journey/"+id;
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch();
const checks=[];
const errors=[];
async function journey(label,width,en,work){
  const height=width===320?568:width===390?844:940;
  const page=await browser.newPage({viewport:{width,height},locale:en?"en-US":"ko-KR",hasTouch:width<500,isMobile:width<500,serviceWorkers:"block"});
  await page.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
  page.on("pageerror",e=>errors.push([label,e.message.slice(0,150)]));
  page.on("dialog",dialog=>dialog.accept());
  page.setDefaultTimeout(8200);
  const prefix=(en?"en":"ko")+"-"+width+"-"+label;
  const $=s=>page.locator(s).first();
  const button=name=>page.getByRole("button",{name,exact:typeof name==="string"}).first();
  const check=(key,ok)=>{checks.push({prefix,key,ok:!!ok});assert.ok(ok,prefix+" "+key);};
  const tick=async()=>{await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});};
  const go=async path=>{await page.goto(base+(en?"/en":"")+path,{waitUntil:"networkidle"});await tick();};
  const key=async b=>{await b.press("Enter");await tick()};
  const read=async()=>page.locator("body").innerText();
  const capture=async(name,element)=>{
    await tick();
    const size=await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);
    check(name+" viewport "+size.join("/"),Math.max(...size)<=width+1);
    const path=dir+"/"+prefix+"-"+name+".png";
    if(element)await element.screenshot({path,animations:"disabled"});
    else await page.screenshot({path,animations:"disabled"});
  };
  const upload=async (name,file)=>{
    const pending=page.waitForEvent("filechooser");
    await key(button(name));
    await (await pending).setFiles(resolve("../../intent-qa",file));
    await tick();
  };
  try{
    await work({page,$,button,check,go,key,read,capture,upload,tick});
  }catch(e){
    console.error(prefix,e.message.slice(0,420));
    errors.push([prefix,e.message.slice(0,220)]);
    await page.screenshot({path:dir+"/"+prefix+"-error.png"});
    writeFileSync(dir+"/"+prefix+"-error.txt",await read());
  }finally{
    await page.close();
    console.log(prefix,checks.filter(c=>c.prefix===prefix&&c.ok).length,"checks");
  }
}
try{
  if(!process.env.DEEP_ONLY)for(const [width,en] of [[1440,false],[320,true],[390,false],[1440,true]]){
    for(const google of [false,true])await journey(google?"google":"meta",width,en,async({page,$,go,button,key,check,capture,read,tick})=>{
      await go("");
      if(google)await key(button(en?"Google terms":"구글 검색어"));
      const chart=$("figure");
      check("preview totals",(await chart.innerText()).includes(google?"94.5 → 52.5":"224 → 182"));
      await capture("home");
      const bar=$('[data-placement="guided-chart-'+(google?"google":"meta")+'-0"]');
      if(width<500)await bar.tap();else await key(bar);
      const scope=$("[data-explorer]");
      await scope.waitFor();
      check("same data",(await scope.innerText()).includes(google?"63 → 21":"84 → 42"));
      await capture("plot",scope);
      await key($('[data-signal="'+(google?"ctr":"hook")+'"]'));
      const days=scope.locator("button[aria-label*='2026-11']");
      await days.nth(3).waitFor();
      check("paired days",await days.count()===7);
      await key(days.nth(3));
      const body=await read();
      check("daily evidence",body.includes("2026-11-12")&&body.includes(google?"50 ÷ 2,500":"800 ÷ 4,000"));
      await capture("dates",scope);
      if(google){
        await key($("[data-connect-practice]"));
        await page.getByRole("radiogroup").first().waitFor();
        check("query scope",(await read()).includes(en?"Not specific to this ad":"개별 광고로는 연결되지 않아요"));
        await capture("queries",$("[data-diagnosis]"));
        await key(button(en?/^Offered$/:/^판매해요$/));
      }else await key($('[data-draft="true"] button'));
      const next=button(en?"See example results":"다음 주 예시 결과 보기");
      await next.waitFor();
      await capture("action",$("[data-diagnosis]"));
      await key(next);
      const table=$("table");
      await table.waitFor();
      check("variant cost",(await table.innerText()).includes(google?"+33.33%":"-40%"));
      const controls=page.getByRole("group",{name:en?"Comparison metric":"비교 지표"});
      await key(controls.getByRole("button").nth(1));
      check("weekly chart changed",await controls.getByRole("button").nth(1).getAttribute("aria-pressed")==="true");
      await key(controls.getByRole("button").first());
      await capture("week",$("[data-diagnosis]"));
      check("sample isolation",await page.evaluate(()=>!localStorage.getItem("gop:learning:decisions:1")));
      await tick();
    });
  }
  if(!process.env.DEEP_ONLY)for(const width of [390,1440])for(const meta of [true,false])await journey(meta?"meta-csv":"google-csv",width,false,async({page,$,go,button,key,check,capture,upload,read})=>{
    const label=name=>page.getByLabel(name,{exact:typeof name==="string"}).first();
    const slug="/blog/ad-performance-diagnosis";
    await go(slug);
    if(meta)await capture("entry",$('aside[aria-label="이 글을 내 광고에 적용하기"]'));
    await upload("메타·구글 CSV 열기",meta?"meta-video.csv":"google-ads.csv");
    await $("[data-explorer]").waitFor();
    check("CSV recognized",!(await read()).includes("실습 데이터 ·"));
    await key($('[data-signal="ctr"]'));
    await key($('[data-explorer] button[aria-label*="2026-11"]'));
    await capture("chart",$("[data-explorer]"));
    if(!meta){
      await upload("검색어 CSV 연결","google-terms.csv");
      await key(button(/조건이 같아요/));
      await key(button("판매해요"));
    }else await key(button("소재 시험안 만들기"));
    if(meta)await label("상품명").fill("도시락통");
    await label("상품 페이지에서 확인한 조건 한 줄").fill(meta?"한 손으로 여는 뚜껑":"15인치 노트북 수납 가능");
    const draft=await label(meta?"해당 컷에 넣을 자막":"시험할 제목").inputValue();
    check("editable suggestion",draft===(meta?"도시락통 · 한 손으로 여는 뚜껑":"15인치 노트북 가방"));
    await label(/새 문구의 조건/).press("Space");
    await key(button("다음 주 비교 설정"));
    await label("이번에 해볼 일").fill("입찰과 예산은 유지");
    await key(button("다음 주 비교 저장"));
    await page.getByText(/이 브라우저에 기준 저장됨/).first().waitFor();
    await go(slug);
    await upload("지난 질문에 새 CSV 넣기",meta?"meta-video-next.csv":"google-next.csv");
    await key(button(/같은 대상이에요/));
    const id=meta?"91103":"870003";
    await key(button(new RegExp("문구 일치.*"+id+" 대조")));
    const box=label(/다른 ID로 시험/).locator("xpath=ancestor::section[1]");
    const text=await box.innerText();
    check("review",text.includes("지난 시행안")&&text.includes(draft)&&text.includes("입찰과 예산은 유지")&&text.includes(meta?"40%":"33.33%"));
    await capture("review",box);
  });
  for (const width of [320,1440])for(const [slug,name] of [["budget-allocation-tool-guide","budget"],["creative-attribute-regression","attribute"],["ad-creative-testing","fatigue"]]){
    await journey(name,width,false,async({page,$,go,key,check,capture,tick})=>{
      await go("/blog/"+slug);
      await key($('button[data-placement="article_inline"]:visible'));
      const card=$(".result-action-card");
      await card.waitFor();
      if(name==="fatigue"){
        await key($(".result-share__picker button"));
        await $(".share-scope").waitFor();
        check("status members",(await $(".share-scope").innerText()).includes("cr_"));
      }else {
        const first=$("[data-result-plot] button");
        await key(first);
        if(name==="budget"){
          check("channel focus",await page.evaluate(()=>!!document.activeElement.dataset.budgetRow));
        }else {
          check("coefficient and interval",(await $("[data-result-plot]").innerText()).includes("95% CI"));
          const plot=$("canvas[data-plot-ready]:visible");
          await key(plot);
          await page.keyboard.press("ArrowRight");
          const dialog=$("dialog.chart-inspection[open]");
          await dialog.waitFor();
          check("two points",(await dialog.locator("section").count())===2);
          await page.keyboard.press("Escape");
          await tick();
          check("focus return",await plot.evaluate(c=>document.activeElement===c));
          await plot.click({position:{x:Math.round((await plot.boundingBox()).width*.57),y:94}});
          await dialog.waitFor();
          await page.keyboard.press("Escape");
        }
      }
      await capture("evidence",card);
    });
  }
}finally{
  await browser.close();
  writeFileSync(dir+"/journey.json",JSON.stringify({port,id,checks,errors},null,2));
  console.log(id,checks.length,"checks",errors.length,"errors");
  if(errors.length)process.exitCode=1;
}
