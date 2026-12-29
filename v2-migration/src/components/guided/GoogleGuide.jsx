"use client";
import { useMemo } from "react";
import { ArrowUpRight, Play, Download } from "lucide-react";
import { firstRead,pendingMeta } from "@/lib/metaFirst";
import { parseAdTable,googleSource } from "@/lib/adTable";
import { PreviewMark } from "./VisualExplorer";
import { googleExample } from "@/lib/googleExample";
import { useLab } from "./labState";
import s from "./Learning.module.css";
import c from "./MetaFirst.module.css";
export function GoogleGuide({ children, compact = false }) {
  const { t } = useLab();
  const sample = useMemo(() => googleExample(t), [t]);
  const guide = (
    <div className={c.guide}>
      <h3>{t("Google Ads에서 한 표씩 받기", "Download one Google Ads table")}</h3>
      <ol>
        <li>
          {t(
            "캠페인에서 광고 또는 광고그룹을 열고, 전환 집계가 끝난 연속 14일을 선택하세요. 검색 의도를 보려면 검색어 보고서를 열어도 돼요.",
            "Open Ads or Ad groups and choose 14 complete days after conversion lag. For query intent use the Search terms report.",
          )}
        </li>
        <li>
          {t(
            "열에 캠페인, 광고그룹, 광고 ID 또는 검색어, 비용, 클릭수, 노출수, 전환수, 통화 코드를 포함하세요. 전환수에 어떤 액션이 포함됐는지도 확인하세요.",
            "Include campaign, ad group, Ad ID or search term, cost, clicks, impressions, conversions and currency code. Check which conversion actions count.",
          )}
        </li>
        <li>
          {t(
            "시간을 ‘일’로 분류하고 CSV로 다운로드하세요. 기기별 반응을 나누려면 일과 기기를 함께 넣으세요. 계정과 날짜를 유지해 주세요.",
            "Segment by day and download CSV. For the device breakdown use both day and device. Keep the same account and dates.",
          )}
        </li>
      </ol>
      <p>
        {t(
          "검색어 보고서에 표시되지 않은 검색은 분석할 수 없어요. 기간 합계는 대상별 차이만 보여줘요.",
          "Hidden search terms cannot be reviewed. Totals only compare items within that period.",
        )}
      </p>
      <div className={s.controls}>
        <a className={s.link} target="_blank" rel="noopener noreferrer" href="https://ads.google.com/aw/campaigns">
          {t("Google Ads 열기", "Open Google Ads")}
          <ArrowUpRight size={15} />
        </a>
        <a
          className={s.link}
          target="_blank"
          rel="noopener noreferrer"
          href={t(
            "https://support.google.com/google-ads/answer/13738234?hl=ko",
            "https://support.google.com/google-ads/answer/13738234?hl=en",
          )}
        >
          {t("검색어 보고서 도움말", "Search terms help")}
          <ArrowUpRight size={15} />
        </a>
        <a
          className={s.link}
          href={"data:text/csv;charset=utf-8,%EF%BB%BF" + encodeURIComponent(sample)}
          download="google-ads-example.csv"
        >
          <Download size={15} />
          {t("구글 예시 CSV 받기", "Get sample CSV")}
        </a>
        {children}
      </div>
    </div>
  );
  return compact ? (
    <details className={c.firstHelp}>
      <summary>{t("구글 CSV 받는 법", "Get Google Ads CSV")}</summary>
      {guide}
    </details>
  ) : (
    guide
  );
}
export function GoogleDemo({ onOpen, plot }) {
  const { t,locale } = useLab();
  const mark=useMemo(()=>{
    if(!plot)return null;
    const p=pendingMeta(parseAdTable(googleExample(t),locale),"google-ads-example.csv",t,"google");
    return <PreviewMark pair={firstRead(googleSource(p.parsed,p,t)).pair}/>;
  },[plot,t,locale]);
  return (
    <button className={s.outline} data-placement="guided-google" onClick={event => onOpen(googleExample(t), event.currentTarget)}>
      <Play size={15} />
      {t("구글 검색광고 예시 · 전환", "Google Ads example · conversions")}{mark}
    </button>
  );
}
