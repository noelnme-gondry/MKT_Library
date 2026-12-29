"use client";
import {useId,useState} from "react";
import {ChevronRight,ArrowRight} from "lucide-react";
import {allowance,economics,unitKind} from "./decisionModel";
import {num,format} from "./Plots";
import "./orderCheck.css";

function Price({field,value,onChange,error,unit,label,t}){
 const id=useId();
 return <label>{label} · {unit}
 <input type="text" inputMode="decimal" data-price={field} autoComplete="off" placeholder={t("직접 입력","Enter amount")} value={value||""} aria-invalid={!!error}
  aria-describedby={error?id:undefined} onChange={e=>onChange(field,e.target.value)}/>
 {error&&<small id={id} role="alert">{field==="variable"?t("0 이상","Zero or more"):t("0 초과","Above zero")} · {["KRW","JPY"].includes(unit)?t("정수","whole units"):t("소수 둘째 자리까지","up to two decimals")}</small>}</label>
}
export function PriceFields({values,set,unit,orders,t}){
 const {errors}=allowance(values,unit,orders);
 const change=(k,value)=>set({...values,[k]:value});
 return <div className="dcFields">
 {(orders?[["net",t("주문당 순매출","Net sales per order")],["variable",t("광고비 외 변동비","Other variable costs")]]:[["target",t("성과 1건당 목표 비용","Target cost per result")]]).map(([k,label])=>
  <Price key={k} field={k} value={values[k]} onChange={change} error={errors[k]} {...{unit,label,t}}/>)}
 </div>
}

export function OrderCheck({row,orders,unit,t,compact=false}){
 const [values,set]=useState({});
 const {amount}=allowance(values,unit,orders);
 const m=economics(row,amount),cash=format("cpa",unit);
 if(!m)return null;
 const title=orders?t("광고비를 빼면 얼마나 남나요?","What remains after ad spend?"):t("내 목표 비용과 비교","Check against my target");
 const seen=m.status!=="unpriced";
 const calc=<div className="dcCalc">
  <PriceFields {...{values,set,unit,orders,t}}/>
  <small>{orders?t("같은 상품의 구매 1건을 주문 1건으로 봅니다. 반품·할인을 뺀 매출과 원가·배송·수수료의 주문당 평균을 입력하세요.","One purchase per order, same product. Enter sales after refunds and discounts, then unit cost, delivery and fees."):
  t("목표와 같은 전환 정의와 기여 기간인지 확인하세요.","Confirm the same conversion and attribution window.")}</small>
  <div aria-live="polite" aria-atomic="true">{seen&&<>
   <div className="dcResult" data-effect={m.status}>
    <span>{orders?t("광고비 차감 후 추정 기여액","Estimated contribution after ads"):t("목표 대비 지출 여유","Spend headroom at target")}</span>
    <strong>{m.gap<0?"−":m.gap>0?"+":""}{cash(Math.abs(m.gap))}</strong>
   </div>
   <small>{cash(amount)} × {num(m.result)} − {cash(m.cost)} · {orders?t("고정비 제외","Excludes fixed costs"):t("수익성 미확인","Profit unknown")}</small>
   <p>{m.result===0?t("전환 집계가 끝났는지, 추적 이벤트가 정상인지 먼저 확인하세요.","Check tracking and conversion lag before changing spend."):
   m.gap<0?t("증액은 보류하고 같은 대상의 일별 자료에서 어느 날부터 기준을 넘었는지 확인하세요.","Hold expansion. Check daily data for this same item to locate the overshoot."):
   t("현재 가정에서 기준을 충족합니다. 증액 전 추가 지출의 효율은 따로 확인하세요.","This meets the entered threshold. Check marginal efficiency before scaling.")}</p>
  </>}</div>
 </div>;
 return compact?<details className="dcOrder"><summary>{title}</summary>{calc}</details>:calc;
}

export function CostReview({s,row,t,heading,select,spread,compare}){
 const orders=unitKind(s,row)==="orders",cash=format("cpa",s.currency),zero=row.result===0;
 const video=s.g&&/video|동영상|영상/i.test(row.channel);
 const name=row.ad||row.campaign;
 const line=zero?(video?t("영상 조회가 목표였나요?","Was this video meant for views?"):t("성과 집계가 끝났나요?","Is reporting complete?")):
 orders?t("한 주문에 "+cash(row.cpa)+" 이상 남나요?","Does an order cover "+cash(row.cpa)+" in ads?"):
 t(row.label+" 한 건에 "+cash(row.cpa)+". 목표 안에 들까요?",cash(row.cpa)+" per result. Within target?");
 return <section className="dcReview" data-discovery={zero?"zero":orders?"orders":"target"}>
  <div>
   <div className="dcTarget">{name}{row.segment&&" · "+row.segment} · #{row.row}</div>
   <h1 ref={heading} data-atlas-head="" tabIndex={-1}>{line}</h1>
   <div className="dcTotals"><span>{t("지출","Spend")} <b>{cash(row.cost)}</b></span><span>{row.label} <b>{num(row.result)}</b></span></div>
   <button className="textBtn" data-inspect-source="" onClick={()=>select({anchor:row,rows:[row]})}>{t("원본 행과 일별 분석 보기","Source row and daily follow-up")}<ChevronRight size={15}/></button>
  </div>
  <div className="dcBusiness">
   {zero?<><h2>{t("지출의 ","")+num(100*row.cost/s.totals.cost)+t("% · "+row.label+" 0건","% of spend · zero "+row.label.toLowerCase())}</h2>
   <p>{video?t("조회가 목표면 조회수·조회당 비용으로 보세요. 구매가 목표면 전환 액션과 집계 지연을 확인하세요.","For a view goal, check views and cost per view. For sales, check tracking and conversion lag."):
   t("추적 이벤트와 집계 지연을 확인하세요. 0건만 보고 광고를 끄거나 검색어를 제외할 수 없어요.","Verify tracking and attribution lag. A zero alone does not justify pausing or excluding a query.")}</p></>:
   <><h2>{orders?t("주문 1건의 광고비 회수 기준","Break-even check per order"):t("목표가 있어야 판단할 수 있어요","Enter your target to compare")}</h2>
   <OrderCheck row={row} unit={s.currency} orders={orders} t={t}/></>}
   {spread&&<details className="dcConfirm"><summary>{t("다른 캠페인과 비교하려면","Compare with another campaign")}</summary>
   <p>{spread.left.name} / {spread.right.name}</p>
   <button className="textBtn" data-same-value="" onClick={compare}>{t("같은 상품·마진·성과 기준임을 확인하고 비교","Same product, margin and conversion basis · compare")}<ArrowRight size={16}/></button></details>}
  </div>
 </section>
}
