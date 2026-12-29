import { expect, it } from "vitest";
import { parseAdTable, googleSource } from "./adTable";
import { inspectMeta } from "./metaReport";
import { firstRead, pendingMeta } from "./metaFirst";
import { nextReviewBase, queryForNote, savedQuery } from "./weeklyDecision";
import { matchWeek, snapshotWeek } from "./weeklyLoop";
import { postClickEvidence, canCheckClicks } from "./postClickReview";

const dates = Array.from({length:14},(_,i)=> "2026-11-"+String(i+1).padStart(2,"0"));
const ad = "Day,Campaign,Ad group,Ad ID,Headline 1,Device,Currency code,Cost,Impr.,Clicks,Conversions";
const query = "Day,Campaign,Ad group,Ad ID,Search term,Device,Currency code,Cost,Impr.,Clicks,Conversions";
const meta = "Reporting starts,Reporting ends,Campaign name,Ad set name,Ad name,Ad ID,Placement,Results,Result indicator,Amount spent (KRW),Impressions,Link clicks,Landing page views";
const rows = dates.map((day,i)=>day+",Bags,Office,870001,Bag,Mobile,KRW,80000,4000,"+(i<7?"160,10":"320,12"));
const terms = [query,...dates.map((day,i)=>day+",Bags,Office,870001,15 inch bag,Mobile,KRW,32000,1800,"+(i<7?"60,6":"120,3"))].join("\n");
const reels = dates.map((day,i)=>[day,day,"Boxes","Workers","Lunch","91101","Instagram Reels",i<7?8:10,
  "actions:offsite_conversion.fb_pixel_purchase",60000,4000,i<7?60:120,i<7?48:60].join(","));
const combined = [meta,...reels].join("\n");

function setup(isGoogle, full = false, includeViews = full) {
  const visible = row => includeViews ? row : row.slice(0,row.lastIndexOf(","));
  const series = isGoogle ? rows : reels.map(visible), title = isGoogle ? ad : visible(meta);
  const read = data => {
    const parsed = parseAdTable([title,...data].join("\n"));
    return firstRead(isGoogle ? googleSource(parsed,{}) : inspectMeta(parsed,pendingMeta(parsed,"")));
  };
  const prior=read(series.slice(0,7)),view=read(full ? series : series.slice(7));
  const g=prior.groups[0];
  const record = snapshotWeek(prior,{...g,b:g.metrics,segment:g.rows[0].segment},"","","",false);
  const result = matchWeek(record,view);
  expect(result.reason).toBeUndefined();
  const check = text => postClickEvidence(record,result,view,text ? parseAdTable(text) : null);
  return {check,record,result,view};
}

it("narrows a Google return to the selected ad and flags group-only evidence", () => {
  const {check}=setup(true);
  const peer = terms.split("\n").slice(1).map(r=>r.replace("870001","870002").replace("15 inch bag","peer"));
  const answer = check([terms,...peer].join("\n"));
  expect(answer).toMatchObject({byAd:true,term:"15 inch bag",count:1,total:1,clicks:[420,840],results:[42,21],fragile:false});
  expect(answer.coverage).toEqual([.45,.45]);
  const group = check(terms.replace(",Ad ID","").replaceAll(",870001",""));
  expect(group).toMatchObject({byAd:false,group:"Office",coverage:[null,.45]});
  const stable=check(terms.replaceAll(",120,3",",60,6"));
  expect(stable).toMatchObject({count:0,total:1});
  expect(stable.term).toBeUndefined();
  expect(check(terms.replaceAll(",60,6",",60,1").replaceAll(",120,3",",120,0")).fragile).toBe(true);
});
it("does not turn one weekday's Google conversions into an edit or a stable rank", () => {
  const {check}=setup(true);
  const series = rank=>[query,...dates.map((day,i)=>day+",Bags,Office,870001,15 inch bag,Mobile,KRW,32000,1800,"+
    (i===2?"60,8":i===9?"120,0":i<7||!rank?"60,6":"120,5.5"))].join("\n");
  const flip=check(series(false));
  expect(flip).toMatchObject({results:[44,36],clicks:[420,480],sensitivity:{
    kind:"direction",dates:["2026-11-03","2026-11-10"],results:[36,36],clicks:[360,360]}});
  const peer=dates.map((day,i)=>day+",Bags,Office,870001,second,Mobile,KRW,8000,500,"+(i<7?"60,2":"80,1"));
  const rank=check([series(true),...peer].join("\n"));
  expect(rank).toMatchObject({results:[44,33],count:2,sensitivity:{kind:"rank",other:"second",otherLoss:6,results:[36,33]}});
  expect(check(terms).sensitivity).toBeUndefined();
  const tied=check([terms.replaceAll(",60,6",",60,4"),...peer].join("\n"));
  expect(tied).toMatchObject({count:2,ties:2});
  // The full week is still displayed. Calendar rows cannot leak into follow-up storage.
  expect(JSON.stringify(flip)).not.toMatch(/2026-11-01|omissions|rows/);
});
it("excludes the same calendar pair for both Meta rates and never invents daily history", () => {
  const swing=combined.split("\n").map((row,i)=> !i?row:row.replace(/,\d+$/,i<=7?",42":i===10?",12":",84")).join("\n");
  const answer=setup(false).check(swing);
  expect(answer).toMatchObject({stage:"both",loads:[294,516],sensitivity:{
    kind:"stage",dates:[dates[2],dates[9]],arrival:[.7,.7],stage:"later"}});
  const regular=setup(false,false,true);
  expect(regular.check()).toMatchObject({stage:"entry",pairing:"weekly"});
  const full=setup(false,true);
  expect(full.check().pairing).toBe("daily");
  expect(full.check().sensitivity).toBeUndefined();
  const changed = {...full.result, before:{...full.result.before,landing:300}};
  expect(postClickEvidence(full.record,changed,full.view,null)).toMatchObject({pairing:"conflict",loads:[300,420]});
  expect(postClickEvidence(full.record,changed,full.view,null).sensitivity).toBeUndefined();
});
it("shows common weekdays as context only and ranks complete weeks separately", () => {
  const {check,record,result}=setup(true);
  const lines=terms.split("\n").slice(1);
  const steady=lines.map(x=>x.replace("15 inch bag","other").replace(",32000,1800,",",8000,400,").replace(/,(60,6|120,3)$/,",20,1"));
  const partial=lines.filter(x=>!/^2026-11-(03|09)/.test(x));
  const proof=check([query,...partial,...steady].join("\n"));
  expect(proof).toMatchObject({matched:1,count:0,incomplete:1,context:{term:"15 inch bag",
    observed:[6,6],missing:["2026-11-03","2026-11-09"],pairs:5,clicks:[300,600],results:[30,15]}});
  expect(proof.term).toBeUndefined();
  expect(nextReviewBase(record,result,null,proof).week.query).toBeUndefined();
  const complete=check([terms,...steady.filter(x=>!/^2026-11-09/.test(x))].join("\n"));
  expect(complete).toMatchObject({term:"15 inch bag",incomplete:1,count:1});
  expect(complete.context).toBeUndefined();
  const few=check(terms.replaceAll(",60,6",",1,1").replaceAll(",120,3",",1,0"));
  expect(few).toMatchObject({matched:0,lowVolume:1,count:0});
});
it("rechecks the saved query on seven new dates, even if total results per click rose", () => {
  const {check,record,result}=setup(true);
  const base = nextReviewBase(record,result,null,check(terms));
  const later = rows.slice(7).map((row,i)=>row.replace(dates[i+7],"2026-11-"+(15+i)).replace("320,12","320,14"));
  const current = [query,...later.map(row=>row.replace("Bag,Mobile","15 inch bag,Mobile").replace("80000,4000,320,14","32000,1800,120,6"))].join("\n");
  const view = firstRead(googleSource(parseAdTable([ad,...later].join("\n")),{}));
  const again = (input,plan=base)=>postClickEvidence(plan,matchWeek(plan,view),view,parseAdTable(input));
  expect(base.week).toMatchObject({query:"15 inch bag",queryByAd:true,queryClicks:840,queryResults:21});
  expect(queryForNote(base.week,"check 15 inch bag")).toEqual(base.week);
  expect(queryForNote(base.week,"other")).not.toHaveProperty("queryClicks");
  expect(savedQuery({...base.week,queryClicks:-1})).toBe("");
  expect(savedQuery({...base.week,queryByAd:"false"})).toBe("");
  const nonSearch = {...view,historyRows:view.historyRows.map(x=>({...x,campaignType:"Display"}))};
  expect(canCheckClicks(base,matchWeek(base,view),null,nonSearch)).toBe(false);
  expect(again(current)).toMatchObject({revisit:true,term:"15 inch bag",rates:[.025,.05],results:[21,42]});
  expect(again(current.replaceAll("120,6","120,0"))).toMatchObject({fragile:true,rates:[.025,0]});
  for(const invalid of [current.replaceAll("15 inch bag","new"),current.replace("2026-11-15","2026-11-14"),
    current.replace("Ad ID,","").replaceAll("870001,",""),current.replaceAll("120,6","400,6"),
    current.replaceAll("870001","870002"),current.replace("15 inch bag","missing")])
    expect(again(invalid).error).toBeTruthy();
  expect(again(current.replace("15 inch bag","missing")).error).toContain("11/15");
  expect(again(current.replaceAll("15 inch bag","missing")).error).toContain("찾지 못");
  const groupOnly=s=>s.replace("Ad ID,","").replaceAll("870001,","");
  const group=nextReviewBase(record,result,null,check(groupOnly(terms)));
  expect(again(groupOnly(current),group)).toMatchObject({byAd:false,term:"15 inch bag",rates:[.025,.05]});
  expect(again(current,group).error).toBeTruthy();
  expect(nextReviewBase(base,matchWeek(base,view),null).week.query).toBeUndefined();
  expect(nextReviewBase(base,matchWeek(base,view),{adId:"870002",summary:result.after},again(current)).week.query).toBeUndefined();
});
it("blocks missing dates, devices, wrong IDs and impossible parent totals across both weeks", () => {
  const {check}=setup(true);
  for(const data of [terms.replace("2026-11-01","2026-10-31"),terms.replaceAll("Mobile","Desktop"),
    terms.replaceAll("870001","900000"),terms.replaceAll("KRW","USD"),terms.replaceAll(",60,6",",60,15"),
    terms.replaceAll(",120,3",",500,3"),terms.replaceAll("Conversions","Value"),combined,
    terms.split("\n").filter(x=>!x.startsWith("2026-11-05")).join("\n")])
    expect(check(data).error).toBeTruthy();
});
it("reconciles both Meta windows, derives stages from sums and supports the primary export", () => {
  const {check}=setup(false);
  const entry=check(combined);
  expect(entry).toMatchObject({stage:"entry",loads:[336,420],arrival:[.8,.5],outcomes:[8/48,10/60]});
  expect(setup(false,true).check()).toEqual(entry);
  expect(check(combined.replaceAll(",120,60",",120,96")).stage).toBe("later");
  expect(check(combined.replaceAll(",120,60",",120,80")).stage).toBe("both");
  expect(check(combined.replaceAll(",120,60",",120,0"))).toMatchObject({stage:"unknown",outcomes:[8/48,null]});
  expect(check(combined.replaceAll(",120,60",",120,121")).stage).toBe("unknown");
});
it("keeps one verified total across separate 7-day files, never carrying last week into a missing week", () => {
  const {check,record,result}=setup(false,false,true);
  expect(record.week.landing).toBe(336);
  expect(check()).toMatchObject({stage:"entry",loads:[336,420],arrival:[.8,.5]});
  expect(check(combined.replaceAll(",120,60",",120,80")).error).toBeTruthy();
  expect(nextReviewBase(record,result,null).week.landing).toBe(420);
  const plain=setup(false);
  expect(plain.check().error).toBeTruthy();
  expect(nextReviewBase(record,plain.result,null).week.landing).toBeUndefined();
  const next = nextReviewBase(plain.record,plain.result,null,plain.check(combined));
  expect(next.week.landing).toBe(420);
  const later = reels.slice(7).map((row,i)=>row.replaceAll(dates[i+7],"2026-11-"+(15+i)).replace(",10,actions:",",12,actions:").replace("120,60","120,72"));
  const parsed = parseAdTable([meta,...later].join("\n"));
  const view = firstRead(inspectMeta(parsed,pendingMeta(parsed,"")));
  expect(postClickEvidence(next,matchWeek(next,view),view,null)).toMatchObject({stage:"up",arrival:[.5,.6]});
  const missing=parseAdTable([meta,...later].map(row=>row.slice(0,row.lastIndexOf(","))).join("\n"));
  const partial=firstRead(inspectMeta(missing,pendingMeta(missing,"")));
  const fresh=matchWeek(next,partial);
  expect(canCheckClicks(next,fresh,null,partial)).toBe(true);
  expect(postClickEvidence(next,fresh,partial,parsed)).toMatchObject({stage:"up",loads:[420,504]});
  const mismatch=parseAdTable([meta,...later].join("\n").replace("60000","55000"));
  expect(postClickEvidence(next,fresh,partial,mismatch).error).toBeTruthy();
  expect(postClickEvidence(next,fresh,partial,parseAdTable(combined)).error).toBeTruthy();
  const peer={adId:"91102",summary:{...result.after,landing:123}};
  expect(nextReviewBase(record,result,peer,check()).week.landing).toBe(123);
});
it("does not propose a website funnel for on-platform or landing view goals", () => {
  const {record,result,view}=setup(false);
  for(const key of ["actions:post_engagement","actions:video_view","actions:landing_page_view",
    "actions:mobile_app_install","actions:onsite_conversion.lead_grouped","actions:leadgen.other"])
    expect(canCheckClicks({...record,week:{...record.week,key}},result,null,view)).toBe(false);
});
it("rejects unrelated Meta data and blanks, never offers the drill for a peer or a small sample", () => {
  const {check,record,result,view}=setup(false);
  for(const data of [terms,combined.replaceAll("Reels","Feed"),combined.replaceAll("91101","91103"),
    combined.replaceAll("60000","60600"),combined.replaceAll(",60,48",",65,48"),
    combined.replaceAll(",120,60",",120,"),combined.replaceAll("purchase","lead"),
    combined.replaceAll("KRW","USD"),combined.replaceAll("Landing page views","Views")])
    expect(check(data).error).toBeTruthy();
  expect(canCheckClicks(record,result,{adId:"91103"},view)).toBe(false);
  expect(canCheckClicks(record,{...result,after:{...result.after,result:4}},null,view)).toBe(false);
  expect(canCheckClicks(record,{...result,equalLength:false},null,view)).toBe(false);
  expect(canCheckClicks(record,{...result,after:{...result.after,perClick:1}},null,view)).toBe(false);
});
