import { it, expect } from "vitest";
import { parseAdTable, googleSource } from "./adTable";
import { firstRead, pendingMeta } from "./metaFirst";
import { inspectMeta } from "./metaReport";
import { googleExample } from "./googleExample";
import { queryExample, reelExample } from "./messageExamples";
import { queryEvidence, filmEvidence, testSize } from "./messageEvidence";
import { copyGap, titleIdeas, titleWidth, firstShot } from "./messageDraft";
import { prioritize } from "./weeklyLoop";
import { investigateAd } from "./adAction";
import { evidence } from "./weeklyReviewPlus";
import { candidates, factorsFor, mainFactor, spendMix } from "./discovery";
const ko = (s) => s,
  en = (_, s) => s;
function ctx(text, t = ko) {
  const p = parseAdTable(text),
    o = pendingMeta(p, "test.csv"),
    r = p.google ? googleSource(p, o, t) : inspectMeta(p, o, t);
  expect(r.readRows, r.reason).toBeDefined();
  const view = firstRead(r),
    g = prioritize(view, candidates(view)).focus;
  const factors = factorsFor(g, r.isLink),
    plan = investigateAd({
      view,
      g,
      lead: mainFactor(factors),
      factors,
      proof: evidence(view, g),
      mix: spendMix(view, g),
    });
  return { view, g, plan, t };
}
it.each([
  ["ko", ko],
  ["en", en],
])("links search terms by group, limits coverage and separates volume from response %s", (_, t) => {
  const base = ctx(googleExample(t), t);
  const result = queryEvidence(base, parseAdTable(queryExample(t)));
  expect(result.error).toBeUndefined();
  expect(result.byAd).toBe(false);
  expect(result.coverage[1]).toBeCloseTo(5 / 6);
  const item = result.terms[0];
  expect(item.kind).toBe("copy");
  expect(item.days.down).toBe(7);
  expect(item.response).toBeCloseTo(-700);
  expect(item.response + item.exposure).toBeCloseTo(item.b.clicks - item.a.clicks);
  expect(result.terms.find((x) => x.kind === "zero").b.cost).toBe(140000);
  expect(base.g.rows[0].copy).toHaveLength(1);
});
it("uses a search term's own ad ID and never falls back to peers or missing devices", () => {
  const base = ctx(googleExample());
  const id = base.g.rows[0].adId;
  const row = queryExample().split("\r\n");
  const report = [row[0]+",광고 ID", ...row.slice(1).map(s=>s+","+id)].join("\r\n");
  expect(queryEvidence(base,parseAdTable(report.replaceAll(id, "555555"))).error).toBeTruthy();
  const scoped = [row[0]+",광고 ID", ...row.slice(1).map(s=>s+","+(s.includes("15인치")?id:"555555"))].join("\r\n");
  const joined = queryEvidence(base,parseAdTable(scoped));
  expect(joined.byAd).toBe(true);
  expect(joined.terms.map(x=>x.term)).toEqual(["15인치 노트북 가방"]);
  const noDevice = queryExample().replaceAll(",기기,",",").replaceAll(",휴대전화,",",");
  expect(queryEvidence(base,parseAdTable(noDevice)).error).toBeTruthy();
});
it("blocks mismatched, over-counted or incomplete joins", () => {
  const base = ctx(googleExample());
  for (const text of [
    queryExample().replaceAll("가방 검색", "다른 캠페인"),
    queryExample().replaceAll("KRW", "USD"),
    queryExample().replaceAll("휴대전화", "컴퓨터"),
    queryExample().replaceAll(",2500,", ",9000,"),
    queryExample()
      .split("\r\n")
      .filter((x) => !x.startsWith("2026-11-05"))
      .join("\n"),
    googleExample(),
  ])
    expect(queryEvidence(base, parseAdTable(text)).error).toBeTruthy();
});
it("distinguishes incomplete query days from a full week with zero conversions", () => {
  const lines=queryExample().split("\r\n");
  const select=(data)=>queryEvidence(ctx(googleExample()),parseAdTable(data.join("\n"))).terms.find(x=>x.term.startsWith("중고"));
  const absent=lines.filter(x=>!(x.includes("중고")&&/^2026-11-1[02]/.test(x)));
  const partial=select(absent);
  expect(partial).toMatchObject({kind:"missing",response:null,b:{result:0,clicks:200},
    gap:{observed:[7,5],missing:["2026-11-10","2026-11-12"],pairs:5,clicks:[200,200],results:[0,0]}});
  expect(select(lines).kind).toBe("zero");
  const previousOnly=select(lines.filter(x=>!x.includes("중고")||x.slice(0,10)<"2026-11-09"));
  expect(previousOnly).toMatchObject({kind:"missing",gap:{observed:[7,0],pairs:0},b:{result:null}});
  expect(previousOnly.gap.clicks).toBeUndefined();
  const file=lines.filter(x=>!x.startsWith("2026-11-04")).join("\n");
  expect(queryEvidence(ctx(googleExample()),parseAdTable(file)).error).toContain("11/04");
});
it("checks observed days and device scope even when only one week is available", () => {
  const week = raw=>raw.split(/\r?\n/).filter(s=>!/^2026/.test(s)||s.slice(0,10)>="2026-11-09").join("\n");
  const base=ctx(week(googleExample()));
  const terms=week(queryExample());
  const gap=terms.split("\n").filter(x=>!(x.includes("중고")&&/^2026-11-1[02]/.test(x))).join("\n");
  const answer=queryEvidence(base,parseAdTable(gap));
  expect(answer.segment).toBe("휴대전화");
  expect(answer.terms.find(x=>x.term.startsWith("중고"))).toMatchObject({kind:"missing",gap:{observed:[5],expected:7,missing:["2026-11-10","2026-11-12"]}});
  expect(queryEvidence(base,parseAdTable(terms)).terms.find(x=>x.term.startsWith("중고")).kind).toBe("zero");
  expect(queryEvidence(base,parseAdTable(gap.replaceAll("휴대전화","다른기기"))).error).toBeTruthy();
});
it("does not label exposure loss or a one-day event as a message problem", () => {
  const query = (fn) =>
    queryEvidence(
      ctx(googleExample()),
      parseAdTable(
        queryExample()
          .split("\r\n")
          .filter((x) => x.startsWith("일,") || x.includes("15인치"))
          .map(fn)
          .join("\n"),
      ),
    ).terms.find((x) => x.term.startsWith("15"));
  expect(query((x) => x.replace("2500,50,3", "800,48,3")).kind).toBe("exposure");
  expect(query((x) => (x.startsWith("2026-11-12") ? x : x.replace("2500,50,3", "2500,150,9"))).kind).toBe("fragile");
});
it.each([
  ["ko", ko],
  ["en", en],
])("uses the same placement and peer in the video review %s", (_, t) => {
  const base = ctx(reelExample(t), t);
  expect(base.plan.kind).toBe("creative");
  const film = filmEvidence(base);
  expect(film.kind).toBe("hook");
  expect(film.peerDelta).toBe(0);
  expect(film.a.hook).toBeCloseTo(0.4);
  expect(film.b.hook).toBeCloseTo(0.2);
  expect(film.b.hold).toBeCloseTo(0.25);
  expect(film.days.robust).toBe(true);
  expect(film.segment).toBe("Instagram Reels");
});
it("does not presume an opening problem on a later drop or missing video data", () => {
  expect(filmEvidence(ctx(reelExample().replaceAll(",800,200,", ",1600,200,"))).kind).toBe("middle");
  expect(filmEvidence(ctx(reelExample().replace("3초 동영상 조회", "기타"))).kind).toBe("unknown");
});
it("uses the selected fact, checks the headline width and reuses the sample size engine", () => {
  expect(copyGap("15인치 노트북 가방", "출근용 가방")).toEqual(["15인치", "노트북"]);
  expect(titleIdeas("15인치 노트북 가방", "출근용 가방", "15인치 노트북 수납")[0]).toBe("15인치 노트북 가방");
  expect(titleWidth("한글ABC")).toBe(7);
  expect(titleIdeas("A", "A", "B")).toEqual([]);
  expect(firstShot("도시락통", "칸막이 분리 세척", ko).shot).toContain("부품");
  expect(testSize(0.03, 0.2).n).toBeGreaterThan(10000);
  expect(testSize(0, 0.2)).toBeNull();
});

it("does not promote unsupported offers or unmeasured rates", () => {
  expect(titleIdeas("무료배송 노트북 가방", "출근용 가방", "15인치 노트북 수납")).not.toContain("무료배송 노트북 가방");
  expect(titleIdeas("15인치 노트북 가방", "출근용 가방", "16인치 노트북 수납").join(" ")).not.toContain("15인치");
  expect(() => parseAdTable(" \n ")).toThrow(/빈 파일/);
  expect(() => parseAdTable(queryExample().split("\r\n")[0])).toThrow(/데이터가 없어요/);
  expect(queryEvidence(ctx(googleExample()), parseAdTable(queryExample().replace("클릭수", "누락"))).error).toContain(
    "클릭수",
  );
  expect(
    queryEvidence(ctx(googleExample()), parseAdTable(queryExample().replaceAll("2026-11-", "2026-10-"))).error,
  ).toContain("기간");
  const sparse = queryEvidence(
    ctx(googleExample()),
    parseAdTable(queryExample().replaceAll("2500,150,9", "2500,2,1").replaceAll("2500,50,3", "2500,1,1")),
  );
  expect(sparse.terms.find((x) => x.term.startsWith("15")).kind).toBe("fragile");
});
it("carries the actual device or placement through the follow-up instead of comparing all traffic", async () => {
  const { scopedGroup, snapshotWeek, matchWeek, compareVariant } = await import("./weeklyLoop");
  for (const [text, scope, watch, expected] of [
    [reelExample(), "Instagram Reels", "hook", 0.2],
    [googleExample(), "휴대전화", "ctr", 0.025],
  ]) {
    const { view, g } = ctx(text);
    const chosen = scopedGroup(view, g, scope);
    const record = snapshotWeek(view, chosen, "question", "note", scope, false, null, null, watch);
    expect(record.week.baseline).toBeCloseTo(expected);
    expect(g.b[watch]).not.toBeCloseTo(expected, 3);
    const lines = text.split("\r\n");
    const header = lines.find((x) => x.includes("광고 ID"));
    const following = lines
      .filter((x) => /^2026-11-(09|1[0-5]),/.test(x))
      .map((x) => x.replaceAll(/2026-11-(\d\d)/g, (_, n) => "2026-11-" + (Number(n) + 7)));
    const next = ctx([header, ...following].join("\n")).view;
    const result = matchWeek(record, next);
    expect(result.signal.after).toBeCloseTo(expected);
    expect(result.delta).toBeCloseTo(0);
    expect(
      matchWeek(record, { ...next, historyRows: next.historyRows.filter((x) => x.segment !== scope) }).reason,
    ).toBe("segment");
    expect(result.variants.length).toBe(1);
  }
  expect(compareVariant({ cost: 900, cpa: 300, result: 3 }, { cost: 100, cpa: 50, result: 2 })).toBe("sparse");
});
it("keeps unsupported quantities and restricted offers out of drafted ads", () => {
  expect(titleIdeas("5인치 노트북 가방", "출근용 가방", "15인치 노트북 수납")).toEqual([]);
  expect(titleIdeas("15인치 노트북 가방", "출근용 가방", "15인치 노트북 수납 불가")).toEqual([]);
  expect(copyGap("5인치 가방", "15인치 가방")).toEqual(["5인치"]);
  expect(firstShot("도시락통", "분리 세척 불가", ko)).toBeNull();
  expect(firstShot("도시락통", "한 손 무게", ko).shot).not.toContain("여는");
  expect(firstShot("도시락통", "분리", ko).shot).not.toContain("물로");
});
it.each([ko, en])("uses a fixed example instead of predicting a draft's performance", async (t) => {
  const { practiceWeek } = await import("./messageExamples");
  const { scopedGroup, snapshotWeek, matchWeek, compareVariant } = await import("./weeklyLoop");
  for (const [raw, device, watch, expected] of [
    [googleExample(t), t("휴대전화", "Mobile"), "ctr", "tradeoff"],
    [reelExample(t), "Instagram Reels", "hook", "candidate"],
  ]) {
    const { view, g } = ctx(raw, t);
    const rows = practiceWeek(view.source.google, t);
    const record = snapshotWeek(view, scopedGroup(view, g, device), "", "", "", true, null, null, watch);
    const out = matchWeek(record, {
      source: { ...view.source, start: rows[0].date, end: rows.at(-1).date },
      historyRows: rows,
    });
    expect(out.variants).toHaveLength(1);
    expect(compareVariant(out.after, out.variants[0].summary)).toBe(expected);
  }
});
