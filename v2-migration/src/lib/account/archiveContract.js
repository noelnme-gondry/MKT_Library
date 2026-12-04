import { DECISION_REVIEW_SAFE_FIELDS, sanitizeDecisionReviewRecord } from "@/lib/decisionReview";
import { SUBSCRIPTION } from "@/lib/subscription/entitlement";
/* ============================================================
 * 첫 무료 저장 — Google 계정당 1회, 기한 없음 (2026-12-04, 7일 체험 대체).
 *
 * 체험은 "기간 동안 모든 Pro"였고 첫 무료 저장은 "한 번의 저장"이다. 그래서
 * 이 값은 계정 권한(`accountEntitlement`)에 섞이지 않는다 — 섞으면 그 시간 동안
 * 다음 CSV·결정 수정까지 열려 "그 다음 행동은 유료"라는 계약이 무너진다.
 * 클라이언트는 이 플래그를 보고 그 저장 하나에만 쓰기 권한을 잠깐 만들고,
 * 기기 저장이 끝난 뒤 `/api/account/starter`로 소진을 기록한다.
 *
 * 체험을 이미 시작한 계정(`trial_started_at`)은 쓴 것으로 본다. 체험 시작이
 * 곧 첫 프로젝트 생성이었기 때문이다(product-ssot §5.1.3).
 * ============================================================ */
export function starterSaveAvailable(account) {
  return Boolean(account) && !account.starter_used_at && !account.trial_started_at;
}
// Raw inputs, continuity snapshots and local matching scope never enter account memos.
const LOCAL_ONLY = new Set(["datasetSnapshot", "comparisonScope"]);
export const ARCHIVE_FIELDS = Object.freeze(Object.fromEntries([
  ...DECISION_REVIEW_SAFE_FIELDS.filter(key => !LOCAL_ONLY.has(key)).map(key => [key, true]),
  ["target", true], // Older account clients still send this alias.
]));
export function archiveMemo(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) throw new Error("INVALID_MEMO");
  const normalized = sanitizeDecisionReviewRecord(record);
  if (!normalized) throw new Error("INVALID_MEMO");
  const memo = Object.fromEntries(Object.keys(ARCHIVE_FIELDS).map(key => [key, key === "target" ? String(record.target ?? "").trim().slice(0, 160) : normalized[key]]));
  if (!/^[\w:-]{1,120}$/.test(memo.id) || !memo.action) throw new Error("INVALID_MEMO");
  if (record.reviewDate) {
    const parsed = new Date(String(record.reviewDate) + "T00:00:00Z");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(record.reviewDate)) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== record.reviewDate) throw new Error("INVALID_MEMO");
  }
  return memo;
}
// 구매한 이용기간만 권한이 된다. 7일 체험은 2026-12-04에 폐지했다(진행 중 체험 포함).
export function accountEntitlement(account, now = Date.now()) {
  const expiresAt = new Date(account?.paid_until || "").getTime();
  return Number.isFinite(expiresAt) && expiresAt > now ? { plan: "paid", account: true, expiresAt, verifiedAt: now, offlineUntil: Math.min(expiresAt, now + SUBSCRIPTION.graceMs) } : null;
}
