import { chromium } from "@playwright/test";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";

const host="http://127.0.0.1:4284";
const dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch(), checks=[];
const baseline=Boolean(process.env.BASELINE);
for(const [lang,width] of [["ko",320],["en",1440],["en",320],["ko",1440]]) {
  if (baseline && (lang==="en")===(width===320)) continue;
  const en=lang==="en", base=host+(en?"/en":""), home=en?base:base+"/";
  const article=base+"/blog/ad-performance-diagnosis";
  const p=await browser.newPage({viewport:{width,height:width===320?568:900},isMobile:width===320,hasTouch:width===320,serviceWorkers:"block"});
  p.setDefaultTimeout(20000);
  await p.route("**/*",r=>new URL(r.request().url()).origin===host&&r.request().method()==="GET"?r.continue():r.abort());
  const check=(step,pass,actual)=>{
    checks.push({lang,width,step,pass:!!pass,actual});
    if(!pass)console.log("FAIL",lang,width,step,actual);
  };
  p.on("pageerror",e=>check("runtime",false,e.message));
  const tick=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))));
  const google=p.getByRole("button",{name:/구글 검색광고 예시|Google Ads example/}).first();
  const meta=p.getByRole("button",{name:/메타 영상 예시|Meta video example/}).first();
  const back=p.getByRole("link",{name:en?"Back to article":"읽던 글로",exact:true}).first();
  const start=async el=>{
    await el.evaluate(n=>n.scrollIntoView({block:"center",behavior:"instant"}));
    await tick();
    const top=await el.evaluate(n=>n.getBoundingClientRect().top);
    await el.press("Enter");
    return top;
  };
  const returned=async (name,el,top)=>{
    await el.waitFor();
    await tick();
    await p.waitForTimeout(350);
    const result=await el.evaluate(n=>{
      const b=n.getBoundingClientRect();
      return {focused:n===document.activeElement,top:b.top,visible:b.top>0&&b.bottom<=innerHeight&&
        n.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))};
    });
    check(name+" focus",result.focused&&result.visible&&Math.abs(top-result.top)<40,{originalTop:top,...result});
    const expected=await el.evaluateHandle(n=>[...document.querySelectorAll('a[href],button:enabled,summary,input,select,textarea,[tabindex="0"]')]
      .find(x=>x.tabIndex>=0&&x.checkVisibility()&&!x.closest("[inert]")&&(n.compareDocumentPosition(x)&Node.DOCUMENT_POSITION_FOLLOWING)));
    await p.keyboard.press("Tab");await tick();
    check(name+" Tab",await p.evaluate(next=>document.activeElement===next,expected));
    await expected.dispose();
  };
  try {
    await p.goto(article,{waitUntil:"networkidle"});
    check("direct",await p.evaluate(()=>scrollY===0&&!document.activeElement.closest("aside")));
    for(const [label,el,id] of [["Google",google,"870001"],["Meta",meta,"112"]]){
      for(const explicit of [false,true]){
        const tag=label+(explicit?" link":" back");
        const top=await start(el);
        await p.waitForURL(home);
        await back.waitFor();
        check(tag+" example",(await p.locator("main").innerText()).includes(id)&&new URL(await back.getAttribute("href"),host).href===article);
        if(explicit)await back.press("Enter");
        else await p.goBack();
        await p.waitForURL(article);
        await returned(tag,el,top);
        if(!explicit&&!baseline) {
          await p.goForward();await p.waitForURL(home);await back.waitFor();
          await p.goBack();await p.waitForURL(article);
          await returned(tag+" forward/back",el,top);
        }
      }
    }
    await p.reload({waitUntil:"networkidle"});
    check("reload no forced focus",await p.evaluate(()=>!document.activeElement.closest("aside")));
    if(!baseline){
      const spend=p.locator('aside button[data-placement="guided-spend"]').first();
      await p.goto(article,{waitUntil:"networkidle"});
      const top=await start(spend);
      await p.waitForURL(home);
      await p.getByRole("region",{name:en?"Spend check":"광고비 점검"}).waitFor();
      await back.press("Enter");await p.waitForURL(article);
      await returned("spend link",spend,top);
      const other=base+"/blog/creative-attribute-regression";
      for(const [placement,explicit] of [["article_entry",false],["article_inline",true]]){
        await p.goto(other,{waitUntil:"networkidle"});
        const cta=p.locator('button[data-placement="'+placement+'"]:visible').first();
        const top=await start(cta);
        await p.waitForURL(base+"/content/element-analysis");
        await p.locator("#s-content-result .result-action-card").first().waitFor();
        if(explicit)await p.locator(".blog-arrival__back").first().press("Enter");
        else await p.goBack();
        await p.waitForURL(other);
        await returned(placement,cta,top);
      }
    }
  }catch(e){check("journey",false,e.message.slice(0,230));}
  finally{await p.close();}
}
await browser.close();
writeFileSync(dir+"/article-return"+(baseline?"-before":"")+".json",JSON.stringify(checks,null,2),{flag:"wx"});
console.log(checks.length,"checks",checks.filter(c=>!c.pass).length,"failures");
if(checks.some(c=>!c.pass))process.exitCode=1;
