import { createRuleTask,solveRuleTask,RULE_FAMILIES } from "../src/relational-rule-tasks.mjs";
const families=Object.keys(RULE_FAMILIES);
const manifests={train:[],validation:[],test:[]};
for(const family of families)for(let i=0;i<90;i++){
 const task=createRuleTask(family,i);
 const split=i<50?"train":i<70?"validation":"test";
 manifests[split].push({family,layoutId:i,taskSignature:task.taskSignature});
}
const sets=Object.fromEntries(Object.entries(manifests).map(([k,v])=>[k,new Set(v.map(x=>x.taskSignature))]));
const overlap=(a,b)=>[...sets[a]].filter(x=>sets[b].has(x)).length;
const familyCoverage=Object.fromEntries(families.map(f=>[f,Object.fromEntries(Object.entries(manifests).map(([s,rows])=>[s,rows.filter(x=>x.family===f).length]))]));
const results=manifests.test.map(row=>{const task=createRuleTask(row.family,row.layoutId),solved=solveRuleTask(task);return {family:row.family,layoutId:row.layoutId,success:solved.success,actions:solved.actions.length};});
const summary=Object.fromEntries(families.map(f=>{const rows=results.filter(x=>x.family===f);return [f,{tasks:rows.length,successes:rows.filter(x=>x.success).length,successRate:rows.filter(x=>x.success).length/rows.length,meanActions:rows.reduce((s,x)=>s+x.actions,0)/rows.length}]}));
const report={schemaVersion:1,experiment:"sprint-1.1.7-phase-c-task-rule-contract",sourceCommit:process.env.BRAIN_OS_SOURCE_COMMIT??"local",protocol:{taskSignaturesInclude:["rule family","layout id","geometry","rule identifier"],splitByLayoutId:{train:"0-49",validation:"50-69",test:"70-89"},testUntouched:true,warning:"This initial report validates task generation and rule semantics only. It is not a learned transfer comparison."},partitionCounts:Object.fromEntries(Object.entries(manifests).map(([k,v])=>[k,v.length])),pairwiseSignatureOverlap:{trainValidation:overlap("train","validation"),trainTest:overlap("train","test"),validationTest:overlap("validation","test")},familyCoverage,baselineRuleEngine:summary,perTaskResults:results};
console.log(JSON.stringify(report,null,2));
