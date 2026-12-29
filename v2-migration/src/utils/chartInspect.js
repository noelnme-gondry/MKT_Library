// Read the chart's own formatted tooltip, including per-tool units and
// confidence intervals. No data leaves this chart instance or survives update.
const bindings = new WeakMap();
function marks(chart) {
  const list = [];
  for (const meta of chart.getSortedVisibleDatasetMetas()) {
    meta.data.forEach((mark,index)=>{
      if (mark.skip || mark.hidden || chart.data.datasets[meta.index].data[index]==null ||
        !chart.getDataVisibility(index)) return;
      const pos = mark.tooltipPosition(true);
      if (Number.isFinite(pos.x) && Number.isFinite(pos.y))
        list.push({index,datasetIndex:meta.index,pos});
    });
  }
  return list;
}
function node(name,text) {
  const el=document.createElement(name);
  if (text!=null) el.textContent=text;
  return el;
}

function inspect(chart,hit) {
  const binding=bindings.get(chart);
  if (!binding || binding.dialog || !chart.tooltip?.setActiveElements || chart.options.onClick) return;
  const list=marks(chart);
  const initial=hit?list.findIndex(item=>item.index===hit.index&&item.datasetIndex===hit.datasetIndex):0;
  if (!list[initial])return;
  const {canvas,english}=binding;
  const tr=(ko,en)=>english?en:ko;
  const dialog=node("dialog");
  dialog.className="chart-inspection";
  binding.dialog=dialog;
  const heading=tr("차트 지점 비교","Compare chart points");
  dialog.setAttribute("aria-label",heading);
  const close=node("button",tr("닫기","Close"));
  close.type="button";
  close.addEventListener("click",()=>dialog.close());
  const header=node("header");
  header.append(node("strong",heading),close);
  dialog.append(header);
  let current=initial;
  const detail=node("div");
  detail.setAttribute("aria-live","polite");
  const controls=node("footer");
  const prev=node("button",tr("← 이전","← Previous"));
  const next=node("button",tr("다음 →","Next →"));
  const counter=node("span");
  controls.append(prev,counter,next);
  dialog.append(detail,controls);
  function capture(i,name){
    const {pos,index,datasetIndex}=list[i];
    chart.tooltip.setActiveElements([{index,datasetIndex}],pos);
    const tip=chart.tooltip;
    const box=node("section");
    box.append(node("small",name));
    const title=tip.title?.join(" ")||chart.data.labels?.[index];
    if(title!=null)box.append(node("strong",title));
    const lines=[...(tip.beforeBody||[]),...(tip.body||[]).flatMap(x=>[...x.before,...x.lines,...x.after]),
      ...(tip.afterBody||[]),...(tip.footer||[])];
    for(const line of lines)box.append(node("p",line));
    if(!lines.length)box.append(node("p",tr("표시 가능한 값 없음","No display value")));
    return box;
  }
  const anchor=capture(initial,tr("선택 지점","Selected point"));
  function render(){
    detail.replaceChildren(anchor);
    if(current!==initial)detail.append(capture(current,tr("비교 지점","Comparison point")));
    counter.textContent=(current+1)+" / "+list.length;
    controls.hidden=list.length===1;
  }
  function move(step){current=(current+step+list.length)%list.length;render();}
  prev.addEventListener("click",()=>move(-1));
  next.addEventListener("click",()=>move(1));
  dialog.addEventListener("keydown",e=>{
    if(e.key!=="ArrowLeft"&&e.key!=="ArrowRight")return;
    e.preventDefault();
    move(e.key==="ArrowLeft"?-1:1);
  });
  dialog.addEventListener("close",()=>{
    dialog.remove();
    binding.dialog=null;
    if(!bindings.has(chart))return;
    chart.tooltip?.setActiveElements([],{x:0,y:0});
    if(canvas.isConnected&&document.activeElement===document.body)canvas.focus({preventScroll:true});
  });
  render();
  document.body.append(dialog);
  dialog.showModal();
}
export const chartInspectPlugin = {
  id:"gopInspect",
  afterInit(chart) {
    const canvas=chart.canvas;
    if(!canvas?.isConnected||!canvas.ownerDocument.defaultView?.HTMLDialogElement?.prototype?.showModal||
       chart.options.onClick||canvas.closest('[aria-hidden="true"]')||canvas.getAttribute("aria-hidden")==="true")return;
    const english=location.pathname.startsWith("/en/")||document.documentElement.lang==="en";
    const old=[];
    const apply=(name,value)=>{
      const previous=canvas.getAttribute(name);
      if(previous===value)return;
      old.push([name,previous,value]);
      canvas.setAttribute(name,value);
    };
    const hint=english?"Select a point or press Enter to compare":"지점을 누르거나 Enter로 비교";
    if(!canvas.hasAttribute("role"))apply("role","button");
    if(!canvas.hasAttribute("tabindex"))apply("tabindex","0");
    if(!canvas.hasAttribute("aria-label")&&!canvas.hasAttribute("aria-labelledby"))
      apply("aria-label",canvas.closest("section")?.querySelector("h2,h3")?.textContent||hint);
    apply("aria-description",hint);
    if(!canvas.title)apply("title",hint);
    const key=e=>{
      if(e.key==="Enter"||e.key===" "){e.preventDefault();inspect(chart);}
    };
    canvas.addEventListener("keydown",key);
    bindings.set(chart,{canvas,english,key,old});
  },
  afterRender(chart){
    const state=bindings.get(chart);
    if(!state||!state.dirty)return;
    state.dirty=false;
    state.canvas.dataset.plotReady="";
    state.canvas.dispatchEvent(new Event("plot-rendered",{bubbles:true}));
  },
  afterEvent(chart,{event,replay,inChartArea}) {
    if(!replay&&inChartArea&&event.type==="click"&&event.native&&bindings.has(chart)) {
      const [hit]=chart.getElementsAtEventForMode(event.native,"nearest",{intersect:false},true);
      if(hit)inspect(chart,hit);
    }
  },
  beforeUpdate(chart) {
    const state=bindings.get(chart);
    if(state){
      state.dirty=true;
      state.dialog?.close();
    }
  },
  afterDestroy(chart) {
    const state=bindings.get(chart);
    if(!state)return;
    bindings.delete(chart);
    state.dialog?.close();
    delete state.canvas.dataset.plotReady;
    state.canvas.removeEventListener("keydown",state.key);
    // React may have already committed the next chart's label on this canvas.
    for(const [key,value,applied] of state.old) {
      if(state.canvas.getAttribute(key)!==applied)continue;
      if(value==null)state.canvas.removeAttribute(key);
      else state.canvas.setAttribute(key,value);
    }
  },
};
