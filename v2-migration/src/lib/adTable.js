import Papa from "papaparse";
import {parseXlsxFile} from "./data-import/xlsxWorkerClient";
import {xlsxImportErrorMessage} from "./data-import/xlsxImportPolicy";
export const AD_ACCEPT=".csv,.tsv,.txt,.xlsx,.xls,text/csv,text/tab-separated-values";
import { assertCsvFileSize } from "./data-import/csvImportPolicy";
import { decodeCsvBuffer } from "./data-import/decodeCsv";
import { parseDiagnosisCsv } from "./diagnosisImport";
import { parseDateValue } from "./data-import/normalizeValues";
import { addDays } from "./budgetPlanner/plannerStats";
import { readNumber } from "./guidedComparison";
import { parseNumericStrict } from "@/utils/parseNumeric";

const columns = {
  day: /^(day|date|일|날짜|일자|일별)$/,
  campaign: /^(campaign|campaignname|캠페인|캠페인이름|캠페인명)$/,
  campaignId: /^(campaignid|캠페인id)$/,
  account: /^(customerid|accountid|고객id|계정id)$/,
  accountName: /^(account|accountname|계정|계정이름)$/,
  group: /^(adgroup|adgroupname|광고그룹|광고그룹이름)$/,
  groupId: /^(adgroupid|광고그룹id)$/,
  adId: /^(adid|광고id)$/,
  ad: /^(ad|adname|광고|광고이름|광고명)$/,
  headline: /^(headline1|headline|광고제목1|광고제목|제목1)$/,
  term: /^(searchterm|searchterms|검색어)$/,
  keyword: /^(keyword|검색키워드|키워드|searchkeyword)$/,
  type: /^(campaigntype|campaignchanneltype|캠페인유형)$/,
  cost: /^(cost|비용)(?:\([a-z]{3}\))?$/,
  currency: /^(currencycode|currency|통화코드|통화|계정통화)$/,
  clicks: /^(clicks|클릭수|클릭)$/,
  impressions: /^(impr|impressions|노출수|노출)$/,
  result: /^(conversions|전환수|전환)$/,
  value: /^(convvalue|conversionvalue|전환가치)$/,
  status: /^(adstatus|광고상태|status|상태)$/,
  campaignStatus: /^(campaignstatus|캠페인상태)$/,
  groupStatus: /^(adgroupstatus|광고그룹상태)$/,
  device: /^(device|기기|디바이스)$/,
  network: /^(network|network\(withsearchpartners\)|네트워크|네트워크\(검색파트너포함\))$/,
  action: /^(conversionaction|conversioncategory|전환액션|전환카테고리)$/,
};
const clean = (s) =>
  s
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[\s._-]/g, "");
function googleFields(headers) {
  const keys = headers.map(clean);
  const fields = Object.fromEntries(
    Object.entries(columns).map(([k, re]) => [k, headers[keys.findIndex((x) => re.test(x))] || ""]),
  );
  if (
    (!fields.cost && !(fields.campaignStatus && fields.campaign && (fields.clicks || fields.impressions))) ||
    !(fields.result || fields.clicks || fields.impressions) ||
    !(fields.adId || fields.ad || fields.term || fields.group || fields.keyword || fields.campaign || fields.campaignId)
  )
    return null;
  if (
    !fields.term &&
    !fields.group &&
    !fields.adId &&
    !fields.ad &&
    !fields.keyword &&
    !fields.type &&
    !fields.campaignId &&
    !fields.campaignStatus &&
    !fields.currency &&
    !fields.account &&
    !keys.includes("impr") &&
    !fields.result
  )
    return null;
  return fields;
}
function iso(value) {
  const raw = value
    .trim()
    .replace(/(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/, "$1-$2-$3")
    .replace(/^(\d{4})\.\s*(\d+)\.\s*(\d+)\.?$/, "$1-$2-$3");
  const m = raw.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/);
  if (m) {
    const month =
      "jan feb mar apr may jun jul aug sep oct nov dec".split(" ").indexOf(m[1].slice(0, 3).toLowerCase()) + 1;
    return month ? iso(m[3] + "-" + month + "-" + m[2]) : null;
  }
  const d = parseDateValue(raw);
  return d && !d.ambiguous && d.grain === "day" ? d.isoDate : null;
}
function preambleDate(rows) {
  for (const line of rows) {
    const parts = line
      .replaceAll('"', "").replace(/\t+$/,"")
      .trim()
      .split(/\s+(?:-|–|—|to|~)\s+|\s*~\s*/);
    if (parts.length === 2) {
      const [start, end] = parts.map(iso);
      if (start && end && start <= end) return { start, end };
    }
  }
  return null;
}

export function parseAdTable(text, locale = "ko") {
  // Exports pasted into a spreadsheet may mix LF and CRLF. Papa otherwise
  // infers only one record separator and joins neighbouring records.
  const str = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if(!str.trim())throw new Error(locale==="en"?"This file is empty. Export a header and at least one data row.":"빈 파일이에요. 열 제목과 데이터가 한 행 이상 있는 CSV를 다시 받아주세요.");
  const lines = str.split(/\r?\n/, 12);
  const fail = (ko, en) => {
    throw new Error(locale === "en" ? en : ko);
  };
  for (const [i, line] of lines.entries()) {
    if (!/(비용|cost|campaign[ _]*status|캠페인\s*상태)/i.test(line)) continue;
    for (const delimiter of [",", "\t", ";", "|"]) {
      if (!line.includes(delimiter)) continue;
      const headers = Papa.parse(line, { delimiter }).data[0].map((h) => h.trim());
      if(headers.some(h=>/^(?:amountspent|지출금액)/.test(clean(h))))continue;
      const fields = googleFields(headers);
      if (!fields) continue;
      const parsed = Papa.parse(str.slice(str.split(/\n/, i).reduce((n, x) => n + x.length + 1, 0)), {
        delimiter,
        skipEmptyLines: "greedy",
      });
      if (parsed.errors.length || headers.includes("") || new Set(headers.map(clean)).size !== headers.length)
        fail("열 제목, 따옴표, 중복 열을 확인해 주세요.", "Check column names, quotes and duplicate columns.");
      const data = parsed.data.slice(1);
      if(!fields.cost&&!fields.campaignStatus)continue;
      const records = data.filter(
        (row) => !row.some((v, j) => j < 4 && /^(?:total|총계|합계|전체)\s*[:：]/i.test(v.trim())),
      );
      if(!records.length)fail("광고 데이터가 없어요. 기간·필터를 확인하고 합계 외의 행도 내보내세요.","No data rows. Check filters and export more than totals.");
      if (records.some((row) => row.length !== headers.length))
        fail("구글 보고서의 표와 머리글을 확인하세요.", "Check your Google Ads table and headers.");
      return {
        headers,
        records,
        mapping: {
          date: fields.day,
          campaign: fields.campaign,
          cost: fields.cost,
          result: fields.result || fields.clicks,
          clicks: fields.clicks,
          impressions: fields.impressions,
          revenue: fields.value,
          creative: fields.term || fields.ad || fields.adId || fields.keyword || fields.group,
        },
        google: { fields, range: preambleDate(lines.slice(0, i)), excluded: data.length - records.length },
      };
    }
  }
  return parseDiagnosisCsv(str, locale);
}

export async function readAdFile(file, locale) {
  if(file.size===0)return parseAdTable("",locale);
  if(/\.(xlsx|xls)$/i.test(file.name||"")){
    const en=locale==="en";
    let sheets;
    try{
      sheets=await parseXlsxFile(file,{adTable:true});
    }catch(e){
      if(e.code==="ad_precision")throw Error(en?"Long numeric IDs may lose precision. Download as CSV.":"긴 숫자 ID가 엑셀에서 바뀌었을 수 있어요. CSV로 다시 받으세요.");
      throw Error(xlsxImportErrorMessage(e.code,locale));
    }
    if(sheets.length!==1)throw Error(en?"Use one populated sheet. Download only the report tab as CSV.":"데이터가 있는 시트 한 개가 필요해요. 보고서 탭만 CSV로 받으세요.");
    const rows=sheets[0].rows;
    const text=Papa.unparse(rows,{newline:"\n",header:false,delimiter:"\t"});
    return parseAdTable(text,locale);
  }
  assertCsvFileSize(file.size);
  const buffer =
    typeof file.arrayBuffer === "function"
      ? await file.arrayBuffer()
      : await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(reader.error);
          reader.readAsArrayBuffer(file);
        });
  const bytes = new Uint8Array(buffer);
  const encoding =
    bytes[0] === 255 && bytes[1] === 254 ? "utf-16le" : bytes[0] === 254 && bytes[1] === 255 ? "utf-16be" : null;
  return parseAdTable(encoding ? new TextDecoder(encoding).decode(bytes) : decodeCsvBuffer(buffer).text, locale);
}

export function googleSource(parsed, options, t = (k) => k) {
  const {
    headers,
    records,
    google: { fields: f, range, excluded },
  } = parsed;
  const indices = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, headers.indexOf(v)]));
  const level = f.term
    ? "term"
    : f.keyword
      ? "keyword"
      : f.adId || f.ad || f.headline
        ? "ad"
        : f.group || f.groupId
          ? "group"
          : "campaign";
  const isLink = !f.result;
  const key = isLink ? "google.clicks" : "google.conversions";
  const label = isLink ? t("클릭", "Clicks") : t("전환", "Conversions");
  const dimension = f.device || f.network;
  const mapping = { ...parsed.mapping, result: f.result || f.clicks };
  const result = {
    google: true,
    level,
    dimension,
    isLink,
    key,
    label,
    excluded,
    mapping,
    fields: { ...f, adId: level === "ad" ? f.adId : "", adDelivery: f.status, campaignDelivery: f.campaignStatus },
    headers,
    total: records.length,
    goals: [],
    groupBy: level === "campaign" ? "campaign" : "creative",
  };
  const fail = (ko, en) => ({ ...result, reason: t(ko, en) });
  if(!f.cost) return fail("비용 열이 없어 건당 비용은 계산할 수 없어요.", "Cost per outcome needs the Cost column.");
  if (!f.result && !f.clicks) return fail("클릭수 또는 전환수 열을 포함하세요.", "Include Clicks or Conversions.");
  if (f.action)
    return fail(
      "전환 액션 분류를 해제하고 전환수 열을 추가하세요. 한 비용을 여러 번 셀 수 있어요.",
      "Remove the conversion-action segment to avoid double counting cost.",
    );
  if (f.device && f.network)
    return fail("기기와 네트워크 중 한 가지 분류만 선택하세요.", "Use either Device or Network, one at a time.");
  const account = new Set(),
    currency = new Set(),
    dates = new Set(),
    keys = new Set(),
    rows = [];
  const headerCurrency = f.cost.match(/\(([A-Za-z]{3})\)$/)?.[1];
  if (headerCurrency) currency.add(headerCurrency.toUpperCase());
  for (const row of records) {
    const get = (k) => row[indices[k]]?.trim() || "";
    const date = f.day ? iso(get("day")) : range?.start || "";
    if (f.day && !date)
      return fail(
        "일 열에 모호한 날짜가 있어요. 연-월-일 형식으로 받으세요.",
        "Use unambiguous dates such as YYYY-MM-DD.",
      );
    if (date) dates.add(date);
    account.add(get("account") || get("accountName"));
    const unit = get("currency").toUpperCase();
    if (f.currency && !unit)
      return fail(
        "통화 코드가 빈 행이 있어요. 같은 통화의 행을 내보내세요.",
        "Missing currency code. Export one currency at a time.",
      );
    if (unit) currency.add(unit);
    const symbol = get("cost")[0];
    const explicit = { "₩": "KRW", "€": "EUR", "£": "GBP" }[symbol];
    if (explicit) currency.add(explicit);
    if (symbol === "$" && unit && !["USD", "HKD", "CAD", "AUD", "SGD", "NZD", "TWD", "MXN"].includes(unit))
      return fail("금액과 통화 코드가 맞지 않아요.", "Cost and currency disagree.");
    const amount = (k) => {
      const raw = get(k);
      if (/[%‰]/.test(raw)) return null;
      const value = parseNumericStrict(raw);
      return value != null && value >= 0 && value <= Number.MAX_SAFE_INTEGER ? value : null;
    };
    const cost = amount("cost"),
      clicks = readNumber(get("clicks"), true),
      impressions = readNumber(get("impressions"), true),
      outcome = isLink ? clicks : readNumber(get("result"));
    if (cost == null || outcome == null || (f.clicks && clicks == null) || (f.impressions && impressions == null))
      return fail(
        "비용·전환수·클릭수·노출수에 빈 값이나 잘못된 숫자가 있어요. ‘—’는 0으로 처리하지 않아요.",
        "Check blank or invalid Cost, Conversions, Clicks or Impressions. Dashes are not zeros.",
      );
    if(impressions===0&&clicks>0)return fail("노출이 0인데 클릭이 있어요. 분류와 열을 확인하세요.","Clicks without impressions. Check the fields and segments.");
    const campaign = get("campaign") || get("campaignId"),
      group = get("group") || get("groupId");
    const name = {
      term: get("term"),
      keyword: get("keyword"),
      ad: get("ad") || get("headline") || get("adId"),
      group,
      campaign,
    }[level];
    if ((f.adId && level === "ad" && !get("adId")) || !name)
      return fail(
        "이름이 빠졌어요. 캠페인, 광고그룹, 광고 ID를 함께 받아주세요.",
        "A name is missing. Include campaign, ad group and ad ID.",
      );
    const creative = level === "campaign" ? "" : name;
    const entity = JSON.stringify([
      level,
      get("campaignId") || campaign,
      get("groupId") || group,
      (level === "ad" && get("adId")) || name,
      ...(level === "term" ? [get("adId"),get("keyword")] : []),
    ]);
    const segment = get("device") || get("network");
    if (dimension && !segment) return fail("분류 값이 비어 있어요.", "A segment value is missing.");
    const unique = JSON.stringify([entity, date, segment]);
    if (keys.has(unique))
      return fail(
        "같은 대상·날짜·분류가 여러 번 나와요. 광고 ID를 넣거나 추가 분류를 풀고 다시 받으세요.",
        "Repeated item, date and segment. Add Ad ID or remove additional segments.",
      );
    keys.add(unique);
    const status = get({ group: "groupStatus", campaign: "campaignStatus", ad: "status" }[level]);
    rows.push({
      date,
      campaign,
      creative,
      group,
      entity,
      groupId: get("groupId"),
      segment,
      termAdId:get("adId"),keyword:get("keyword"),campaignId:get("campaignId"),
      googleStatus: status.toLowerCase(),
      campaignType: get("type"),
      cost,
      clicks,
      impressions,
      result: outcome,
      revenue: amount("value"),
    });
  }
  if (account.size > 1) return fail("여러 계정이 섞여 있어요. 한 계정씩 받으세요.", "Choose a single account.");
  if (currency.size > 1 || [...currency].some((x) => !/^[A-Z]{3}$/.test(x)))
    return fail("통화가 섞여 있거나 통화 코드가 잘못됐어요.", "Check for mixed or invalid currencies.");
  const days = [...dates].sort();
  const start = days[0] || "",
    end = f.day ? days.at(-1) : range?.end || "";
  const ready = !!f.day && Array.from({ length: 14 }, (_, i) => addDays(end, -i)).every((d) => dates.has(d));
  const periods = ready
    ? { previous: { start: addDays(end, -13), end: addDays(end, -7) }, current: { start: addDays(end, -6), end } }
    : null;
  return {
    ...result,
    start,
    end,
    ready,
    dates: days.length,
    range: !f.day,
    grain: "daily",
    readRows: rows,
    readRecords: records,
    account: [...account][0],
    currency: [...currency][0] || options.currency || "",
    attribution: "",
    mapped: periods ? { meta: { periods } } : null,
  };
}
