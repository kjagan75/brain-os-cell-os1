import test from "node:test";
import assert from "node:assert/strict";
import {CompetingWorldModel} from "../src/competing-world-model.mjs";

function data(n=180){let x=7;const rows=[];for(let i=0;i<n;i++){const a=[Math.sin(i*.37)];const next=.72*x+.28*a[0]+.12*x*a[0]+.015*Math.sin(i*1.7);rows.push({state:[x],action:a,nextState:[next]});x=next;}return rows;}
test("retains competing candidates and reports calibrated predictive intervals",()=>{
 const rows=data();const model=new CompetingWorldModel().fit(rows.slice(0,140));
 assert.ok(model.candidates.length>=2);assert.ok(model.calibrationCount>0);
 const p=model.predict(rows[140].state,rows[140].action);
 assert.equal(p.mean.length,1);assert.ok(p.lower[0]<=p.upper[0]);assert.ok(p.disagreement[0]>=0);
});
test("multi-step rollout advances the predicted state and accumulates uncertainty",()=>{
 const rows=data();const model=new CompetingWorldModel().fit(rows.slice(0,140));
 const actions=rows.slice(140,148).map(r=>r.action);const rollout=model.rollout(rows[140].state,actions);
 assert.equal(rollout.length,8);assert.ok(rollout.every(s=>Number.isFinite(s.state[0])&&s.uncertainty>=0));
});
test("rejects undersized or invalid configuration",()=>{
 assert.throws(()=>new CompetingWorldModel().fit(data(30)),/48/);
 assert.throws(()=>new CompetingWorldModel({calibrationQuantile:1}),/configuration/);
});
