import { hasPaidAccess } from "./entitlement";
import { accountRequest } from "@/lib/account/accountClient";
import { useAppStore } from "@/store/useDataStore";

/**
 * 첫 무료 저장(Google 계정당 1회, product-ssot §5.1.3).
 *
 * 서버는 "아직 안 썼다"(`account.starterAvailable`)만 알려 주고 권한은 주지 않는다.
 * 저장 버튼을 누른 그 저장 하나에만 짧은 쓰기 권한을 만들어 기기 저장을 끝내고,
 * 끝난 뒤에 서버에 소진을 적는다 — 순서를 뒤집으면 기기 저장이 실패했을 때
 * 무료 저장만 잃는다. 소진 요청이 실패하면 이 브라우저에 표시를 남겨 다시 보낸다.
 *
 * 권한에 `account` 표시를 넣지 않는다: 세션 재조회(`refreshAccount`)는 계정 권한이
 * 없을 때 `account` 권한을 지우는데, 저장 도중 그 정리가 돌면 쓰기가 끊긴다.
 */
export const STARTER_WRITE_MS = 10 * 60 * 1000;
const pendingKey = accountId => `gop:starter-pending:${accountId}`;

function readPending(accountId) {
  try { return Boolean(accountId) && localStorage.getItem(pendingKey(accountId)) === "1"; } catch { return false; }
}
function writePending(accountId, pending) {
  try { if (pending) localStorage.setItem(pendingKey(accountId), "1"); else localStorage.removeItem(pendingKey(accountId)); } catch {}
}

// 첫 프로젝트를 만드는 저장에만 쓴다. 이미 프로젝트가 있으면 "그 다음 저장"이다.
export function starterSaveOffered(session, projects) {
  return Boolean(session?.account?.starterAvailable) && !hasPaidAccess(session.entitlement)
    && !(Array.isArray(projects) && projects.length) && !readPending(session.account.id);
}

export function starterEntitlement(now = Date.now()) {
  return { plan: "paid", starter: true, expiresAt: now + STARTER_WRITE_MS, verifiedAt: now, offlineUntil: now + STARTER_WRITE_MS };
}

// 쓰기 권한을 store에 잠깐 두고, `release`로 이전 권한(대개 없음)으로 되돌린다.
export function grantStarterWrite() {
  const previous = useAppStore.getState().entitlement;
  const entitlement = starterEntitlement();
  useAppStore.getState().setEntitlement(entitlement);
  return {
    entitlement,
    release() {
      if (useAppStore.getState().entitlement === entitlement) useAppStore.getState().setEntitlement(hasPaidAccess(previous) ? previous : null);
    },
  };
}

export async function consumeStarterSave(accountId) {
  writePending(accountId, true);
  try {
    await accountRequest("starter", { method: "POST" });
    writePending(accountId, false);
    return true;
  } catch { return false; }
}

// 지난번 소진 요청이 실패했으면 세션을 다시 읽을 때 한 번 더 보낸다.
export function retryPendingStarterSave(session) {
  const accountId = session?.account?.id;
  if (!readPending(accountId)) return Promise.resolve(false);
  if (!session.account.starterAvailable) { writePending(accountId, false); return Promise.resolve(false); }
  return consumeStarterSave(accountId);
}
