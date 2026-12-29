import guides from "@/lib/blogExamples/data.json";
import {idToSlug} from "@/lib/routeMap";

export const topicTools={
 budget:guides["budget-allocation-tool-guide"].toolId,
 funnel:"5-33",
 experiment:guides["ab-testing"].toolId
};
export const topicOf=id=>Object.keys(topicTools).find(key=>topicTools[key]===id);
export const topicPath=(id,example=false)=>idToSlug[id]+(example?"?example=1":id===topicTools.experiment?"?intent=readout":"");

// Never put the open data, the user's inputs or a file name into navigation state.
const positions=new Map();
export function rememberTopic(mode,example){
 const point=document.querySelector('.dcStage [data-point][aria-pressed="true"]')?.dataset.point;
 const token=Date.now().toString(36)+Math.random().toString(36).slice(2);
 const goal=document.querySelector('.dcGoal input')?.valueAsNumber;
 if(mode==="budget"&&Number.isFinite(goal))sampleGoal=goal;
 positions.set(token,{mode,example,point:point==null?undefined:Number(point),goal});
 if(positions.size>25)positions.delete(positions.keys().next().value);
 history.replaceState({...history.state,atlasTopic:token},"");
}
export function previousTopic(){
 return positions.get(history.state?.atlasTopic);
}

// Only a simulated slider value can cross into the budget example. Real targets
// belong to the current file and are discarded by the chart when it changes.
export const defaultExampleGoal=26300;
let sampleGoal=defaultExampleGoal;
export const exampleGoal=()=>sampleGoal;
