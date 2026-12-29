// 5-4 AbTestReadoutIncr — 순수 수학 유틸 (index.html 원본 verbatim 이식)
// - INCR_MATH.compute: 홀드아웃 증분(counterfactual·lift·iROAS) + 유의성·95% CI
// - parseHoldoutGroup: test/control 그룹 표기 정규화
// - READOUT_CONFIG / parseControl / computeMetricVerdict: Test Readout verdict 로직
// 결정론(no Math.random). index.html이 SSOT — 값·분기 verbatim.

import { STATS } from "./abTestMath";

export const INCR_MATH = {
  // test/control 집계 → 증분 지표
  // test:{num,den,spend,rev}, control:{num,den}
  compute(test, control) {
    const tRate = test.den > 0 ? test.num / test.den : null;
    const cRate = control.den > 0 ? control.num / control.den : null;
    if (tRate == null || cRate == null) return null;
    // 반사실(counterfactual): 광고 없었으면 test 그룹도 control 전환율
    const expected = test.den * cRate;
    const incrementalConv = test.num - expected; // 증분 전환
    const liftAbs = tRate - cRate;
    const liftRel = cRate > 0 ? (tRate - cRate) / cRate : null;
    // 증분 매출: test 전환당 매출 가정 → 증분 전환 × (rev/conv)
    const revPerConv =
      test.rev != null && test.num > 0 ? test.rev / test.num : null;
    const incrementalRev =
      revPerConv != null ? incrementalConv * revPerConv : null;
    const iroas =
      incrementalRev != null && test.spend > 0
        ? incrementalRev / test.spend
        : null;
    const cpia =
      test.spend > 0 && incrementalConv > 0
        ? test.spend / incrementalConv
        : null; // 증분 전환당 비용
    // 유의성·95% CI (§8.4). 이게 없으면 노이즈 범위 차이도 "광고가 만든 증분 N건"으로
    // 확정 서술된다(감사 P1-1). 이미 있는 twoPropZTest를 재사용 — 새 수학 아님.
    // 대조군을 A, 노출군을 B로 넣어 liftAbs 부호를 tRate-cRate와 일치시킨다.
    const sig = STATS.twoPropZTest(control.den, control.num, test.den, test.num);
    // CI가 0을 걸치면 "증분이 있다"고 말할 근거가 없다. 무유의 ≠ 효과 없음이므로
    // 판정은 inconclusive(판단 보류)이지 "효과 없음"이 아니다(§8.6).
    const conclusive = !!sig && Number.isFinite(sig.ciLow95) && Number.isFinite(sig.ciHigh95)
      && ((sig.ciLow95 > 0 && sig.ciHigh95 > 0) || (sig.ciLow95 < 0 && sig.ciHigh95 < 0));
    return {
      tRate,
      cRate,
      expected,
      incrementalConv,
      liftAbs,
      liftRel,
      incrementalRev,
      iroas,
      cpia,
      pValue: sig ? sig.pValue : null,
      ciLow95: sig ? sig.ciLow95 : null,
      ciHigh95: sig ? sig.ciHigh95 : null,
      nTest: test.den,
      nControl: control.den,
      conclusive,
    };
  },
};

// A role is assigned only by a whole label. A token inside "unexposed" or
// "none" cannot establish how an experiment assigned a participant.
const holdoutRoles = new Map([
  ...["1", "on", "test", "treat", "treatment", "exposed", "exposed group", "test group", "treatment group",
    "노출", "노출군", "노출 그룹", "광고 노출", "광고 노출군", "처리군", "실험군"].map(key => [key, "test"]),
  ...["0", "off", "control", "holdout", "hold", "hold out", "control group", "holdout group",
    "대조", "대조군", "대조 그룹", "통제군", "홀드", "홀드아웃", "홀드아웃군", "홀드아웃 그룹", "광고 차단군"].map(key => [key, "control"]),
]);

export function parseHoldoutGroup(value) {
  const label = String(value ?? "").trim().toLowerCase().replace(/[\s_-]+/g, " ");
  return holdoutRoles.get(label) ?? null;
}

// Identify conflicts for the error message only. Never assign by token.
export function conflictingHoldoutGroup(value) {
  const roles = new Set(String(value ?? "").split(/[\s,;|/+_-]+/).map(parseHoldoutGroup));
  return roles.has("test") && roles.has("control");
}

export const READOUT_CONFIG = {
  version: "1.0.0",
  alpha: 0.05,
  promoteProb: 0.95,
  killProb: 0.05,
  // bayes는 CREATIVE_CONFIG.bayes 재사용 (priorA/priorB/gridN)
};

/* is_control 다양한 표기 해석 */
export function parseControl(v) {
  if (v == null) return false;
  const s = String(v).trim().toLowerCase();
  return (
    s === "true" ||
    s === "1" ||
    s === "control" ||
    s === "yes" ||
    s === "y" ||
    s === "t"
  );
}

export function computeMetricVerdict(freq, probBgtA) {
  const alpha = READOUT_CONFIG.alpha;
  const promoteP = READOUT_CONFIG.promoteProb;
  const killP = READOUT_CONFIG.killProb;
  const freqSig = freq.p < alpha;
  const freqPositive = freq.diff > 0;

  // Bayesian: probBgtA = P(variant > control)
  const bayesPromote = probBgtA >= promoteP;
  const bayesKill = probBgtA <= killP;

  if (freqSig && freqPositive && bayesPromote) return "promote";
  if (freqSig && !freqPositive && bayesKill) return "kill";
  if ((freqSig && freqPositive) !== bayesPromote) return "inconclusive"; // 두 방법 불일치
  if ((freqSig && !freqPositive) !== bayesKill) return "inconclusive";
  return "inconclusive";
}
