// IntersectionObserver reports layout overlap even behind a portal. A pending
// result may become readable without a new intersection when that portal closes.
function readable(target) {
  if (!target.isConnected || document.visibilityState !== "visible" || document.hidden ||
      !document.hasFocus() || target.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
  if (target.checkVisibility?.({checkOpacity:true,checkVisibilityCSS:true}) === false) return false;
  for (const dialog of document.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"]')) {
    if (!dialog.contains(target) && !dialog.closest('[hidden], [inert], [aria-hidden="true"]') &&
        dialog.checkVisibility?.({checkOpacity:true,checkVisibilityCSS:true}) !== false) return false;
  }
  if (typeof document.elementFromPoint !== "function") return true;
  // Recheck current geometry after a scroll or focus restoration. The last
  // intersection entry may belong to the previous frame.
  const box=target.getBoundingClientRect();
  const left=Math.max(box.left,0), right=Math.min(box.right,window.innerWidth);
  const top=Math.max(box.top,0), bottom=Math.min(box.bottom,window.innerHeight);
  if (right<=left || bottom<=top) return false;
  return [0.5,0.25,0.75].some(fraction=>
    target.contains(document.elementFromPoint((left+right)/2,top+(bottom-top)*fraction)));
}

export function observeResultExposure(target, onExposure) {
  if (!target || typeof IntersectionObserver !== "function") return;
  let intersecting=false, stopped=false, watching=false, frame=0;
  const changes=new MutationObserver(schedule);
  const observer=new IntersectionObserver(entries=>{
    if (stopped) return;
    for (const entry of entries) {
      if (entry.target===target) intersecting=entry.isIntersecting && entry.intersectionRatio>0;
    }
    check();
  },{threshold:[0,0.1]});

  function schedule() {
    if (stopped || !intersecting || frame) return;
    frame=requestAnimationFrame(()=>{frame=0;check();});
  }
  function watch(blocked) {
    if (watching===blocked) return;
    watching=blocked;
    if (blocked) changes.observe(document.body,{childList:true,subtree:true,attributes:true,
      attributeFilter:["aria-hidden","aria-modal","inert","hidden","open","data-state","style","class"]});
    else changes.disconnect();
    const method=blocked?"addEventListener":"removeEventListener";
    document[method]("visibilitychange",schedule);
    document[method]("scroll",schedule,true);
    document[method]("transitionend",schedule,true);
    for (const event of ["focus","pageshow","resize"]) window[method](event,schedule);
  }
  function stop() {
    stopped=true;
    observer.disconnect();
    watch(false);
    if (frame) cancelAnimationFrame(frame);
  }
  function check() {
    if (stopped) return;
    if (!intersecting) {watch(false);return;}
    if (!readable(target)) {watch(true);return;}
    stop();
    onExposure();
  }
  observer.observe(target);
  return stop;
}
