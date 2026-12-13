import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {BrainOS} from "../src/brain.mjs";
import {SharedTransitionModel} from "../src/cross-layout-model.mjs";

function withDb(fn){const dir=mkdtempSync(join(tmpdir(),"brain-os-planning-contract-"));try{return fn(join(dir,"brain.sqlite"));}finally{rmSync(dir,{recursive:true,force:true});}}
const observation=(x,y)=>({worldId:"test-world",position:[x,y],hasKey:true,goal:[x+4,y],visible:[{x,y,type:"floor"},{x:x+1,y,type:"floor"},{x:x-1,y,type:"floor"},{x,y:y+1,type:"floor"},{x,y:y-1,type:"floor"}]});

test("shared predictions cannot be chained into synthetic multi-step rollouts",()=>withDb(path=>{
 const brain=new BrainOS(path),shared=new SharedTransitionModel();
 const before=observation(0,0),after={...observation(1,0),done:false};
 shared.learn(before,"right",after);brain.sharedModel=shared;
 const translated=observation(10,5);
 assert.equal(brain.predict(translated,"right").source,"shared");
 assert.equal(brain.modelPath(translated,[12,5]),null,"shared one-step prediction must not become a multi-step path");
 const decision=brain.chooseAction(translated);
 assert.equal(decision.reason,"shared-model-one-step-prior");
 assert.equal(decision.modelHorizon,1);
 assert.equal(decision.action,"right");
 brain.close();
}));

test("multi-step rollouts use only transitions observed in the same episode-local world",()=>withDb(path=>{
 const brain=new BrainOS(path),start=observation(10,5),middle={...observation(11,5),worldId:start.worldId},end={...observation(12,5),worldId:start.worldId};
 brain.transitions.set(brain.stateKey(start)+"|right",{next:{position:middle.position,hasKey:true},count:1});
 brain.transitions.set(brain.stateKey(middle)+"|right",{next:{position:end.position,hasKey:true},count:1});
 const plan=brain.modelPath(start,[12,5]);
 assert.deepEqual(plan.actions,["right","right"]);
 assert.equal(plan.actions.length,2);
 brain.close();
}));

test("a transition from another world identity cannot leak into local rollouts",()=>withDb(path=>{
 const brain=new BrainOS(path),source=observation(10,5),other={...source,worldId:"other-world"};
 brain.transitions.set(brain.stateKey(other)+"|right",{next:{position:[11,5],hasKey:true},count:1});
 assert.equal(brain.modelPath(source,[11,5]),null);
 brain.close();
}));
