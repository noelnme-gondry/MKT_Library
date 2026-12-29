"use client";
import {useId,useRef,useState} from "react";
import {ChevronLeft,ChevronRight,MoveHorizontal} from "lucide-react";
const n=Number.isFinite;
const clamp=(x,max)=>Math.min(Math.max(x,0),max);
function extent(rows,withZero){
 let lo=withZero?0:Infinity,hi=withZero?0:-Infinity;
 for(const p of rows)for(const k of ["value","prior","lo","hi"]){
  if(n(p[k])){lo=Math.min(lo,p[k]);hi=Math.max(hi,p[k])}
 }
 if(lo===hi){const d=lo===0?1:Math.abs(lo)*.1;return [lo-d,hi+d]}
 return [lo,hi];
}
function Curve({view,selected,choose,fmt,t}){
 const {rows,mode,unit}=view,scatter=mode==="scatter",step=mode==="step";
 const uid=useId().replaceAll(":","");
 const [hot,setHot]=useState(null);
 const [low,high]=extent(rows,step||scatter);
 const index=hot??selected;
 const xmax=rows.reduce((v,r)=>Math.max(v,r.x||0),0)||1;
 const dx=i=>scatter?100*rows[i].x/xmax:rows.length===1?50:100*i/(rows.length-1);
 const dy=v=>100*(high-v)/(high-low);
 const at=(i,k)=>dx(i)+","+dy(rows[i][k]);
 function path(k){
  let d="",running=false;
  rows.forEach((r,i)=>{
   if(!n(r[k])){running=false;return}
   d+=!running?"M"+at(i,k):step?"H"+dx(i)+"V"+dy(r[k]):"L"+at(i,k);running=true;
  });
  return d;
 }
 const band=rows.every(r=>n(r.lo)&&n(r.hi));
 const fill=band?rows.map((r,i)=>at(i,"hi")).concat(rows.map((r,i)=>at(i,"lo")).reverse()).join(" "):null;
 const near=e=>{
  const box=e.currentTarget.getBoundingClientRect(),x=e.clientX-box.left,y=e.clientY-box.top;
  if(!scatter)return clamp(Math.round(x/box.width*(rows.length-1)),rows.length-1);
  let closest=0,min=Infinity;
  rows.forEach((r,i)=>{const diff=(dx(i)*box.width/100-x)**2+(dy(r.value)*box.height/100-y)**2;if(diff<min){min=diff;closest=i}});
  return closest;
 };
 const tick=v=>fmt(v,unit,true);
 const label=(i)=>rows[i].label.replace(/^\d{4}-(\d\d)-(\d\d)$/,"$1/$2");
 const current=rows[index]||rows[selected];
 return <div className="vaCurve">
  <div className="vaArea">
   {[0,1,2,3,4].map(i=><div key={i} style={{top:25*i+"%"}} className="vaGuide"><span>{tick(high-(high-low)*i/4)}</span></div>)}
   <div className="vaCanvas" data-chart-mark="plot" onPointerMove={e=>{if(e.pointerType==="mouse")setHot(near(e))}} onPointerLeave={()=>setHot(null)} onClick={e=>{setHot(null);choose(near(e),true)}}>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
     <defs><linearGradient id={uid} x1="0" x2="0" y1="0" y2="1"><stop stopColor="#1db285" stopOpacity=".26"/><stop offset="1" stopColor="#1db285" stopOpacity=".015"/></linearGradient></defs>
     {scatter?rows.map((r,i)=><ellipse key={i} cx={dx(i)} cy={dy(r.value)} rx=".8" ry="1.5" fill="#007a63" fillOpacity=".45"/>):<>
      {band?<polygon points={fill} fill="#abe6cd" fillOpacity=".68"/>:<path d={path("value")+"L100,100L0,100Z"} fill={"url(#"+uid+")"}/>}
      <path d={path("prior")} className="vaLine compare"/>
      <path d={path("value")} className="vaLine"/>
     </>}
    </svg>
    <i className="vaCursor" style={{left:dx(index)+"%",top:0}}/>
    <i className="vaPoint" style={{left:dx(index)+"%",top:dy(current.value)+"%"}}/>
    {hot!=null&&<div className="vaTip" style={{left:clamp(dx(index)-20,60)+"%"}}>{current.label} · {fmt(current.value,unit)}</div>}
   </div>
   <div className="vaAxis">{scatter?<><span>0</span><span>{view.xTitle}</span><span>{fmt(xmax)}</span></>:Array.from(new Set([0,Math.floor((rows.length-1)/2),rows.length-1])).map(i=><span key={i}>{label(i)}</span>)}</div>
  </div>
  <label className="vaSlide"><MoveHorizontal size={17}/><input type="range" min={0} max={rows.length-1} value={selected} aria-label={t("관측값 선택","Select observation")} aria-valuetext={rows[selected].label+" "+fmt(rows[selected].value,unit)} onChange={e=>{setHot(null);choose(+e.target.value)}}/><span>{selected+1} / {rows.length}</span></label>
 </div>
}
function Bars({view,fmt,selected,choose,t}){
 const {mode,rows,unit}=view;
 const [min,max]=extent(rows,true),pos=x=>100*(x-min)/(max-min),zero=pos(0);
 const size=7,page=Math.floor(selected/size),start=page*size;
 const list=useRef(null);
 const keys=(e,i)=>{
  const next=({ArrowDown:i+1,ArrowUp:i-1,Home:0,End:rows.length-1})[e.key];
  if(next===undefined)return;
  e.preventDefault();
  const trigger=e.currentTarget;
  choose(clamp(next,rows.length-1));
  requestAnimationFrame(()=>{
   if(document.activeElement===trigger||!trigger.isConnected&&document.activeElement===document.body)list.current?.querySelector('[aria-pressed=true]')?.focus();
  });
 };
 const width=v=>({left:(mode==="funnel"?(100-pos(v))/2:Math.min(zero,pos(v)))+"%",width:Math.abs(pos(v)-zero)+"%"});
 return <div ref={list} className="vaBars">
  {rows.slice(start,start+size).map((p,k)=>{
   const i=start+k;
   const ci=n(p.lo)&&n(p.hi);
   const price=["cpa","cpi","cpc","cpm"].includes(p.driver);
   return <button type="button" className="vaMark" key={i} data-chart-mark={i} onKeyDown={e=>keys(e,i)} aria-pressed={i===selected} onClick={()=>choose(i,true)} title={p.label}>
    <span>{p.label}</span><span className="vaLane" aria-hidden="true">
     {mode!=="funnel"&&<i className="vaZero" style={{left:zero+"%"}}/>}
     {ci?<><i className="vaWhisker" style={{left:pos(p.lo)+"%",width:(pos(p.hi)-pos(p.lo))+"%"}}/><i className="vaEstimate" style={{left:pos(p.value)+"%"}}/></>:<>
     {n(p.prior)&&<i className="vaBefore" style={width(p.prior)}/>}
     <i className={"vaFill"+((price?p.value>0:p.value<0)?" neg":"")+(n(p.prior)?" paired":"")} style={width(p.value)}/></>}
    </span>
    <b>{fmt(p.value,unit,true)}</b>
   </button>
  })}
  {rows.length>size&&<div className="vaPaginate">
   <button type="button" disabled={!page} aria-label={t("이전 묶음","Previous page")} onClick={()=>choose(start-size)}><ChevronLeft size={16}/></button>
   {start+1}–{Math.min(start+size,rows.length)} / {rows.length}
   <button type="button" disabled={start+size>=rows.length} aria-label={t("다음 묶음","Next page")} onClick={()=>choose(start+size)}><ChevronRight size={16}/></button>
  </div>}
 </div>
}
export default function ChartSurface(props){
 const {view,t}=props;
 const hasPrior=view.rows.some(r=>n(r.prior)),bounds=view.rows.some(r=>n(r.lo)&&n(r.hi));
 const curve=["line","scatter","step"].includes(view.mode);
 return <>
 <div className="vaLegend">
 <span>{view.measured||view.title}</span>
 {hasPrior&&<span className="prior">{view.prior}</span>}
 {bounds&&<span className="range">{t("추정 범위","Interval")}</span>}
 {!!view.missing&&<small>{t("산출 제외 ","Unavailable ")}{view.missing.toLocaleString("en-US")}</small>}
 </div>
 {curve?<Curve {...props}/>:<Bars {...props}/>}
 </>;
}
