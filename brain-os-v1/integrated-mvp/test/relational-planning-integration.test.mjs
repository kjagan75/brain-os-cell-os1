import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {BrainOS} from "../src/brain.mjs";

function withDb(fn){const dir=mkdtempSync(join(tmpdir(),"brain-os-relational-plan-"));try{return fn(join(dir,"brain.sqlite"));}finally{rmSync(dir,{recursive:true,force:true});}}
const state=phase=>({entities:[
 {id:"agent",type:"agent",attributes:{carryingKey:phase!=="locked"}},
 {id:"door",type:"door",attributes:{open:phase==="open"||phase==="goal"}},
 {id:"key",type:"key",attributes:{collected:phase!=="locked"}}
],relations:[
 {type:"controls",from:"key",to:"door"},
 {type:"located-near",from:"agent",to:"door"}
],constraints:[{type:"requires-key",subject:"door",attributes:{satisfied:phase!=="locked"}}],
environment:{task:"key-opens-door",phase}});
function trainValidated(brain,before,action,after,prefix){
 brain.learnRelationalTransition(before,action,after);
 for(let i=0;i<3;i++)brain.validateRelationalTransition(before,action,after,{evidenceId:prefix+"-"+i});
}

test("BrainOS can chain only independently validated complete relational observations",()=>withDb(path=>{
 const brain=new BrainOS(path),locked=state("locked"),open=state("open"),goal=state("goal");
 trainValidated(brain,locked,"unlock",open,"unlock-validation");
 trainValidated(brain,open,"cross",goal,"cross-validation");
 brain.observeRelational(locked);
 const plan=brain.planRelational(locked,["unlock","cross"],s=>s.environment.phase==="goal",{maxDepth:3});
 assert.deepEqual(plan.actions,["unlock","cross"]);
 assert.equal(plan.validated,true);
 assert.equal(brain.isRelationalPlanCurrent(plan),true);
 brain.close();
}));

test("unvalidated one-step priors cannot be chained into a multi-step plan",()=>withDb(path=>{
 const brain=new BrainOS(path),locked=state("locked"),open=state("open"),goal=state("goal");
 brain.learnRelationalTransition(locked,"unlock",open);
 brain.learnRelationalTransition(open,"cross",goal);
 brain.observeRelational(locked);
 assert.equal(brain.planRelational(locked,["unlock","cross"],s=>s.environment.phase==="goal"),null);
 brain.close();
}));

test("a new real observation invalidates a previously valid predicted continuation",()=>withDb(path=>{
 const brain=new BrainOS(path),locked=state("locked"),open=state("open"),goal=state("goal"),changed=state("changed");
 trainValidated(brain,locked,"unlock",open,"stale-unlock");
 trainValidated(brain,open,"cross",goal,"stale-cross");
 brain.observeRelational(locked);
 const plan=brain.planRelational(locked,["unlock","cross"],s=>s.environment.phase==="goal");
 assert.equal(brain.isRelationalPlanCurrent(plan),true);
 brain.observeRelational(changed);
 assert.equal(brain.isRelationalPlanCurrent(plan),false);
 assert.throws(()=>brain.planRelational(locked,["unlock","cross"],s=>s.environment.phase==="goal"),/stale/);
 brain.close();
}));

test("relational model and validation evidence survive BrainOS SQLite restart",()=>withDb(path=>{
 let brain=new BrainOS(path);const locked=state("locked"),open=state("open");
 trainValidated(brain,locked,"unlock",open,"restart-validation");
 brain.freezeRelationalModel();
 const snapshot=JSON.stringify(brain.relationalModel.snapshot());
 brain.close();
 brain=new BrainOS(path);
 assert.equal(JSON.stringify(brain.relationalModel.snapshot()),snapshot);
 assert.equal(brain.relationalModel.canUseForMultiStep(locked,"unlock"),true);
 assert.throws(()=>brain.learnRelationalTransition(locked,"unlock",open),/frozen/);
 brain.close();
}));

test("each predicted step must be confirmed by a fresh observation; mismatch forces replanning",()=>withDb(path=>{
 const brain=new BrainOS(path),locked=state("locked"),open=state("open"),goal=state("goal"),unexpected=state("unexpected");
 trainValidated(brain,locked,"unlock",open,"confirm-unlock");
 trainValidated(brain,open,"cross",goal,"confirm-cross");
 brain.observeRelational(locked);
 const plan=brain.planRelational(locked,["unlock","cross"],s=>s.environment.phase==="goal");
 const mismatch=brain.confirmRelationalPlanStep(plan,1,unexpected);
 assert.equal(mismatch.accepted,false);
 assert.equal(mismatch.reason,"prediction-mismatch");
 assert.equal(mismatch.replanRequired,true);
 assert.equal(brain.isRelationalPlanCurrent(plan),false);
 const replacement=brain.planRelational(unexpected,["unlock","cross"],()=>false);
 assert.equal(replacement,null);
 brain.close();
}));
