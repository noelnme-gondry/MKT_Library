"use client";
import {OrderCheck} from "./OrderCheck";
import {evidenceNote} from "./decisionModel";
import {useState,useRef,useLayoutEffect} from "react";
import {ArrowRight,Check,FilePlus2,Bookmark} from "lucide-react";
import {AD_ACCEPT,readAdFile, parseAdTable} from "@/lib/adTable";
import {chartDays} from "@/lib/visualComparison";
import {queryEvidence} from "@/lib/messageEvidence";
import {queryExample} from "@/lib/messageExamples";
import {firstShot,titleIdeas,copyGap,titleWidth} from "@/lib/messageDraft";
import {queryForNote} from "@/lib/weeklyDecision";
import {nextWindow} from "@/lib/weeklyLoop";
import {planBaseline,persistPlan,removeDraft} from "@/lib/planDraft";
import {saveDiscovery,useRecords} from "../guided/Journal";
import {rate} from "../guided/labState";
import {useGuided} from "../guided/context";
import {Lens} from "./Lens";
import {nextLook,termPriority} from "./nextLook";
import {termSlice} from "./selectionModel";
import {MoreWithReport,ReportLink,useReport} from "./ReportFlow";
import {Measures,Drivers,Stability,Legend,Pair,format,num,span} from "./Plots";

function HeadlineCheck({ctx,term,plan}){
 const {t,g}=ctx;
 const copies=[...new Set(g.rows.flatMap(x=>x.copy||[]))];
 if(copies.length!==1)return null;
 const [original]=copies;
 const gap=copyGap(term.term,original);
 return <div className="flCheck">
  <div><small>{t("그룹 검색어","Group query")}</small><b>{term.term}</b></div>
  <div><small>{t("광고 제목","Ad headline")}</small><b>{original}</b></div>
  {term.kind==="copy"&&gap.length>0&&<div><small>{t("제목에 없음","Missing")}</small><strong>{gap.join(" · ")}</strong></div>}
  <small>{t("같은 광고그룹의 제목 예시예요. 이 검색에 노출된 제목은 알 수 없어요.","One headline in the same ad group. We can’t tell which one appeared for this query.")}</small>
  {term.kind==="zero"&&<b>{pitch(ctx,term)}</b>}
  {term.kind==="copy"&&gap.length>0&&<button className="primary" type="button" onClick={plan}>{t("제목 수정안 보기","See headline ideas")}<ArrowRight size={16}/></button>}
 </div>
}

function Search({metric,ctx,report,attach,selected,pick}){
 const {t,pending,view}=ctx,{locale}=useGuided();
 const flow=useReport();
 const input=useRef(null),[error,fail]=useState(""),[busy,toggle]=useState(false);
 const read=useRef(0);
 useLayoutEffect(()=>()=>{read.current++},[pending]);
 const confirmed=!!report?.verified,[filter,setFilter]=useState("");
 async function check(file){
  const ticket=++read.current;toggle(true);fail("");
  try{
   const parsed=file?await readAdFile(file,locale):parseAdTable(queryExample(t),locale);
   if(ticket!==read.current)return;
   const series=new Map();
   const next=queryEvidence(ctx,parsed,null,(term,items)=>series.set(term,items));
   if(next.error)throw Error(next.error);
   attach({...next,series,verified:!file});setFilter("");
  }catch(e){if(ticket===read.current)fail(e.message)}
  finally{if(ticket===read.current)toggle(false)}
 }
 const result=report?.terms?.[selected],items=report?.terms||[];
 const slice=termSlice(flow?.scope,report,result,t);
 const kinds=t({copy:"클릭률 하락",fragile:"판단 보류",after:"클릭 후 하락",missing:"날짜 부족",unexposed:"노출 부족",zero:"전환 없음",total:"기간 합계",stable:"하락 신호 없음",exposure:"노출 감소"},
 {copy:"CTR fell",fragile:"Hold",after:"Post-click loss",missing:"Date gaps",unexposed:"Low exposure",zero:"No conversions",total:"Totals",stable:"No decline",exposure:"Exposure fell"});
 const direct=view.source.level==="term";
 const priority=termPriority(report,metric);
 const list=priority.rows.map(({term:x,i})=>({x,i})).filter(({x})=>x.term.toLowerCase().includes(filter.trim().toLowerCase()));
 return <>
 <div className="between"><b>{t("검색어별","Search terms")}</b>{!direct&&!pending.sampleUpload&&<button data-add-terms="" className={report?"textBtn":"primary"} disabled={busy} onClick={()=>input.current.click()}><FilePlus2 size={16}/>{t("검색어 CSV","Terms CSV")}</button>}</div>
 <input type="file" accept={AD_ACCEPT} hidden ref={input} aria-label={t("검색어 파일","Search terms export")} onChange={e=>{if(e.target.files[0])check(e.target.files[0]);e.target.value=""}}/>
 {(error||report?.error)&&<p role="alert">{error||report.error}</p>}
 {!report&&!direct&&<>{!pending.sampleUpload&&<><p>{t("Google Ads → 캠페인 → 통계 및 보고서 → 검색어","Google Ads → Campaigns → Insights and reports → Search terms")}</p><div className="rfExtra"><strong>{view.periods?.previous.start||view.source.start} – {view.periods?.current.end||view.source.end} · {ctx.g.segment} {t("일·기기로 분류 → CSV","Segment by day and device → CSV")}</strong>
 <small>{t("캠페인, 광고그룹, 검색어, 비용, 노출수, 클릭수, 전환수, 통화 코드. 광고 ID가 없으면 그룹 기준이에요.","Campaign, ad group, search term, cost, impressions, clicks, conversions and currency. Without ad IDs, attribution stops at group level.")}</small></div></>}
 {pending.practice==="google"&&<button className="soft" onClick={()=>check()}>{t("예시 검색어 연결","Add sample queries")}</button>}</>}
 {items.length>0&&<>
 <small>{direct?t("검색어 보고서","Search report"):report.byAd?t("광고 ID 일치","Matched ad ID"):t("광고그룹 기준 · 광고별 귀속 불가","Group only · not ad attribution")} {report.segment} {report.coverage?.[1]!=null&&t(" · 노출 포함률 "," · Coverage ")+rate(report.coverage[1])}</small>
 {report.requiresCheck&&!pending.sampleUpload&&<label className="check"><input type="checkbox" checked={confirmed} onChange={e=>attach({...report,verified:e.target.checked})}/>{t("ID가 부족해요. 같은 계정·그룹인지 확인했어요.","Missing IDs. I checked the account and group.")}</label>}
 {(!report.requiresCheck||confirmed||pending.sampleUpload)&&<>
 {priority.top&&<small data-term-top="">{priority.key==="result"?t("전환 감소 1위","Largest conversion loss"):t("클릭 감소 1위","Largest click loss")} · {priority.top.term.term} −{num(priority.top.score)}</small>}
 {items.length>6&&<input type="search" aria-label={t("검색어 찾기","Find term")} placeholder={t("검색어 찾기","Find term")} value={filter} onChange={e=>setFilter(e.target.value)}/>}
 <div className="queries">{!list.length&&<p>{t("일치하는 검색어 없음","No matching terms")}</p>}
 {list.map(({x,i})=><button key={i} data-term={i} onClick={()=>pick(i)} aria-pressed={selected===i}><span className="between"><strong>{x.term}</strong><small>{kinds[x.kind]}</small></span>
 <span className="between"><span>{priority.key==="clicks"?t("클릭","Clicks"):view.source.label}</span><Pair x={x.a?.[priority.key]??undefined} y={x.b[priority.key]??null} show={num}/></span></button>)}</div>
 {result&&report.daily&&<div data-term-metrics="" className="rfEvidence">
 <div><span>{report.byAd?t("광고","Ad"):t("그룹","Group")}</span><b>{t("전주","Prior")}</b><b>{t("최근","Latest")}</b></div>
 {["impressions","ctr","clicks",...(Number.isFinite(result.b.cost)?["cost"]:[]),...(!report.clicksOnly?["result","cpa"]:[])].map(k=>{
 const fmt=format(k,view.source.currency);
 return <div key={k}><span>{({impressions:t("노출","Impressions"),ctr:"CTR",clicks:t("클릭","Clicks"),cost:t("광고비","Spend"),result:view.source.label,cpa:"CPA"})[k]}</span><span>{fmt(result.a?.[k])}</span><span>{fmt(result.b[k])}</span></div>})}
 </div>}
 {slice?.raw&&flow?.entries["5-2"]&&<ReportLink id="5-2" slice={slice}/>}
 {result&&<p>{result.kind==="copy"?t("클릭률 차이의 기여분 ","CTR contribution ")+num(result.response)+t("클릭 · 하루씩 빼도 하락"," clicks · robust across days"):
 result.kind==="after"?t("제목보다 클릭 후 도착 화면부터 대조하세요.","Check the landing page first."):t("최근 클릭 ","Clicks ")+num(result.b.clicks)+(report.clicksOnly?"":" · "+view.source.label+" "+num(result.b.result))}</p>}
 </>}
 </>}
 </>
}
function warning(ctx){
 const {t,proof,g,plan,film}=ctx;
 if(g.partial)return t("날짜 누락 · 비교와 권고 보류","Missing dates · comparison on hold");
 if(!g.b.cost)return t("지출 확인 필요","Check spend");
 if(g.b.result===0)return t("성과 0건 · 단가 계산 불가","Zero outcomes · no unit cost");
 if(proof.one)return t("성과 한 건 차이로 순위가 바뀝니다.","One extra result can change the ranking.");
 if(proof.flips?.length)return t("한 요일을 빼면 방향이 달라집니다.","Sensitive to a single weekday.");
 if(plan.kind==="stopped")return t("중지된 광고입니다.","Delivery stopped.");
 if(plan.kind==="mix"||plan.kind==="shared"||film?.kind==="shared")return t("노출 구성 또는 다른 소재의 변화도 확인하세요.","Check mix and peer changes.");
 if(Math.min(g.a?.result??Infinity,g.b.result)<10)return t("성과 10건 미만 · 방향 판단 보류","Fewer than 10 outcomes · hold.");
 return "";
}
function pitch(ctx,term){
 const {film,plan,t,g}=ctx;
 if(g.partial)return t("누락된 날짜를 채워 같은 지면 다시 보기","Re-export all dates for this placement");
 if(warning(ctx))return t("같은 조건에서 7일 더 관측","Observe another seven days under the same conditions");
 if(g.a?.arrival!=null&&g.b.arrival!=null&&g.b.arrival<g.a.arrival&&g.b.perClick<g.a.perClick)return t("같은 기기에서 광고 링크와 랜딩 로딩 확인","Check the ad link and page load on the same device");
 const evidence=evidenceNote(ctx,term);
 if(evidence)return evidence;
 if(term?.kind==="zero"||term?.kind==="after"||plan.kind==="arrival"||plan.kind==="landing")return t("도착 화면에서 광고와 다른 조건 한 가지 점검","Check one mismatch on the landing page");
 if(film?.kind==="hook")return t("첫 3초에 제품을 쓰는 장면 표시","Open with the product in use");
 if(film?.kind==="middle")return t("도입부를 유지하고 시연 구간만 단축","Keep the opening and shorten the demo");
 if(film?.kind==="click")return t("영상은 그대로 두고 마지막 행동 문구만 변경","Test the closing CTA only");
 if(plan.kind==="cost")return t("입찰 변경 전후의 노출 단가 확인","Check impression costs around bid changes");
 return g.delta>0?t("단가 상승이 다음 주에도 이어지는지 확인","Check if the cost increase persists"):t("같은 조건으로 다음 주 단가와 성과 수 확인","Recheck unit cost and volume under the same conditions");
}

export function Deep({upload,ctx,stage,patch,go,selectSegment}){
 const {g,view,t,parts}=ctx,r=view.source;
 const idea=nextLook(ctx,stage);
 const extra=stage.extraCheck;
 const {update}=useGuided();
 const q=ctx.direct||stage.terms;
 function inspect(lens,day){
  const pick=q&&stage.lens!==lens&&!stage.form?(termPriority(q,lens).top?.i??stage.pick):stage.pick;
  patch({lens,day,pick});
  requestAnimationFrame(()=>{
    const panel=document.querySelector(".lens");
    if(panel&&(matchMedia("(max-width: 820px)").matches||panel.getBoundingClientRect().top<0)){
      document.getElementById("lensTitle")?.focus({preventScroll:true});
      panel.scrollIntoView({block:"start"});
    }
  });
 }
 const index=stage.pick||0;
 const term=q?.requiresCheck&&!q.verified&&!ctx.pending.sampleUpload?null:q?.terms?.[index];
 const warn=warning(ctx);
 return <>
 <div className="between subhead"><div className="switch">{parts.length>1&&[null,...parts].map(part=><button key={part?.segment||"all"} aria-pressed={(part?.segment||"")===(g.segment||"")} onClick={()=>selectSegment(part?.segment||"")}>{part?.segment||t("전체","All")}</button>)}</div>
 <small>{g.code&&"ID "+g.code}　{g.parent}</small></div>
 <div className="matrix lensGrid">
 <section><div className="between"><h2>{r.google?t("검색에서 전환까지","Search to outcome"):t("노출에서 전환까지","Exposure to outcome")}</h2>
 <Legend a={g.a&&(view.pair?t("전주","Prior"):t("나머지","Others"))} b={view.pair?t("최근","Latest"):t("선택","Selected")}/></div>
 <Measures key={g.segment+idea.key} openDay={false} a={g.a} b={g.b} r={r} partial={g.partial} days={view.pair&&!g.partial?chartDays(view,g):null} day={stage.day} onInspect={inspect} initial={idea.key}/>
 <Drivers ctx={ctx} day={stage.day} inspect={inspect}/>
 {idea.kind!=="fragile"&&(stage.day!=null||idea.key==="cpa")&&<Stability ctx={ctx}/>}
 {!ctx.pending.sampleUpload&&r.currency&&!g.partial&&g.b.cost>0&&Number.isFinite(g.b.result)&&<OrderCheck compact key={g.id+g.segment} row={g.b} orders={r.isPurchase&&!r.google} unit={r.currency} t={t}/>}
 </section>
 <section className="scope">
 {extra&&extra.id===stage.id&&extra.segment===stage.segment&&<div className="scMatch" role="status">
 <b>{extra.proof.matched}{t("행 일치 · 기존 광고에 연결할까요?"," rows matched · add to this ad?")}</b>
 <button className="primary" data-merge-extra="" onClick={()=>update({pending:{...ctx.pending,[extra.type]:{input:ctx.pending.parsed,values:extra.proof.values}},atlas:{...stage,extraCheck:null}})}>{t("같은 계정·기여 기준 확인 후 연결","Confirm account and attribution")}</button>
 <button className="textBtn" onClick={()=>patch({extraCheck:null})}>{t("취소","Cancel")}</button></div>}
 <Lens {...{idea,ctx,stage,patch,upload,inspect}} comparison={
  stage.compareTitle&&ctx.pending.sampleUpload&&idea.kind==="queries"&&term&&q?.verified&&stage.day==null&&stage.lens==="ctr"?
   <HeadlineCheck ctx={ctx} term={term} plan={()=>go("edit")}/>:null
 }>
 <Search key={g.id+g.segment} metric={idea.key==="result"?idea.field:idea.key} ctx={ctx} report={q} attach={terms=>patch({terms,pick:terms.series===q?.series?index:termPriority(terms,idea.key==="result"?idea.field:idea.key).top?.i??0,form:null})} selected={index} pick={pick=>patch({pick,form:null})}/>
 </Lens>
 {warn&&<p className="attention" role="status">{warn}</p>}
 {(["driver","videoFile","landingFile","upstream","isolated","dayGap","differentDriver","coverage","delivery"].includes(idea.kind)||idea.kind==="queries"&&!term)?
 <button className="textBtn" data-plan-current="" disabled={!!(q?.requiresCheck&&!q.verified&&!ctx.pending.sampleUpload)} onClick={()=>go("edit")}>{t("현재 근거로 시행안 작성","Plan with current evidence")}<ArrowRight size={15}/></button>:
 <div className="testIdea"><small>{t("검토 가설","Check next")}</small><strong>{q?.requiresCheck&&!q.verified&&!ctx.pending.sampleUpload?t("계정·그룹 확인 후 판단","Verify scope first"):pitch(ctx,term)}</strong>
 <button className="primary" disabled={!!(q?.requiresCheck&&!q.verified&&!ctx.pending.sampleUpload)} onClick={()=>go("edit")}>{t("시행안 작성","Plan a test")}<ArrowRight size={17}/></button></div>}
 {ctx.pending.sampleUpload&&<button className="scOwn" data-real-switch="" onClick={upload}>{t("내 광고로 같은 분석 해보기","Repeat with my own report")}<FilePlus2 size={16}/></button>}
 </section></div><MoreWithReport/></>
}

export function Plan({ctx,stage,patch,done}){
 const {t,pending,g,view,film}=ctx,{source:r}=view;
 const [error,fail]=useState("");
 const records=useRecords();
 const sample=pending.sampleUpload;
 const query=ctx.direct||stage.terms,term=query?.terms?.[stage.pick||0];
 const draft=stage.form||{},phrase=[...new Set(g.rows.flatMap(x=>x.copy||[]))];
 const google=!!r.google;
 const usable=!warning(ctx)&&!["isolated","dayGap","differentDriver","coverage","fragile","zero"].includes(nextLook(ctx,stage).kind);
 const watch=usable&&term?.kind==="copy"?"ctr":usable&&film?.kind==="hook"?"hook":usable&&film?.kind==="middle"?"hold":ctx.plan.watch||null;
 const base=planBaseline({...ctx,state:{}},g.segment||"",watch);
 const original=draft.original??(phrase.length===1?phrase[0]:"");
 const fact=draft.fact??(sample?google?t("15인치 노트북 수납 가능","Fits a 15 inch laptop"):pending.creative?.fact||"":"");
 const product=draft.product??(sample&&!google?pending.creative?.campaign||"":"");
 const idea=usable?pitch(ctx,term):t("같은 조건에서 7일 더 관측","Observe another seven days under the same conditions");
 const shot=!google&&usable&&film?.kind==="hook"&&firstShot(product,fact,t);
 const ideas=google&&term?.kind==="copy"&&usable?titleIdeas(term.term,original,fact):[];
 const note=draft.brief??idea;
 const copy=draft.draft||"";
 const edit=(changes)=>{
  const data={original,product,fact,brief:note,...changes};
  const saved=base?persistPlan({...ctx,state:draft},data,{base,name:g.name||base.scope,network:google?"google":"meta",term:term?.term,editor:false},"save"):data;
  patch({form:{...draft,...saved}});fail("");
 };
 function save(){
  if(!base||!note.trim()||note.trim().length>500)return;
  const action=t("같은 대상의 건당 비용과 성과가 어떻게 달라졌나요?","How did cost and outcomes change?");
  const detail=note.trim();
  const record={...base,action,note:detail,proposal:detail,testCopy:copy,saved:new Date().toLocaleDateString()};
  if(term&&term.term.length<=60&&term.b.clicks>=10&&Number.isSafeInteger(term.b.clicks)&&Number.isFinite(term.b.result))record.week=queryForNote({...base.week,query:term.term,queryByAd:!!query.byAd,queryClicks:term.b.clicks,queryResults:term.b.result},detail);
  try{
   const prior=records.find(x=>x.week&&!x.demo&&JSON.stringify(x.week)===JSON.stringify(record.week)&&x.period.end===record.period.end&&x.note===detail&&x.testCopy===copy&&x.cost===record.cost&&x.result===record.result&&x.currency===record.currency);
   const id=sample?"session":prior?.id||saveDiscovery(record);
   done({...record,id},!removeDraft(draft.autoDraft));
  }catch{fail(t("저장 공간을 확인하세요. 입력은 유지했어요.","Storage unavailable. Your edits are intact."))}
 }
 return <div className="matrix"><section className="editor">
 <h2>{idea}</h2>
 {google&&term&&<><p>{t("검색어","Query")}　<strong>{term.term}</strong></p>
 <label>{t("현재 제목","Current headline")}<input value={original} onChange={e=>edit({original:e.target.value,draft:"",brief:idea})}/></label>
 {original&&<small>{t("제목에 없는 단어","Not in the headline")}　{copyGap(term.term,original).join(" · ")||"—"}</small>}</>}
 {usable&&((google&&term?.kind==="copy")||film?.kind==="hook")&&<>
 {!google&&<label>{t("제품명","Product")}<input value={product} maxLength={45} placeholder={t("제품 이름","Product name")} onChange={e=>edit({product:e.target.value,draft:""})}/></label>}
 <label>{t("실제로 제공하는 기능·조건","Verified feature or offer")}<input value={fact} maxLength={85} placeholder={google?t("예) 15인치 노트북 수납 가능","Fits a 15 inch laptop"):t("예) 반으로 접히는 프레임","Frame folds in half")} onChange={e=>edit({fact:e.target.value,draft:""})}/></label>
 {shot&&<p>{shot.shot}</p>}
 {google&&fact&&!ideas.length&&<small role="status">{!original?t("현재 광고 제목을 먼저 입력하세요.","Enter the current headline first."):
 !copyGap(term.term,original).length?t("검색어가 이미 제목에 있어요. 다른 가설을 직접 적어보세요.","The headline already covers this query. Write a different test below."):
 t("확인한 조건으로는 30자 이내 제목을 만들지 못했어요. 검색어와 일치하는 사실만 쓰거나 아래에 다른 시행안을 적으세요.","No supported headline within 30 units. Use only verified terms or write your own test below.")}</small>}
 {[...ideas,...(shot?[shot.line]:[])].map(x=><button key={x} className="option" aria-pressed={copy===x} onClick={()=>edit({draft:x,brief:idea+" — "+x+(shot?" · "+shot.shot:"")})}>{x}<small>{google?titleWidth(x)+" / 30":t("시행안에 반영","Use this shot")}</small></button>)}
 </>}
 <label>{t("이번에 해볼 일","Planned change")}<textarea rows={3} value={note} onChange={e=>edit({brief:e.target.value,draft:copy&&e.target.value.includes(copy)?copy:""})}/></label>
 {draft.draftIssue?<p role="alert">{t("임시 저장 실패 · 브라우저 저장 공간 확인","Draft failed · check browser storage")}</p>:draft.autoDraft&&<small role="status">{t("임시 저장됨 · 30일","Draft saved for 30 days")}</small>}
 </section><section className="scope">
 <h2>{t("다음 주 대조 기준","Next check")}</h2>
 <p>{g.name}　{g.segment}</p>
 {base?<><div className="moneyline"><b>{format("cpa",r.currency)(base.cpa)}</b><span>{base.metric} {num(base.result)}</span></div>
 <p>{span(base.period)}<br/>↓<br/>{span(nextWindow(base.period))}</p>
 <small>{sample?t("예시 전용 · 개인 기록에 저장하지 않음","Practice only · not saved"):t("이 브라우저에 대상·기준 수치·시행안만 저장합니다. 원본 CSV는 저장하지 않아요.","Stores the scope, baseline and plan in this browser. No raw CSV.")}</small>
 {note.trim().length>500&&<p role="alert">{t("실행 이력에 쓰려면 500자 이내로 정리하세요.","Use 500 characters or fewer to track this change.")}</p>}
 <button className="primary" disabled={!note.trim()||note.trim().length>500} onClick={save}><Bookmark size={17}/>{sample?t("다음 주 예시 비교","Simulate next week"):t("다음 주 비교 저장","Save for next week")}</button>
 {error&&<p role="alert">{error}</p>}</>:<p role="alert">{t("통화·날짜·광고 ID를 확인하고 하루에 같은 대상과 지면이 한 행씩 나오도록 다시 받으세요.","Check dates, currency and IDs. Export one row per day, item and placement.")}</p>}
 </section></div>
}
