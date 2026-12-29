"use client";

import { ArrowRight, FileUp } from "lucide-react";
import { objectiveName } from "@/lib/metaReport";
import { detailsFor, ratio } from "@/lib/guidedComparison";
import { strongestFactors, trafficBreakdown } from "@/lib/learning";
import { number, money } from "./context";
import { useLab, rate } from "./labState";
import s from "./Learning.module.css";

function NextFields({ mapping: m, needsDates, isLink, label, t, purchase }) {
  const traffic = [!m.impressions && t("노출", "Impressions"), !m.clicks && t("링크 클릭", "Link clicks")].filter(
    Boolean,
  );
  const items = [
    needsDates &&
      t(
        "메타 광고 관리자에서 집계가 끝난 연속 14일을 선택하고 ‘분석 데이터 → 시간 → 일’로 나눠 CSV를 다시 받으세요. 최근 7일과 그 직전 7일을 비교할 수 있어요.",
        "Export 14 complete days in Ads Manager using Breakdown → Time → Day. This compares the latest seven days with the seven before them.",
      ),
    traffic.length > 0 &&
      t(
        "‘열 맞춤 설정’에서 " + traffic.join("·") + "을 추가하면 노출 비용과 클릭률 변화를 나눠 볼 수 있어요.",
        "Add " +
          traffic.join(" and ") +
          " under Customize columns to separate impression cost from click-through rate.",
      ),
    isLink &&
      (purchase
        ? t(
            "구매 열도 있어요. 열 연결에서 성과 건수를 ‘" + purchase + "’로 바꾸면 구매당 비용을 확인할 수 있어요.",
            "Select " + purchase + " as the outcome in column matches to see purchase cost.",
          )
        : t(
            "지금 성과는 링크 클릭이에요. 구매까지 보려면 ‘구매’ 건수와 ‘구매 전환값’을 추가해 구매당 비용과 광고비 대비 매출을 확인하세요.",
            "These results are link clicks. Add Purchases and Purchases conversion value to check purchase cost and return on ad spend.",
          )),
    !m.creative &&
      t(
        "‘광고’ 수준에서 광고 이름과 캠페인 이름을 포함하면 어느 소재에서 단가가 달라졌는지 비교할 수 있어요.",
        "Export at the Ad level with Ad name and Campaign name to compare creative costs.",
      ),
    m.creative &&
      !m.change &&
      t(
        "소재 교체나 예산 조정일을 알고 있다면 해당 날짜 행에 ‘변경 이력’ 열을 추가하세요. 단가가 움직인 시점과 나란히 볼 수 있어요.",
        "Add a Change log column on the dates you edited ads or budgets to compare the timing with performance.",
      ),
    !isLink &&
      label &&
      !m.quality &&
      t(
        "고객 가치까지 보려면 주문·CRM 자료에서 같은 기간의 중복 없는 신규 고객 수를 확인하세요. ‘고객 가치’ 단계에서 직접 입력할 수 있어요.",
        "Use de-duplicated new customer counts for the same periods from your CRM. Enter them under Customer quality.",
      ),
  ].filter(Boolean);
  if (!items.length) return null;
  return (
    <div className={s.nextFields}>
      <b>{t("다음에 더 보려면", "What to add next")}</b>
      <ol>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ol>
    </div>
  );
}

export function MetaReadout({ review: r, change, run, cancel, children }) {
  const { t } = useLab();
  const fmt = (v) => money(v, r.currency);
  const { overview: all, groups, goals, key, mapping } = r;
  const choose = goals.length > 1;
  const hasResults = all?.result != null;
  const focus = hasResults ? r.label : mapping.clicks || t("클릭", "Clicks");
  const unit = hasResults ? all.unit : all?.cpc;
  const count = hasResults ? all.result : all?.clicks;
  const bestBySpend = groups?.[0];
  const runnerUp = groups?.[1];
  const ad = r.groupBy === "creative";
  const needsDates = r.range || r.gaps?.length > 0;
  const mixed = choose && !key;
  return (
    <section className={s.metaRead} aria-label={t("메타 리포트 확인", "Meta report check")}>
      <small>
        Meta Ads　/　{number(r.total)}
        {t("행", " rows")}
        {r.start ? "　·　" + r.start + " – " + r.end : ""}
      </small>
      <h2>
        {mixed
          ? t("어떤 성과를 비교할까요?", "Which objective do you want to compare?")
          : r.ready
            ? t("최근 7일과 직전 7일을 비교할 수 있어요.", "Your last two weeks are ready to compare.")
            : all
              ? t("이 파일에서 확인한 성과예요.", "Here’s what the file shows.")
              : t("리포트를 한 번 확인해 주세요.", "Check your report.")}
      </h2>
      {choose && (
        <div className={s.options} role="group" aria-label={t("결과 지표", "Result indicator")}>
          {goals.map((code) => (
            <button type="button" key={code} aria-pressed={key === code} onClick={() => change({ objective: code })}>
              {objectiveName(code, t)}
              {goals.filter((goal) => objectiveName(goal, t) === objectiveName(code, t)).length > 1 ? " · " + code : ""}
            </button>
          ))}
        </div>
      )}
      {choose && key && (
        <p className={s.hint}>
          {t(
            "선택한 목표의 " +
              r.selected +
              "행만 사용합니다. 나머지 " +
              (r.total - r.selected) +
              "행의 지출과 결과는 제외했어요.",
            "Using " +
              r.selected +
              " matching rows. Spend and results from " +
              (r.total - r.selected) +
              " other rows are excluded.",
          )}
        </p>
      )}
      {choose && r.unknown > 0 && (
        <p className={s.warning}>
          {t(
            "결과 지표가 비어 있는 " +
              number(r.unknown) +
              "행은 목표를 알 수 없어 제외합니다. 이 행에도 관련 지출이 있다면 실제 건당 비용은 더 높을 수 있어요.",
            number(r.unknown) +
              " rows have no result indicator and are excluded. If some of that spend belongs to this objective, the true cost per result may be higher.",
          )}
        </p>
      )}
      {all && (
        <div className={s.explain}>
          <b>
            {choose ? t("선택한 목표", "Selected objective") : t("파일 전체 기간", "Whole file period")}
            {hasResults ? " · " + r.label : all.clicks != null ? t(" · 클릭 기준", " · Clicks only") : ""}
          </b>
          <div className={s.numbers}>
            <div>
              <small>{t("광고비", "Spend")}</small>
              <strong>{fmt(all.cost)}</strong>
            </div>
            {count != null ? (
              <>
                <div>
                  <small>{focus}</small>
                  <strong>{number(count)}</strong>
                </div>
                <div>
                  <small>{hasResults ? t("건당 비용", "Cost per result") : t("클릭당 비용", "Cost per click")}</small>
                  <strong>{fmt(unit)}</strong>
                </div>
              </>
            ) : all.impressions != null ? (
              <div>
                <small>{t("노출", "Impressions")}</small>
                <strong>{number(all.impressions)}</strong>
              </div>
            ) : null}
          </div>
          {all.ctr != null && (
            <p>
              {mapping.clicks}　{number(all.clicks)} / {t("노출", "Impressions")} {number(all.impressions)}　·　CTR{" "}
              {rate(all.ctr)}
            </p>
          )}
          {count === 0 && (
            <p>{t("0건이라 건당 비용을 계산할 수 없어요.", "There is no unit cost for zero outcomes.")}</p>
          )}
        </div>
      )}
      {r.reason && (
        <p className={s.warning} role="status">
          {r.reason}
        </p>
      )}
      <div className={s.controls}>
        {r.ready && (
          <button className={s.primary} onClick={run}>
            {t("두 주의 변화 분석하기", "Compare the two weeks")} <ArrowRight size={17} />
          </button>
        )}
        <button className={s.outline} onClick={cancel}>
          <FileUp size={16} />
          {t("다른 표 선택", "Choose another table")}
        </button>
      </div>
      {all && groups.length > 0 && !r.ready && (
        <div>
          <h3>{ad ? t("광고별로 보면", "By ad") : t("캠페인별로 보면", "By campaign")}</h3>
          <small>
            {t(
              "지출이 큰 순서로 최대 5개까지 표시합니다. 같은 이름은 합산합니다.",
              "Up to five groups by spend. Identical names are grouped.",
            )}
          </small>
          <div className={s.tableWrap}>
            <table className={s.compare}>
              <thead>
                <tr>
                  {[
                    ad ? t("광고", "Ad") : t("캠페인", "Campaign"),
                    t("지출", "Spend"),
                    focus,
                    hasResults ? t("건당 비용", "Unit cost") : t("클릭당 비용", "Cost per click"),
                    "CTR",
                  ].map((x) => (
                    <th scope="col" key={x}>
                      {x}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={g.name}>
                    <th scope="row">{g.name}</th>
                    <td>{fmt(g.cost)}</td>
                    <td>{number(hasResults ? g.result : g.clicks)}</td>
                    <td>{fmt(hasResults ? g.unit : g.cpc)}</td>
                    <td>{rate(g.ctr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {runnerUp && all.cost > 0 && (
            <p className={s.hint}>
              {t(
                "‘" +
                  bestBySpend.name +
                  (choose ? "’에 선택한 목표 광고비의 " : "’에 전체 광고비의 ") +
                  rate(bestBySpend.cost / all.cost) +
                  "를 썼어요. 집행 규모가 다르니 단가만으로 중단을 결정하기 전에 같은 기간에 두 광고가 함께 노출됐는지 확인하세요.",
                bestBySpend.name +
                  " accounts for " +
                  rate(bestBySpend.cost / all.cost) +
                  " of the displayed spend. Check whether groups ran at the same time before acting on cost differences.",
              )}
            </p>
          )}
        </div>
      )}
      {all && !r.ready && <NextFields {...r} purchase={r.fields.purchase} needsDates={needsDates} t={t} />}
      <details>
        <summary>{t("자동으로 연결한 열 확인·수정", "Review and edit column matches")}</summary>
        {children}
      </details>
    </section>
  );
}

export function MetaFindings({ spot }) {
  const { data, t, fmt, report } = useLab();
  const mapping = data.form.mapping;
  const info = data.meta.metaExport;
  const pair = detailsFor(data.rows, report.periods);
  const factors = trafficBreakdown(report.previous, report.current, [
    pair[0].clicks,
    pair[1].clicks,
    pair[0].impressions,
    pair[1].impressions,
  ]);
  const impact = strongestFactors(factors);
  const field = impact.length === 1 ? impact[0] : null;
  const names = {
    CTR: t("클릭률", "Click-through rate"),
    CPM: t("노출 1,000회당 비용", "Cost per 1,000 impressions"),
    CPC: t("클릭당 비용", "Cost per click"),
    CVR: t("클릭 대비 성과율", "Outcomes per click"),
  };
  const display = field && ["CTR", "CVR"].includes(field.id) ? rate : fmt;
  const ad =
    spot &&
    report.creative?.continuing.find(
      (c) => c.name === spot.ad && c.channel === spot.name && c.campaign === spot.campaign,
    );
  const metrics = ad && detailsFor(data.rows, report.periods, ad.channel, ad.campaign, ad.name);
  const ctr = metrics?.map((x) => ratio(x.clicks, x.impressions));
  return (
    <>
      {info.selected !== info.total && (
        <p className={s.hint}>
          {t(
            "선택한 목표의 " + info.selected + "행만 분석했어요. 다른 목표와 미확인 행의 광고비는 뺐습니다.",
            "Only " + info.selected + " matching rows are analyzed. Spend on other or unknown goals was excluded.",
          )}
        </p>
      )}
      {info.unknown > 0 && (
        <p className={s.warning}>
          {t(
            "목표가 비어 있는 " +
              info.unknown +
              "행이 빠져 있어요. 이 지출이 선택한 목표에 해당하면 실제 단가는 더 높을 수 있습니다.",
            info.unknown + " rows lack a goal. Actual cost can be higher if those rows contain related spend.",
          )}
        </p>
      )}
      {field && (
        <p className={s.lede}>
          {t(
            "전체 건당 비용 변화에 가장 크게 기여한 지표는 " + names[field.id] + "입니다. ",
            names[field.id] + " was the largest contributor to the unit cost change. ",
          )}
          <b>
            {display(field.first)} → {display(field.second)}
          </b>
        </p>
      )}
      {ad && (
        <p>
          {t("먼저 ‘" + ad.name + "’을 확인하세요. ", "Check “" + ad.name + "” first. ")}
          {data.meta.resultLabel} {number(ad.previous.result)} → {number(ad.current.result)}
          {ctr.every((x) => x != null) && (
            <>
              　·　{t("클릭률", "CTR")} {rate(ctr[0])} → {rate(ctr[1])}
            </>
          )}
        </p>
      )}
      {mapping.clicks && (
        <small>
          {t("클릭 기준", "Click source")} · {mapping.clicks}
        </small>
      )}
    </>
  );
}

export function MetaNext() {
  const { data, t, move, input } = useLab();
  const info = data.meta.metaExport;
  return (
    <>
      <NextFields
        mapping={data.form.mapping}
        purchase={info.purchase}
        label={data.meta.resultLabel}
        isLink={info.isLink}
        t={t}
      />
      <div className={s.controls}>
        <button className={s.outline} onClick={() => move(2)}>
          {t("클릭과 소재 비교", "Compare clicks and ads")}
        </button>
        <button className={s.link} onClick={() => input("file")}>
          {t("열 연결 수정", "Edit column matches")}
        </button>
      </div>
    </>
  );
}
