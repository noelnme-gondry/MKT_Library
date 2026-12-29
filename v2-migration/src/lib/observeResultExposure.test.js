// @vitest-environment jsdom
import {afterEach,beforeEach,it,expect,vi} from "vitest";
import {waitFor} from "@testing-library/react";
import {observeResultExposure} from "./observeResultExposure";

let card,emit,focused,stop;
beforeEach(()=>{
  card=document.createElement("section");
  document.body.appendChild(card);
  focused=false;
  vi.spyOn(document,"hasFocus").mockImplementation(()=>focused);
  vi.stubGlobal("IntersectionObserver",class {
    constructor(callback) { emit=visible=>callback([{target:card,isIntersecting:visible,intersectionRatio:visible?0.7:0}]); }
    observe() {}
    disconnect() {}
  });
});
afterEach(()=>{
  stop?.();
  card.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("waits for focus and the last blocker, without needing another intersection",async()=>{
  const seen=vi.fn();
  stop=observeResultExposure(card,seen);
  emit(true);
  expect(seen).not.toHaveBeenCalled();
  card.setAttribute("inert","");
  focused=true;
  window.dispatchEvent(new Event("focus"));
  await new Promise(resolve=>requestAnimationFrame(resolve));
  expect(seen).not.toHaveBeenCalled();
  card.removeAttribute("inert");
  await waitFor(()=>expect(seen).toHaveBeenCalledTimes(1));
  emit(true);
  expect(seen).toHaveBeenCalledTimes(1);
});

it("retires a superseded result and rechecks the viewport before exposing its replacement",async()=>{
  focused=true;
  const stale=vi.fn(),latest=vi.fn();
  card.setAttribute("aria-hidden","true");
  const cancel=observeResultExposure(card,stale);
  emit(true);
  const lateEntry=emit;
  cancel();
  stop=observeResultExposure(card,latest);
  emit(true);
  emit(false);
  card.removeAttribute("aria-hidden");
  lateEntry(true);
  await new Promise(resolve=>requestAnimationFrame(resolve));
  expect(stale).not.toHaveBeenCalled();
  expect(latest).not.toHaveBeenCalled();
  emit(true);
  expect(latest).toHaveBeenCalledTimes(1);
});
