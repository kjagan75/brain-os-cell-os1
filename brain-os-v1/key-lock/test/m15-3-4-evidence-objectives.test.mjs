import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evidenceObjectiveId,registerEvidenceObjective,reconcileEvidenceObjectives,
  summarizeEvidenceObjectives
} from '../src/m15-3-4-evidence-objectives.mjs';

const grid=()=>Array.from({length:7},()=>Array(7).fill('?').map(row=>row));

test('M15.3.4 map-frontier identity remains stable for the same unknown cell',()=>{
  const a={kind:'map-frontier',x:4,y:3};
  const b={kind:'map-frontier',x:4,y:3,path:['right','up']};
  assert.equal(evidenceObjectiveId(a),evidenceObjectiveId(b));
});

test('M15.3.4 transition identity is independent of approach coordinates',()=>{
  const a={kind:'missing-transition',probeKey:'.|0|right',x:2,y:3,tile:'.',hasKey:false,action:'right'};
  const b={kind:'missing-transition',probeKey:'.|0|right',x:4,y:5,tile:'.',hasKey:false,action:'right'};
  assert.equal(evidenceObjectiveId(a),evidenceObjectiveId(b));
});

test('M15.3.4 marks a map objective complete only after the tile is observed',()=>{
  const registry=new Map();
  const objective=registerEvidenceObjective(registry,{kind:'map-frontier',x:4,y:3},2);
  const known=grid(); known[3][4]='.';
  const changes=reconcileEvidenceObjectives(registry,{
    grid:known,model:{predict(){return null;}},candidateObjectiveIds:new Set(),step:3
  });
  assert.equal(registry.get(objective.id).status,'completed');
  assert.equal(changes.completed,1);
});

test('M15.3.4 keeps missing transition evidence active until the model supports it',()=>{
  const registry=new Map();
  const candidate={kind:'missing-transition',probeKey:'.|0|right',tile:'.',hasKey:false,action:'right',x:2,y:3};
  const objective=registerEvidenceObjective(registry,candidate,1);
  const known=grid(); known[3][2]='.';
  const unsupported={predict(){return null;}};
  reconcileEvidenceObjectives(registry,{grid:known,model:unsupported,
    candidateObjectiveIds:new Set([objective.id]),step:2});
  assert.equal(registry.get(objective.id).status,'active');
  const supported={predict(){return {supported:true,moved:true};}};
  const changes=reconcileEvidenceObjectives(registry,{grid:known,model:supported,
    candidateObjectiveIds:new Set(),step:3});
  assert.equal(registry.get(objective.id).status,'completed');
  assert.equal(changes.completed,1);
});

test('M15.3.4 distinguishes dormant objectives from completed objectives and can resume them',()=>{
  const registry=new Map();
  const candidate={kind:'missing-transition',probeKey:'.|0|left',tile:'.',hasKey:false,action:'left',x:2,y:3};
  const objective=registerEvidenceObjective(registry,candidate,1);
  const known=grid(); known[3][2]='.';
  const model={predict(){return null;}};
  reconcileEvidenceObjectives(registry,{grid:known,model,candidateObjectiveIds:new Set(),step:2});
  assert.equal(registry.get(objective.id).status,'dormant');
  const changes=reconcileEvidenceObjectives(registry,{grid:known,model,
    candidateObjectiveIds:new Set([objective.id]),step:3});
  assert.equal(registry.get(objective.id).status,'active');
  assert.equal(changes.resumed,1);
  assert.deepEqual(summarizeEvidenceObjectives(registry),{tracked:1,active:1,dormant:0,completed:0});
});
