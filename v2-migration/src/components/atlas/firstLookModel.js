import {collect} from "./model";
import {caseSelection,exampleStory} from "./scoutModel";
import {termPriority} from "./nextLook";

// The entry graphic and the drill-down share both the parsed input and
// the actual placement / query references. Never attach examples to a file.
export function firstLook(network,t){
 const story=exampleStory(network,t);
 if(!story?.p.sampleUpload||!story.view.periods)return null;
 const {p,view,top}=story;
 if(network==="google"){
  const stage=caseSelection(p,top,t);
  const report=stage.terms;
  if(!report?.terms?.length)return null;
  const {rows,top:loss}=termPriority(report,"result");
  const zero=rows.find(({term})=>term.a?.result===0&&term.b.result===0&&term.b.cost>0&&term.b.clicks>0);
  if(!zero||!loss||rows.some(({term})=>term.gap||!Number.isFinite(term.a?.result)||!Number.isFinite(term.b?.result)||!Number.isFinite(term.b.cost)))return null;
  const groupNames=new Set(top.group.rows.map(x=>x.group));
  if(groupNames.size!==1||rows.some(x=>x!==loss&&x.score!==0))return null;
  return {...story,stage,zero,loss,groupName:[...groupNames][0],queries:rows.sort((a,b)=>b.term.b.cost-a.term.b.cost)};
 }
 const {groups,rows}=collect(view);
 if(groups.length!==2||groups.some(g=>g.partial||!g.a))return null;
 const ads=groups.map(g=>({g,parts:rows.filter(r=>r.group.id===g.id)}))
  .sort((x,y)=>(y.g.a.result-y.g.b.result)-(x.g.a.result-x.g.b.result));
 if(ads.some(({parts})=>parts.length!==2||parts.some(x=>x.partial||!x.a)))return null;
 const [main,other]=ads;
 const feed=main.parts.find(x=>x.segment!==top.segment);
 if(!feed||main.g.id!==top.group.id||feed.a.result!==feed.b.result||other.g.a.result!==other.g.b.result||
    ads.some(({g})=>g.a.cost!==main.g.b.cost||g.b.cost!==main.g.b.cost)||
    top.a.result!==2*top.b.result||other.parts.some(x=>x.a.result!==x.b.result)||top.a.perClick!==top.b.perClick||story.ctx.film?.kind!=="hook")return null;
 return {...story,ads,feed,lost:main.g.a.result-main.g.b.result};
}
