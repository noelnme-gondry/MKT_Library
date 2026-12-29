import { isIsoDate } from "./budgetPlanner/plannerStats";
import { readNumber } from "./guidedComparison";
import { queryKeys, savedQuery } from "./weeklyDecision";
import { scopedGroup, snapshotWeek } from "./weeklyLoop";

export const draftPrefix = "gop:plan-draft:1:";
export const draftChange = "gop:plan-draft-change";
export const draftDays = 30;
const lifetime = draftDays * 86400000;
const text = (value) => typeof value === "string";
const bounded = (value, max) => text(value) && value.length <= max;
const optionalNumber = (value) => value == null || Number.isFinite(value);

// Persist an explicit projection even when a future report adds new raw properties.
function summaryOnly(base) {
  if (!base) return null;
  const { scope, metric, currency, cost, result, cpa, period, week } = base;
  const keys = [
    "network",
    "series",
    "level",
    "field",
    "key",
    "account",
    "attribution",
    "campaign",
    "campaignId",
    "adSet",
    "adId",
    "name",
    "group",
    "segment",
    "clickGoal",
    "impressions",
    "clicks",
    "landing",
    ...queryKeys,
    "watch",
    "baseline",
    "reduction",
    "target",
  ];
  return {
    scope,
    metric,
    currency,
    cost,
    result,
    cpa,
    demo: false,
    period: { start: period.start, end: period.end },
    week: Object.fromEntries(keys.map((k) => [k, week[k]])),
  };
}

// Use the same identity and observation window as the final weekly check.
// Only this aggregate can cross the boundary between a live report and the draft.
export function planBaseline(ctx, segment, watch) {
  if (ctx.recovery) return ctx.recovery.base;
  const { view, state, t } = ctx;
  const g = scopedGroup(view, ctx.g, segment);
  const scope = [[g.parent, g.name, g.code].filter(Boolean).join(" / ") || t("파일 전체", "All rows"), g.segment]
    .filter(Boolean)
    .join(" · ");
  return snapshotWeek(
    view,
    g,
    "",
    "",
    scope,
    !!ctx.pending.sampleUpload,
    state.reduction ?? null,
    readNumber(state.price),
    watch,
  );
}

function validBase(b, network) {
  const w = b?.week;
  return (
    !!w &&
    w.network === network &&
    !b.demo &&
    Object.values(w).every((v) => v == null || text(v) || Number.isFinite(v) || typeof v === "boolean") &&
    isIsoDate(b.period?.start) &&
    isIsoDate(b.period?.end) &&
    b.period.start <= b.period.end &&
    text(b.scope) &&
    text(b.metric) &&
    text(b.currency) &&
    [w.name, w.key, w.field, w.group, w.segment].every(text) &&
    Number.isFinite(b.cost) &&
    b.cost > 0 &&
    Number.isFinite(b.result) &&
    b.result >= 0 &&
    (queryKeys.every(k => w[k] == null) || !!savedQuery(w)) &&
    (w.landing == null || (Number.isSafeInteger(w.landing) && w.landing >= 0)) &&
    [b.cpa, w.clicks, w.impressions, w.baseline, w.target].every(optionalNumber)
  );
}
export function readDraft(raw, key, now = Date.now()) {
  try {
    const d = JSON.parse(raw);
    if (
      !d ||
      !text(d.id) ||
      draftPrefix + d.id !== key ||
      !text(d.revision) ||
      !Number.isFinite(d.updated) ||
      !["google", "meta"].includes(d.network) ||
      !["save", "write"].includes(d.panel) ||
      !text(d.name) ||
      !text(d.term) ||
      !["hook", "middle", "click", "unknown", ""].includes(d.film) ||
      typeof d.explore !== "boolean" ||
      typeof d.editor !== "boolean" ||
      (d.panel === "write" && !d.editor) ||
      (d.editor && d.network === "google" && !d.term) ||
      (d.base !== null && !validBase(d.base, d.network)) ||
      (!d.base && d.panel === "save")
    )
      return null;
    const f = d.fields;
    if (
      !f ||
      !text(f.original) ||
      !bounded(f.product, 45) ||
      !bounded(f.fact, 85) ||
      !(f.draft === null || bounded(f.draft, 100)) ||
      typeof f.confirmed !== "boolean" ||
      !text(f.brief) ||
      !text(f.defaultNote) ||
      (f.weekDraft != null && (!text(f.weekDraft.base) || !text(f.weekDraft.value)))
    )
      return null;
    return now - d.updated >= lifetime ? { expired: true } : { ...d, base: summaryOnly(d.base) };
  } catch {
    return null;
  }
}

// Write only on an edit, synchronously, so closing a tab cannot beat a debounce.
// Never serialize parsed reports, row lists, other headlines, file names or app state.
export function persistPlan(ctx, changes, context, panel = "write") {
  if (ctx.pending.sampleUpload) return changes;
  const state = { ...ctx.state, ...changes };
  const prev = ctx.state.autoDraft;
  try {
    const source = ctx.recovery || context;
    const current = prev && readDraft(localStorage.getItem(draftPrefix + prev.id), draftPrefix + prev.id);
    // Preserve the other tab's revision if it changed while this edit was open.
    const id = current?.revision === prev?.revision && prev ? prev.id : crypto.randomUUID();
    const record = {
      id,
      revision: crypto.randomUUID(),
      updated: Date.now(),
      panel,
      network: source.network,
      name: source.name,
      term: source.term || "",
      film: source.film || "",
      explore: !!source.explore,
      editor: !!source.editor,
      base: summaryOnly(source.base),
      fields: {
        original: state.original ?? source.original ?? prev?.fields.original ?? "",
        fact: state.fact ?? "",
        product: state.product ?? "",
        draft: state.draft ?? null,
        confirmed: !!state.confirmed,
        brief: state.brief || "",
        defaultNote: state.brief ? "" : (context.defaultNote ?? ""),
        weekDraft: state.weekDraft ? { base: state.weekDraft.base, value: state.weekDraft.value } : null,
      },
    };
    const key = draftPrefix + id,
      raw = JSON.stringify(record);
    if (!readDraft(raw, key)) throw Error("invalid draft");
    localStorage.setItem(key, raw);
    window.dispatchEvent(new Event(draftChange));
    return { ...changes, autoDraft: record, dirtyPlan: false, draftIssue: null };
  } catch (error) {
    const draftIssue = error?.name === "QuotaExceededError" ? "quota" :
      error?.name === "SecurityError" ? "blocked" : "unknown";
    return { ...changes, dirtyPlan: true, draftIssue };
  }
}

export function removeDraft(draft) {
  if (!draft) return true;
  try {
    const key = draftPrefix + draft.id,
      raw = localStorage.getItem(key);
    if (raw === null) return true;
    if (readDraft(raw, key)?.revision !== draft.revision) return false;
    localStorage.removeItem(key);
    window.dispatchEvent(new Event(draftChange));
    return true;
  } catch {
    return false;
  }
}

export function draftSnapshot() {
  try {
    const keys = Object.keys(localStorage).filter((key) => key.startsWith(draftPrefix));
    return JSON.stringify(keys.map((key) => [key, localStorage.getItem(key)]));
  } catch {
    return "[]";
  }
}
export function subscribeDrafts(fn) {
  window.addEventListener("storage", fn);
  window.addEventListener(draftChange, fn);
  return () => {
    window.removeEventListener("storage", fn);
    window.removeEventListener(draftChange, fn);
  };
}
export function clearExpired(snapshot) {
  try {
    for (const [key, raw] of JSON.parse(snapshot)) {
      if (readDraft(raw, key)?.expired && localStorage.getItem(key) === raw) localStorage.removeItem(key);
    }
  } catch {
    /* best-effort on devices with restricted storage */
  }
}
