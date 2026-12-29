import {describe,it,expect} from "vitest";
import {monitorCase} from "./monitorCase";
import {inspectMeta,metaAccountIdentity,metaHeaders} from "./metaReport";
import {firstRead,pendingMeta} from "./metaFirst";
import {defaults,scan} from "./spendMonitor";
import {canResumeMonitorWeek,drillWindow,monitorVisit,prepareMonitorDrill,monitorAmount,monitorGoogleOrigin,rememberMonitorOrigin,isGoogleReport,monitorSource} from "./monitorExploration";

describe("spend check to two-week analysis",()=>{
  it.each(["광고 계정 ID","계정_ID","account ID","Ad account-ID"])("uses the mapped %s field only",header=>{
    const {parsed}=monitorCase(false);
    const reorder=row=>[row[2],row[0],row[3],row[1],...row.slice(4)];
    const headers=reorder(parsed.headers);
    headers[0]=header;
    expect(metaHeaders(headers).accountId).toBe(header);
    for(const kind of ["upload","demo"]){
      const records=parsed.records.map(row=>{
        const cells=reorder(row);
        if(kind==="upload"){cells[0]="880052";cells[2]="DEMO-6723";}
        else cells[0]=" DEMO-6723 ";
        return cells;
      });
      const data={...parsed,headers,records};
      const p=pendingMeta(data,"DEMO-6723.csv");
      const source=inspectMeta(data,p);
      expect(p.sampleUpload).toBe(kind==="demo");
      expect(monitorSource(p,source)).toBe(kind);
      expect(source.account).toBe(kind==="demo"?"DEMO-6723":"880052");
      expect(source.ready).toBe(true);
    }
  });
  it.each([
    [["Campaign name"],[["DEMO-6723"]],"missing"],
    [["Account ID","광고 계정 ID"],[["810","DEMO-6723"]],"duplicate"],
    [["Account ID"],[["DEMO-6723"],[""]],"incomplete"],
    [["계정 ID"],[["DEMO-6723"],["810"]],"mixed"],
  ])("does not classify an ambiguous account as a user upload (%j)",(headers,records,kind)=>{
    const account=metaAccountIdentity({headers,records});
    expect(account).toEqual({kind});
    expect(monitorSource({}, {accountKind:account.kind})).toBe("unverified");
  });
  it("resumes a follow-up only from the same article practice, never over an unrelated report",()=>{
    const articleOrigin={slug:"ad-performance-diagnosis",locale:"ko",practicePosition:{placement:"guided-spend"}};
    const path="/blog/"+articleOrigin.slug;
    const state={screen:"monitor",watchDemo:"later",watchBase:{date:"2026-11-01"},origin:path,articleOrigin};
    const resumes=changes=>canResumeMonitorWeek({...state,...changes},path,"ko");
    expect(resumes({})).toBe(true);
    expect(resumes({pending:monitorCase(false)})).toBe(true);
    expect(resumes({pending:monitorCase(true)})).toBe(true);
    for (const changes of [
      {watchDemo:"first"}, {watchBase:null}, {screen:"input"}, {articleOrigin:null},
      {articleOrigin:{...articleOrigin,practicePosition:{placement:"guided-google"}}},
      {pending:{sampleUpload:false,parsed:{}}}, {pending:{sampleUpload:true,parsed:{}}},
      {pending:{...monitorCase(false),parsed:{google:{}}}},
    ]) expect(resumes(changes)).toBe(false);
    expect(canResumeMonitorWeek(state,path,"en")).toBe(false);
    expect(canResumeMonitorWeek(state,"/start","ko")).toBe(false);
  });
  it("keeps a Google return point only for a specific Meta input, outside serializable data",()=>{
    const google={parsed:{google:{fields:{}},records:[["private-106"]]},sampleUpload:false};
    const meta=monitorCase(false);
    expect(isGoogleReport(google)).toBe(true);
    expect(isGoogleReport(meta)).toBe(false);
    expect(monitorGoogleOrigin(null)).toBeUndefined();
    rememberMonitorOrigin(meta,google);
    expect(monitorGoogleOrigin(meta)).toBe(google);
    expect(monitorGoogleOrigin({...meta,parsed:{...meta.parsed}})).toBeUndefined();
    expect(JSON.stringify(meta)).not.toContain("private-106");
    const replacement=monitorCase(false);
    rememberMonitorOrigin(replacement,meta);
    expect(monitorGoogleOrigin(replacement)).toBeUndefined();
  });
  it("carries meeting notes only across visits to the same input and effective period",()=>{
    const p=monitorCase(true), source=inspectMeta(p.parsed,p), view=firstRead(source);
    const report=scan(view), id=report.groups[0].id;
    const first=prepareMonitorDrill(p,source,report,id,{});
    first.meetingNotes=new Map([[id,""]]);
    const next=prepareMonitorDrill(p,source,report,id,{},first);
    expect(next.meetingNotes.get(id)).toBe("");
    expect(prepareMonitorDrill(p,source,scan(view,{...defaults,lag:1}),id,{},next).meetingNotes).toBeUndefined();
    expect(prepareMonitorDrill(monitorCase(true),source,report,id,{},next).meetingNotes).toBeUndefined();
  });
  it.each([0,1,2,3])("uses the effective date without changing the original file, lag %i",lag=>{
    const p=monitorCase(true),copy=JSON.stringify(p);
    const source=inspectMeta(p.parsed,p);
    const report=scan(firstRead(source),{...defaults,threshold:50,lag,target:"3000"});
    const item=report.groups.find(g=>!drillWindow(report,g.id).missing.length);
    const actions={[item.id]:"creative"};
    const drill=prepareMonitorDrill(p,source,report,item.id,actions);
    const view=firstRead(inspectMeta(drill.parsed,drill));
    expect(view.groups.some(group=>group.id===item.id&&!group.partial)).toBe(true);
    expect(view.periods.current.end).toBe(report.date);
    expect(view.historyRows.every(row=>row.date<=report.date)).toBe(true);
    expect(monitorVisit({...drill,exploration:{page:"find"}})).toMatchObject({rules:report.rules,chosen:item.id,actions});
    expect(monitorVisit({...drill,parsed:{...drill.parsed}})).toBeNull();
    expect(monitorVisit({...drill,currency:"USD"})).toBeNull();
    expect(JSON.stringify(p)).toBe(copy);
    item.series.delete(item.latest-11);
    expect(drillWindow(report,item.id).missing.length).toBeGreaterThan(0);
    expect(prepareMonitorDrill(p,source,report,item.id,actions)).toBeNull();
  });
  it.each([["KRW",null,false],["USD",null,false],["KRW","9e3",true],["USD","8e5",true],
    ["KRW","",true],["KRW","0",false],["KRW","3000",true],["KRW","3000.25",false],
    ["USD","3000.25",true],["USD","0.001",false],["USD","0.01",true],["USD","3000.251",false],
    ["KRW","1e15",true],["KRW","1e16",false],["USD","-1",false]])("validates %s %s", (currency,value,valid)=>{
    const result=monitorAmount(currency,value,k=>k);
    expect(result.valid).toBe(valid);
    expect(result.step).toBe(currency==="KRW"?1:0.01);
  });
});
