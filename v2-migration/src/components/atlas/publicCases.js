import {parseAdTable} from "@/lib/adTable";
import {exportSnapshot} from "./exportModel";

// Only anonymous numeric summaries. Public samples, not verified account
// performance. Do not keep campaign identifiers or user uploads in this module.
// wickedaf/meta-ad-report @ 50c17d447386878ca00a3a5cbc53fbe44a48d127
// public/sample-report.csv · Website purchases, 35 ads -> 9 campaign totals.
// USD spend, impressions, link clicks, purchases. Sorted by spend.
const totals=[
 [740.69,1251770,17457,140],[603.04,1144087,19583,248],[539.01,748317,13981,88],
 [343.65,799884,17393,105],[342.95,504183,16295,107],[276.28,468179,10342,39],
 [197.69,487859,7304,36],[159.07,323321,6107,41],[156.77,289049,22101,64]
];
// VishalMotling/campaign-performance-analyzer @ c599055a548da46ea1cc9890610296ab832eb1f4
// Campaign report.csv · two campaign types. No clicks column.
const google=[
 "Campaign report","2025-07-08 - 2025-07-31",
 "Campaign status,Campaign,Campaign type,Currency code,Impr.,Cost,Conversions",
 "Enabled,Video,Video,INR,25881,1661.67,0",
 "Enabled,Demand Gen,Demand Gen,INR,20287,904.26,15"
];
export function publicCase(network,t){
 // Same campaigns also have spend with no result type. Keep it outside
 // the purchase-only cohort so its exclusion can be shown on the chart.
 const extra=[[7,14.09,28395,761],[2,10.13,16913,283],[1,1.8,2525,55],[7,1.32,2599,77],[4,1.31,1689,76]];
 const name=i=>i===0?t("노트북","Laptop"):i===1?"TV":t("캠페인 ","Campaign ")+(i+1);
 const meta=["Reporting starts,Reporting ends,Campaign name,Ad name,Result type,Amount spent (USD),Impressions,Link clicks,Results",
 ...totals.map((values,i)=>["2026-05-01","2026-07-17",
  name(i),"Subtotal","Website purchases",...values].join(",")),
 ...extra.map(([i,...v],n)=>["2026-05-01","2026-07-17",name(i),"Unspecified "+n,"",...v,""].join(","))];
 const parsed=parseAdTable((network==="google"?google:meta).join("\n"),t("ko","en"));
 // This snapshot never enters pending, file storage, analytics or weekly matching.
 return exportSnapshot({parsed},t);
}
