import {objectiveName} from "@/lib/metaReport";
import {titleIdeas} from "@/lib/messageDraft";
import {stats} from "@/lib/metaFirst";

// A usable cost ceiling is a business input, never inferred from another
// campaign, the platform average CPA, a campaign name or platform revenue.
const finite=Number.isFinite;
export const rental={net:"18000",variable:"10000"};
export function priceInput(raw,currency){
 const text=String(raw??"").trim();
 if(!text)return null;
 if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(text))return NaN;
 const digits=["KRW","JPY"].includes(currency)?0:2;
 if((text.split(".")[1]||"").replace(/0+$/,"").length>digits)return NaN;
 const n=Number(text.replaceAll(",",""));
 return finite(n)&&n<=Number.MAX_SAFE_INTEGER/100?n:NaN;
}
export function allowance(values,unit,orders){
 const a=priceInput(orders?values.net:values.target,unit);
 const b=orders?priceInput(values.variable,unit):0;
 const errors={};
 if(Number.isNaN(a)||a===0)errors[orders?"net":"target"]=true;
 if(Number.isNaN(b))errors.variable=true;
 const valid=!Object.keys(errors).length&&a!==null&&b!==null;
 return {errors,amount:valid?Math.round((a-b)*100)/100:null};
}
export function economics(row,amount){
 if(!row||![row.result,row.cost].every(x=>finite(x)&&x>=0))return null;
 const {cost,result}=row;
 const ceiling=finite(amount)?result*amount:null;
 const diff=ceiling===null?null:ceiling-cost;
 const gap=finite(diff)?Math.round(diff*1e8)/1e8:null;
 return {cost,result,cpa:result>0?cost/result:null,ceiling,gap,
  status:gap==null?"unpriced":gap===0?"even":gap<0?"under":"over"};
}
export function unitKind(s,x){
 if(!x.goal||!s.currency||s.missingConversion||!finite(x.cost)||!finite(x.result))return null;
 if(s.g)return "goal";
 const goal=objectiveName(x.goal,a=>a);
 if(goal==="구매")return "orders";
 return ["잠재 고객","앱 설치","웹사이트 가입 완료","링크 클릭","랜딩 페이지 조회"].includes(goal)?"goal":null;
}
// The default is ONE object. A different product's CPA is not a benchmark.
// A raw row (not a rollup of products) is the unit for an entered value.
export function decisionRow(s,finding){
 if(["noCostZero","unlinked","unknown","noConversions","duplicate","noSpend","missing","noCost"].includes(finding.kind))return null;
 const focus=finding.kind==="zero"&&finding.left?.rows.length===1?finding.item:
  s.sorted.find(x=>x.cost>0&&!x.ambiguous&&unitKind(s,x)==="orders")||
  s.sorted.find(x=>x.cost>0&&!x.ambiguous&&unitKind(s,x));
 if(!focus||!unitKind(s,focus)||focus.ambiguous)return null;
 return focus;
}
export function placementEvidence(rows,amount){
 const items=rows.map(x=>({...x,now:economics(x.b,amount),before:economics(x.a,amount)}));
 const overall=economics(stats(rows.map(x=>x.b)),amount);
 return {items,overall};
}
export function hookCheck(row){
 const {a,b}=row;
 if(!a||!b||row.partial||!["hook","hold","perClick","result","ctr"].every(k=>finite(a[k])&&finite(b[k])))return null;
 if(Math.min(a.result,b.result)<10||a.hook<=b.hook||a.ctr<=b.ctr||a.result<=b.result)return null;
 if(b.hold<a.hold*.95||b.perClick<a.perClick*.95)return null;
 return {previous:a.hook,current:b.hook,stable:b.perClick===a.perClick};
}
export function queryTest(term,original,fact){
 if(!term||term.kind!=="copy"||term.gap||!(term.a?.ctr>term.b?.ctr))return null;
 const options=titleIdeas(term.term,original,fact);
 return options[0]||null;
}
export function evidenceNote(ctx,term){
 const {film,g,t}=ctx;
 if(term?.kind==="copy")return t("‘"+term.term+"’ 검색어를 포함한 광고그룹에서 검증한 조건 하나를 제목에 추가. 도착 페이지와 입찰은 유지. 7일 뒤 검색어 클릭률과 전환당 비용 확인.",
  "Test one verified detail in the ad group for “"+term.term+"”. Keep bids and destination fixed. Review query CTR and cost per conversion in seven days.");
 if(term?.kind==="zero")return t("‘"+term.term+"’의 구매 의도와 전환 집계 마감 확인. 판매 대상과 다르면 이 광고그룹에서 해당 검색어만 일치 제외 검토.",
  "Check intent and reporting lag for “"+term.term+"”. Only if irrelevant, review this exact query for exclusion in its ad group.");
 if(film?.kind==="hook"&&hookCheck(g))return t((g.segment?g.segment+" · ":"")+"원본과 같은 조건에서 첫 3초만 제품 사용 장면으로 교체해 테스트. 7일 뒤 3초 시청률과 건당 비용 확인.",
  (g.segment?g.segment+" · ":"")+"Test a product demonstration in the first three seconds. Keep everything else fixed. Check 3-second play rate and unit cost after seven days.");
 return null;
}
