import { parseDateValue } from "../data-import/normalizeValues";
import { readDiagnosisFile, parseDiagnosisCsv } from "../diagnosisImport";
import { initialMapping } from "../learning";
import { readNumber } from "../guidedComparison";

const aliases = {
  date: "일|날짜|일자|주문일|구매일|변경일|변경 날짜|수정일|변경 일시|변경 시간|시간|보고 시작|date|day|reporting starts|order date|created at|changed at|event time|change date|timestamp|time",
  adId: "광고 ID|ad id|creative id|소재 ID",
  campaignId: "캠페인 ID|campaign id",
  setId: "ad set id|광고 세트 ID",
  creative: "광고|광고 이름|광고명|소재|소재명|ad name|ad|creative|creative name",
  campaign: "캠페인|캠페인명|캠페인 이름|campaign|campaign name",
  setName: "광고 세트|광고 세트 이름|ad set name|ad set",
  channel: "매체|채널|channel|source|media source",
  event:
    "변경 이력|변경 사항|변경 내용|변경 유형|작업|활동|작업 내용|활동 유형|이벤트 유형|event type|activity|activity type|action|change|change log|change history|change type|change note",
  before: "이전 값|기존 값|변경 전|before|old value|previous value",
  after: "새 값|변경 후|after|new value",
  customers:
    "신규 고객|신규 고객 수|신규 구매자|신규 구매자 수|첫 구매자|첫 구매자 수|new customers|new buyers|first buyers|first time buyers|new customer count",
  orders: "주문수|주문 건수|구매 건수|orders|order count",
  order: "주문 번호|주문 id|order id|transaction id",
  first: "신규 여부|신규 고객 여부|첫 구매 여부|첫 구매|is first order|is first purchase|new customer|is new customer",
  sales: "매출|매출액|총 매출|결제 금액|주문 금액|revenue|sales|total sales|amount|order amount|total revenue",
  currency: "통화|통화 코드|currency|currency code",
  d7: "7일 재방문|D7 재방문|7일차 재방문|d7 returns|d7 retained",
};
const norm = (s) =>
  s
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]/g, "");
const index = new Map(Object.entries(aliases).flatMap(([k, list]) => list.split("|").map((n) => [norm(n), k])));
const identity = ["adId", "creative", "setId", "setName", "campaignId", "campaign", "channel"];
const ko = (s) => s;
function fields(headers) {
  const map = {};
  for (const [i, h] of headers.entries()) {
    const key = index.get(norm(h.replace(/\s*\([a-z]{3}\)$/i, "")));
    if (key) map[key] = key in map ? -1 : i;
  }
  return map;
}
export function attachKeys(data, parsed, options) {
  if (!data.rows) return data;
  const map = fields(parsed.headers);
  const rows = parsed.records;
  const label = data.meta.metaExport?.objective;
  const col = parsed.headers.findIndex((h) =>
    /^(resultindicator|결과지표|결과표시기|결과유형|resulttype)$/.test(norm(h)),
  );
  const selected =
    label && data.rows.length !== rows.length && col >= 0 ? rows.filter((r) => r[col].trim() === label) : rows;
  if (selected.length !== data.rows.length) return data;
  return {
    ...data,
    identifiers: selected.map((r, i) =>
      Object.fromEntries(
        identity.map((k) => [
          k,
          r[map[k]]?.trim() ||
            (options.mapping[k] ? data.rows[i][k] : "") ||
            (k === "channel" && data.meta.metaExport ? "Meta" : ""),
        ]),
      ),
    ),
  };
}
export function detect(parsed) {
  if (initialMapping(parsed).mapping.cost) return "report";
  const h = fields(parsed.headers);
  if ("event" in h) return "history";
  if (["customers", "sales", "order", "first", "d7"].some((k) => k in h)) return "crm";
  return "unknown";
}
const flag = (v) =>
  /^(1|y|yes|true|신규|첫구매|예)$/i.test(v) ? 1 : /^(0|n|no|false|기존|재구매|아니오)$/i.test(v) ? 0 : null;
export function parseExtra(parsed, name, t = ko) {
  const type = detect(parsed),
    h = fields(parsed.headers),
    { headers, records } = parsed;
  const fail = (a, b) => {
    throw Error(t(a, b));
  };
  if (!["history", "crm"].includes(type))
    fail(
      "변경 내용 또는 신규 고객·매출 열을 찾지 못했어요. 파일 양식을 확인하세요.",
      "Add a Change, New customers or Revenue column.",
    );
  if (Object.values(h).includes(-1))
    fail(
      "같은 의미의 열이 두 개 이상이에요. 날짜와 광고 기준을 하나씩 남겨 주세요.",
      "Keep one column per field, including a single date.",
    );
  if (h.date == null)
    fail("날짜 열이 필요해요. 변경일 또는 주문일을 포함해 주세요.", "Include a date, change date or order date.");
  const dims = identity.filter((k) => h[k] != null);
  const keys = dims.map((k) => headers[h[k]]);
  const orders = new Set();
  const units = new Set();
  const unit = headers[h.sales]?.match(/\(([a-z]{3})\)$/i)?.[1];
  if (unit) units.add(unit.toUpperCase());
  const hasOrders = h.order != null;
  if (type === "crm" && hasOrders && (h.customers != null || h.d7 != null || h.orders != null))
    fail(
      "주문별 파일은 주문 ID와 첫 구매 여부를 사용하세요. 일별 집계 열과 섞을 수 없어요.",
      "Use Order ID and First purchase for order rows. Do not mix daily totals into orders.",
    );
  if (type === "crm" && h.first != null && !hasOrders)
    fail(
      "첫 구매 여부를 쓸 때는 중복을 확인할 주문 ID가 필요해요.",
      "Include a unique order ID with first purchase flags.",
    );
  if (type === "crm" && h.sales == null && h.customers == null && h.first == null)
    fail("신규 고객 수나 매출 열이 필요해요.", "Include new customers or revenue.");
  const rows = records.map((row, i) => {
    const cell = (k) => row[h[k]]?.trim() || "";
    const bad = (a, b) => fail(i + 1 + "행 · " + a, "Row " + (i + 1) + " · " + b);
    const parsedDate = parseDateValue(cell("date").replace(/[T ]\d{1,2}:\d{2}.*$/, ""));
    if (!parsedDate || parsedDate.grain !== "day" || parsedDate.ambiguous)
      bad("날짜를 YYYY-MM-DD로 확인하세요.", "Use YYYY-MM-DD.");
    const r = { date: parsedDate.isoDate };
    for (const k of dims) {
      r[k] = cell(k);
      if (!r[k] && type === "crm") bad(headers[h[k]] + " 값이 없어요.", "Missing " + headers[h[k]]);
    }
    if (type === "history") {
      if (!cell("event")) bad("변경 내용이 없어요.", "Missing change.");
      return {
        ...r,
        event: [cell("event"), [cell("before"), cell("after")].filter(Boolean).join(" → ")].filter(Boolean).join(" · "),
      };
    }
    if (h.currency != null) {
      if (!/^[a-z]{3}$/i.test(cell("currency"))) bad("통화 코드를 확인하세요.", "Check currency.");
      units.add(cell("currency").toUpperCase());
    }
    for (const k of ["customers", "sales", "d7", "orders"]) {
      if (h[k] == null) continue;
      r[k] = readNumber(cell(k), k !== "sales");
      if (r[k] == null) bad(headers[h[k]] + "의 숫자와 빈칸을 확인하세요.", "Check " + headers[h[k]] + ".");
    }
    if (hasOrders) {
      if (!cell("order") || orders.has(cell("order")))
        bad("주문 ID가 비었거나 중복됐어요.", "Empty or duplicate order ID.");
      orders.add(cell("order"));
      r.orders = 1;
      if (h.first != null) {
        r.customers = flag(cell("first"));
        if (r.customers == null) bad("첫 구매 여부는 1 또는 0으로 넣으세요.", "Use 1 or 0 for first purchase.");
      }
    }
    if (r.orders != null && r.customers > r.orders)
      bad("신규 고객이 주문보다 많아요.", "More new customers than orders.");
    if (r.d7 != null && (r.customers == null || r.d7 > r.customers))
      bad("D7 인원과 신규 고객 수를 확인하세요.", "Check D7 and new customers.");
    return r;
  });
  if (units.size > 1) fail("CRM 통화가 섞여 있어요. 한 통화만 넣어 주세요.", "Use a single currency in the CRM file.");
  return { name, type, rows, dims, keys, unit: [...units][0], hasOrders };
}

export async function readPackage(files, t = ko, allowReport = false) {
  const result = {};
  if (!files.length || files.length > (allowReport ? 3 : 2))
    throw Error(t("종류별로 CSV를 한 개씩 선택하세요.", "Choose one CSV per type."));
  for (const file of files) {
    const parsed =
      file.textData != null
        ? parseDiagnosisCsv(file.textData, t("ko", "en"))
        : await readDiagnosisFile(file, t("ko", "en"));
    let kind = detect(parsed);
    if (kind === "unknown" && allowReport && files.length === 1) kind = "report";
    if (kind === "report" && !allowReport)
      throw Error(
        t(
          "광고 리포트는 ‘데이터 수정’에서 바꿔 주세요. 여기에는 변경 이력이나 CRM을 넣으세요.",
          "Replace the ad report via Edit inputs. Add changes or CRM here.",
        ),
      );
    if (result[kind]) throw Error(t("같은 종류의 파일이 두 개예요. 하나씩 넣어 주세요.", "Choose one file per type."));
    result[kind] = kind === "report" ? { parsed, name: file.name } : parseExtra(parsed, file.name, t);
  }
  if (allowReport && !result.report)
    throw Error(
      t(
        "광고 리포트도 함께 선택하세요. 이미 분석 중이면 분석으로 돌아가 파일을 추가할 수 있어요.",
        "Include your ad report, or attach files from your existing analysis.",
      ),
    );
  return result;
}

export function joinExtra(data, file, confirmed = false, t = ko) {
  if (!file) return null;
  const { rows, dims, type } = file;
  const history = type === "history";
  const { previous, current } = data.report.periods;
  const range = (d) => d >= previous.start && d <= current.end;
  const adRows = data.rows.map((row, i) => ({ ...row, ...data.identifiers?.[i] })).filter((r) => range(r.date));
  const base = { file, total: rows.length, matched: 0, outside: rows.filter((r) => !range(r.date)).length };
  const reject = (a, b, more = {}) => ({ ...base, ...more, error: t(a, b) });
  if (!history && file.unit && file.unit !== data.meta.currency)
    return reject(
      "광고비와 CRM 통화가 다르거나 광고비 통화를 알 수 없어요.",
      "Currency differs or ad currency is unknown.",
    );
  const selected = rows.filter((r) => range(r.date));
  if (!selected.length)
    return reject(
      "두 주와 겹치는 날짜가 없어요. 보고 기간을 맞춰 주세요.",
      "No matching dates. Align your reporting periods.",
    );
  const scoped = dims.some((k) => k !== "channel");
  if (
    !history &&
    !confirmed &&
    (!scoped || data.meta.metaExport?.selected < data.meta.metaExport?.total || (!file.unit && rows[0].sales != null))
  ) {
    return reject(
      "매체·목표·기간의 범위가 같은지 확인해 주세요. 매출은 광고비와 같은 통화여야 해요.",
      "Confirm matching scope, objective and dates. Revenue must be in the spend currency.",
      { confirm: true },
    );
  }
  const makeKey = (r, active) => JSON.stringify([r.date, ...active.map((k) => r[k]?.normalize("NFKC").trim())]);
  const lookup = new Map();
  function bucket(active) {
    const hash = active.join(",");
    if (!lookup.has(hash)) {
      const map = new Map();
      for (const r of adRows) {
        const id = makeKey(r, active);
        if (!map.has(id)) map.set(id, []);
        map.get(id).push(r);
      }
      lookup.set(hash, map);
    }
    return lookup.get(hash);
  }
  const joined = [],
    seen = new Set(),
    events = new Set();
  let misses = 0,
    ambiguous = 0;
  for (const r of selected) {
    const active = dims.filter((k) => r[k]);
    const id = makeKey(r, active);
    const targets = bucket(active).get(id);
    if (!targets) {
      misses++;
      continue;
    }
    const unique = (key) => new Set(targets.map((x) => x[key] || "")).size;
    if (
      (r.creative &&
        !r.adId &&
        (unique("adId") > 1 || unique("campaign") > 1 || unique("setName") > 1 || unique("setId") > 1)) ||
      (r.campaign && !r.campaignId && unique("campaignId") > 1) ||
      (r.setName && !r.setId && unique("setId") > 1) ||
      (!r.channel && active.length > 0 && unique("channel") > 1)
    ) {
      ambiguous++;
      continue;
    }
    if (!history && !file.hasOrders && seen.has(id))
      return reject(
        "같은 날짜와 대상의 CRM 합계가 중복됐어요. 일별 한 행 또는 고유 주문 ID로 준비하세요.",
        "Duplicate daily totals. Use one row per group and day or unique order IDs.",
      );
    const eventKey = JSON.stringify([active, id, r.event]);
    if (history && events.has(eventKey))
      return reject(
        "같은 변경이 중복됐어요. 날짜와 변경 내용을 확인하세요.",
        "Duplicate change. Check the date and description.",
      );
    seen.add(id);
    events.add(eventKey);
    joined.push(r);
  }
  base.matched = joined.length;
  base.misses = misses;
  base.ambiguous = ambiguous;
  if (ambiguous || misses)
    return reject(
      (ambiguous ? "같은 이름의 대상이 여러 개예요. 광고 ID나 캠페인 이름을 함께 넣어 주세요. " : "") +
        (misses ? misses + "행의 날짜와 식별자가 맞지 않아요. 공통 열의 이름과 값을 확인하세요." : ""),
      "Unmatched or ambiguous rows. Check dates and include matching ad IDs or campaign names.",
    );
  if (history) return { ...base, rows: joined.sort((a, b) => a.date.localeCompare(b.date)) };
  const missing = [...bucket(dims).keys()].filter((id) => !seen.has(id));
  if (missing.length) {
    const examples = missing.slice(0, 2).map((key) => JSON.parse(key).filter(Boolean).join(" · ")).join(", ");
    return reject(
      "광고 데이터와 비교하면 " +
        missing.length +
        "개 조합이 빠졌어요. " + examples + " 자료를 확인하세요. 주문이 없는 날은 확인 후 일별 집계에 0을 넣으세요.",
      missing.length + " date/group combinations are missing. Check " + examples + ". Supply verified zeros in a daily summary.",
    );
  }
  return { ...base, rows: joined };
}
