import { hasPaidAccess } from "@/lib/subscription/entitlement";
import { isDemoData } from "@/lib/dataOrigin";

/**
 * "그 다음 행동은 유료"의 관문 판정(product-ssot §5.1.3, 2026-12-04).
 *
 * 첫 무료 저장으로 만든 프로젝트가 열린 채 Pro 없이 **새 CSV**가 들어오면, 그 파일은
 * 지난 결정·집계와 이어져 "이후 진행"을 보여 준다 — 그게 유료 범위다. 관문은
 * 분석을 막지 않는다: `프로젝트와 연결하지 않고 분석만 하기`가 같은 파일을 프로젝트에서
 * 떼어 낸 채 그대로 분석하게 한다(기록은 지우지 않는다).
 *
 * 새 파일인지는 원본 행 배열의 **참조**로 가른다. 매핑 편집·통화 선언은 같은 `raw`를
 * 다시 쓰고, 기기 저장 복원과 도구 간 인계는 `setCsvData`를 거치지 않는다 — 이것들이
 * 관문을 띄우면 이미 저장된 자기 파일을 다시 보는 것까지 막게 된다.
 */
export const UNLINKED_PROJECT_ID = "__unlinked__";

export function projectContinuationLocked(state, now = Date.now()) {
  return state?.decisionPersistenceEnabled === true && state.projectsReady === true && state.projectSwitching !== true
    && Array.isArray(state.projects) && state.projects.some(project => project.id === state.activeProjectId)
    && !hasPaidAccess(state.entitlement, now);
}

export function isNewProjectImport(state, incoming) {
  if (!Array.isArray(incoming?.raw) || !incoming.raw.length || isDemoData(incoming)) return false;
  if (["device_storage", "project_records"].includes(incoming.importSource)) return false;
  return !Object.values(state?.csvGroups || {}).some(slice => slice?.raw === incoming.raw);
}
