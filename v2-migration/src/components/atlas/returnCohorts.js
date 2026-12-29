import {runUserFunnel} from "@/utils/advanced-marketing/eventMath";
import {DAY,timestamp,observationEnd} from "@/utils/advanced-marketing/commonMath";
import {ratio} from "@/lib/guidedComparison";

// Purchase ledger in, equal follow-up per first observed buyer out. A repeat
// purchase within 30 days is not the engine's exact day-30 retention metric.
const iso=ms=>new Date(ms).toISOString();
const canonical=h=>h.trim().toLowerCase().replace(/[\s_-]/g,"");
const fields={order:["orderid","주문번호","주문id"],buyer:["customerid","userid","고객id","회원id","userkey","고객번호"],
 time:["orderedat","paidat","주문일시","결제일시","주문시각"],group:["segment","customergroup","고객군","첫구매유형","firstordersegment"]};
export function orderColumns(headers){
 const keys=headers.map(canonical);
 return Object.fromEntries(Object.entries(fields).map(([k,aliases])=>{
  const ix=keys.flatMap((h,i)=>aliases.includes(h)?[i]:[]);
  return [k,ix.length>1?-2:(ix[0]??-1)];
 }));
}
export function isLedger(table){
 const c=orderColumns(table.headers);
 return !table.google&&c.order!==-1&&(c.buyer!==-1||c.time!==-1);
}
export function demoOrders(){
 const records=[];
 for(const [month,segment,buyers,repeat] of [[1,"regular",100,40],[1,"coupon",100,10],[2,"regular",50,20],[2,"coupon",250,25]]){
  for(let i=0;i<buyers;i++){
   const id="CASE-"+month+"-"+segment+"-"+i,day=Date.UTC(2026,month-1,1+i%25,8);
   records.push([id+"-1",id,iso(day),segment]);
   if(i<repeat)records.push([id+"-2",id,iso(day+(3+i%25)*DAY),segment]);
  }
 }
 return {headers:["order_id","customer_id","ordered_at","segment"],records};
}
export function readOrders({headers,records},t){
 const c=orderColumns(headers),customers=new Map(),orders=new Set();
 if(Object.values(c).includes(-2))throw Error(t("같은 의미의 열이 두 개 있어요. 열을 하나씩 남겨 주세요.","Duplicate field aliases. Keep one per field."));
 if(Math.min(c.order,c.buyer,c.time)<0)throw Error(t("주문번호, 고객 ID, 주문일시 열이 필요합니다.","Include order_id, customer_id and ordered_at."));
 if(!records.length||records.length>50000)throw Error(t("주문 파일은 1~50,000행까지 분석합니다.","Use 1 to 50,000 orders."));
 for(const [i,row] of records.entries()){
  const order=row[c.order]?.trim(),buyer=row[c.buyer]?.trim(),segment=row[c.group]?.trim()||"";
  const fail=(a,b)=>{throw Error(t((i+2)+"행 · "+a,"Row "+(i+2)+" · "+b))};
  if(!order||!buyer)fail("주문번호와 익명 고객 ID를 확인하세요.","Order and anonymous customer IDs are required.");
  if(orders.has(order))fail("주문번호 중복. 상품 행을 주문 1건으로 합쳐 주세요.","Duplicate order. Roll up line items first.");
  orders.add(order);
  let time;
  try{time=timestamp(row[c.time],"ordered_at",i+2,{exactTime:true})}
  catch{fail("시간대가 있는 결제 시각을 넣어 주세요. 예) 2026-02-10T13:00:00+09:00","Include time zone, e.g. 2026-02-10T13:00:00+09:00")}
  if(!customers.has(buyer))customers.set(buyer,[]);
  customers.get(buyer).push({time,segment});
 }
 const byMonth=new Map();
 let i=0;
 for(const list of customers.values()){
  list.sort((a,b)=>a.time-b.time);
  if(list[1]?.time===list[0].time)throw Error(t("같은 고객의 첫 두 주문 시각이 겹쳐 순서를 알 수 없습니다.","Two initial orders have identical timestamps. Check the sequence."));
  const month=iso(list[0].time).slice(0,7),group=list[0].segment;
  if(!byMonth.has(month))byMonth.set(month,new Map());
  const groups=byMonth.get(month);
  if(!groups.has(group))groups.set(group,[]);
  // Replace identifiers before projection. Do not pass any other order fields.
  const who=String(++i);
  list.slice(0,2).forEach(({time},j)=>groups.get(group).push({event_id:who+"-"+j,user_id:who,event_time:iso(time),event_name:j?"repeat":"first"}));
 }
 // A reloaded example remains identified even if rows or columns moved.
 if(orders.size>0&&[...orders].every(id=>id.startsWith("CASE-"))){
  const source=demoOrders().records;
  byMonth.isSample=orders.size===source.length&&source.every(([id])=>orders.has(id));
 }
 return byMonth;
}
const score=(events,end)=>{
 const results=runUserFunnel(events,{steps:"first,repeat",observationEnd:end,windowDays:30,returnEvent:"repeat"});
 const point=results.tables.find(x=>x.id==="funnel").rows[1];
 return {n:point.denominator,again:point.count,rate:point.estimate,low:point.low,high:point.high};
};
export function compareOrders(months,end,t){
 let time;
 try{time=observationEnd(end)}catch{throw Error(t("관측이 끝난 날짜를 지정해 주세요.","Choose the last complete UTC day."))}
 const ready=[...months.keys()].sort().filter(m=>{
  const [y,month]=m.split("-").map(Number);
  return Date.UTC(y,month,1)+30*DAY-1<=time;
 });
 if(ready.length<2)throw Error(t("월말 이후 30일까지 집계가 끝난 구매월 2개가 필요해요.","Two purchase months with 30 full days after month end are required."));
 const [a,b]=ready.slice(-2).map(month=>{
  const groups=months.get(month),all=[...groups.values()].flat();
  if(groups.size>100)throw Error(t("고객군을 100개 이하로 묶어 주세요.","Use at most 100 segments per month."));
  const split=new Map([...groups].map(([key,rows])=>[key,score(rows,end)]));
  return {month,...score(all,end),split};
 });
 const groups=[...new Set([...a.split.keys(),...b.split.keys()])].map(name=>({name,a:a.split.get(name),b:b.split.get(name)}));
 const paired=groups.length>1&&groups.every(g=>g.name&&g.a&&g.b);
 const fixed=paired?groups.reduce((n,g)=>n+g.a.n*g.b.rate,0)/a.n:null;
 const sparse=groups.some(g=>!g.a||!g.b||Math.min(g.a.n,g.b.n)<30);
 return {a,b,groups,paired,sparse,fixed,mix:paired?b.rate-fixed:null,within:paired?fixed-a.rate:null,
   excluded:months.size-ready.length,change:ratio(b.n-a.n,a.n),end};
}
