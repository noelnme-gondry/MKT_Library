import { stats } from "./metaFirst";

// Use the exact analysis window. Peers are not a previous week. Never turn
// absent days or absent fields into zero, including in placement-level rows.
export function chartRows(view, groups) {
  const counts = new Map();
  for (const g of groups) counts.set(g.name, (counts.get(g.name) || 0) + 1);
  return groups.flatMap((group) => {
    const parts = new Map();
    for (const row of group.rows) {
      const key = row.segment || "";
      if (!parts.has(key)) parts.set(key, []);
      parts.get(key).push(row);
    }
    const split = parts.size > 1 && !parts.has("");
    return Array.from(split ? parts : [["",group.rows]], ([segment, rows]) => {
      let a = null, b = group.metrics, partial = !!group.partial;
      if (view.pair) {
        const current = view.periods.current.start;
        a = split ? stats(rows.filter(x => x.date < current)) : group.pair.a;
        b = split ? stats(rows.filter(x => x.date >= current)) : group.pair.b;
        partial ||= new Set(rows.map(x => x.date)).size !== (view.source.grain === "weekly" ? 2 : 14);
      }
      return { group, rows, segment, a, b, partial, duplicate: counts.get(group.name) > 1 };
    });
  });
}

export function rankRows(rows, metric) {
  const change = row => row.partial || ![row.a?.[metric],row.b[metric]].every(Number.isFinite)
    ? null : (row.b[metric]-row.a[metric]) * (metric === "result" ? -1 : 1);
  return [...rows].sort((x,y) => (change(y) ?? -Infinity) - (change(x) ?? -Infinity) ||
    (y.b[metric] ?? -Infinity) - (x.b[metric] ?? -Infinity));
}

export function chartDays(view, row) {
  if (!view.days.length) return [];
  const buckets = new Map();
  for (const x of row.rows) {
    if (!buckets.has(x.date)) buckets.set(x.date, []);
    buckets.get(x.date).push(x);
  }
  return view.days.map(({before,date}) => ({
    before,date,a:stats(buckets.get(before) || []),b:stats(buckets.get(date) || []),
  }));
}
