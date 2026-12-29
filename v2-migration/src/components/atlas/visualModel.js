import { CREATIVE_FATIGUE } from "@/utils/creativeMath";
import { localized } from "@/lib/advanced-marketing/registry";

// A view is a projection of the current V2 result. No raw-file parsing,
// spreadsheet formula evaluation, inference, winner selection or imputation.
const n=Number.isFinite;
const ratio=(a,b)=>n(a)&&n(b)&&b>0?a/b:null;
const difference=(a,b)=>n(a)&&n(b)?a-b:null;
const point=(label,value,prior,details=[],extra={})=>({label:String(label??"—"),value,prior,details,...extra});
const space=new Intl.NumberFormat("en-US",{maximumFractionDigits:3});
export function shown(v,u="",currency="KRW"){
 if(!n(v))return "—";
 const num=u==="rate"||u==="perDay"?v*100:v;
 if(u==="p"&&v>=0&&v<0.001)return "<0.001";
 if(u==="p")return String(Number(v.toPrecision(4)));
 const m=Math.abs(num);
 const amount=m===0?"0":u==="money"&&["KRW","JPY"].includes(currency)&&m>=1?Math.round(num).toLocaleString("en-US"):m<0.01?Number(num.toPrecision(4)).toString():space.format(num);
 if(u==="money")return ({KRW:"₩",USD:"$",EUR:"€",JPY:"¥"}[currency]||currency+" ")+amount;
 return amount+({rate:"%",perDay:"%",pp:"%p",times:"×"}[u]||"");
}
function advanced(id,report,lang,add){
 const local=x=>localized(x,lang);
 const s=report.figure;
 const tab=report.tables.find(t=>t.id===s?.tableId);
 if(!tab)return;
 const cols=tab.columns;
 const column=k=>cols.find(c=>c.key===k);
 const name=k=>local(column(k)?.label);
 const text=cols.find(c=>c.type==="text")?.key;
 const sections=s.series?[...new Set(tab.rows.map(r=>r[s.series]))]:[null];
 const primary=s.value;
 const extras={"5-42":[2,3],"5-38":[3,7],"5-33":[1],"5-32":[1],"5-41":[5,4],"5-35":[5],"5-39":[4]};
 const keys=[primary,...(extras[id]||[]).map(i=>cols[i]?.key)].filter(Boolean);
 for(const section of sections)for(const key of keys){
  const main=primary===key;
  const tie=s.comparison||(id==="5-32"?cols[5]?.key:null);
  const kind=main?s.kind:"bar";
  const mode=id==="5-33"?"funnel":kind;
  const l=mode==="scatter"?text:s.label;
  const data=tab.rows.filter(r=>!s.series||r[s.series]===section).map(r=>{
   const ordered=mode==="scatter"?[column(s.label),...cols.filter(c=>c.key!==s.label)].filter(Boolean):cols;
   const d=ordered.filter(c=>c.key!==l&&c.key!==key&&(!main||![tie,s.low,s.high].includes(c.key))&&n(r[c.key])).map(c=>[local(c.label),r[c.key],c.type]);
   const label=id==="5-41"?local(r[l])+" → "+local(r[cols[1].key]):column(l)?.type==="rate"?shown(r[l],"rate"):local(r[l]);
   return point(label,r[key],main&&tie?r[tie]:null,d,{lo:main&&s.low?r[s.low]:null,hi:main&&s.high?r[s.high]:null,x:r[s.label]});
  });
  add(section?local(section)+" · "+name(key):name(key),mode,column(key)?.type,data,{prior:main&&tie?name(tie):"",xTitle:mode==="scatter"?name(s.label):"",measured:name(key)});
 }
}

export function visualModel({id,workbook,visual,report,lang="ko",sample=false}){
 const t=(ko,en)=>lang==="en"?en:ko;
 const views=[];
 const add=(title,mode,unit,points,opt={})=>{
  const rows=points.filter(r=>n(r.value)&&(mode!=="scatter"||n(r.x)));
  if(rows.length)views.push({title,mode,unit,rows,missing:points.length-rows.length,...opt});
 };
 if(report?.figure){advanced(id,report,lang,add);return views}
 const get=(k,skip=1)=>workbook?.calculationTables?.find(x=>x.name===k)?.rows?.slice(skip)||[];
 const now=t("최근","Recent"),prev=t("직전","Prior"),spend=t("지출","Spend"),actual=t("실제","Actual"),model=t("모형 추정","Model"),inst=t("설치","Installs"),days=t("관측일","Days"),conv=t("전환","Conversions");
 const pair={prior:prev,measured:now};
 const delta=t("차이","Gap");
 const money="money",rate="rate";
 const series=(title,table,i,j,opt={})=>add(title,"line","",get(table).map(r=>point(r[0],r[i],r[j],[],opt.bounds?{lo:r[opt.bounds[0]],hi:r[opt.bounds[1]]}:{})),opt);
 const flow=(title,list,lead,base)=>add(title,"line","",list.map(([label,a,b])=>point(label,a,b,[[delta,difference(a,b)]])),{measured:lead,prior:base});
 switch(id){
 case "5-2":{
  const rows=visual?.metrics||[];
  add(t("직전 대비 증감률","Change vs prior"),"delta",rate,rows.map(r=>{
   const u=["ctr","cvr","ret","roas","hook","hold","arrival","perClick"].includes(r.key)?rate:["cost","cpi","cpa","rev","profit","cpm","cpc"].includes(r.key)?money:"";
   return point(r.label,r.wow,null,[[prev,r.prev,u],[now,r.recent,u]],{driver:r.key});
  }));break;
 }
 case "5-21":{
  const sorted=rows=>[...(rows||[])].sort((a,b)=>Math.abs(b.contribution)-Math.abs(a.contribution));
  const mix=t("구성 변화","Mix"),eff=t("효율 변화","Rate"),net=t("단가 기여","Net contribution");
  for(const [key,title] of [["contribution",net],["mix",mix],["rate",eff]]){
   const level=(rows,depth)=>{
    const pts=sorted(rows).map(r=>{
     const node=point(r.key||t("미지정","Unspecified"),r[key],null,[[mix,r.mix],[eff,r.rate],[net,r.contribution]].filter(([label])=>label!==title).map(([l,v])=>[l,v,visual.unit??money]));
     if(depth<2){
      const children=(depth===0?visual.campaigns:visual.creatives)?.filter(child=>child.chKey===r.chKey&&(depth===0||child.cmpKey===r.cmpKey));
      if(children?.some(c=>n(c[key]))){
       node.expand=()=>({rows:level(children,depth+1),mode:"delta",title,unit:visual.unit??money});
       node.action=depth===0?t("캠페인별로 분해","Split by campaign"):t("소재별로 분해","Split by creative");
      }
     }
     return node;
    });
    return pts.filter(r=>n(r.value));
   };
   add(title,"delta",visual?.unit??money,level(visual?.channel,0));
  }break;
 }
 case "5-18-trend":{
  series(t("실제와 추세","Actual & trend"),"TREND_DECOMPOSITION",1,3,{measured:actual,prior:t("추세","STL trend")});
  series(t("추세 외 변동","Outside trend"),"TREND_DECOMPOSITION",4);break;
 }
 case "5-29":{
  add(t("구성비","Population share"),"bar",rate,get("DISTRIBUTION").map(r=>point(r[0],r[6],r[5],[[now,r[2]],[prev,r[1]]])),pair);
  add(t("구성 효과","Mix effect"),"delta",rate,get("MIX_RATE").map(r=>point(r[0],r[5],null,[[t("비율 효과","Rate effect"),r[6],rate],[t("교호작용","Interaction"),r[7],rate]])));break;
 }
 case "5-25":{
  const rows=get("COLLINEARITY_DIAGNOSTICS");
  for(const k of new Set(rows.map(r=>r[0])))add(k==="VIF"?"VIF":t("채널 간 상관","Pairwise correlation"),"delta","",rows.filter(r=>r[0]===k).map(r=>point([r[1],r[2]].filter(Boolean).join(" × "),r[3],null,[[t("점검 기준","Check threshold"),r[6]],["p (adj.)",r[4],"p"]])));break;
 }
 case "5-31":
 case "5-3":{
  const ops=id==="5-31", rows=get(ops?"OPS_BUDGET":"BUDGET_PLAN"),i=ops?2:1,j=ops?5:4,lo=ops?6:10;
  const names={prior:t("현재","Current"),measured:t("조정안","Proposed")};
  add(t("하루 배분액","Daily budget"),"bar",money,rows.map(r=>point(r[0],r[3],r[i],[[t("변화","Change"),difference(r[3],r[i]),money],[t("하한","Lower bound"),r[lo],money],[t("상한","Upper bound"),r[lo+1],money]])),names);
  add(t("모형 예상 성과","Modeled outcomes"),"bar","",rows.map(r=>point(r[0],r[j],r[ops?4:2],[[names.prior,r[i],money],[names.measured,r[3],money]])),names);
  if(ops)add(t("캠페인 실적","Campaign outcomes"),"bar","",get("OPS_CAMPAIGNS").map(r=>point(r[0],r[6],r[3],[[spend,r[5],money]])),pair);break;
 }
 case "5-18-mmm":{
  series(t("모형 적합","Model fit"),"MMM_WEEKLY_CONTRIBUTION",2,1,{bounds:[3,4],measured:model,prior:actual});
  const table=workbook?.calculationTables?.find(x=>x.name==="MMM_WEEKLY_CONTRIBUTION")?.rows;
  if(table&&views[0])for(const row of views[0].rows){
    const data=table.find(r=>String(r[0])===row.label);
    const parts=table[0].slice(7,-3).map((label,i)=>point(label,data?.[i+7])).filter(p=>n(p.value));
    if(parts.length){row.action=t("이 주의 모형 기여 분해","Split this week's modeled contributions");row.expand=()=>({title:t("모형 기여","Modeled contributions"),mode:"delta",rows:parts})}
  }
  series(t("잔차","Residuals"),"MMM_WEEKLY_CONTRIBUTION",5);break;
 }
 case "5-18-forecast":{
  series(t("예측과 범위","Forecast & range"),"FORECAST_HORIZON",1,undefined,{bounds:[2,3]});
  add(t("검증 오차","Validation error"),"bar","",get("FORECAST_VALIDATION").map(r=>point(r[0],r[1],r[3])),{prior:t("검증 기준","Threshold"),measured:"wMAPE (%)"});break;
 }
 case "5-4":{
  const rows=get("AB_ARM_OUTPUT");
  add(t("그룹 전환율","Arm rates"),"bar",rate,rows.map(r=>point(r[0],r[3],null,[["n",r[2]],["Holm p",r[6],"p"]])));
  if(!views.length)rates(get("AB_READOUT")[0],"A","B");
  add(t("표본 수","Sample size"),"bar","",rows.map(r=>point(r[0],r[2],null,[[t("전환율","Conversion rate"),r[3],rate]])));break;
 }
 case "5-23":{
  rates(get("HOLDOUT_INCREMENTALITY")[0],t("차단","Holdout"),t("노출","Exposed"));
  const r=get("PREPOST_INCREMENTALITY")[0];
  if(r)add(t("일평균","Daily mean"),"bar","",[point(t("처리군","Treatment"),r[2],r[1]),...(r[0]?[point(t("대조군","Control"),r[4],r[3])]:[])],{prior:t("전","Before"),measured:t("후","After")});break;
 }
 case "5-24":{
  const trend=visual?.profileTrend;
  flow(t("성과와 미집행 추정","Actual & counterfactual"),(visual?.points||[]).map(p=>[p.date,p.value,trend?trend.intercept+trend.slope*p.time:p.counterfactual]),actual,t("미집행 추정","Without campaign"));break;
 }
 case "5-18-cannibal":{
  const rows=get("CANNIBALIZATION_SIGNALS");
  add(t("순탄력성","Net elasticity"),"interval","",rows.map(r=>point(r[0],r[6],null,[[t("활성 주","Active weeks"),r[2]]],{lo:r[7],hi:r[8]})));
  add(t("상관계수","Correlations"),"delta","",rows.map(r=>point(r[0],r[4],r[5])),{prior:t("1차 차분","First difference"),measured:t("추세 제거","Detrended")});break;
 }
 case "5-18-paid-organic":{
  flow(t("유료와 자연 유입","Paid & organic"),get("PAID_ORGANIC_WOW"),t("유료","Paid"),t("자연 유입","Organic"));
  add(t("유료 유입 비중","Paid share"),"line",rate,get("PAID_ORGANIC_WOW").map(([week,paid,organic])=>point(week,n(organic)?ratio(paid,paid+organic):null,null,[[t("유료","Paid"),paid],[t("자연 유입","Organic"),organic]])));break;
 }
 case "5-30":{
  add(t("함께 기록된 설치","Shared installs"),"bar","",get("OVERLAP").map(r=>point(r[0]+" × "+r[1],r[2],null,[[t("비중","Share"),r[3],rate]])));
  add(t("클릭 경로","Click paths"),"bar","",get("PATHS").map(r=>point(r[0],r[1])));break;
 }
 case "9-6":{
  const rows=get("CREATIVE_FATIGUE");
  const byId=CREATIVE_FATIGUE.mergeCreativeDaily(visual?.dailyInput||[]);
  const fields=[[2,t("피로 점수","Fatigue score"),rate],[4,t("일별 CTR 변화","Daily CTR change"),rate],[6,t("일별 CPM 변화","Daily CPM change"),rate]];
  for(const [i,title,u] of fields)add(title,i===2?"bar":"delta",u,rows.map(r=>point(r[0],r[i],null,[[days,r[1]],...fields.filter(([j])=>j!==i).map(([j,l,u])=>[l,r[j],u])])).sort((a,b)=>(Math.abs(b.value)||0)-(Math.abs(a.value)||0)));
  for(const view of views)for(const row of view.rows){
   const data=byId.get(row.label);
   if(!data?.some(r=>r.impressions>0))continue;
   row.action=t("날짜별 CTR 보기","Inspect CTR by day");
   row.expand=()=>{
    const marks=data.map(r=>point(r.date,ratio(r.clicks,r.impressions),null,[[t("노출","Impressions"),r.impressions],[t("클릭","Clicks"),r.clicks],[spend,r.spend,money]])).filter(r=>n(r.value));
    const contiguous=marks.every((r,i)=>!i||Date.parse(r.label)-Date.parse(marks[i-1].label)===86400000);
    return {rows:marks,mode:contiguous&&marks.length>1?"line":"bar",unit:rate,title:t("관측일 CTR","Observed CTR"),missing:data.length-marks.length};
   };
  }
  break;
 }
 case "9-1":{
  const rows=get("CONTENT_ELEMENT_EFFECTS");
  add(t("보정 후 연관","Adjusted association"),"interval",sample?"pp":"",rows.map(r=>point(r[0],r[1],null,[["BH p",r[4],"p"],["p",r[3],"p"]],{lo:r[5],hi:r[6]})));break;
 }
 case "5-26":{
  for(const [i,title] of [[4,spend],[5,t("탭","Taps")],[6,inst]])add(title,"bar",i===4?money:"",get("ASA_ACTIONS").map(r=>point(r[0],r[i],null,[[spend,r[4],money],[t("탭","Taps"),r[5]],[inst,r[6]]].filter(([l])=>l!==title))));break;
 }
 case "5-27":{
  for(const [i,title] of [[4,inst],[3,t("조회","Views")]])add(title,"bar","",get("ASO_DECOMPOSITION",6).map(r=>point(r[0],r[i],r[i-2],[[t("조회 → 설치","View → install"),ratio(r[4],r[3]),rate]])),pair);break;
 }
 case "5-20":{
  for(const [i,l] of [[7,t("리프트","Lift")],[4,t("정밀도","Precision")],[5,t("재현율","Recall")]])add(l,"bar",i===7?"times":rate,get("AHA_CANDIDATES").map(r=>point(r[0],r[i],null,[[t("관측 창","Window"),r[1]],[t("횟수","Frequency"),r[2]],["n",r[3]]])));break;
 }
 case "5-28":{
  add(t("유지율","Survival"),"step",rate,get("SURVIVAL_CURVE").map(r=>point(r[0],r[4],null,[[t("위험집단","At risk"),r[1]],[t("이탈","Events"),r[2]],[t("중도절단","Censored"),r[3]]],{lo:r[5],hi:r[6]})));
  add(t("위험집단","At risk"),"bar","",get("SURVIVAL_CURVE").map(r=>point(r[0],r[1],null,[[t("이탈","Events"),r[2]]])));break;
 }
 }
 return views;
 function rates(row,a,b){
  if(!row)return;
  add(t("전환율","Conversion rate"),"bar",rate,[a,b].map((label,i)=>point(label,ratio(row[2*i],row[2*i+1]),null,[[conv,row[2*i]],["n",row[2*i+1]]])));
 }
}
