"use client";
import { useState } from "react";
import { copyCandidate } from "@/lib/weeklyDecision";
import { useLab } from "./labState";
import { useJourney } from "./LibraryPlus";
import a from "./ActionPath.module.css";
import w from "./WeeklyReview.module.css";

export default function VariantCheck({ record, result, initialId = "", children }) {
  const [id, set] = useState(initialId);
  const { t } = useLab();
  const track = useJourney();
  const { variants } = result;
  if (!variants.length)
    return (
      <>
        {children(null)}
        {record.week.field === "creative" && (
          <p>
            {t(
              record.week.adId
                ? "같은 그룹에서 이 기간 전체를 비교할 다른 광고 ID가 없어요. 새 광고도 시험했다면 같은 분류로 두 ID를 함께 내보내세요."
                : "광고 ID가 없어 새 버전을 구분할 수 없어요. 다음 시험부터 원본과 새 광고 ID를 함께 포함하세요.",
              "No comparable variant. Include both ad IDs in the same group, dates and breakdown.",
            )}
          </p>
        )}
      </>
    );
  const item = variants.find((v) => v.adId === id);
  const candidate = copyCandidate(result);
  const choose = (next) => {
    set(next);
    if (next && !record.demo) track("ad_variant_checked", "same_group");
  };
  return (
    <>
      <div className={w.picker}>
        <label className={a.chooseVariant}>
          {record.demo ? t("비교할 가상 광고", "Simulated comparison") : t("다른 ID로 시험했다면 새 광고를 고르세요", "Choose the test version if you used a new ad ID")}
          <select value={id} onChange={(e) => choose(e.target.value)}>
            <option value="">{t("원본 광고만 전주와 비교", "Original vs prior week")}</option>
            {variants.map((v) => (
              <option key={v.adId} value={v.adId}>
                {v.name} · {v.adId} {v.sameCopy ? t("· 문구 일치", "· copy match") : ""}
              </option>
            ))}
          </select>
        </label>
        {candidate && (
          <button type="button" className={w.match} onClick={() => choose(id === candidate.adId ? "" : candidate.adId)}>
            {id === candidate.adId
              ? t("원본의 지난주와 비교", "Compare the original across weeks")
              : t("문구 일치 · " + candidate.adId + " 대조", "Matching copy · compare " + candidate.adId)}
          </button>
        )}
      </div>
      {children(item)}
    </>
  );
}
