import { utils, write } from "xlsx";
import { evidence, reviewLabels, scenarios, landingBreakdown, landingLabels, meetingLabels, meetingMetrics, meetingPeriods } from "./weeklyReviewPlus";
import { factorsFor } from "./discovery";

// Only the formulas authored below are formulas. Uploaded text remains typed strings.
const text = (v) => (typeof v === "string" ? v.slice(0, 32767) : v);
const formula = (expr, value) => ({ t: "n", v: value, f: expr });
const cost = (row, value) => (value == null ? null : formula("IF(C" + row + ">0,B" + row + "/C" + row + ',"")', value));
function append(book, title, rows, widths) {
  const sheet = utils.aoa_to_sheet(rows.map((row) => row.map(text)));
  sheet["!cols"] = widths.map((wch) => ({ wch }));
  utils.book_append_sheet(book, sheet, title);
}
export function weeklyBook({ view, groups, g, t, note, headline, labels, example = false }) {
  const book = utils.book_new(),
    r = view.source;
  const period = meetingPeriods(view,t);
  const names = reviewLabels(t);
  const scope = (x) => [x.parent, x.name, x.code].filter(Boolean).join(" / ") || t("전체", "All");
  const watch = groups.map((group) => ({ group, proof: evidence(view, group) }));
  const rows = [
    [
      example ? t("고정 실습 데이터", "Fixed sample") : t("광고 성과 검토", "Performance review"),
      period.observed,
    ],
    [t("성과 기준", "Outcome"), r.label],
    [t("통화", "Currency"), r.currency || t("미확인", "Unknown")],
    [t("집계 기준", "Attribution"), r.attribution || t("미확인", "Unknown")],
    [t("분석 대상", "Focus"), scope(g)],
    [t("관찰", "Finding"), headline],
    [t("다음에 확인할 일", "Next check"), note],
    [
      t("해석 범위", "Scope"),
      t(
        "광고 관리자 집계 기준. 기여 설정과 전환 지연을 확인하세요. 변화만으로 인과관계를 판정하지 않습니다.",
        "Reported totals. Check attribution and delayed conversions. Differences alone do not establish causality.",
      ),
    ],
    [t("비교 기준", "Comparison"), period.reference],
  ];
  rows.push([], [t("선택 대상 실적", "Focus metrics"), period.observed]);
  const compared = period.paired || period.peers;
  if (compared) rows.at(-1).push(period.reference);
  for (const [label,key] of meetingMetrics(r,t)) {
    rows.push([label, g.b[key], ...(compared ? [g.a?.[key]] : [])]);
  }
  const dated = meetingLabels(g);
  if (dated) rows.push([t("명칭","Name"),dated.latest,dated.prior]);
  append(book, t("회의 요약", "Brief"), rows, [25, 105, 48]);
  const observed = label => label + " · " + period.current;
  const reference = label => label + " · " + (period.previous || period.referenceLabel);
  const table = [
    [
      t("대상", "Group"),
      observed(t("지출", "Spend")),
      observed(r.label),
      observed(t("단가", "Unit cost")),
      reference(t("비교 단가", "Reference cost")),
      period.changeLabel + (period.paired || period.peers ? " (%)" : ""),
      t("상태", "Status"),
      t("차이가 큰 지표", "Largest factor"),
      observed(t("노출", "Impressions")),
      observed(t("클릭", "Clicks")),
      observed(t("매출", "Sales")),
    ],
  ];
  for (const { group: x, proof } of watch) {
    const i = table.length + 1;
    table.push([
      scope(x),
      x.b.cost,
      x.b.result,
      cost(i, x.b.cpa),
      x.partial ? null : x.a?.cpa,
      x.delta == null
        ? null
        : formula("IF(AND(ISNUMBER(D" + i + "),E" + i + ">0),(D" + i + "/E" + i + '-1)*100,"")', x.delta),
      names[proof.status],
      labels[proof.lead?.id],
      x.b.impressions,
      x.b.clicks,
      x.b.revenue,
    ]);
  }
  append(book, t("전체 비교", "Comparison"), table, [47, 36, 40, 40, 45, 36, 21, 28, 41, 35, 35]);
  const detail = [
    [
      t("대상", "Group"),
      t("지표", "Metric"),
      reference(t("비교 기준", "Reference")),
      observed(t("선택 값", "Observed")),
      t("단가 차이 중 몫", "Cost contribution"),
    ],
  ];
  for (const x of groups)
    for (const f of factorsFor(x, r.isLink)) detail.push([scope(x), labels[f.id], f.first, f.second, f.amount]);
  if (detail.length > 1) append(book, t("지표 분해", "Drivers"), detail, [47, 28, 42, 40, 22]);
  const landing = [detail[0]];
  const stages = landingLabels(r.label,t);
  for (const x of groups) {
    const split=landingBreakdown(x,view);
    split?.terms.forEach((term,i)=>landing.push([scope(x),stages[i],term.first,term.second,term.amount]));
  }
  if (landing.length>1) {
    landing.push([t("해석","Scope"),t("클릭 대비 성과의 세부 항목이에요. 지표 분해 시트의 합계에 다시 더하지 마세요. 개인별 경로는 알 수 없어요.","Components of results per click. Do not add these to the Drivers totals. No individual paths are inferred.")]);
    append(book,t("클릭 이후","Post-click"),landing,[47,32,42,40,22]);
  }
  const audit = [
    [
      t("대상", "Group"),
      t("이전 날짜", "Prior"),
      t("최근 날짜", "Recent"),
      t("이전 단가", "Prior cost"),
      t("최근 단가", "Recent cost"),
      t("요일 제외 후 변화율 (%)", "Change excluding pair (%)"),
    ],
  ];
  for (const { group: x, proof } of watch)
    for (const pair of proof.pairs || [])
      audit.push([scope(x), pair.before, pair.date, pair.a.cpa, pair.b.cpa, pair.without]);
  if (audit.length > 1) append(book, t("요일 검증", "Weekday check"), audit, [47, 18, 18, 19, 19, 31]);
  const plans = scenarios(view, groups);
  if (plans.length) {
    const sim = [
      [
        t("대상", "Group"),
        observed(t("최근 지출", "Spend")),
        observed(t("최근 단가", "Recent cost")),
        t("예산안 (편집)", "Planned spend (edit)"),
        t("가정 건수", "Modeled outcomes"),
        reference(t("직전 비중 배분액", "Prior mix spend")),
      ],
    ];
    for (const [index, p] of plans.entries()) {
      const i = index + 2;
      sim.push([
        scope(groups[index]),
        p.current,
        p.unit,
        p.current,
        formula("IF(AND(ISNUMBER(D" + i + "),D" + i + ">=0,C" + i + ">0),D" + i + "/C" + i + ',"")', p.observed),
        p.previous,
      ]);
    }
    const end = sim.length;
    sim.push([
      t("합계", "Total"),
      formula("SUM(B2:B" + end + ")", view.pair.b.cost),
      null,
      formula("SUM(D2:D" + end + ")", view.pair.b.cost),
      formula("IF(COUNT(E2:E" + end + ")=" + plans.length + ",SUM(E2:E" + end + '),"")', view.pair.b.result),
    ]);
    sim.push([
      t("편집 방법", "How to use"),
      t(
        "D열 예산을 바꿔 합계를 비교하세요. 최근 단가가 유지되는 가정이며 실제 효과는 달라질 수 있습니다.",
        "Edit budget in D and compare totals. Holds unit costs fixed. Actual effects may vary.",
      ),
    ]);
    append(book, t("예산 시나리오", "Budget scenarios"), sim, [47, 40, 40, 25, 21, 45]);
  }
  return book;
}
export function saveWeeklyBook(options) {
  const {pair, periods, source} = options.view;
  const end = pair ? periods?.current?.end : source.end;
  save(weeklyBook(options), (options.example ? "sample-" : "") + "playbook" + (end ? "-" + end : "") + ".xlsx");
}
export function scenarioBook({ cases, quality, target, currency, period, t, status }) {
  const book = utils.book_new();
  append(
    book,
    t("증액안", "Scenarios"),
    [
      [
        t("채널", "Channel"),
        period + " (" + currency + ")",
        t("증액률 (%)", "Increase (%)"),
        t("증액", "Added spend"),
        target,
        t("90% 하한", "Lower 90%"),
        t("90% 상한", "Upper 90%"),
        t("판단", "Check"),
      ],
      ...cases.map((x) => [x.name, x.base, x.percent, x.step, x.mean, x.lo, x.hi, status[x.status]]),
    ],
    [34, 33, 18, 20, 23, 20, 20, 27],
  );
  append(
    book,
    t("시간순 검증", "Validation"),
    [
      [
        t("학습 종료 주차", "Last training week"),
        t("검증 주수", "Holdout weeks"),
        "MMM WMAPE (%)",
        t("기준선 오차 (%)", "Baseline WMAPE (%)"),
      ],
      ...quality.baseline.folds.map((f) => [f.cut, f.horizon, f.modelWmape, f.baselineWmape]),
      [t("평균", "Mean"), null, quality.baseline.modelWmape, quality.baseline.baselineWmape],
      [t("기준선", "Baseline"), t("학습 구간의 마지막 값을 유지", "Carry last training value forward")],
      [
        t("해석", "Scope"),
        t(
          "한 채널씩 변경한 모형의 추정값입니다. 관측 범위를 넘어선 값은 비워 둡니다. 광고 효과는 실험으로 확인하세요.",
          "One channel at a time. Values outside observed support are blank. Verify effects experimentally.",
        ),
      ],
    ],
    [30, 45, 23, 26],
  );
  return book;
}
export function saveModelBook(options) {
  save(scenarioBook(options), "playbook-mmm.xlsx");
}
function save(book, name) {
  const bytes = write(book, { type: "array", bookType: "xlsx", compression: true });
  const url = URL.createObjectURL(
    new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
}
