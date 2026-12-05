"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { refreshAccount } from "@/lib/account/accountClient";
import { useAppStore } from "@/store/useDataStore";
import { hasPaidAccess } from "@/lib/subscription/entitlement";

// 첫 무료 저장 안내(product-ssot §5.1.3). 이미 쓴 계정·Pro 계정에는 내지 않는다.
// 비로그인이면 자격을 확정하지 않고 조건만 말한다.
export default function SubscriptionFirstSaveOffer({ locale = "ko", onNavigate }) {
  const en = locale === "en";
  const [session, setSession] = useState(null);
  const entitlement = useAppStore(state => state.entitlement);
  useEffect(() => {
    let active = true;
    const refresh = () => refreshAccount().then(value => { if (active) setSession(value); }).catch(() => { if (active) setSession(null); });
    refresh();
    window.addEventListener("gop-account-changed", refresh);
    window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener("gop-account-changed", refresh); window.removeEventListener("focus", refresh); };
  }, []);
  if (!session?.enabled || (session.signupRestricted && !session.account) || (session.account && !session.account.starterAvailable) || hasPaidAccess(entitlement)) return null;
  return <aside className="subscription-trial-offer">
    <div><strong>{en ? "Your first review save is free" : "첫 리뷰 저장은 무료입니다"}</strong><p>{en ? "Once per Google account, the review save that creates your first project is free, with no time limit. Pro is needed when you add the next period's CSV to continue or add more records. No automatic payment." : "Google 계정당 1회, 첫 프로젝트를 만드는 리뷰 저장 한 번은 기한 없이 무료입니다. 다음 기간 CSV로 이어 보거나 기록을 더할 때 Pro가 필요하며, 자동 결제되지 않습니다."}</p></div>
    <Link className="btn" href={en ? "/en/weekly-review#wr-upload" : "/weekly-review#wr-upload"} onClick={onNavigate}>{en ? "Analyze and save your first review free" : "분석하고 첫 리뷰 무료로 저장하기"}</Link>
    <p>{en ? "Analysis downloads are not part of the first free save and require an active purchased pass." : "분석자료 다운로드는 첫 무료 저장에 포함되지 않으며, 유효한 구매 이용권이 필요합니다."}</p>
  </aside>;
}
