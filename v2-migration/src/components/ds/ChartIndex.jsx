"use client";
import {useEffect, useRef} from "react";

// In-memory previews of live figures in this result only. A chart may be
// hidden by an inactive tab or belong to a second analysis on the same page.
export default function ChartIndex({locale}){
  const ref=useRef(null);
  useEffect(()=>{
    const root=ref.current;
    const card=root?.closest(".result-action-card");
    const scope=card?.closest(".tool-page-shell__main,.tab-pane,.dashboard-main,main");
    if(!scope)return;
    let frame;
    const rendered=new Map();
    const sync=()=>{
      const plots=[];
      if(card.getClientRects().length&&[...scope.querySelectorAll(".result-action-card")].filter(el=>el.getClientRects().length).length===1){
        for(const canvas of scope.querySelectorAll("canvas[data-plot-ready]")){
          if(canvas.closest("dialog,[role=dialog],[hidden],[aria-hidden=true],.chart-index")||!canvas.getClientRects().length||
            !canvas.width||!canvas.height||canvas.tabIndex<0)continue;
          const title=canvas.getAttribute("aria-label")||canvas.closest("section")?.querySelector("h2,h3")?.textContent;
          if(!title)continue;
          plots.push({canvas,title});
          if(plots.length===3)break;
        }
      }
      for(const [canvas,button] of rendered)if(!plots.some(x=>x.canvas===canvas)){
        button.remove();
        rendered.delete(canvas);
      }
      plots.forEach(({canvas,title},i)=>{
        let button=rendered.get(canvas);
        if(!button){
          button=document.createElement("button");
          button.type="button";
          const image=document.createElement("canvas");
          image.setAttribute("aria-hidden","true");
          button.append(image,document.createElement("span"));
          button.addEventListener("click",()=>{
            if(!canvas.isConnected)return;
            canvas.focus({preventScroll:true});
            canvas.scrollIntoView({block:"center",inline:"nearest"});
          });
          rendered.set(canvas,button);
          root.append(button);
        }
        const caption=button.lastElementChild;
        caption.textContent=title+" ↘";
        button.setAttribute("aria-label",(locale==="en"?"Inspect chart ":"차트로 이동 ")+title);
        button.style.order=i;
        const preview=button.firstElementChild;
        const scale=Math.min(1,720/canvas.width);
        preview.width=Math.round(canvas.width*scale);
        preview.height=Math.round(canvas.height*scale);
        preview.getContext("2d").drawImage(canvas,0,0,preview.width,preview.height);
      });
    };
    const schedule=()=>{
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(sync);
    };
    const observer=new MutationObserver(schedule);
    observer.observe(scope,{subtree:true,attributes:true,attributeFilter:["hidden","data-plot-ready","aria-hidden"]});
    scope.addEventListener("plot-rendered",schedule);
    schedule();
    return ()=>{
      cancelAnimationFrame(frame);
      observer.disconnect();
      scope.removeEventListener("plot-rendered",schedule);
      root.replaceChildren();
    };
  },[locale]);
  return <div className="chart-index no-print" ref={ref} data-figure-skip=""/>;
}
