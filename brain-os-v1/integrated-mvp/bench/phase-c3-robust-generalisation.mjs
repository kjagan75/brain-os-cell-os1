import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRobustTask, RobustRuleModel, TASK_FAMILIES, pairedBootstrap, modelHash } from '../src/robust-generalisation.mjs';
const script=fileURLToPath(import.meta.url);
if(process.argv[2]==='--evaluate'){
  const snapshot=JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
  const frozen=RobustRuleModel.restore(snapshot),mutable=RobustRuleModel.restore({...snapshot,frozen:false}),rows=[];
  for(let f=0;f<TASK_FAMILIES.length;f++){const family=TASK_FAMILIES[f];for(let layout=0;layout<75;layout++){
    const seed=900000+f*100000+layout;
    const frozenResult=frozen.solveFrozen(createRobustTask(family,seed),{maxActions:6});
    const adaptiveResult=mutable.solveAdaptive(createRobustTask(family,seed),{seed:seed+17,maxActions:6});
    const coldResult=frozen.solveColdStart(createRobustTask(family,seed),{seed:seed+31,maxActions:6});
    rows.push({family,seed,topology:createRobustTask(family,seed).metadata().topologyKind,frozen:frozenResult,adaptive:adaptiveResult,coldStart:coldResult});
  }}
  const summary={};for(const policy of ['frozen','adaptive','coldStart']){const results=rows.map(row=>row[policy]);
    summary[policy]={successes:results.filter(r=>r.success).length,tasks:results.length,successRate:results.filter(r=>r.success).length/results.length,
      meanActions:results.reduce((sum,r)=>sum+r.actionsUsed,0)/results.length};}
  const comparisons={};for(const [left,right] of [['frozen','adaptive'],['frozen','coldStart'],['adaptive','coldStart']])
    comparisons[left+'_minus_'+right]={successRate:pairedBootstrap(rows,left,right,r=>Number(r.success),{seed:101}),
      actions:pairedBootstrap(rows,left,right,r=>r.actionsUsed,{seed:202})};
  const groupedSummary=key=>Object.fromEntries([...new Set(rows.map(row=>row[key]))].sort().map(group=>{
    const subset=rows.filter(row=>row[key]===group),policies={};
    for(const policy of ['frozen','adaptive','coldStart']){const results=subset.map(row=>row[policy]),failures={};
      for(const result of results.filter(item=>!item.success))failures[result.reason]=(failures[result.reason]??0)+1;
      policies[policy]={successes:results.filter(item=>item.success).length,tasks:results.length,
        successRate:results.filter(item=>item.success).length/results.length,meanActions:results.reduce((sum,item)=>sum+item.actionsUsed,0)/results.length,failureReasons:failures};}
    return [group,policies];}));
  console.log(JSON.stringify({schemaVersion:1,experiment:'sprint-1.1.7-phase-c3-robust-generalisation',
    sourceCommit:process.env.BRAIN_OS_SOURCE_COMMIT??null,evaluationProcessId:process.pid,modelHash:modelHash(snapshot),modelFrozen:frozen.snapshot().frozen,
    tasks:rows.length,topologyFamilies:[...new Set(rows.map(r=>r.topology))],policyBudget:{maxActionsPerTask:6,pairedTaskSeeds:true},
    summary,byFamily:groupedSummary('family'),byTopology:groupedSummary('topology'),comparisons,rows,
    frozenModelUnchanged:modelHash(frozen.snapshot())===modelHash(snapshot),adaptiveEvidenceAfterEvaluation:mutable.snapshot().evidence},null,2));
  await new Promise(resolve=>process.stdout.write('',resolve));
  process.exit(0);
}
const model=new RobustRuleModel(),training=[];
for(let i=0;i<TASK_FAMILIES.length;i++){const family=TASK_FAMILIES[i],result=model.discover(createRobustTask(family,3000+i*101),{seed:8100+i,maxActions:64});
  training.push({family,...result});if(!result.discovered)throw new Error('Failed to discover '+family+' schema');}
const snapshot=model.freeze(),directory=fs.mkdtempSync(path.join(os.tmpdir(),'brain-os-phase-c3-')),modelPath=path.join(directory,'frozen-model.json');
fs.writeFileSync(modelPath,JSON.stringify(snapshot));
const child=spawnSync(process.execPath,[script,'--evaluate',modelPath],{encoding:'utf8',maxBuffer:32*1024*1024});
if(child.status!==0)throw new Error('Restarted evaluator failed: '+(child.stderr||child.error));
const evaluation=JSON.parse(child.stdout),hash=modelHash(snapshot);
const report={schemaVersion:1,experiment:'sprint-1.1.7-phase-c3-robust-generalisation',trainingProcessId:process.pid,training,
  persistedModelPath:'temporary JSON snapshot',persistedModelHash:hash,restartedProcessEvaluation:evaluation,
  restartVerified:evaluation.evaluationProcessId!==process.pid&&evaluation.modelHash===hash,
  protocol:{trainingEpisodes:4,heldOutTasks:300,topologies:['chain-with-branches','branched-tree','two-chamber-bridge'],distractorsPerTask:4,
    sameTypeDistractors:true,entityIdsAndOrderRandomised:true,positionsAndNodeLabelsRandomised:true,maxActionsPerPolicyPerTask:6,
    policies:['frozen-transfer','adaptive-intervention','cold-start-random-intervention'],heldOutEvaluationOccursInSeparateNodeProcess:true},
  limitations:['Symbolic graph observations and object categories are supplied; raw visual or sensor-level category discovery is not tested.',
    'The benchmark uses four known rule families and a finite set of three topology generators; it does not establish open-world general intelligence.',
    'The adaptive policy has learned action schemas but must identify the causal instance by interaction; cold start has neither schemas nor a selector.']};
console.log(JSON.stringify(report,null,2));fs.rmSync(directory,{recursive:true,force:true});
