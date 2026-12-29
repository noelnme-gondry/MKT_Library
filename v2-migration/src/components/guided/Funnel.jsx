"use client";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { funnelReport } from "@/lib/guidedComparison";
import { number, signed, useGuided } from "./context";
import s from "./Guided.module.css";

const example = ["1000", "100", "1500", "120"];
export default function Funnel({ inline, back, store }) {
  const { t, state, update, href } = useGuided();
  const { cohorts = ["", "", "", ""], simulated = false, funnelError = false } = state;
  const draft = funnelReport(cohorts);
  const sample = funnelReport(example);
  const r = draft || sample;
  const names = store
    ? [t("스토어 방문", "Store visitors"), t("설치", "Installs")]
    : [t("방문자", "Visitors"), t("전환자", "Converters")];
  const fields = [t("지난주", "Previous"), t("이번 주", "Current")];
  const change = (v, i) =>
    update({ cohorts: cohorts.map((n, j) => (j === i ? v : n)), simulated: false, funnelError: false });
  const field = (i, k) => (
    <input
      aria-label={fields[Math.floor(i / 2)] + " " + names[k]}
      inputMode="numeric"
      value={cohorts[i]}
      placeholder={example[i]}
      onChange={(e) => change(e.target.value, i)}
    />
  );
  const reset = () => update({ cohorts: undefined, simulated: false, funnelError: false });
  const Title = inline ? "h2" : "h1";
  return (
    <div className={s.intro}>
      <div className={s.inputSide}>
        <button className={s.textBtn} onClick={back}>
          ← {t("광고비와 성과 비교", "Compare spend and outcomes")}
        </button>
        <Title>
          {store
            ? t("스토어 설치율은 어떻게 바뀌었을까요?", "Did store conversion change?")
            : t("방문자가 늘면 전환도 그만큼 늘까요?", "Did conversions keep up with visits?")}
        </Title>
        <p className={s.lead}>
          {t(
            "각 주의 순방문자와 그중 한 번 이상 전환한 사람을 입력하세요. 한 사람은 한 번만 셉니다.",
            "Count each weekly visitor once. Count those who converted at least once.",
          )}
        </p>
        <div className={s.fields}>
          <div />
          <span>{fields[0]}</span>
          <span>{fields[1]}</span>
          <span>{names[0]}</span>
          {field(0, 0)}
          {field(2, 0)}
          <span>{names[1]}</span>
          {field(1, 1)}
          {field(3, 1)}
        </div>
        {funnelError && (
          <p className={s.error} role="alert">
            {t(
              "방문자는 1명 이상, 전환자는 방문자 수 이하로 네 칸을 채워주세요.",
              "Enter all four counts. Each cohort needs at least one visitor. Converters cannot exceed visitors.",
            )}
          </p>
        )}
        {draft ? (
          <Link className={s.primary} href={href("/tools/user-funnel-retention")}>
            {t("이벤트 파일로 이탈 단계 찾기", "Find drop-off with event data")} <ArrowUpRight size={17} />
          </Link>
        ) : (
          <button className={s.primary} onClick={() => update({ funnelError: true })}>
            {t("전환율 비교하기", "Compare rates")}
            <ArrowRight size={17} />
          </button>
        )}
        <div className={s.actions}>
          <button
            className={s.textBtn}
            onClick={() => update({ cohorts: example, simulated: true, funnelError: false })}
          >
            {t("예시 숫자 넣기", "Use example")}
          </button>
          <button className={s.textBtn} onClick={reset}>
            {t("비우기", "Clear")}
          </button>
        </div>
      </div>
      <aside className={s.sample} aria-live="polite">
        <div className={s.stamp}>
          <i />
          {!draft || simulated ? t("가상 예시", "EXAMPLE") : t("내 데이터", "MY DATA")}
        </div>
        <h2>
          {t("전환율 ", "Conversion ")}
          {number(r.prior * 100, 2)}% → {number(r.current * 100, 2)}%<br />
          <em>{signed(r.points, 2)}%p</em>
        </h2>
        <p>
          {t("전환자 수", "Converters")}　{number(r.x)} → {number(r.y)}　({signed(r.y - r.x)})
        </p>
        <div className={s.conversionRows}>
          {[
            [t("방문자 수 변화로", "Visitor volume"), r.volume],
            [t("전환율 변화로", "Conversion rate"), r.conversion],
          ].map(([label, n]) => (
            <div key={label}>
              <span>{label}</span>
              <div>
                <i
                  style={{
                    width: (Math.abs(n) / (Math.abs(r.volume) + Math.abs(r.conversion) || 1)) * 100 + "%",
                    background: n < 0 ? "#ffad8f" : "#c6fa96",
                  }}
                />
              </div>
              <b>
                {signed(n, 1)}
                {t("명", "")}
              </b>
            </div>
          ))}
        </div>
        <p>
          {t(
            "지난주 전환율을 적용하면 이번 주 전환자는 " +
              number(r.b * r.prior, 1) +
              "명입니다. 실제 " +
              number(r.y) +
              "명과의 차이를 전환율 변화로 계산했어요.",
            "At last week’s rate, " +
              number(r.b * r.prior, 1) +
              " people would have converted. The difference from " +
              number(r.y) +
              " reflects the rate change.",
          )}
        </p>
        {!inline && (
          <Link href={href("/blog/funnel-dropoff-analysis")}>
            {t("퍼널 이탈 분석 글 읽기", "Read about funnel drop-off")} <ArrowRight size={16} />
          </Link>
        )}
      </aside>
    </div>
  );
}
