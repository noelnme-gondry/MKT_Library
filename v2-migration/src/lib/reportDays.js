import { addDays, dayDiff } from "./budgetPlanner/plannerStats";

export const weekDates = start => Array.from({length:7},(_,i)=>addDays(start,i));
export const datesOf = rows => new Set(rows.map(row=>row.date));

// Pair by calendar date, including multiple device/keyword rows on one day.
// A recorded zero is usable for totals. A missing field or date is not.
export function weekdayTotals(rows, periods, fields) {
  if (!periods || dayDiff(periods.previous.start, periods.current.start) !== 7) return null;
  const byDate = new Map();
  for (const row of rows) {
    if (!fields.every(field=>Number.isFinite(row[field]))) return null;
    let totals = byDate.get(row.date);
    if (!totals) {
      totals = Object.fromEntries(fields.map(field=>[field,0]));
      byDate.set(row.date,totals);
    }
    for (const field of fields) totals[field] += row[field];
  }
  const prior = weekDates(periods.previous.start), now = weekDates(periods.current.start);
  if (![...prior,...now].every(day=>byDate.has(day))) return null;
  return now.map((day,i)=>({dates:[prior[i],day],a:byDate.get(prior[i]),b:byDate.get(day)}));
}

// Re-sum six days on each side. Never average daily rates or subtract two
// rounded weekly ratios. Return this only to the in-memory review.
export function omitWeekdays(rows, periods, fields) {
  const pairs = weekdayTotals(rows,periods,fields);
  if (!pairs) return null;
  const sum = (side,skip) => Object.fromEntries(fields.map(key=>[key,
    pairs.reduce((n,pair)=>pair===skip ? n : n+pair[side][key],0)]));
  return pairs.map(pair=>({dates:pair.dates,a:sum("a",pair),b:sum("b",pair)}));
}

export function missingDates(days, t, count = days.length) {
  const main = days.slice(0,3).map(d=>d.slice(5).replace("-","/")).join(", ");
  return count <= 3 ? main : main + t(" 외 " + (count-3) + "일", " + " + (count-3) + " more");
}

// Do not materialize an arbitrarily large calendar from a pair of CSV dates.
export function intervalGap(rows, start, end) {
  const expected = dayDiff(start,end) + 1;
  const observed = datesOf(rows);
  if (!(expected > observed.size)) return null;
  const missing = [];
  for (let i=0; i<expected && missing.length<3; i++) {
    const date = addDays(start,i);
    if (!observed.has(date)) missing.push(date);
  }
  return {expected, observed:[observed.size], missing};
}
