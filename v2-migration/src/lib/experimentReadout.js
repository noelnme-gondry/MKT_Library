// Check the original token first. Number() can round a fraction to an integer.
export function readCount(raw, min, grouped = false) {
  let text = String(raw ?? "").trim();
  if (!text) return { error: "empty" };
  if (grouped && /^\d{1,3}([,\s])\d{3}(?:\1\d{3})*(?:\.0+)?$/.test(text)) text = text.replace(/[,\s]/g, "");
  if (!/^\d+(?:\.0+)?(?:[eE]\+?\d+)?$/.test(text)) return { error: "integer" };
  const value = Number(text);
  if (!Number.isSafeInteger(value)) return { error: "range" };
  if (value < min) return { error: min === 2 ? "sample" : "positive" };
  return { value };
}

export function readExperimentCounts(raw, continuous = false) {
  const counts = {};
  const errors = {};
  for (const arm of ["A", "B"]) {
    const n = "n" + arm;
    const x = "x" + arm;
    for (const key of continuous ? [n] : [n, x]) {
      const { value, error } = readCount(raw[key], key === n ? (continuous ? 2 : 1) : 0);
      if (error) errors[key] = error;
      else counts[key] = value;
    }
    if (counts[x] > counts[n]) errors[x] = "exceeds";
  }
  // Preserve exact integer totals, including the two pseudo-counts in each Beta posterior.
  if (!continuous && !errors.nA && !errors.nB && !Number.isSafeInteger(counts.nA + counts.nB + 2))
    errors.nA = errors.nB = "range";
  return { counts, errors, invalid: Object.keys(errors).length > 0 };
}

const controlFlags = ["1", "true", "yes", "y"];
const testFlags = ["0", "false", "no", "n"];
export const armFlagHint = "Control = " + controlFlags.join("/") + " · Test = " + testFlags.join("/");

export function formatExperimentP(p, withLabel = false) {
  if (!Number.isFinite(p) || p < 0 || p > 1) return "—";
  if (p < 0.0001) return (withLabel ? "p " : "") + "<0.0001";
  return (withLabel ? "p = " : "") + p.toFixed(4);
}

export function reviewExperimentRows(rows, { raw, mapping } = {}, builtInDaily = false) {
  const issues = [];
  let issueCount = 0;
  const report = (row, field, code, repeat) => {
    issueCount++;
    if (issues.length < 3) issues.push({ row, field, code, repeat });
  };
  const counts = { nA: 0, nB: 0, xA: 0, xB: 0 };
  const arms = new Map();
  const hasArm = rows.some(row => Object.hasOwn(row, "arm_id"));
  const firstOccurrence = new Map();
  const originals = raw?.length === rows.length ? Object.entries(mapping || {}).filter(([,key]) =>
    key === "numerator" || key === "denominator") : [];
  let controlName;
  rows.forEach((row, i) => {
    const cell = key => {
      const header = originals.find(([,field]) => field === key)?.[0];
      return header && Object.hasOwn(raw[i], header) ? raw[i][header] : row[key];
    };
    const flag = String(row.is_control ?? "").trim().toLowerCase();
    const isControl = controlFlags.includes(flag);
    const n = readCount(cell("denominator"), 1, true);
    const x = readCount(cell("numerator"), 0, true);
    const name = String(row.arm_id ?? "").trim();
    const before = issueCount;
    if (!isControl && !testFlags.includes(flag)) report(i + 1, "is_control", "flag");
    if (n.error) report(i + 1, "denominator", n.error);
    if (x.error || x.value > n.value) report(i + 1, "numerator", x.error || "exceeds");
    if (hasArm && (!name || (arms.has(name) && arms.get(name).isControl !== isControl)
        || (isControl && controlName && controlName !== name))) report(i + 1, "arm_id", "arm");
    if (issueCount !== before) return;
    // Only the built-in daily fixture has known independent buckets. Never
    // assume new observations from a repeated ID, different date or count.
    const group = hasArm ? name : isControl ? "Control" : "Test";
    const key = builtInDaily && row.date ? JSON.stringify([group, row.date]) : group;
    if (firstOccurrence.has(key)) {
      report(i + 1, hasArm ? "arm_id" : "is_control", "repeat", { group, first: firstOccurrence.get(key) });
      return;
    }
    firstOccurrence.set(key, i + 1);
    const side = isControl ? "A" : "B";
    counts["n" + side] += n.value;
    counts["x" + side] += x.value;
    if (!Number.isSafeInteger(counts.nA + counts.nB + 2)) report(i + 1, "denominator", "range");
    if (hasArm) {
      if (isControl) controlName = name;
      if (!arms.has(name)) arms.set(name, { name, isControl, n: 0, x: 0 });
      arms.get(name).n += n.value;
      arms.get(name).x += x.value;
    }
  });
  if (!issueCount && (!counts.nA || !counts.nB)) report(null, "is_control", "missingArm");
  return issueCount ? { issues, issueCount } : { counts, arms: [...arms.values()] };
}

export function describeExperimentIssues({ issues, issueCount }, locale) {
  const en = locale === "en";
  const text = issues.map(({row, field, code, repeat}) => {
    const label = row == null ? "" : en ? "Data row " + row + " · " : "데이터 " + row + "행 · ";
    if (repeat) return label + field + " “" + repeat.group + "” " +
      (en ? "also appears in data row " + repeat.first + "." : "그룹이 데이터 " + repeat.first + "행에도 있어요.");
    const reason = {
      flag: armFlagHint,
      missingArm: en ? "Include both Control and Test." : "Control과 Test가 모두 필요해요.",
      arm: en ? "Use one control ID and a distinct ID per variant." : "대조군 ID는 하나로, 실험군 ID는 각 그룹마다 다르게 지정하세요.",
      range: en ? "Count or total exceeds the safe integer range." : "인원 또는 합계가 안전한 정수 범위를 넘었어요.",
      exceeds: en ? "Conversions exceed arm size." : "전환 수가 인원보다 많아요.",
    }[code] || (field === "denominator"
      ? en ? "Enter a whole number ≥ 1." : "1 이상의 정수를 입력하세요."
      : en ? "Enter a whole number ≥ 0." : "0 이상의 정수를 입력하세요.");
    return label + field + " — " + reason;
  });
  if (issues.some(issue => issue.repeat)) text.push(en
    ? "Check for duplicates. Combine independent observations into one row per arm. Use arm_id for distinct variants."
    : "중복을 확인하고 독립된 표본만 그룹별 한 행으로 집계하세요. 다른 실험군은 arm_id로 구분하세요.");
  if (issueCount > issues.length) text.push(en ? "Total issues " + issueCount : "전체 오류 " + issueCount + "개");
  text.push(en ? "Correct the file and upload again." : "수정한 파일을 다시 올려 주세요.");
  return text.join(" · ");
}

// Same decision for both entry points. The interval is always a normal approximation.
export function binaryReadout({ nA, xA, nB, xB }, stats) {
  const args = [nA, xA, nB, xB];
  const freq = stats.twoPropZTest(...args);
  const exact = stats.shouldPreferExactTest(...args) ? stats.fisherExact2x2(...args) : null;
  return { ...freq, liftRel: freq.pA > 0 ? freq.liftRel : null,
    testMethod: exact ? "fisher" : "normal", pValue: exact?.pValue ?? freq.pValue };
}

export function posteriorDirection(probability) {
  if (!Number.isFinite(probability) || probability < 0 || probability > 1) return null;
  const support = Math.max(probability, 1 - probability);
  if ((support * 100).toFixed(2) === "50.00") return { arm: null, strength: "tie" };
  return {
    arm: probability > 0.5 ? "B" : "A",
    strength: support >= 0.95 ? "strong" : support >= 0.8 ? "moderate" : "weak",
  };
}

export function participantBudget(plan, costs, badInput, calculate) {
  const errors = {};
  const values = {};
  for (const arm of ["A", "B"]) {
    const text = String(costs[arm] ?? "").trim();
    if (badInput[arm]) errors[arm] = "cost";
    else if (!text) {
      if (arm === "A") errors.A = "missing";
      else values.B = values.A;
    } else {
      const value = Number(text);
      if (!Number.isFinite(value) || value < 0) errors[arm] = "cost";
      else values[arm] = value;
    }
  }
  const invalidPlan = !Number.isSafeInteger(plan?.n) || plan.n < 1 || plan.invalid;
  const issue = invalidPlan ? "design" : errors.B || errors.A;
  if (issue) return { errors, issue };
  // budgetForTest uses the historical argument names but multiplies n per arm by unit cost.
  const result = calculate({ nPerArm: plan.n, cprA: values.A, cprB: values.B });
  if (![result.costA, result.costB, result.total].every(v => Number.isFinite(v) && v <= Number.MAX_SAFE_INTEGER))
    return { errors, issue: "range" };
  return { result, errors };
}

export function validateExperimentImport(data, locale, replacing) {
    // An unmapped first file needs the column editor before validation.
    const missing = ["is_control", "numerator", "denominator"].filter(k => !data.mappedRows.some(r => k in r));
    if (missing.length && !replacing && data.mappedRows.length) return null;
    const result = reviewExperimentRows(data.mappedRows, data);
    if (!result.issues) return null;
    const previous = replacing ? (locale==="en" ? "New file rejected. Previous results are unchanged. " : "새 파일을 적용하지 않았어요. 기존 결과를 유지합니다. ") : "";
    return previous + describeExperimentIssues(result, locale);
}
