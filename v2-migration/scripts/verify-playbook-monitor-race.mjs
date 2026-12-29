import {chromium} from "@playwright/test";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {monitorFile} from "./playbook-monitor-fixture.mjs";

const before=!!process.env.BASELINE, host="http://127.0.0.1:4284";
const dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch(),checks=[];
const file=n=>monitorFile("normal",n,n+55);
const empty={name:"empty.csv",mimeType:"text/csv",buffer:Buffer.alloc(0)};
for(const [lang,width] of [["ko",320],["en",1440],["en",320],["ko",1440]]){
  const en=lang==="en",mobile=width===320;
  if(before&&en===mobile)continue;
  const t=(a,b)=>en?b:a;
  const p=await browser.newPage({viewport:{width,height:mobile?568:900},isMobile:mobile,hasTouch:mobile,serviceWorkers:"block"});
  p.setDefaultTimeout(12000);
  await p.route("**/*",r=>new URL(r.request().url()).origin===host&&r.request().method()==="GET"?r.continue():r.abort());
  function check(step,pass,actual){
    checks.push({lang,width,step,pass:!!pass,actual});
    if(!pass)console.log("FAIL",lang,width,step,JSON.stringify(actual)?.slice(0,175));
  }
  p.on("pageerror",e=>check("runtime",false,e.message));
  const desk=p.getByRole("region",{name:t("광고비 점검","Spend check")});
  const btn=(ko,eng)=>desk.getByRole("button",{name:t(ko,eng),exact:true}).first();
  const link=btn("CSV 연결","Link CSV"),off=btn("연결 끊기","Disconnect"),refresh=btn("지금 확인","Refresh");
  const latest=btn("최신 CSV 열기","Open latest CSV"),alert=desk.getByRole("alert").first();
  const amount=desk.getByLabel(t("목표 단가","Target cost")).first();
  const tick=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))));
  const end=async()=>desk.locator("time").nth(1).innerText();
  const events=()=>p.evaluate(()=>window.reads);
  const snapshot=async tag=>{
    const actual={end:await end(),events:await events(),error:await alert.isVisible(),linked:await off.isVisible()};
    if(tag)check(tag,actual.end==="2026-12-06"&&!actual.error&&!actual.linked&&actual.events.join()==="monitor_file_read",actual);
    return actual;
  };
  async function focus(el,tag){
    await tick();
    const actual=await el.evaluate(node=>{
      const b=node.getBoundingClientRect();
      return {active:document.activeElement.tagName,focused:node===document.activeElement,top:Math.round(b.top),bottom:Math.round(b.bottom),
        visible:b.top>=0&&b.bottom<=innerHeight&&node.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))};
    });
    check(tag,actual.focused&&actual.visible,actual);
  }
  async function pick(button,f){
    const opened=p.waitForEvent("filechooser");
    await button.press("Enter");await (await opened).setFiles(f);
    await tick();
  }
  const setFile=n=>p.evaluate(csv=>{window.linkText=csv;window.version++;},file(n).buffer.toString());
  async function connect(n){
    await setFile(n);await link.press("Enter");await off.waitFor();await tick();
  }
  async function pause(n){
    await setFile(n);
    await p.evaluate(()=>{window.reads=[];window.delay=true;window.poll();});
    await p.waitForFunction(()=>!!window.releaseRead);
  }
  async function release(fail=false){
    await p.evaluate(f=>window.releaseRead(f),fail);await tick();await p.waitForTimeout(175);
  }
  try{
    await p.goto(host+(en?"/en":"")+"/blog/ad-performance-diagnosis",{waitUntil:"networkidle"});
    await p.evaluate(()=>{
      const timer=window.setInterval.bind(window);
      window.setInterval=(fn,ms,...args)=>{
        if(ms===60000)window.poll=fn;
        return timer(fn,ms,...args);
      };
      window.version=1;window.reads=[];window.leaked=false;
      window.gtag=(type,event,params)=>{
        if(type!=="event"||!event.startsWith("monitor_"))return;
        if(event.startsWith("monitor_file_"))window.reads.push(event);
        if(/91887|76541|private-normal|31317/.test(JSON.stringify(params)))window.leaked=true;
      };
      const delay=()=>new Promise((resolve,reject)=>{
        window.releaseRead=fail=>{
          window.releaseRead=null;
          if(fail)reject(new DOMException("delayed","NotReadableError"));else resolve();
        };
      });
      const handle={getFile:async()=>{
        const f=new File([window.linkText],"linked.csv",{type:"text/csv",lastModified:window.version});
        if(window.delay){window.delay=false;await delay();}
        return f;
      }};
      window.showOpenFilePicker=async()=>{
        if(window.cancel){window.cancel=false;throw new DOMException("cancel","AbortError");}
        return [handle]; // Same handle, even across disconnects.
      };
      const original=File.prototype.arrayBuffer;
      File.prototype.arrayBuffer=async function(){
        if(this.name==="deferred.csv")await delay();
        return original.call(this);
      };
    });
    await p.locator('aside button[data-placement="guided-spend"]').first().press("Enter");
    await pick(btn("내 CSV로 점검","Check my CSV"),file(0));await latest.waitFor();
    await p.evaluate(()=>{window.cancel=true;});
    await link.press("Enter");await tick();await focus(link,"cancel connection");
    await connect(21);await focus(refresh,"link to refresh");
    check("connected",await end()==="2026-11-22");
    await p.keyboard.press("Tab");await focus(off,"next disconnect");
    await off.press("Enter");await focus(link,"disconnect to link");
    await connect(21);
    await amount.fill("31317");await pause(28);
    await pick(latest,file(35));await p.waitForTimeout(350);
    await snapshot("manual applied before release");await release();
    await snapshot("late success ignored");
    if(before)continue;
    await focus(latest,"manual focus");
    await connect(35);await pause(42);
    await pick(latest,file(35));await release(true);
    await snapshot("late error ignored");
    await connect(35);await pause(42);await pick(latest,empty);await alert.waitFor();
    const warning=await alert.innerText();
    await release();
    check("invalid manual retains result and error",await end()==="2026-12-06"&&await alert.innerText()===warning&&
      (await events()).join()==="monitor_file_failed"&&warning.includes(t("기존 파일","previous file")));
    await focus(latest,"error focus");
    await connect(35);await pause(42);await pick(latest,[]);await release();
    check("cancel keeps watcher",await off.isVisible()&&await end()==="2026-12-13");
    // Start the poll with the user actually editing a visible input. fill()
    // alone can focus an off-screen input without bringing it into view.
    await amount.click();await amount.fill("31317");await focus(amount,"before poll");
    await pause(49);await release();
    check("automatic update",await end()==="2026-12-20"&&await amount.inputValue()==="31317");
    await focus(amount,"automatic focus");
    await pause(56);await off.press("Enter");await release();
    check("disconnect invalidates read",await end()==="2026-12-20"&&!await off.isVisible()&&!(await events()).length);
    await connect(49);await pause(56);await off.press("Enter");await connect(63);
    await release(true);
    check("same handle new session",await off.isVisible()&&!await alert.isVisible()&&await end()==="2027-01-03"&&(await events()).length===1);
    await p.evaluate(()=>{window.reads=[];});
    await pick(latest,{...file(70),name:"deferred.csv"});await p.waitForFunction(()=>!!window.releaseRead);
    await pick(latest,file(77));await release();
    check("two manual reads",await end()==="2027-01-17"&&(await events()).join()==="monitor_file_read");
    await connect(77);await pause(84);
    await btn("리포트로","Report").press("Enter");await desk.waitFor({state:"detached"});await release(true);
    check("unmounted",!(await events()).length&&!await desk.count());
    check("no private events or saved baseline",await p.evaluate(()=>!window.leaked&&!localStorage.getItem("gop:spend-monitor:1")));
  }catch(e){check("journey",false,e.message.slice(0,225));}
  finally{await p.context().close();}
}
await browser.close();
writeFileSync(dir+"/monitor-race"+(before?"-before":"")+".json",JSON.stringify(checks,null,2),{flag:"wx"});
console.log(checks.length,"checks",checks.filter(c=>!c.pass).length,"failures");
if(checks.some(c=>!c.pass))process.exitCode=1;
