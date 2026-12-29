import Link from "next/link";
import { guidedOffer } from "./guided/offer";
import { SUBSCRIPTION } from "@/lib/subscription/entitlement";

export default function SubscriptionPlanComparison({ locale = "ko", paid = false, plus = false }) {
  const en = locale === "en";
  const offer = plus && guidedOffer(en);
  // 두 플랜이 같은 것은 한 번만 말하고, 표에는 Pro에서 더해지는 것만 둔다(2026-09-29).
  // 예전 카드는 행 10개 중 무료 칸 8개가 "미포함"이고 위 2행은 두 칼럼이 똑같아서 실제 차이가
  // 반복 속에 묻혔다. 카드는 머리(가격·버튼)만 가져 높이가 저절로 같고, 표 한 장이 차이를 말한다.
  const shared = en
    ? "Both plans include every analysis tool and full results on the website."
    : "두 플랜 모두 모든 분석 도구를 쓰고 결과를 사이트에서 확인합니다.";
  const proRows = en ? [
    ["Reviews & decision records", "Continue with the next CSV, add and update records"],
    ["Project creation", "Beyond the first project, no project-count cap*"],
    ["Analysis downloads", "Word, Excel, plus available CSV/PNG"],
    ["Multi-project reports", "Batch weekly reports"],
    ["Batch report branding", "Logo, company name and footer"],
    ["Your project backups", "Export and restore"],
    ["Account decision memos", "Save and update memos"],
    ["Saved column mappings", "Reuse CSV / Sheets rules across devices"],
    ["Saved analysis setups", "Load named tool setups on any device"],
  ] : [
    ["리뷰·결정 기록", "다음 CSV로 이어 보기·기록 추가·수정"],
    ["프로젝트 생성", "첫 프로젝트 이후 개수 제한 없음*"],
    ["분석 결과 다운로드", "Word·Excel + 제공되는 CSV·PNG"],
    ["여러 프로젝트 보고서", "주간 보고서 일괄 모으기"],
    ["일괄 보고서 브랜딩", "로고·회사명·푸터 설정"],
    ["내 프로젝트 백업", "내보내기·복원"],
    ["계정 결정 메모", "새 메모 저장·수정"],
    ["내 컬럼 매핑", "CSV·Sheets 규칙을 다른 기기에서도 재사용"],
    ["내 분석 설정", "이름 붙인 도구 설정을 어느 기기에서든 불러오기"],
  ];
  if (offer) proRows.splice(0, 1, offer.brief, offer.model, offer.account);
  return <div id="plans" className="plan-comparison">
    <div className="plan-comparison-grid">
      {[false, true].map(pro => <article key={String(pro)} className={`plan-card${pro ? " plan-card--pro" : ""}`} aria-labelledby={`plan-${pro ? "pro" : "free"}-title`}>
        <div className="plan-card-status">{pro === paid ? <><span aria-hidden="true">✓</span> {en ? "Your current plan" : "현재 이용 플랜"}</> : pro ? (en ? "For saved decisions and reports" : "기록과 보고서를 위한 플랜") : (en ? "Start with your first analysis" : "첫 분석부터 무료로")}</div>
        <div className="plan-card-header">
          <h2 id={`plan-${pro ? "pro" : "free"}-title`}>{pro ? "Pro" : (en ? "Free" : "무료")}</h2>
          <p>{pro ? (en ? "Bring your analysis to the meeting." : "분석을 회의에서 쓸 보고서로.") : (en ? "Find your next decision." : "데이터로 다음 행동을 찾으세요.")}</p>
          <div className="plan-price"><strong>{pro ? SUBSCRIPTION.monthlyKrw.toLocaleString(en ? "en-US" : "ko-KR") : "0"}</strong><span>{en ? "KRW" : "원"}</span></div>
          <p className="plan-billing">{pro ? (en ? "1 calendar month · no automatic renewal" : "1개월 이용권 · 자동 갱신 없음") : (en ? "Analysis without signup · first review save free" : "가입 없이 분석 · 첫 리뷰 저장 1회 무료")}</p>
        </div>
        <div className="plan-card-action">{pro ? <a className="btn primary" href="#purchase">{paid ? (en ? "Manage my Pro pass" : "내 Pro 이용권 확인") : (en ? "Choose Pro" : "Pro 이용권 선택")}</a> : <Link className="btn" href={en ? "/en/start" : "/start"}>{en ? "Start a free analysis" : "무료로 분석 시작"}</Link>}</div>
      </article>)}
    </div>
    <p className="plan-shared">{offer ? offer.free : shared}</p>
    <table className="plan-pro-table">
      <caption>{en ? "What Pro adds (not included in Free)" : "Pro에서 더해지는 것 (무료에는 포함되지 않음)"}</caption>
      <tbody>{proRows.map(([label, value]) => <tr key={label}><th scope="row">{label}</th><td>{value}</td></tr>)}</tbody>
    </table>
    {/* 자격 단서는 그것이 한정하는 표 바로 뒤에 둔다(다운로드 행). */}
    <p className="plan-card-note">{en ? "Analysis downloads require an active purchase and are not part of the first free save." : "분석자료 다운로드는 유효한 구매 이용권 전용이며 첫 무료 저장에 포함되지 않습니다."}</p>
    <p className="plan-footnote">{en ? "The review save that creates your first project is free once per Google account, with no time limit. What comes next — adding the next period's CSV to continue, adding or updating reviews and decisions, and new projects — requires active Pro. After expiry, existing records remain readable, exportable and deletable; new saves and backup restores require Pro." : "첫 프로젝트를 만드는 리뷰 저장은 Google 계정당 1회, 기한 없이 무료입니다. 그 다음 — 다음 기간 CSV로 이어 보기, 리뷰·결정 기록 추가·수정, 새 프로젝트 — 은 유효한 Pro가 필요합니다. 만료 후 기존 기록의 열람·내보내기·삭제는 유지되며, 새 저장과 백업 복원에는 Pro가 필요합니다."}</p>
    <p className="plan-footnote">{en ? "* Browser storage limits apply to both plans. Your saved projects remain readable and exportable as backups after Pro expires; source data does not sync across devices." : "* 브라우저 저장 한도는 두 플랜에 동일하게 적용됩니다. Pro가 만료돼도 기존 프로젝트 읽기·백업은 가능하며, 원본 데이터는 기기 간 자동 동기화되지 않습니다."} <a href="#project-storage-heading">{en ? "See storage limits" : "저장 한도 보기"}</a></p>
  </div>;
}
