import { addDays } from "./budgetPlanner/plannerStats";
import { mapDiagnosisData, DIAGNOSIS_CURRENCIES } from "./diagnosisImport";
import { parseDateValue } from "./data-import/normalizeValues";
import { ratio } from "./guidedComparison";

const norm = (value) =>
  String(value || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
const generic = (name) => /^(results?|결과|결과수|성과)$/.test(norm(name));
const cleanAmount = (s) =>
  s.replace(/\s*\(([a-z]{3})\)$/i, (all, code) => (DIAGNOSIS_CURRENCIES.includes(code.toUpperCase()) ? "" : all));
const dayValue = (value) => {
  const d = parseDateValue(value);
  return d && d.grain === "day" && !d.ambiguous ? d.isoDate : null;
};
const values = (rows, index) => [...new Set(rows.map((r) => r[index]?.trim() || ""))];
const isBlank = (s) => !s?.trim() || /^(?:-|—|n\/a|na|null|없음)$/i.test(s.trim());
const isLink = (v) => /^(actions:)?(linkclicks?|링크클릭|링크클릭수)$/.test(norm(v));
export function objectiveName(code, t) {
  const key = norm(code).replace(/^actions:/, "");
  if (isLink(key)) return t("링크 클릭", "Link clicks");
  if (key === "profilevisitview") return t("프로필 방문", "Profile visits");
  if (key === "videothruplaywatchedactions") return t("ThruPlay 조회", "ThruPlay views");
  if (key === "like") return t("좋아요", "Likes");
  if (key === "reach") return t("도달", "Reach");
  if (key === "adrecalllift") return t("광고 상기도 상승 추정", "Estimated ad recall lift");
  if (key === "messagingconversationsstarted") return t("시작한 메시지 대화", "Messaging conversations started");
  if (key === "postengagements" || key === "postengagement") return t("게시물 참여", "Post engagement");
  if (key === "videoview") return t("동영상 조회", "Video views");
  if (key === "offsiteconversion.fbpixelviewcontent") return t("웹사이트 콘텐츠 조회", "Website content views");
  if (key === "offsiteconversion.fbpixelcompleteregistration") return t("웹사이트 가입 완료", "Website registrations");
  if (key === "offsiteconversion.fbpixeladdtocart") return t("장바구니 추가", "Adds to cart");
  if (
    /^(offsiteconversion\.fbpixelpurchase|omnipurchase|purchase|purchases|websitepurchases|구매|웹사이트구매|구매수)$/.test(
      key,
    )
  )
    return t("구매", "Purchases");
  if (
    /^(leadgen\.other|metaleads|lead|leads|offsiteconversion\.fbpixellead|onsiteconversion\.leadgrouped|잠재고객|잠재고객확보)$/.test(
      key,
    )
  )
    return t("잠재 고객", "Leads");
  if (/^(mobileappinstall|appinstall|appinstalls|앱설치)$/.test(key)) return t("앱 설치", "App installs");
  if (/^(omnilandingpageview|landingpageview|landingpageviews|랜딩페이지조회)$/.test(key))
    return t("랜딩 페이지 조회", "Landing page views");
  if (generic(code)) return t("결과", "Results");
  return code;
}

const accountIdHeader = /^(accountid|adaccountid|계정id|광고계정id)$/;
export const MONITOR_SAMPLE_ACCOUNT = "DEMO-6723";

// Resolve the account before filtering dates or objectives. Neither a file
// name nor a campaign name can identify a practice download.
export function metaAccountIdentity({ headers, records }) {
  const columns = headers.filter(h => accountIdHeader.test(norm(h)));
  if (!columns.length) return { kind: "missing" };
  if (columns.length > 1) return { kind: "duplicate" };
  const ids = values(records, headers.indexOf(columns[0]));
  if (!ids.length || ids.some(isBlank)) return { kind: "incomplete" };
  if (ids.length !== 1) return { kind: "mixed" };
  const id = ids[0];
  return { kind: id.toUpperCase() === MONITOR_SAMPLE_ACCOUNT ? "demo" : "upload", id };
}

// Match entire headings only. "Cost per results" and "Clicks (all)" must never be inferred as counts or link clicks.
export function metaHeaders(headers) {
  const get = (pattern, clean = false) => {
    const found = headers.filter((h) => pattern.test(norm(clean ? cleanAmount(h) : h)));
    return found.length === 1 ? found[0] : "";
  };
  const start = get(/^(reportingstarts?|보고(서)?시작일?|보고기간시작일?)$/);
  const end = get(/^(reportingends?|보고(서)?종료일?|보고기간종료일?)$/);
  const indicator = get(/^(resultindicator|결과지표|결과표시기|결과유형|resulttype)$/);
  const attribution = get(/^(attributionsetting|기여설정|기여도설정)$/);
  const cost = get(/^(amountspent|지출금액)$/, true);
  const clicks = get(/^(linkclicks|링크클릭|링크클릭수)$/);
  if (
    !(start && end) &&
    !(cost && (indicator || attribution || (clicks && get(/^(광고이름|adname|광고세트이름|adsetname)$/))))
  )
    return null;
  return {
    start,
    end,
    indicator,
    attribution,
    accountId: get(accountIdHeader),
    account: get(/^(accountname|adaccountname|계정이름|광고계정이름)$/),
    cost,
    clicks,
    day: get(/^(day|일|날짜|일자|date)$/),
    result: get(/^(results?|결과|결과수)$/),
    purchase: get(/^(purchases|구매|웹사이트구매|websitepurchases|구매수)$/),
    revenue: get(/^(구매전환값|웹사이트구매전환값|purchasesconversionvalue|purchaseconversionvalue|websitepurchasesconversionvalue)$/, true),
    landing: get(/^(랜딩페이지조회수?|랜딩페이지조회|landingpageviews?)$/),
    campaignName: get(/^(캠페인명|캠페인이름|campaignname)$/),
    campaignId: get(/^(캠페인id|campaignid)$/),
    lead: get(/^(잠재고객|잠재고객수|리드|leads?)$/),
    adName: get(/^(광고|광고이름|광고명|adname)$/),
    plays:get(/^(3secondvideoplays|3secondvideoviews|3초동영상조회수?|동영상3초이상재생수?|3초이상동영상재생수?|3초이상동영상조회수?)$/),
    thru:get(/^(thruplays?|thruplay재생수?|thruplay조회수?)$/),
    placement:get(/^(placement|게재위치|노출위치|publisherplatform|플랫폼)$/),
    adSet: get(/^(adsetname|광고세트이름)$/),
    adSetId:get(/^(adsetid|광고세트id)$/),
    adDelivery: get(/^(addelivery|광고게재|광고게재상태)$/),
    campaignDelivery: get(/^(campaigndelivery|캠페인게재|캠페인게재상태)$/),
    adId: get(/^(adid|광고id)$/),
  };
}

export function metaDefaults(parsed, mapping) {
  const h = metaHeaders(parsed.headers);
  if (!h) return null;
  mapping.date = h.day || h.start || mapping.date;
  mapping.cost ||= h.cost;
  mapping.clicks = h.clicks || mapping.clicks;
  mapping.result = h.result || mapping.result || h.purchase || h.lead;
  mapping.creative ||= h.adName || h.adId;
  mapping.campaign ||= h.campaignName || h.campaignId || h.adSet;
  mapping.revenue ||= h.revenue;
  const first = parsed.records[0];
  const a = dayValue(first[parsed.headers.indexOf(h.start)]);
  const b = dayValue(first[parsed.headers.indexOf(h.end)]);
  return !h.day && a && b && addDays(a, 6) === b ? "weekly" : "daily";
}

function sum(rows, key) {
  if (!rows.length || rows.some((r) => !Number.isFinite(r[key]))) return null;
  return rows.reduce((v, r) => v + r[key], 0);
}
function aggregate(rows) {
  const cost = sum(rows, "cost"),
    result = sum(rows, "result"),
    clicks = sum(rows, "clicks"),
    impressions = sum(rows, "impressions");
  return {
    cost,
    result,
    clicks,
    impressions,
    unit: ratio(cost, result),
    ctr: ratio(clicks, impressions),
    cpc: ratio(cost, clicks),
  };
}
function grouped(rows, key, limit) {
  const groups = new Map();
  for (const row of rows) {
    if (!row[key]) return [];
    const name = key === "creative" ? [row.campaign, row.creative].filter(Boolean).join(" / ") : row[key];
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(row);
  }
  return Array.from(groups, ([name, items]) => ({ name, ...aggregate(items) }))
    .sort((a, b) => b.cost - a.cost)
    .slice(0, limit);
}

function comparisonCoverage(info,t) {
  const {gaps,end,singleWeek}=info;
  const window=addDays(end,-13)+" – "+end;
  if (info.grain==="weekly") {
    const week=gaps[0]+" – "+addDays(gaps[0],6);
    return t("비교 구간 "+window+"에서 "+week+" 주간 합계가 필요해요. 같은 기준의 2주를 주별로 다시 받으세요.",
      "Comparison window "+window+". Missing week "+week+". Export both weeks with the same weekly breakdown.");
  }
  const ranges=[];
  for (const date of [...gaps].sort()) {
    const previous=ranges.at(-1);
    if (previous && date===addDays(previous.end,1)) previous.end=date;
    else ranges.push({start:date,end:date});
  }
  const list=ranges.map(({start,end})=>start===end?start:start+" – "+end).join(", ");
  if (singleWeek) return t("최근 7일만 있어요. 직전 7일("+list+")을 포함해 "+window+" 전체를 일별로 다시 받으세요.",
    "Only 7 days are available. Include the prior week ("+list+") and export "+window+" by day.");
  return t("비교 구간 "+window+"에 "+gaps.length+"일이 빠졌어요. 누락 날짜는 "+list+"입니다. 필터를 확인하고 일별로 다시 받으세요.",
    "Comparison window "+window+". Missing "+gaps.length+(gaps.length===1?" day":" days")+" ("+list+"). Check filters and export daily rows again.");
}

export function inspectMeta(parsed, options, t = (ko) => ko) {
  const { headers, records } = parsed;
  const h = metaHeaders(headers);
  if (!h) return null;
  const { mapping, currency = "", objective = "" } = options;
  const useIndicator = generic(mapping.result);
  const idx = headers.indexOf(h.indicator);
  const goals = useIndicator && idx >= 0 ? values(records, idx).filter((x) => !isBlank(x)) : [];
  const key = goals.length === 1 ? goals[0] : goals.includes(objective) ? objective : "";
  const info = { goals, key, total: records.length, mapping, fields: h };
  info.unknown = useIndicator && idx >= 0 ? records.filter((row) => isBlank(row[idx])).length : 0;
  const fail = (reason) => ({ ...info, reason });
  const account = metaAccountIdentity(parsed);
  info.accountKind = account.kind;
  if (account.kind === "duplicate")
    return fail(t("계정 ID 열이 여러 개예요. 계정 ID 열을 하나만 남겨 다시 여세요.",
      "Multiple account ID columns. Keep one account ID column and reopen the file."));
  if (account.kind === "incomplete")
    return fail(t("계정 ID가 비어 있는 행이 있어요. 한 계정의 ID를 모든 행에 포함해 다시 받으세요.",
      "Account ID is missing in some rows. Export one account with an ID on every row."));
  if (account.kind === "mixed")
    return fail(t("서로 다른 계정이 섞여 있어요. 광고 관리자에서 계정 하나만 선택해 다시 내보내세요.",
      "Multiple accounts detected. Export one ad account at a time."));
  if (account.id) info.account = account.id;
  else if (h.account) {
    const accounts = values(records, headers.indexOf(h.account));
    if (accounts.length>1) return fail(t("서로 다른 계정이 섞여 있어요. 광고 관리자에서 계정 하나만 선택해 다시 내보내세요.","Multiple accounts detected. Export one ad account at a time."));
    info.account=accounts[0];
  }
  if (goals.length > 1 && !key)
    return fail(
      t(
        "여러 목표가 섞여 있어요. 비교할 목표를 하나 고르면 해당 행의 지출과 건수만 계산합니다.",
        "Choose one objective. Only its rows, spend and results will be included.",
      ),
    );
  const scoped = goals.length > 1 ? records.filter((row) => row[idx].trim() === key) : records;
  const unique=new Set();
  for (const row of scoped) {
    const signature=JSON.stringify(row.map(x=>x.trim()));
    if(unique.has(signature))return fail(t("모든 열이 같은 중복 행이 있어요. 광고 ID를 포함하고 요약 합계를 끈 뒤 한 번만 내보내세요. 중복 여부를 확인하기 전에는 합산하지 않아요.","Identical rows found. Export with ad IDs and disable totals. Review duplicates before aggregating."));
    unique.add(signature);
  }
  info.selected = scoped.length;
  const split = goals.length > 1;
  const label = objectiveName(key || mapping.result, t);
  info.label = label;
  info.isPurchase = objectiveName(key || mapping.result, (ko) => ko) === "구매";
  info.isLink = isLink(key || mapping.result);
  const missing = Object.entries({ date: t("날짜", "Date"), cost: t("지출 금액", "Amount spent") })
    .filter(([k]) => !mapping[k])
    .map(([, v]) => v);
  if (missing.length) return fail(t(missing.join(", ") + " 열을 연결해 주세요.", "Map " + missing.join(", ") + "."));
  if (
    mapping.result &&
    !generic(mapping.result) &&
    /^(costper|cpc|cpm|ctr|roas|결과당|구매당|지출|도달|빈도|frequency|reach|impressions|노출)|전환값|conversionvalue|\(%\)/.test(
      norm(mapping.result),
    )
  )
    return fail(
      t("성과에는 비용이나 비율 대신 건수 열을 선택하세요.", "Choose an outcome count, not a cost or a rate."),
    );
  const attr = headers.indexOf(h.attribution);
  info.attribution=attr<0?"":scoped[0]?.[attr]?.trim()||"";
  if (attr >= 0 && values(scoped, attr).length > 1)
    return fail(
      t(
        "기여 설정이 서로 달라요. 메타에서 기여 기간이 같은 행만 내보내 주세요.",
        "Use a single attribution setting for the selected rows.",
      ),
    );
  const pos = headers.indexOf(mapping.date);
  const endPos = mapping.date === h.start && h.end ? headers.indexOf(h.end) : pos;
  const intervals = new Map();
  for (const row of scoped) {
    const a = dayValue(row[pos]),
      b = dayValue(row[endPos]);
    if (!a || !b || a > b)
      return fail(
        t(
          "보고 시작일과 종료일을 확인해 주세요. YYYY-MM-DD 형식이 필요합니다.",
          "Check start and end dates. Use YYYY-MM-DD.",
        ),
      );
    if (intervals.has(a) && intervals.get(a) !== b)
      return fail(
        t(
          "시작일이 같은 행의 종료일이 달라요. 기간 합계 행을 제외해 주세요.",
          "Conflicting end dates. Exclude summary rows.",
        ),
      );
    intervals.set(a, b);
  }
  const dates = [...intervals.keys()].sort();
  const end = intervals.get(dates.at(-1));
  const daily = dates.every((d) => intervals.get(d) === d);
  const weekly = dates.every((d) => intervals.get(d) === addDays(d, 6));
  const grain = weekly ? "weekly" : "daily";
  if (dates.some((d, i) => i > 0 && intervals.get(dates[i - 1]) >= d))
    return fail(
      t(
        "보고 기간이 겹쳐요. 합계 행을 빼고 일별로 내보내 주세요.",
        "Reporting ranges overlap. Export daily rows without summary totals.",
      ),
    );
  Object.assign(info, { start: dates[0], end, grain, dates: dates.length, range: !daily && !weekly });
  const dateSet = new Set(dates);
  const expected = weekly ? 2 : 14;
  const required = Array.from({ length: expected }, (_, i) => addDays(dates.at(-1), -i * (weekly ? 7 : 1)));
  const gaps = required.filter((d) => !dateSet.has(d));
  info.gaps = gaps;
  const costUnit = cleanAmount(mapping.cost) !== mapping.cost ? mapping.cost.slice(-4, -1).toUpperCase() : "";
  const revUnit =
    mapping.revenue && cleanAmount(mapping.revenue) !== mapping.revenue
      ? mapping.revenue.slice(-4, -1).toUpperCase()
      : "";
  if (revUnit && revUnit !== (costUnit || currency))
    return fail(
      t(
        "매출과 광고비의 통화를 확인하거나 매출 열 연결을 해제하세요.",
        "Match the revenue and spend currency or unmap revenue.",
      ),
    );
  const resultIndex = headers.indexOf(mapping.result);
  const missingResult = mapping.result ? scoped.filter((r) => isBlank(r[resultIndex])).length : 0;
  info.missingResult = missingResult;
  const fallback = !mapping.result;
  const active = { ...mapping };
  const extra = [];
  if (!mapping.channel) {
    active.channel = "__meta_source__";
    extra.push([active.channel, "Meta"]);
  }
  if (fallback) {
    active.result = "__empty_count__";
    extra.push([active.result, ""]);
  }
  if (extra.some(([s]) => headers.includes(s)))
    return fail(t("열 제목이 충돌합니다. 내부 식별용 열을 제거하세요.", "Remove reserved column names."));
  if (active.clicks === active.result) active.clicks = "";
  const sheet = {
    headers: headers.concat(extra.map(([k]) => k)),
    records: scoped.map((row) => row.concat(extra.map(([, v]) => v))),
  };
  let mapped;
  try {
    mapped = mapDiagnosisData(sheet, active, { locale: t("ko", "en"), currency, grain });
  } catch (error) {
    return fail(error.message);
  }
  const { rows, meta } = mapped;
  if (rows.some(row=>row.impressions===0 && row.clicks>0)) return fail(t("노출이 0인데 클릭이 있는 행이 있어요. 노출과 클릭 열을 확인하세요.","Rows have clicks but zero impressions. Check the mapped fields."));
  if (rows.some((r) => r.result != null && r.clicks != null && info.isLink && r.clicks !== r.result))
    return fail(
      t(
        "결과와 링크 클릭 수가 달라요. 열 연결에서 클릭 기준을 확인해 주세요.",
        "Results and link clicks differ. Review the click column.",
      ),
    );
  if (info.isLink && (!mapping.clicks || mapping.result === mapping.clicks)) for (const row of rows) row.clicks = row.result;
  if (rows.some((r) => r.result != null && !Number.isSafeInteger(r.result)))
    return fail(t("결과가 정수 건수인지 확인해 주세요.", "Check that results are whole counts."));
  const unverified = useIndicator && (!key || (!split && info.unknown > 0));
  if (unverified) for (const row of rows) row.result = null;
  info.currency = meta.currency;
  info.readRows = rows;
  info.readRecords = scoped;
  info.conflictingNames = t("같은 날 이름 불일치", "Conflicting names on one day");
  info.headers = headers;
  info.overview = aggregate(rows);
  info.groupBy = mapping.creative ? "creative" : mapping.campaign ? "campaign" : "";
  info.groups = info.groupBy ? grouped(rows, info.groupBy, 5) : [];
  if (fallback || unverified) {
    return fail(
      t(
        "결과의 의미를 확인할 수 없어요. 메타에서 ‘결과 지표’와 ‘결과’를 함께 받거나 구매·잠재 고객 등 한 가지 건수 열을 선택해 주세요.",
        "Export Results with Result indicator, or select a specific count such as Purchases or Leads.",
      ),
    );
  }
  if (missingResult)
    return fail(
      t(
        "결과 " + missingResult + "행이 비어 있어요. 집계가 끝났고 실제 0건인 경우에만 0으로 채워 주세요.",
        missingResult + " missing outcome counts. Only enter 0 for verified zeros.",
      ),
    );
  // An already saved week can supply the other half of a return comparison.
  // This flag must only be set after validating objective and outcome counts.
  if (daily && dates.length === 7 && dates[0] === addDays(end,-6)) info.singleWeek = true;
  if (info.range || gaps.length) {
    info.incompletePeriod = true;
    const reason = info.range
      ? t("기간 합계만 있어 주별 변화는 알 수 없어요.", "Range totals cannot show a week-to-week change.")
      : comparisonCoverage(info,t);
    return fail(reason);
  }
  const periods = {
    previous: { start: addDays(end, -13), end: addDays(end, -7) },
    current: { start: addDays(end, -6), end },
  };
  Object.assign(meta, {
    periods,
    resultLabel: label,
    metaExport: {
      objective: key,
      clicks: mapping.clicks,
      selected: scoped.length,
      unknown: info.unknown,
      total: records.length,
      isLink: info.isLink,
      purchase: h.purchase,
    },
  });
  return { ...info, ready: true, sourceRecords: scoped, mapped };
}
