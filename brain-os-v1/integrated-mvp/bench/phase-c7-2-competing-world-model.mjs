import fs from "node:fs";
import {CompetingWorldModel} from "../src/competing-world-model.mjs";
const seeds=Array.from({length:24},(_,i)=>1000+i);
const families=["nonlinear-feedback","threshold-dynamics","delayed-memory"];
function rng(seed){let x=seed>>>0;return()=>{x=(1664525*x+1013904223)>>>0;return x/4294967296;};}
function make(seed,family,n){const random=rng(seed);let x=.2+random()*.2,prev=0;const rows=[];for(let i=0;i<n;i++){const a=[random()*2-1];let y;
 if(family==="nonlinear-feedback")y=.68*x+.24*a[0]+.11*x*a[0]+.04*x*x;
 else if(family==="threshold-dynamics")y=.72*x+.22*a[0]+(x>.48?.19:-.13);
 else y=.58*x+.27*prev+.25*a[0];
 y+=((random()-.5)*.035);rows.push({state:[x],action:a,nextState:[y]});prev=x;x=y;}
 return rows;}
const out={schemaVersion:1,benchmark:"C.7.2 competing hypotheses, calibration and multi-step prediction",seeds:seeds.length,families:{},limitations:["All environments are synthetic and low-dimensional.","The candidate grammar remains polynomial; threshold and delayed dynamics deliberately probe grammar mismatch.","Calibration is split-conformal-style empirical residual calibration, not a distribution-free guarantee under arbitrary shift.","Recursive rollout uncertainty uses ensemble disagreement plus a fixed calibrated radius; it is an approximation, not a full Bayesian posterior."]};
for(const family of families){const results=[];for(const seed of seeds){const rows=make(seed,family,260);const train=rows.slice(0,150),test=rows.slice(150);const model=new CompetingWorldModel().fit(train);const one=[],coverage=[],horizons={1:[],2:[],4:[],8:[]};
 for(let i=0;i<test.length-8;i++){const p=model.predict(test[i].state,test[i].action);one.push((p.mean[0]-test[i].nextState[0])**2);coverage.push(test[i].nextState[0]>=p.lower[0]&&test[i].nextState[0]<=p.upper[0]?1:0);
  for(const h of [1,2,4,8]){const seq=test.slice(i,i+h).map(r=>r.action);const pred=model.rollout(test[i].state,seq);horizons[h].push((pred[h-1].state[0]-test[i+h-1].nextState[0])**2);}}
 results.push({seed,oneStepRmse:Math.sqrt(one.reduce((s,x)=>s+x,0)/one.length),intervalCoverage:coverage.reduce((s,x)=>s+x,0)/coverage.length,horizonRmse:Object.fromEntries(Object.entries(horizons).map(([h,v])=>[h,Math.sqrt(v.reduce((s,x)=>s+x,0)/v.length)])),retained:model.candidates.map(c=>c.name)});}
 out.families[family]={seeds:results.length,meanOneStepRmse:results.reduce((s,r)=>s+r.oneStepRmse,0)/results.length,meanIntervalCoverage:results.reduce((s,r)=>s+r.intervalCoverage,0)/results.length,meanHorizonRmse:Object.fromEntries([1,2,4,8].map(h=>[h,results.reduce((s,r)=>s+r.horizonRmse[h],0)/results.length])),perSeed:results};}
const destination=process.argv[2];const json=JSON.stringify(out,null,2);if(destination)fs.writeFileSync(destination,json);else console.log(json);
