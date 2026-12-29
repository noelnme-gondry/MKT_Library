import {chromium} from "@playwright/test";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
const host="http://127.0.0.1:4284",before=!!process.env.BASELINE;
const dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch(),checks=[];
for(const [lang,width] of [["ko",320],["en",1440],["en",320],["ko",1440]]){
  const en=lang==="en",mobile=width===320,t=(ko,eng)=>en?eng:ko;
  if(before&&mobile===en)continue;
  const base=host+(en?"/en":""),slug="google-uac-optimization",article=base+"/blog/"+slug;
  const p=await browser.newPage({viewport:{width,height:mobile?568:900},isMobile:mobile,hasTouch:mobile,serviceWorkers:"block"});
  p.setDefaultTimeout(16000);
  await p.route("**/*",r=>new URL(r.request().url()).origin===host&&r.request().method()==="GET"?r.continue():r.abort());
  const check=(step,pass,actual)=>{
    checks.push({lang,width,step,pass:!!pass,actual});
    if(!pass)console.log("FAIL",lang,width,step,JSON.stringify(actual)?.slice(0,160));
  };
  p.on("pageerror",e=>check("runtime",false,e.message));
  const top=p.locator('button[data-placement="article_entry"]').first();
  const inline=p.locator('button[data-placement="article_inline"]').first();
  const search=p.locator('button[data-placement="guided-google"]').first();
  const meta=p.locator('button[data-placement="guided-reel"]').first();
  const back=p.getByRole("link",{name:t("글로 돌아가기","Back to the article"),exact:true}).first();
  const y=el=>el.evaluate(n=>Math.round(n.getBoundingClientRect().top));
  const focus=el=>el.evaluate(n=>{
    const b=n.getBoundingClientRect();
    return n===document.activeElement&&b.top>=0&&b.bottom<=innerHeight&&n.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2));
  });
  try{
    await p.goto(article,{waitUntil:"networkidle"});
    const has=await top.isVisible(),first=has?top:inline;
    check("priority",has&&await y(top)<await y(meta)&&await y(meta)<=await y(search),[await y(first),await y(meta),await y(search)]);
    check("scope",has&&(await top.locator("xpath=ancestor::aside[1]").innerText()).includes(t("입찰","bidding")));
    check("direct",await p.evaluate(w=>scrollY===0&&document.documentElement.scrollWidth<=w,width));
    if(before)continue;
    check("same loader",await top.evaluate(n=>n.form?.id)===await inline.evaluate(n=>n.form?.id)&&await top.innerText()===await inline.innerText());
    const observe=()=>p.evaluate(()=>{
      window.starts=[];
      window.gtag=(type,name,params)=>{
        if(type==="event"&&["blog_example_started","blog_tool_cta_clicked"].includes(name))
          window.starts.push([name,params.placement,params.tool_id,params.content_slug,params.interaction_source,params.locale]);
      };
    });
    for(const [button,placement,explicit] of [[top,"article_entry",false],[top,"article_entry",true],[inline,"article_inline",true]]){
      if(explicit){
        if(placement==="article_entry"){
          await top.press("Enter");
          const guard=p.locator("#blog-practice").getByRole("checkbox",{name:/기존 데이터를|Replace the current dataset/});
          await guard.waitFor();
          check("existing report protected",p.url()===article&&!await guard.isChecked()&&
            await p.locator("#blog-practice").getByRole("alert").isVisible());
        }
        // Isolate the next return test without confirming data replacement.
        await p.reload({waitUntil:"networkidle"});
      }
      await observe();
      await button.evaluate(n=>n.scrollIntoView({block:"center",behavior:"instant"}));await p.waitForTimeout(180);
      const pos=await y(button);
      await button.press("Enter");await p.waitForURL(base+"/content/freshness");
      await back.waitFor();await p.waitForTimeout(350);
      const starts=await p.evaluate(()=>window.starts);
      const expected=["blog_example_started","blog_tool_cta_clicked"];
      check(placement+" events",starts.length===2&&starts.every((row,i)=>row.join()===
        [expected[i],placement,"9-6",slug,"demo",lang].join()),starts);
      if(explicit)await back.press("Enter");else await p.goBack();
      await p.waitForURL(article);await button.waitFor();await p.waitForTimeout(650);
      check(placement+" return",await focus(button)&&Math.abs((await y(button))-pos)<42,[pos,await y(button)]);
      const next=await button.evaluateHandle(b=>[...document.querySelectorAll("a[href],button:enabled,summary,input,select,textarea,[tabindex='0']")]
        .find(n=>n.tabIndex>=0&&n.checkVisibility()&&!n.closest("[inert]")&&(b.compareDocumentPosition(n)&Node.DOCUMENT_POSITION_FOLLOWING)));
      await p.keyboard.press("Tab");
      check(placement+" Tab",await p.evaluate(n=>document.activeElement===n,next));
      await next.dispose();
    }
    await search.press("Enter");await p.waitForURL(en?base:base+"/");
    check("secondary search",(await p.locator("main").innerText()).includes("Google Ads"));
    await p.goBack();await p.waitForURL(article);await search.waitFor();await p.waitForTimeout(550);
    check("secondary return",await focus(search));
  }catch(e){check("journey",false,e.message.slice(0,250));}
  finally{await p.context().close();}
}
await browser.close();
writeFileSync(dir+"/uac-entry"+(before?"-before":"")+".json",JSON.stringify(checks,null,2),{flag:"wx"});
console.log(checks.length,"checks",checks.filter(c=>!c.pass).length,"failures");
if(checks.some(c=>!c.pass))process.exitCode=1;
