// Pair this document's report visits with the control that opened each one.
// History gets only an opaque key on browsers without the Navigation API.
const visits = new Map();
let departure;
let pending;

function entry(mark = false) {
  const key = window.navigation?.currentEntry?.key;
  if (key) return key;
  if (!mark) return history.state?.reportVisit;
  const token = crypto.randomUUID();
  history.replaceState({ ...history.state, reportVisit: token }, "");
  return token;
}

function position(control) {
  return Array.from(document.querySelectorAll("[data-report-action]"))
    .filter(el => el.getClientRects().length).indexOf(control);
}

export function rememberReportOrigin(control, block, locale) {
  pending?.cancel();
  departure = {
    origin: entry(true), locale, tool: block.toolId, input: block.inputSignature,
    index: position(control), top: control.getBoundingClientRect().top,
  };
}

// Only a traversal from this exact report entry back to its own origin
// can request focus. Going forward to an analysis is not a return.
export function watchReportReturn(locale) {
  const key = entry(Boolean(departure));
  if (departure) {
    visits.set(key, departure);
    departure = null;
    if (visits.size > 24) visits.delete(visits.keys().next().value);
  }
  const visit = visits.get(key);
  if (!visit || visit.locale !== locale) return;
  // Next can synchronously unmount the report inside its popstate handler,
  // before a later listener receives the event. At layout cleanup the browser
  // already points to the destination entry and the next controls have not mounted.
  return () => {
    if (entry() !== visit.origin) return;
    pending?.cancel();
    const controller = new AbortController();
    const cancel = () => {
      controller.abort();
      clearTimeout(timeout);
      pending = null;
    };
    const timeout = setTimeout(cancel, 3000);
    pending = { visit, cancel };
    for (const event of ["pointerdown", "keydown", "wheel", "focusin", "popstate"]) {
      window.addEventListener(event, cancel, { capture: true, signal: controller.signal });
    }
  };
}

export function restoreReportControl(control, block, locale) {
  const visit = pending?.visit;
  if (!visit || !control || visit.locale !== locale || visit.tool !== block?.toolId ||
      visit.input !== block.inputSignature || visit.origin !== entry()) return;
  const frame = requestAnimationFrame(() => {
    if (pending?.visit !== visit || entry() !== visit.origin || !control.isConnected ||
        !control.getClientRects().length || position(control) !== visit.index) return;
    pending.cancel();
    if (document.activeElement !== document.body) return;
    control.focus({ preventScroll: true });
    const rect = control.getBoundingClientRect();
    const top = Math.max(80, Math.min(visit.top, innerHeight - rect.height - 16));
    if (Math.abs(rect.top - top) > 1) window.scrollBy({ top: rect.top - top, behavior: "instant" });
  });
  return () => cancelAnimationFrame(frame);
}
