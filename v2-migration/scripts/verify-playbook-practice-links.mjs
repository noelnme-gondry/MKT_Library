import {chromium} from "@playwright/test";
import {mkdirSync,readFileSync,readdirSync,writeFileSync} from "node:fs";
import {parse} from "parse5";

const host="http://127.0.0.1:4284",before=!!process.env.BASELINE;
const dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch(),checks=[];
for(const lang of ["ko","en"]){
  const en=lang==="en",prefix=en?"/en":"",base=host+prefix;
  const check=(step,pass,actual)=>{
    checks.push({lang,step,pass:!!pass,actual});
    if(!pass)console.log("FAIL",lang,step,JSON.stringify(actual)?.slice(0,180));
  };
  const folder=".next/server/app"+prefix+"/blog";
  const linked=[],invalid=[];
  for(const file of readdirSync(folder).filter(x=>x.endsWith(".html"))){
    const anchors=[],targets=[];
    function walk(node){
      const attrs=Object.fromEntries((node.attrs||[]).map(a=>[a.name,a.value]));
      if(attrs.href==="#blog-practice")anchors.push(node);
      if(attrs.id==="blog-practice")targets.push(attrs);
      (node.childNodes||[]).forEach(walk);
    }
    walk(parse(readFileSync(folder+"/"+file,"utf8")));
    if(anchors.length){
      linked.push(file);
      if(targets.length!==1||targets[0].tabindex!=="-1")invalid.push(file);
    }
  }
  check("fragment targets",linked.length>0&&!invalid.length,{linked:linked.length,invalid});
  for(const [slug,route,tool] of [
    ["ad-machine-learning","/tools/campaign-variance","5-21"],
    ["creative-attribute-regression","/content/element-analysis","9-1"],
    ["roas-improvement",null,"calculator"],
  ]){
    if(before&&slug!=="ad-machine-learning")continue;
    const mobile=(tool==="9-1")?en:!en,width=mobile?320:1440;
    const article=base+"/blog/"+slug,hash=article+"#blog-practice";
    const p=await browser.newPage({viewport:{width,height:mobile?568:900},isMobile:mobile,hasTouch:mobile,serviceWorkers:"block"});
    p.setDefaultTimeout(18000);
    await p.route("**/*",r=>new URL(r.request().url()).origin===host&&r.request().method()==="GET"?r.continue():r.abort());
    const verify=(step,pass,actual)=>check(slug+" "+width+" "+step,pass,actual);
    p.on("pageerror",e=>verify("runtime",false,e.message));
    const section=p.locator("#blog-practice"),inline=section.locator("button[data-placement=article_inline]");
    const first=route?inline:section.locator("input[type=number]").first();
    const focus=el=>el.evaluate(n=>{
      const b=n.getBoundingClientRect();
      return n===document.activeElement&&b.top>=0&&b.bottom<=innerHeight&&n.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2));
    });
    const y=el=>el.evaluate(n=>Math.round(n.getBoundingClientRect().top));
    const tick=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))));
    try{
      await p.goto(article,{waitUntil:"networkidle"});
      const title=await p.title(),heading=await p.locator("h1").first().innerText();
      await p.evaluate(()=>{
        window.bridge=[];
        window.gtag=(type,name,params)=>{
          if(type==="event"&&["blog_section_opened","blog_example_started","blog_tool_cta_clicked"].includes(name))
            window.bridge.push([name,params.placement,params.tool_id,params.content_slug,params.state]);
        };
      });
      await p.locator(".blog-conversion-entry a[href$='#blog-practice']").first().press("Enter");
      await p.waitForURL(hash);await p.waitForTimeout(380);
      verify("section",await section.evaluate(n=>n===document.activeElement)&&await p.evaluate(()=>!!history.state));
      await p.keyboard.press("Tab");await tick();verify("first Tab",await focus(first));
      if(!route){
        const inputs=section.locator("input[type=number]");
        await inputs.nth(0).fill("200");await inputs.nth(1).fill("500");
        verify("inline ROAS",p.url()===hash&&(await section.locator(".calculator-result").innerText()).includes("250")&&!await inline.count());
        verify("calculator event",await p.evaluate(()=>window.bridge.length===1&&window.bridge[0][0]==="blog_section_opened"&&window.bridge[0][4]==="calculator"));
        continue;
      }
      const pos=await y(inline);
      await inline.press("Enter");await p.waitForURL(base+route);
      await p.locator(".blog-arrival__back").first().waitFor();
      const events=await p.evaluate(()=>window.bridge);
      verify("events",events.length===3&&events.every(([name,placement,id,content],i)=>
        name===["blog_section_opened","blog_example_started","blog_tool_cta_clicked"][i]&&placement===(i?"article_inline":"article_entry")&&id===tool&&content===slug),events);
      await p.goBack();await p.waitForURL(hash);await p.waitForTimeout(1100);
      const present=await inline.isVisible();
      verify("article",present&&await p.title()===title&&(await p.locator("h1").first().innerText())===heading,await p.title());
      if(!present)continue;
      verify("restored",await focus(inline)&&Math.abs(await y(inline)-pos)<45,[pos,await y(inline)]);
      const next=await inline.evaluateHandle(b=>[...document.querySelectorAll("a[href],button:enabled,summary,input,select,textarea,[tabindex='0']")]
        .find(n=>n.tabIndex>=0&&n.checkVisibility()&&!n.closest("[inert]")&&(b.compareDocumentPosition(n)&Node.DOCUMENT_POSITION_FOLLOWING)));
      await p.keyboard.press("Tab");verify("next Tab",await p.evaluate(n=>document.activeElement===n,next));await next.dispose();
      verify("width",await p.evaluate(w=>document.documentElement.scrollWidth<=w,width));
    }catch(e){verify("journey",false,e.message.slice(0,300));}
    finally{await p.context().close();}
  }
}
await browser.close();
writeFileSync(dir+"/practice-links"+(before?"-before":"")+".json",JSON.stringify(checks,null,2),{flag:"wx"});
console.log(checks.length,"checks",checks.filter(c=>!c.pass).length,"failures");
if(checks.some(c=>!c.pass))process.exitCode=1;
