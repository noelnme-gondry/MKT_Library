"use client";
import { useState } from "react";
import { modelCases, scenarioText, STEPS } from "@/lib/mmmScenarios";
import { runGatedDownload } from "@/lib/subscription/downloadTelemetry";
import { hasPurchasedAccess, SUBSCRIPTION } from "@/lib/subscription/entitlement";
import { useAppStore } from "@/store/useDataStore";
import { mmmDecisionQualityMessage } from "@/lib/analysis-results/mmmDecisionQuality";
import { useGuided, number } from "./context";

export default function MmmScenarios({ channels, quality, target, currency, period, locale }) {
  const pilot = useGuided();
  const [pct, setPct] = useState(STEPS[0]);
  const [state, setState] = useState("");
  const active = useAppStore((s) => s.entitlement);
  if (!pilot?.plus) return null;
  const { t } = pilot;
  const cases = modelCases(channels, quality);
  const rows = cases.filter((x) => x.percent === pct);
  const valid = cases.some((x) => x.status === "candidate" || x.status === "uncertain");
  const status = scenarioText(t);
  const baseline = quality.baseline;
  async function download() {
    setState("busy");
    const outcome = await runGatedDownload({
      toolId: "5-18-mmm",
      format: "xlsx",
      locale,
      source: "mmm_weekly_scenarios",
      run: async () => {
        const { saveModelBook } = await import("@/lib/weeklyWorkbook");
        if (!hasPurchasedAccess(useAppStore.getState().entitlement)) return false;
        saveModelBook({ cases, quality, target, currency, period, t, status });
      },
    }).catch(() => "failed");
    setState(outcome);
  }
  return (
    <div className="mmm-budget-decision">
      <h4>{t("주간 광고비를 얼마나 늘려볼 수 있을까요?", "What if weekly spend increases?")}</h4>
      {baseline && (
        <p>
          {t("같은 검증 구간의 예측 오차", "Validation WMAPE")} · MMM {number(baseline.modelWmape, 2)}% /{" "}
          {t("마지막 관측값 유지", "Last observation")} {number(baseline.baselineWmape, 2)}%
        </p>
      )}
      {!rows.length ? (
        <p>
          {t("가정 비교 보류 · ", "Scenarios on hold · ")}
          {mmmDecisionQualityMessage(quality, locale) || t("비교 가능한 채널이 없어요.", "No eligible channels.")}
        </p>
      ) : (
        <>
          <div role="group" aria-label={t("주간 증액률", "Weekly spend increase")}>
            {STEPS.map((step) => (
              <button
                type="button"
                className={step === pct ? "btn primary" : "btn ghost"}
                key={step}
                aria-pressed={step === pct}
                onClick={() => setPct(step)}
              >
                +{step}%
              </button>
            ))}
          </div>
          <p>
            {period} · {currency} · {target}
          </p>
          <div className="table-wrap">
            <table className="data mmm-webr-table">
              <thead>
                <tr>
                  {[
                    t("채널", "Channel"),
                    t("주당 증액", "Weekly increase"),
                    t("추정 증분", "Modeled lift"),
                    t("90% 범위", "90% interval"),
                    t("판단", "Status"),
                  ].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key}>
                    <td>{r.name}</td>
                    <td>{number(r.step, 2)}</td>
                    <td>{number(r.mean, 2)}</td>
                    <td>{r.lo == null ? "—" : number(r.lo, 2) + " – " + number(r.hi, 2)}</td>
                    <td>{status[r.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            {t(
              "다른 조건을 고정하고 한 채널씩 증액한 모형 추정치예요. 관측 범위를 넘으면 값을 숨겨요. 실제 효과는 실험으로 확인하세요.",
              "Estimates change one channel at a time. Out-of-range estimates are withheld. Validate actual effects experimentally.",
            )}
          </p>
          {valid && (
            <>
              <button type="button" className="btn primary" disabled={state === "busy"} onClick={download}>
                {t("증액안 3개와 검증 근거 엑셀 받기", "Download all three scenarios and validation")} · Pro
              </button>
              {!hasPurchasedAccess(active) && (
                <p>
                  {t(
                    "1개월 " + number(SUBSCRIPTION.monthlyKrw) + "원 · 자동 갱신 없음",
                    "KRW " + number(SUBSCRIPTION.monthlyKrw) + " · One month, no auto-renewal",
                  )}
                </p>
              )}
              {["failed", "declined"].includes(state) && (
                <p role="alert">
                  {t("이용권과 다운로드 설정을 확인해 주세요.", "Check your pass and download settings.")}
                </p>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
