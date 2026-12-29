import { it, expect } from "vitest";
import { parseAdTable, googleSource, readAdFile } from "./adTable";
import { googleExample } from "./googleExample";
import { firstRead, pendingMeta } from "./metaFirst";
import { inspectMeta } from "./metaReport";
import { prioritize, matchWeek, snapshotWeek, compareVariant } from "./weeklyLoop";
import { investigateAd } from "./adAction";
import { evidence } from "./weeklyReviewPlus";
import { candidates, factorsFor, mainFactor, spendMix } from "./discovery";
const read = (text) => {
  const p = parseAdTable(text),
    options = pendingMeta(p, "x.csv");
  return p.google ? googleSource(p, options) : inspectMeta(p, options);
};
function run(text) {
  const source = read(text);
  expect(source.readRows, source.reason).toBeTruthy();
  const view = firstRead(source),
    groups = candidates(view),
    g = prioritize(view, groups).focus;
  const factors = factorsFor(g, view.source.isLink),
    proof = evidence(view, g);
  const plan = investigateAd({ view, g, lead: mainFactor(factors), factors, proof, mix: spendMix(view, g) });
  return { view, g, plan, source };
}
const en = googleExample((k, e) => e);
it.each([en, googleExample()])("preserves ad identity, fractional attribution and within-device changes", (text) => {
  const { view, g, source, plan } = run(text);
  expect(source.excluded).toBe(1);
  expect(source.ready).toBe(true);
  expect(view.total.cost).toBe(2800000);
  expect(view.total.result).toBe(280);
  expect(g.code).toBe("870001");
  expect(g.b.result).toBe(52.5);
  expect(plan.kind).toBe("creative");
  expect(plan.split.within).toBeCloseTo(-0.02);
  expect(plan.split.mix).toBeCloseTo(0);
  expect(plan.split.items[0].within).toBeCloseTo(-0.02);
  const baseline = snapshotWeek(view, g, "Verify", "Note", "Group");
  expect(baseline).not.toBeNull();
  expect(matchWeek(baseline, view).reason).toBe("early");
});
it("separates a pure placement shift from creative fatigue in a Meta export", () => {
  const data = [
    "Reporting starts,Reporting ends,Ad name,Ad ID,Placement,Amount spent (USD),Results,Result indicator,Impressions,Link clicks",
  ];
  for (let i = 1; i <= 14; i++) {
    const d = "2026-07-" + String(i).padStart(2, "0");
    for (const slot of ["Feed", "Stories"]) {
      const impressions = i > 7 === (slot === "Feed") ? 1000 : 4000;
      const clicks = impressions * (slot === "Feed" ? 0.05 : 0.01);
      data.push(
        [d, d, "Main", "33", slot, impressions / 100, clicks, "actions:link_click", impressions, clicks].join(","),
      );
    }
  }
  const { plan } = run(data.join("\n"));
  expect(plan.kind).toBe("mix");
  expect(plan.split.mix).toBeCloseTo(-0.024);
  expect(plan.split.within).toBeCloseTo(0);
  expect(plan.split.delta).toBeCloseTo(plan.split.mix + plan.split.within);
});
const header = "Search term,Ad group,Campaign,Cost,Currency code,Impr.,Clicks,Conversions,All conv.";
const row = "used,backpack,sale,300,USD,1000,15,0,9";
const search =
  "Search terms report\nMay 1, 2026 - May 7, 2026\n" +
  header +
  "\n" +
  row +
  "\nnew,backpack,sale,700,USD,2000,80,6.25,10";
it("sees a zero conversion query, original date range, and no cross-platform comparison", () => {
  const { source, view, g, plan } = run(search);
  expect(source.start).toBe("2026-05-01");
  expect(source.end).toBe("2026-05-07");
  expect(view.total.result).toBe(6.25);
  expect(g.name).toBe("used");
  expect(plan.kind).toBe("query");
  const baseline = snapshotWeek(view, g, "Verify", "", "Term");
  expect(matchWeek(baseline, { ...view, source: { ...source, google: false } }).reason).toBe("network");
});
it("handles a tab-separated Google Ads report with UTF16 BOM", async () => {
  const text = header.replaceAll(",", "\t") + "\r\n" + row.replaceAll(",", "\t");
  const bytes = new Uint16Array([0xfeff, ...Array.from(text, (c) => c.charCodeAt(0))]);
  const p = await readAdFile(new File([bytes], "google.csv"), "en");
  expect(p.google.fields.term).toBe("Search term");
});
it("rejects ambiguous duplicates, mixed currencies, missing totals and ambiguous dates", () => {
  expect(read(search + "\n" + row).reason).toMatch(/여러 번/);
  expect(read(search.replace("USD", "KRW")).reason).toMatch(/통화/);
  expect(read(search.replace(",0,9", ",--,9")).reason).toMatch(/빈 값/);
  expect(read(en.replace("2026-11-02,Bag", "04/03/2026,Bag")).reason).toMatch(/날짜/);
});
it("ignores names in other ad groups, counts visible rows only and never infers sales from clicks", () => {
  const text =
    "Campaign,Ad group,Search term,Impr.,Clicks,Cost\nShoes,Blue,abc,40,10,100\nShoes,Red,abc,50,20,200\nTotal: Account,,,1000,900,10000";
  const { source, view } = run(text);
  expect(source.isLink).toBe(true);
  expect(view.groups.length).toBe(2);
  expect(view.total.result).toBe(30);
  expect(view.total.cost).toBe(300);
  expect(source.end).toBe("");
});

it("compares other complete ads in the same group and device, then changes the advice for a shared decline", () => {
  const { plan } = run(en);
  expect(plan.siblings.name).toBe("Free delivery");
  expect(plan.siblings.current.change).toBeCloseTo(-0.025);
  expect(plan.siblings.peers.change).toBe(0);
  const shared = en
    .split("\r\n")
    .map((line) => {
      if (!/^2026-11-(09|1[0-5]),/.test(line) || !line.includes("Free delivery,Enabled,Search,Mobile")) return line;
      return line.replace("2000,100,5.00", "2000,50,2.50");
    })
    .join("\r\n");
  expect(run(shared).plan.kind).toBe("shared");
  expect(run(en.replaceAll("Laptop bags,870002", "Leather,870002")).plan.siblings).toBeNull();
});
it("supports the same segmented Google ad on a new week and saves only the comparison signal", () => {
  const { view, g, plan } = run(en);
  const base = snapshotWeek(view, g, "Question", "Note", "Scope", false, null, null, plan.watch);
  const rows = en.split("\r\n");
  const header = rows[2];
  const next = rows
    .slice(3)
    .filter((x) => /^2026-11-0[2-8],/.test(x))
    .map((line) => line.replace(/^2026-11-0(\d)/, (_, d) => "2026-11-" + (14 + Number(d))));
  const result = matchWeek(base, run([header, ...next].join("\n")).view);
  expect(result.needsConfirmation).toBe(true);
  expect(result.signal).toMatchObject({ key: "ctr", before: 0.03, after: 0.05 });
  expect(result.delta).toBeCloseTo(-40);
  expect(base.week).not.toHaveProperty("rows");
  const variant = next
    .filter((x) => x.includes("870001"))
    .map((x) =>
      x
        .replace("870001", "870003")
        .replace("Work bags", "Variant")
        .replace("4000,200,10.00", "4000,240,6.00")
        .replace("1000,50,2.50", "1000,50,1.50"),
    );
  const foreign = variant.map((x) => x.replace("870003", "870004").replace("Laptop bags", "Other group"));
  const tested = matchWeek(base, run([header, ...next, ...variant, ...foreign].join("\n")).view);
  expect(tested.variants.map((v) => v.adId)).toEqual(["870002", "870003"]);
  const challenger = tested.variants[1].summary;
  expect(challenger.ctr).toBeCloseTo(0.058);
  expect(compareVariant(tested.after, challenger)).toBe("tradeoff");
});
