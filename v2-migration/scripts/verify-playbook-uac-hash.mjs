import {chromium} from "@playwright/test";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
const host="http://127.0.0.1:4284",before=!!process.env.BASELINE;
const dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch(),checks=[];
for(const [lang,width] of [["ko",320],["en",1440],["en",320],["ko",1440]]){
  const en=lang==="en",mobile=width===320,t=(ko,eng)=>en?eng:ko;
  if(before&&mobile===en)continue;
  const base=host+(en?"/en":""),article=base+"/blog/google-uac-optimization";
  const p=await browser.newPage({viewport:{width,height:mobile?568:900},isMobile:mobile,hasTouch:mobile,serviceWorkers:"block"});
  p.setDefaultTimeout(16000);
  await p.route("**/*",r=>new URL(r.request().url()).origin===host&&r.request().method()==="GET"?r.continue():r.abort());
  const check=(step,pass,actual)=>{
    checks.push({lang,width,step,pass:!!pass,actual});
    if(!pass)console.log("FAIL",lang,width,step,JSON.stringify(actual)?.slice(0,160));
  };
  p.on("pageerror",e=>check("runtime",false,e.message));
  const top=p.locator('button[data-placement="article_entry"]').first();
  const inline=p.locator('#blog-practice button[data-placement="article_inline"]');
  const back=p.getByRole("link",{name:t("글로 돌아가기","Back to the article"),exact:true}).first();
  const anchor=p.locator('aside a[href$="#blog-practice"]').first();
  const focus=el=>el.evaluate(n=>{
    const b=n.getBoundingClientRect();
    return n===document.activeElement&&b.top>=0&&b.bottom<=innerHeight&&n.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2));
  });
  const loaded=async()=>{await p.waitForURL(base+"/content/freshness");await back.waitFor();await p.waitForTimeout(400);};
  const active=()=>p.evaluate(()=>[document.activeElement.tagName,document.activeElement.id,document.activeElement.dataset.placement,scrollY]);
  try{
    await p.goto(article,{waitUntil:"networkidle"});
    await p.evaluate(()=>{
      window.activeEvents=[];
      window.gtag=(type,event,params)=>{
        if(type==="event"&&["blog_example_started","blog_tool_cta_clicked"].includes(event))
          window.activeEvents.push([event,params.placement,params.tool_id,params.interaction_source]);
      };
    });
    await top.press("Enter");await loaded();await back.press("Enter");
    await p.waitForURL(article);await top.waitFor();await p.waitForTimeout(620);
    check("top return",await focus(top));
    await anchor.press("Enter");await p.waitForURL(article+"#blog-practice");await p.waitForTimeout(540);
    check("route state",await p.evaluate(()=>!!history.state));
    await p.keyboard.press("Tab");await p.waitForTimeout(230);
    check("jump to example",await focus(inline),await active());
    const pos=await inline.evaluate(n=>n.getBoundingClientRect().top);
    await inline.press("Enter");
    const practice=p.locator("#blog-practice"),guard=practice.getByRole("checkbox",{name:/기존 데이터를|Replace the current dataset/});
    const more=practice.getByRole("button",{name:t("더 자세한 분석 보기","Open detailed analysis")});
    await guard.waitFor();
    check("unchecked",!await guard.isChecked()&&await practice.getByRole("alert").isVisible());
    await more.press("Enter");await p.waitForTimeout(220);
    check("no automatic replace",p.url()===article+"#blog-practice"&&!await guard.isChecked());
    if(!(await practice.innerText()).includes("demo_creative_"))throw Error("Expected isolated practice data");
    await guard.press("Space");await more.press("Enter");await loaded();
    const events=await p.evaluate(()=>window.activeEvents);
    check("one journey per submit",events.length===4&&events.every(([name,kind,id,origin],i)=>
      name===(i%2?"blog_tool_cta_clicked":"blog_example_started")&&kind===(i<2?"article_entry":"article_inline")&&id==="9-6"&&origin==="demo"),events);
    await p.goBack();await p.waitForURL(article+"#blog-practice");
    await p.waitForTimeout(1100);
    const present=await inline.isVisible();
    check("actual article restored",present&&!await back.isVisible(),await p.title());
    if(!present)continue;
    const newPos=await inline.evaluate(n=>n.getBoundingClientRect().top);
    check("inline focus",await focus(inline)&&Math.abs(newPos-pos)<40,[pos,newPos,await active()]);
    const next=await inline.evaluateHandle(b=>[...document.querySelectorAll("a[href],button:enabled,summary,input,select,textarea,[tabindex='0']")]
      .find(n=>n.tabIndex>=0&&n.checkVisibility()&&!n.closest("[inert]")&&(b.compareDocumentPosition(n)&Node.DOCUMENT_POSITION_FOLLOWING)));
    await p.keyboard.press("Tab");check("next Tab",await p.evaluate(n=>document.activeElement===n,next),await active());await next.dispose();
    await p.goForward();await loaded();await p.goBack();await p.waitForURL(article+"#blog-practice");
    await inline.waitFor();await p.waitForTimeout(670);check("repeat",await focus(inline));
  }catch(e){check("journey",false,e.message.slice(0,270));}
  finally{await p.context().close();}
}
await browser.close();
writeFileSync(dir+"/uac-hash"+(before?"-before":"")+".json",JSON.stringify(checks,null,2),{flag:"wx"});
console.log(checks.length,"checks",checks.filter(c=>!c.pass).length,"failures");
if(checks.some(c=>!c.pass))process.exitCode=1;
