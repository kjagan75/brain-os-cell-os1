import fs from "node:fs";
import {StabilityConstrainedWorldModel,restoreStabilityConstrainedWorldModel} from "../src/stability-constrained-world-model.mjs";
const FAMILIES=["delayed-memory","threshold-switch","mixed-dynamics"],FOLDS=24,H=[1,2,4,8];
const MODE=process.env.BRAIN_OS_EVAL_MODE==="confirmation"?"confirmation":"development";
function rng(seed){let x=seed>>>0;return()=>{x=(1664525*x+1013904223)>>>0;return x/4294967296;};}
function make(seed,family,shift=false){const random=rng(seed);let x=.18+random()*.08,prev=.12,prevAction=0;const out=[];
 for(let i=0;i<260;i++){const action=[(random()*2-1)*(shift?1.8:1)];let y;
  if(family==="delayed-memory")y=(shift?.48:.55)*x+(shift?.48:.32)*prev+.25*action[0];
  else if(family==="threshold-switch")y=.58*x+.24*action[0]+(x>(shift?.35:.5)?(shift?.17:.08):(shift?-.16:-.07));
  else y=(shift?.42:.55)*x+(shift?.38:.22)*prev+(shift?.16:.09)*prevAction+.22*action[0]+(x>(shift?.4:.52)?.09:0);
  y+=(random()-.5)*.018;out.push({state:[x],action,previousState:[prev],previousAction:[prevAction],nextState:[y]});prev=x;prevAction=action[0];x=y;
 }return out;}
function developmentPartition(fi,fold){const start=8000000+fi*100000+fold*12;return {train:[0,1,2,3].map(i=>start+i),validation:[4,5].map(i=>start+i),calibration:[6,7].map(i=>start+i),evaluation:[8,9,10,11].map(i=>start+i)};}
function confirmationSeeds(fi,fold){const start=11000000+fi*100000+fold*4;return [0,1,2,3].map(i=>start+i);}
const avg=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:0,root=a=>Math.sqrt(avg(a));
function rollout(predict,start,actions,limit=Infinity){let state=[...start.state],previousState=[...(start.previousState??[])],previousAction=[...(start.previousAction??[])],states=[],maxAbs=0;
 for(const action of actions){const next=predict({state,action,previousState,previousAction});if(!next.every(Number.isFinite))return {stable:false,states};maxAbs=Math.max(maxAbs,...next.map(Math.abs));if(maxAbs>limit)return {stable:false,states};states.push(next);previousState=state;previousAction=action;state=next;}return {stable:true,states};}
function scoreNew(model,rows){const out={};for(const h of H){const errors=[],covered=[],width=[],risks=[];let unstable=0;
 for(let i=0;i<=rows.length-h-1;i+=3){const start=rows[i],actions=rows.slice(i,i+h).map(r=>r.action),truth=rows[i+h-1].nextState,r=model.rollout(start,actions);if(!r.stable){unstable++;continue;}const pred=r.states[h-1],e=Math.sqrt(avg(pred.map((v,j)=>(v-truth[j])**2))),risk=model.risk(start,r),radius=model.interval(h,risk);errors.push(e*e);covered.push(e<=radius?1:0);width.push(2*radius);risks.push(risk);}
 out[h]={rmse:root(errors),coverage:avg(covered),meanIntervalWidth:avg(width),riskMean:avg(risks),unstableRollouts:unstable,totalRollouts:errors.length+unstable};}return out;}
function scoreBaseline(predict,rows,limit){const out={};for(const h of H){const errors=[];let unstable=0;for(let i=0;i<=rows.length-h-1;i+=3){const start=rows[i],actions=rows.slice(i,i+h).map(r=>r.action),truth=rows[i+h-1].nextState,r=rollout(predict,start,actions,limit);if(!r.stable){unstable++;continue;}errors.push(...r.states[h-1].map((v,j)=>v-truth[j]));}out[h]={rmse:errors.length?root(errors):null,unstableRollouts:unstable};}return out;}
const devArtifact=MODE==="confirmation"?JSON.parse(fs.readFileSync(process.argv[3],"utf8")):null;
if(MODE==="confirmation"&&!devArtifact)throw new Error("confirmation mode requires the retained development artifact");
const report={schemaVersion:2,benchmark:"C.7.2.3 stability-constrained learning",mode:MODE,sourceCommit:process.env.BRAIN_OS_SOURCE_COMMIT??null,frozenFromCommit:devArtifact?.sourceCommit??null,protocol:{foldsPerFamily:FOLDS,developmentSeedNamespace:"8,000,000+",confirmationSeedNamespace:"11,000,000+",pairedInDomainAndShifted:true,confirmationUsedForSelection:false,modelAndCalibrationFrozen:MODE==="confirmation",trainSeedsPerFold:MODE==="development"?4:0,validationSeedsPerFold:MODE==="development"?2:0,calibrationSeedsPerFold:MODE==="development"?2:0,untouchedEvaluationSeedsPerFold:4,untouchedEvaluationSeedsPerFamily:96},families:{},limitations:["Synthetic scalar transition systems only; not raw perception or real-world OOD evidence.","Regularisation and conditioning checks apply to this finite hand-specified candidate family.","The rollout guard is a training-envelope heuristic, not a formal stability proof.","Risk-conditioned empirical intervals do not provide distribution-free OOD guarantees.","In confirmation mode, fitted model coefficients, candidate choice and calibration bins are loaded from the retained development artifact; only new confirmation trajectories are evaluated."]};
for(let fi=0;fi<FAMILIES.length;fi++){const family=FAMILIES[fi],folds=[];
 for(let f=0;f<FOLDS;f++){let model,p;
  if(MODE==="development"){p=developmentPartition(fi,f);const train=p.train.flatMap(s=>make(s,family).slice(0,100)),validation=p.validation.map(s=>make(s,family).slice(100,190)),calibration=p.calibration.map(s=>make(s,family).slice(140,230));model=new StabilityConstrainedWorldModel().fit({train,validation,calibration});}
  else {const devFold=devArtifact.families?.[family]?.foldsDetail?.[f];if(!devFold?.frozenModel)throw new Error(`missing frozen development model for ${family} fold ${f}`);model=restoreStabilityConstrainedWorldModel(devFold.frozenModel);p={evaluation:confirmationSeeds(fi,f)};}
  const evalSeeds=MODE==="development"?p.evaluation:p.evaluation,regimes={};
  for(const [regime,shift] of [["inDomain",false],["shifted",true]]){const perSeed=evalSeeds.map(seed=>{const rows=make(seed,family,shift).slice(180);return {selected:scoreNew(model,rows),baselines:{ensemble:scoreBaseline(model.baselineModels.ensemble,rows,model.frozen.limit),current:scoreBaseline(model.baselineModels.current,rows,model.frozen.limit),temporal:scoreBaseline(model.baselineModels.temporal,rows,model.frozen.limit)}};});
   const summary={selected:{},baselines:{}};for(const h of H){summary.selected[h]=Object.fromEntries(["rmse","coverage","meanIntervalWidth","unstableRollouts","totalRollouts"].map(k=>[k,avg(perSeed.map(x=>x.selected[h][k]))]));summary.baselines[h]={};for(const b of ["ensemble","current","temporal"]){const vals=perSeed.map(x=>x.baselines[b][h].rmse).filter(Number.isFinite);summary.baselines[h][b]={rmse:vals.length?avg(vals):null,unstableRollouts:avg(perSeed.map(x=>x.baselines[b][h].unstableRollouts))};}}
   regimes[regime]={evaluationSeeds:[...evalSeeds],summary,perSeed};}
  folds.push({fold:f,seedPartition:MODE==="development"?p:{evaluation:p.evaluation},selected:model.selected,candidateCount:model.candidates.length,eligibleCandidateCount:model.candidates.length,frozenModel:MODE==="development"?model.frozen:undefined,regimes});
 }
 const summary={};for(const regime of ["inDomain","shifted"]){summary[regime]={selected:{},baselines:{}};for(const h of H){summary[regime].selected[h]=Object.fromEntries(["rmse","coverage","meanIntervalWidth","unstableRollouts","totalRollouts"].map(k=>[k,avg(folds.flatMap(f=>f.regimes[regime].perSeed.map(x=>x.selected[h][k])))]));summary[regime].baselines[h]={};for(const b of ["ensemble","current","temporal"]){const vals=folds.flatMap(f=>f.regimes[regime].perSeed.map(x=>x.baselines[b][h].rmse)).filter(Number.isFinite);summary[regime].baselines[h][b]={rmse:vals.length?avg(vals):null,unstableRollouts:avg(folds.flatMap(f=>f.regimes[regime].perSeed.map(x=>x.baselines[b][h].unstableRollouts)))};}}}
 report.families[family]={folds:FOLDS,untouchedEvaluationSeeds:96,summary,foldsDetail:folds};
}
report.mixedHorizon8={inDomain:report.families["mixed-dynamics"].summary.inDomain,shifted:report.families["mixed-dynamics"].summary.shifted};
const path=process.argv[2];if(path)fs.writeFileSync(path,JSON.stringify(report,null,2));else console.log(JSON.stringify(report,null,2));
