// A replacement produces a new rows array even when its filename and shape
// match. The page-local number neither reads the rows nor keeps them alive.
const inputNumbers = new WeakMap();
let lastInputNumber = 0;
export function inputBatchNumber(rows) {
  if (!Array.isArray(rows) || !rows.length) return null;
  if (!inputNumbers.has(rows)) inputNumbers.set(rows, ++lastInputNumber);
  return inputNumbers.get(rows);
}

// Uploaded files explicitly declare their source. The filename fallback supports
// older in-memory demo fixtures only; a real upload named demo_*.csv stays real.
export function isDemoData(csv) {
  if (csv?.importSource) return csv.importSource === "demo";
  return Boolean(csv?.fileName?.startsWith("demo_"));
}
export function decisionDataOrigin(csv) {
  return isDemoData(csv) ? "demo" : csv?.raw?.length ? "real" : "unknown";
}

export function canTrackDecisionReview(record, csv, usesCsv = false) {
  return record?.dataOrigin === "real" && (!usesCsv || decisionDataOrigin(csv) === "real");
}
