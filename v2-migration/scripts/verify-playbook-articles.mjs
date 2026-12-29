// Run after a local build. Compare the markers to the Markdown, including checked items.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'parse5';

const folder='.next/server/app';
const results=[];
const text = node => node.nodeName==='#text' ? node.value : (node.childNodes||[]).map(text).join('');
for(const path of readdirSync(folder,{recursive:true}).filter(x=>x.endsWith('.html'))){
  const doc=parse(readFileSync(join(folder,path),'utf8'));
  const row={path,unnamed:0,states:[],errors:[]};
  function inspect(node){
    const attr=Object.fromEntries((node.attrs||[]).map(a=>[a.name,a.value]));
    if(node.tagName==='input' && attr.type==='checkbox' && attr.disabled!=null && !attr['aria-label'] && !attr['aria-labelledby']){
      let parent=node.parentNode;
      while(parent&&parent.tagName!=='label')parent=parent.parentNode;
      if(!parent)row.unnamed++;
    }
    if(attr['data-task-status']){
      const checked=attr['data-task-status']==='checked';
      row.states.push(checked);
      let parent=node.parentNode;
      while(parent&&parent.tagName!=='li')parent=parent.parentNode;
      const label=path.startsWith('en/')?(checked?'Checked':'Unchecked'):(checked?'완료':'미완료');
      if(attr.role!=='img'||attr['aria-label']!==label||!parent||!text(parent).trim())row.errors.push('marker or list item');
    }
    node.childNodes?.forEach(inspect);
  }
  inspect(doc);
  const match=path.match(/^(en\/)?(blog|glossary)\/([^/]+)\.html$/);
  if(match){
    const dir='content/'+match[2]+(match[1]?'-en':'');
    const md=readdirSync(dir).find(f=>f===match[3]+'.md');
    if(md){
      const source=readFileSync(join(dir,md),'utf8');
      const states=[...source.matchAll(/^\s*[-*+] \[([ xX])\]\s+/gm)].map(m=>m[1]!==' ');
      if(JSON.stringify(states)!==JSON.stringify(row.states))row.errors.push('Markdown checklist mismatch');
    }
  }
  results.push(row);
}
const bad=results.filter(r=>r.unnamed||r.errors.length);
const report={build:readFileSync('.next/BUILD_ID','utf8'),pages:results.length,
  markers:results.reduce((v,x)=>v+x.states.length,0), unnamed:results.reduce((v,x)=>v+x.unnamed,0),
  failures:bad.length,details:results.filter(x=>x.states.length||bad.includes(x))};
console.log({...report,details:undefined});
mkdirSync('build/v2-qa',{recursive:true});
writeFileSync('build/v2-qa/articles-'+report.build+'.json',JSON.stringify(report,null,2));
if(!results.length||bad.length||!report.markers)process.exitCode=1;
