"use client";
import { useLayoutEffect, useRef, useState } from "react";

// Private to this document. History carries only an opaque key in browsers
// without the Navigation API. Never store the search or the user's report.
const visits = new Map();
// One navigation only. The preview clears the hint when the route commits.
let returnKey;
export function setShelfReturn(key) {
  returnKey = key;
}

export function shelfVisitKey() {
  return window.navigation?.currentEntry?.key || window.history.state?.playbookShelf;
}

function remember(key, snapshot) {
  visits.delete(key);
  visits.set(key, snapshot);
  if (visits.size > 24) visits.delete(visits.keys().next().value);
}

export function useShelfVisit(locale, enabled) {
  const shelf = useRef(null);
  const searchInput = useRef(null);
  const [resume] = useState(() => {
    if (!enabled || typeof window === "undefined") return null;
    // An explicit return link pushes a new entry so Back can reopen the drill.
    const previous = visits.get(shelfVisitKey()) || visits.get(returnKey);
    return previous?.locale === locale ? previous : null;
  });
  const [query, setQuery] = useState(resume?.query || "");
  const [filter, setFilter] = useState(resume?.filter || "");

  useLayoutEffect(() => {
    const root = shelf.current;
    const input = searchInput.current;
    if (!enabled || !root || !input) return;
    let key = shelfVisitKey();
    if (!key) {
      key = crypto.randomUUID();
      window.history.replaceState({ ...window.history.state, playbookShelf: key }, "");
    }
    // Also restore on Forward to that new entry, independently of the original.
    if (resume && !visits.has(key)) remember(key, resume);
    let captured = false;
    const save = (target) => {
      const open = [...root.querySelectorAll("details[open][data-shelf-question]")].map(el => el.dataset.shelfQuestion);
      const filter = root.querySelector('[data-shelf-filter][aria-pressed="true"]')?.dataset.shelfFilter || "";
      // Browser Forward can leave the restored list without clicking the link
      // again. Preserve the original destination until the list changes.
      if (!target && resume?.target && resume.query === input.value && resume.filter === filter &&
        open.length === resume.open.length && open.every((id, i) => id === resume.open[i])) return;
      remember(key, {
        locale, query: input.value, filter, open,
        target: target?.dataset.shelfEntry, top: target?.getBoundingClientRect().top,
        scroll: window.scrollY,
      });
    };
    // The monitor resets scroll synchronously. Capture the originating control first.
    const onClick = event => {
      const target = event.target.closest("[data-shelf-entry]");
      if (!target || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      save(target);
      captured = true;
    };
    root.addEventListener("click", onClick, true);
    const frame = requestAnimationFrame(() => {
      if (!root.isConnected || shelfVisitKey() !== key) return;
      if (resume) {
        for (const item of root.querySelectorAll("details[data-shelf-question]")) {
          item.open = resume.open.includes(item.dataset.shelfQuestion);
        }
      }
      if (document.activeElement !== document.body && document.activeElement !== root.closest("main")) return;
      if (!resume) {
        root.querySelector("h1")?.focus({ preventScroll: true });
        window.scrollTo({ top: 0, behavior: "instant" });
        return;
      }
      if (!resume.target) {
        window.scrollTo({ top: resume.scroll, behavior: "instant" });
        return;
      }
      const control = [...root.querySelectorAll("[data-shelf-entry]")].find(el =>
        el.dataset.shelfEntry === resume.target && el.getClientRects().length && !el.disabled);
      const target = control || input;
      target.focus({ preventScroll: true });
      const rect = target.getBoundingClientRect();
      const top = control ? Math.max(80, Math.min(resume.top, window.innerHeight - rect.height - 12)) : 100;
      window.scrollBy({ top: rect.top - top, behavior: "instant" });
    });
    return () => {
      cancelAnimationFrame(frame);
      root.removeEventListener("click", onClick, true);
      if (!captured) save();
    };
  }, [enabled, locale, resume]);
  return { shelf, searchInput, query, setQuery, filter, setFilter };
}
