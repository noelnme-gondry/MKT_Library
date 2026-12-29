// Local preview only. No checkout, writes to the server or actual account data.
import {chromium} from "@playwright/test";
import {readFileSync, mkdirSync, writeFileSync} from "node:fs";
import {monitorFile} from "./playbook-monitor-fixture.mjs";
const host="http://127.0.0.1:4284";
const dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const baseline=!!process.env.BASELINE;
const checks=[], browser=await chromium.launch();
for (const [lang,width] of [["ko",320],["en",1440],["en",320],["ko",1440]]) {
  const mobile=width===320, en=lang==="en", tr=(ko,eng)=>en?eng:ko;
  const path=tr("","/en"), home=host+(path||"/"), shelf=host+path+"/start";
  const p=await browser.newPage({viewport:{width,height:mobile?568:900},hasTouch:mobile,isMobile:mobile,
    locale:tr("ko-KR","en-US"),serviceWorkers:"block"});
  p.setDefaultTimeout(25000);
  await p.route("**/*",r=>new URL(r.request().url()).origin===host&&r.request().method()==="GET"?r.continue():r.abort());
  const check=(key,pass,actual)=>{
    checks.push({lang,width,key,pass:!!pass,actual});
    if(!pass)console.log("FAIL",lang,width,key,JSON.stringify(actual)?.slice(0,132));
  };
  p.on("pageerror",error=>check("runtime",false,error.message));
  const main=p.locator("main"), read=()=>main.innerText();
  const btn=(ko,eng)=>p.getByRole("button",{name:tr(ko,eng),exact:true}).first();
  const next=btn("7일 뒤 결과 보기","See the next week");
  const drill=btn("이 대상의 2주 지표 분해","Break down two weeks");
  const search=p.getByLabel(/^(분석 검색|Search analyses)$/);
  const example=btn("지출 이상 감지 예시","Spend alert example");
  const goal=main.locator('[data-shelf-filter="performance"]');
  const settle=()=>p.waitForTimeout(310);
  const act=async el=>{
    await el.evaluate(node=>node.scrollIntoView({block:"center",behavior:"instant"}));
    if(mobile)await el.tap();else await el.press("Enter");
  };
  const start=async()=>{
    await p.goto(shelf,{waitUntil:"networkidle"});
    await search.fill("CPRR");await act(goal);await act(example);
    await p.waitForURL(home);await drill.waitFor();
    await act(main.getByRole("button",{name:/91073/}).first());
  };
  const fits=async key=>check(key,await p.evaluate(w=>document.documentElement.scrollWidth<=w&&
    [...document.querySelectorAll("main a,main button")].filter(n=>n.getClientRects().length).every(n=>n.getBoundingClientRect().right<=w+1),width));
  const returned=async key=>{
    const result=await p.evaluate(()=>{
      const node=document.activeElement, r=node.getBoundingClientRect();
      return {focus:node.dataset.shelfEntry||node.tagName,visible:r.top>=0&&r.bottom<=innerHeight&&
        node.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))};
    });
    const selection={url:p.url(),query:await search.inputValue(),goal:await goal.getAttribute("aria-pressed"),
      status:await main.getByRole("status").first().innerText(),...result};
    check(key+" query",p.url()===shelf&&selection.query==="CPRR"&&selection.goal==="true"&&parseInt(selection.status)===1,selection);
    check(key+" focus",["monitor","INPUT"].includes(result.focus)&&result.visible,result);
    await p.keyboard.press("Tab");
    check(key+" tab",await p.evaluate(()=>!!document.activeElement.closest("main")));
  };
  const breakdown=async key=>{
    const selected=await main.locator("option:checked").allInnerTexts();
    const text=await read();
    check(key,p.url()===home&&selected.some(t=>t.includes("91073"))&&text.includes("₩5,698")&&text.includes("2026-10-19"),selected);
  };
  const zero=async (tag,unit)=>{
    const text=await read();
    const line=text.match(/(?:클릭률|CTR) · 2% → 2%\s*([^\n]+)/)?.[1]?.trim();
    check(tag,line===unit+"0"&&!/[+−-](?:₩|USD )0(?![.,\d])|(?:₩|USD )-0(?![.,\d])/.test(text),line);
  };
  try{
    await start();
    await zero("coupon","₩");
    check("first total",(await read()).includes("₩195,000"));
    await act(drill);await settle();await breakdown("first drill");
    const link=main.locator('a[href$="/start"]').first();
    const label=await link.innerText(),dest=await link.getAttribute("href");
    check("origin",dest===path+"/start"&&label===tr("분석 찾기로 돌아가기","Back to analysis finder"),{dest,label});
    await fits("drill width");
    if(!baseline&&mobile)await p.screenshot({path:dir+"/"+lang+"-origin.png"});
    await act(link);await search.waitFor();await settle();
    await returned("link");
    await p.goBack();await p.waitForURL(home);await settle();await breakdown("back to drill");
    await p.goForward();await search.waitFor();await settle();await returned("forward");
    await p.goBack();await p.waitForURL(home);await settle();
    await p.goBack();await search.waitFor();await settle();await returned("original visit");
    await p.goto(shelf,{waitUntil:"networkidle"});
    check("fresh visit",(await search.inputValue())===""&&await goal.getAttribute("aria-pressed")==="false");
    await act(example);await next.waitFor();await act(next);await settle();
    const later=await read();
    check("weekly numbers",["₩163,786","₩115,325","₩48,462"].every(v=>later.includes(v)));
    check("rounding note",later.includes(tr("합산한 뒤 반올림","rounded after summing")));
    await zero("later","₩");await fits("later width");
    if(!baseline&&!mobile)await p.screenshot({path:dir+"/"+lang+"-rounded.png"});
    const file=monitorFile("full",0,55);
    const lines=file.buffer.toString().split("\r\n").map((line,i)=>{
      if(!i)return line.replace("KRW","USD");
      const row=line.split(",");row[8]="700";row[9]="7000";row[10]="140";row[6]=i>53?"10":"14";return row.join(",");
    });
    await p.getByLabel(tr("모니터 CSV","Watch CSV")).first().setInputFiles({...file,buffer:Buffer.from(lines.join("\r\n"))});
    await main.getByRole("button",{name:/76541/}).first().waitFor();
    await zero("USD","USD ");
    check("dollar alert",(await read()).includes("+USD 20"));
  }catch(e){check("monitor route",false,e.message.slice(0,280));}
  for(const [slug,classic] of [["ad-performance-diagnosis",false],["weekly-marketing-report-template",true]]){
    try{
      const article=path+"/blog/"+slug;
      await p.goto(host+article,{waitUntil:"networkidle"});
      await act(classic?btn("예시 따라 하기","Try the case"):btn("메타 영상 예시","Meta video example"));
      await p.waitForURL(home);await settle();
      const link=main.getByRole("link",{name:en?"Back to article":/읽던 글로/}).first();
      const target=await link.getAttribute("href");
      check("article target "+slug,target===article,target);
      await act(link);await p.waitForURL(host+article);
      check("article return "+slug,p.url()===host+article,p.url());
    }catch(e){check(slug,false,e.message.slice(0,265));}
  }
  await p.close();
}
await browser.close();
writeFileSync(dir+"/origin"+(baseline?"-baseline":"")+".json",JSON.stringify(checks,null,2));
console.log(checks.filter(x=>x.pass).length,"/",checks.length);
if(checks.some(x=>!x.pass))process.exitCode=1;
