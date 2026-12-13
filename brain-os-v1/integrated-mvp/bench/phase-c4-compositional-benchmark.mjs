import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createCompositionalTask, C4_TOPOLOGIES, seededRandom } from '../src/compositional-task-environment.mjs';
import { InterventionEvidenceStore, observeIntervention } from '../src/intervention-evidence-store.mjs';
import { CausalDependencyLearner } from '../src/causal-dependency-learner.mjs';
import { CompositionalPlanner, executeCompositionalPlan, enumerateRoutes } from '../src/compositional-planner.mjs';

const program = { rules: [
  { objectType: 'key', verb: 'interact', fact: 'unlocked', requires: [] },
  { objectType: 'switch', verb: 'activate', fact: 'powered', requires: ['unlocked'] },
  { objectType: 'lever', verb: 'pull', fact: 'door-open', requires: ['powered'] }
] };
const ACTIONS = { key: 'interact', switch: 'activate', lever: 'pull' };
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function collectTrainingEpisode(store, seed, episodeId) {
  const task = createCompositionalTask({ seed, program, distractorsPerRule: 3, topology: 'branchedTwoRoute' });
  const observation = task.observe();
  assert.equal(JSON.stringify(observation).includes('door-open'), false);
  assert.equal(JSON.stringify(observation).includes('requires'), false);
  const candidates = type => observation.objects.filter(object => object.type === type);
  // Probe downstream actions before prerequisites, then repeat after each enabling intervention.
  for (const type of ['switch','lever']) {
    for (const object of candidates(type)) observeIntervention(store, task, { entityId: object.entityId, verb: ACTIONS[type] }, { episodeId });
  }
  for (const object of candidates('key')) {
    const result = observeIntervention(store, task, { entityId: object.entityId, verb: ACTIONS.key }, { episodeId });
    if (result.record.changed) break;
  }
  for (const object of candidates('lever')) observeIntervention(store, task, { entityId: object.entityId, verb: ACTIONS.lever }, { episodeId });
  for (const object of candidates('switch')) {
    const result = observeIntervention(store, task, { entityId: object.entityId, verb: ACTIONS.switch }, { episodeId });
    if (result.record.changed) break;
  }
  for (const object of candidates('lever')) {
    const result = observeIntervention(store, task, { entityId: object.entityId, verb: ACTIONS.lever }, { episodeId });
    if (result.goalReached) break;
  }
}

function runRandom(task, observation, seed, budget) {
  const random = seededRandom(seed + 50000);
  const actions = observation.objects.map(object => ({ entityId: object.entityId, verb: ACTIONS[object.type] }));
  for (let i=actions.length-1;i>0;i--) {
    const j = Math.floor(random()*(i+1)); [actions[i],actions[j]]=[actions[j],actions[i]];
  }
  let used=0, success=false;
  for (const action of actions) {
    if (used >= budget) break;
    const result = task.step(action); used++;
    if (result.goalReached) { success=true; break; }
  }
  return { success, actions: used };
}

function distances(observation) {
  const graph = new Map(Array.from({length:observation.topology.nodes},(_,node)=>[node,[]]));
  for (const [a,b] of observation.topology.edges) { graph.get(a).push(b); graph.get(b).push(a); }
  const distance = new Map([[observation.start,0]]), queue=[observation.start];
  while(queue.length) {
    const node=queue.shift();
    for(const next of graph.get(node)) if(!distance.has(next)) { distance.set(next,distance.get(node)+1); queue.push(next); }
  }
  return distance;
}

function runShortestPathOrdered(task, observation, budget) {
  const d=distances(observation);
  const actions=observation.objects.map(object=>({
    entityId:object.entityId, verb:ACTIONS[object.type], node:object.node, type:object.type
  })).sort((a,b)=>(d.get(a.node)??Infinity)-(d.get(b.node)??Infinity) || a.type.localeCompare(b.type) || a.entityId.localeCompare(b.entityId));
  let used=0, success=false;
  for(const action of actions) {
    if(used>=budget) break;
    const result=task.step({entityId:action.entityId,verb:action.verb}); used++;
    if(result.goalReached) { success=true; break; }
  }
  return { success, actions:used };
}

function mean(rows, key) { return rows.reduce((sum,row)=>sum+row[key],0)/rows.length; }
function bootstrapDifference(rows, a, b, field, seed=123456, reps=5000) {
  const random=seededRandom(seed), values=[];
  for(let r=0;r<reps;r++) {
    let total=0;
    for(let i=0;i<rows.length;i++) {
      const row=rows[Math.floor(random()*rows.length)];
      total += (row[a][field] ? 1:0) - (row[b][field] ? 1:0);
    }
    values.push(total/rows.length);
  }
  values.sort((x,y)=>x-y);
  return { estimate:mean(rows.map(row=>({delta:(row[a][field]?1:0)-(row[b][field]?1:0)})),'delta'), ci95:[values[Math.floor(reps*.025)],values[Math.floor(reps*.975)]] };
}
function bootstrapActionDifference(rows, a, b, seed=654321, reps=5000) {
  const random=seededRandom(seed), values=[];
  for(let r=0;r<reps;r++) {
    let total=0;
    for(let i=0;i<rows.length;i++) { const row=rows[Math.floor(random()*rows.length)]; total += row[a].actions-row[b].actions; }
    values.push(total/rows.length);
  }
  values.sort((x,y)=>x-y);
  return { estimate:mean(rows.map(row=>({delta:row[a].actions-row[b].actions})),'delta'), ci95:[values[Math.floor(reps*.025)],values[Math.floor(reps*.975)]] };
}

const trainingSeed=777;
const store=new InterventionEvidenceStore();
for(let i=0;i<16;i++) collectTrainingEpisode(store,trainingSeed,'train-'+i);
const learner=new CausalDependencyLearner({minEpisodesPerCell:3,maxConjunctionSize:2});
learner.ingest(store.snapshot().records);
const frozenSnapshot=learner.freeze();
const model=frozenSnapshot.model;
const chain=model.dependencies
  .filter(item=>item.action.objectType==='switch' || item.action.objectType==='lever')
  .map(item=>({action:item.action.objectType+'|'+item.action.verb,conditions:item.conditions.map(c=>c.feature),enablers:item.enablingActions.map(e=>e.action)}));
assert.ok(chain.some(item=>item.action==='switch|activate' && item.enablers.includes('key|interact')), 'model must discover key before switch');
assert.ok(chain.some(item=>item.action==='lever|pull' && item.enablers.includes('switch|activate')), 'model must discover switch before lever');

const modelHash=hash(model);
const temp=mkdtempSync(path.join(tmpdir(),'brain-os-c4-restart-'));
const snapshotPath=path.join(temp,'frozen-model.json');
writeFileSync(snapshotPath,JSON.stringify(frozenSnapshot));
const restartPath=fileURLToPath(new URL('./phase-c4-restart-check.mjs',import.meta.url));
const restarted=spawnSync(process.execPath,[restartPath,snapshotPath],{encoding:'utf8'});
assert.equal(restarted.status,0,restarted.stderr);
const restartResult=JSON.parse(restarted.stdout);
assert.equal(restartResult.hash,modelHash,'fresh process must restore the identical model');
const planner=new CompositionalPlanner(restartResult.model,{maxActions:12});
const heldOutSeeds=Array.from({length:80},(_,i)=>10001+i);
const rows=[];
for(let i=0;i<heldOutSeeds.length;i++) {
  const seed=heldOutSeeds[i], topology=C4_TOPOLOGIES[i%C4_TOPOLOGIES.length];
  const plannerTask=createCompositionalTask({seed,program,distractorsPerRule:3,topology});
  const plannerObservation=plannerTask.observe();
  const plan=planner.plan(plannerObservation);
  assert.equal(plan.status,'planned');
  const routeCount=enumerateRoutes(plannerObservation).length;
  const planned=executeCompositionalPlan(plannerTask,plannerObservation,plan,{maxActions:12});
  const randomTask=createCompositionalTask({seed,program,distractorsPerRule:3,topology});
  const random=runRandom(randomTask,randomTask.observe(),seed,12);
  const shortestTask=createCompositionalTask({seed,program,distractorsPerRule:3,topology});
  const shortest=runShortestPathOrdered(shortestTask,shortestTask.observe(),12);
  rows.push({seed,topology,planner:{success:planned.success,actions:planned.actionsTaken},random,shortestPath:shortest,routeCount});
}
const afterEvaluationHash=hash(learner.infer());
assert.equal(afterEvaluationHash,modelHash,'frozen model must remain unchanged during held-out evaluation');
const paired={
  plannerVsRandomSuccess:bootstrapDifference(rows,'planner','random','success',111),
  plannerVsShortestPathSuccess:bootstrapDifference(rows,'planner','shortestPath','success',222),
  plannerVsRandomActions:bootstrapActionDifference(rows,'planner','random',333),
  plannerVsShortestPathActions:bootstrapActionDifference(rows,'planner','shortestPath',444)
};
const report={
  experiment:'BRAIN-OS Sprint 1.1.7 C.4.5 compositional causal generalisation',
  schemaVersion:1,
  training:{seed:trainingSeed,episodes:16,distinctLayoutSeeds:1,evidenceRecords:store.snapshot().records.length,modelHash,discoveredDependencies:chain},
  heldOut:{count:rows.length,seeds:heldOutSeeds,topologies:C4_TOPOLOGIES,programHashDisclosureToLearner:false},
  budget:{maxActionsPerPolicy:12,candidateActionsPerTask:12,allPoliciesSameMaximum:true},
  metrics:{
    planner:{successes:rows.filter(r=>r.planner.success).length,successRate:mean(rows.map(r=>({value:r.planner.success?1:0})),'value'),meanActions:mean(rows.map(r=>({value:r.planner.actions})),'value')},
    random:{successes:rows.filter(r=>r.random.success).length,successRate:mean(rows.map(r=>({value:r.random.success?1:0})),'value'),meanActions:mean(rows.map(r=>({value:r.random.actions})),'value')},
    shortestPathOrdered:{successes:rows.filter(r=>r.shortestPath.success).length,successRate:mean(rows.map(r=>({value:r.shortestPath.success?1:0})),'value'),meanActions:mean(rows.map(r=>({value:r.shortestPath.actions})),'value')}
  },
  paired,
  persistence:{separateProcessRestore:true,modelHashBefore:modelHash,modelHashAfterRestart:restartResult.hash,modelHashAfterEvaluation:afterEvaluationHash,identical:modelHash===restartResult.hash&&modelHash===afterEvaluationHash},
  routeSearch:{tasksWithMultipleRoutes:rows.filter(r=>r.routeCount>1).length,meanEnumeratedRoutes:mean(rows.map(r=>({value:r.routeCount})),'value')},
  audit:{trainTestSeedDisjoint:heldOutSeeds.every(seed=>seed!==trainingSeed),allBudgetsRespected:rows.every(r=>r.planner.actions<=12&&r.random.actions<=12&&r.shortestPath.actions<=12),noModelWritesDuringEvaluation:modelHash===afterEvaluationHash,pairedSameSeeds:true}
};
assert.ok(report.audit.trainTestSeedDisjoint && report.audit.allBudgetsRespected && report.audit.noModelWritesDuringEvaluation);
assert.ok(report.persistence.identical);
rmSync(temp,{recursive:true,force:true});
process.stdout.write(JSON.stringify(report,null,2)+'\n');
