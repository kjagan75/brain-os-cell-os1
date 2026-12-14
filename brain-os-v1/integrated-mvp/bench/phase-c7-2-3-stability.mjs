import fs from "node:fs";
import {StabilityConstrainedWorldModel} from "../src/stability-constrained-world-model.mjs";
import {AdaptiveTemporalWorldModel} from "../src/adaptive-temporal-world-model.mjs";
const FAMILIES=["delayed-memory","threshold-switch","mixed-dynamics"],FOLDS=24,H=[1,2,4,8];
function rng(seed){let x=seed>>>0;return()=>{x=(1664525*x+1013904223)>>>0;return x/4294967296;};}
function make(seed,family,shift=false){const random=rng(seed);let x=.18+random()*.08,prev=.12,prevAction=0;const out=[];
 for(let i=0;i<260;i++){const action=[(random()*2-1)*(shift?1.8:1)];let y;
  if(family==="delayed-memory")y=(shift?.48:.55)*x+(shift?.48:.32)*prev+.25*action[0];
  else if(family==="threshold-switch")y=.58*x+.24*action[0]+(x>(shift?.35:.5)?(shift?.17:.08):(shift?-.16:-.07));
  else y=(shift?.42:.55)*x+(shift?.38:.22)*prev+(shift?.16:.09)*prevAction+.22*action[0]+(x>(shift?.4:.52)?.09:0);
  y+=(random()-.5)*.018;out.push({state:[x],action,previousState:[prev],previousAction:[prevAction],nextState:[y]});prev=x;prevAction=action[0];x=y;
 }return out;}
const MODE=process.env.BRAIN_OS_EVAL_MODE==="confirmation"?"confirmation":"development";
function partition(fi,fold){const start=(MODE==="confirmation"?6000000:5000000)+fi*1000000+fold*12;return {train:[0,1,2,3].map(i=>start+i),validation:[4,5].map(i=>start+i),calibration:[6,7].map(i=>start+i),confirmation:[8,9,10,11].map(i=>start+i)};}
const avg=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:0,root=a=>Math.sqrt(avg(a));
function rollout(predict,start,actions,limit=Infinity){let state=[...start.state],previousState=[...(start.previousState??[])],previousAction=[...(start.previousAction??[])],states=[],maxAbs=0;
 for(const action of actions){const next=predict({state,action,previousState,previousAction});if(!next.every(Number.isFinite))return {stable:false,states};maxAbs=Math.max(maxAbs,...next.map(Math.abs));if(maxAbs>limit)return {stable:false,states};states.push(next);previousState=state;previousAction=action;state=next;}return {stable:true,states};}
function scoreNew(model,rows){const out={};for(const h of H){const errors=[],covered=[],width=[],risks=[];let unstable=0;for(let i=0;i<=rows.length-h-1;i+=3){const start=rows[i],actions=rows.slice(i,i+h).map(r=>r.action),truth=rows[i+h-1].nextState,r=model.rollout(start,actions);if(!r.stable){unstable++;continue;}const pred=r.states[h-1],e=Math.sqrt(avg(pred.map((v,j)=>(v-truth[j])**2))),risk=model.risk(start,r),radius=model.interval(h,risk);errors.push(e*e);covered.push(e<=radius?1:0);width.push(2*radius);risks.push(risk);}out[h]={rmse:root(errors),coverage:avg(covered),meanIntervalWidth:avg(width),riskMean:avg(risks),unstableRollouts:unstable,totalRollouts:errors.length+unstable};}return out;}
function scoreLegacy(predict,rows){const out={};for(const h of H){const errors=[];let unstable=0;for(let i=0;i<=rows.length-h-1;i+=3){const start=rows[i],actions=rows.slice(i,i+h).map(r=>r.action),truth=rows[i+h-1].nextState,r=rollout(predict,start,actions);if(!r.stable){unstable++;continue;}errors.push(...r.states[h-1].map((v,j)=>v-truth[j]));}out[h]={rmse:errors.length?rmse(errors):null,unstableRollouts:unstable};}return out;}
function rmse(a){return Math.sqrt(avg(a.map(x=>x*x)));}
const report={schemaVersion:1,benchmark:"C.7.2.3 stability-constrained learning",mode:MODE,sourceCommit:process.env.BRAIN_OS_SOURCE_COMMIT??null,protocol:{foldsPerFamily:FOLDS,trainSeedsPerFold:4,validationSeedsPerFold:2,calibrationSeedsPerFold:2,untouchedConfirmationSeedsPerFold:4,untouchedConfirmationSeedsPerFamily:96,seedNamespace:MODE==="confirmation"?"6,000,000+; untouched confirmation namespace":"5,000,000+; development namespace, disjoint from all prior phases",pairedInDomainAndShifted:true,confirmationUsedForSelection:false},families:{},limitations:["Synthetic scalar transition systems only; not raw perception or real-world OOD evidence.","Regularisation and conditioning checks apply to this finite hand-specified candidate family.","The rollout guard is a training-envelope heuristic, not a formal safety proof.","Risk-conditioned empirical calibration is descriptive and has no distribution-free coverage guarantee.","Final confirmation seeds are not used for model selection or strategy tuning."]};
for(let fi=0;fi<FAMILIES.length;fi++){const family=FAMILIES[fi],folds=[];
 for(let f=0;f<FOLDS;f++){const p=partition(fi,f),train=p.train.flatMap(s=>make(s,family).slice(0,100)),validation=p.validation.map(s=>make(s,family).slice(100,190)),calibration=p.calibration.map(s=>make(s,family).slice(140,230));
  const model=new StabilityConstrainedWorldModel().fit({train,validation,calibration});
  const legacy=new AdaptiveTemporalWorldModel().fit({train,validation:validation.flat(),calibration:calibration.flat()});
  const regimes={};for(const [regime,shift] of [["inDomain",false],["shifted",true]]){const perSeed=p.confirmation.map(seed=>{const rows=make(seed,family,shift).slice(180);return {selected:scoreNew(model,rows),legacy:{ensemble:scoreLegacy(r=>legacy.predictEnsemble(r),rows),current:scoreLegacy(r=>legacy.predictBestCurrent(r),rows),temporal:scoreLegacy(r=>legacy.predictBestTemporal(r),rows)}};});
   const summary={selected:{},legacy:{}};for(const h of H){summary.selected[h]=Object.fromEntries(["rmse","coverage","meanIntervalWidth","unstableRollouts","totalRollouts"].map(k=>[k,avg(perSeed.map(x=>x.selected[h][k]))]));summary.legacy[h]={};for(const b of ["ensemble","current","temporal"]){const vals=perSeed.map(x=>x.legacy[b][h].rmse).filter(Number.isFinite);summary.legacy[h][b]={rmse:vals.length?avg(vals):null,unstableRollouts:avg(perSeed.map(x=>x.legacy[b][h].unstableRollouts))};}}
   regimes[regime]={confirmationSeeds:[...p.confirmation],summary,perSeed};}
  folds.push({fold:f,seedPartition:p,selected:model.selected,candidateCount:model.candidates.length,eligibleCandidateCount:model.candidates.filter(c=>c.eligible).length,regimes});
 }
 const summary={};for(const regime of ["inDomain","shifted"]){summary[regime]={selected:{},legacy:{}};for(const h of H){summary[regime].selected[h]=Object.fromEntries(["rmse","coverage","meanIntervalWidth","unstableRollouts","totalRollouts"].map(k=>[k,avg(folds.flatMap(f=>f.regimes[regime].perSeed.map(x=>x.selected[h][k])))]));summary[regime].legacy[h]={};for(const b of ["ensemble","current","temporal"]){const vals=folds.flatMap(f=>f.regimes[regime].perSeed.map(x=>x.legacy[b][h].rmse)).filter(Number.isFinite);summary[regime].legacy[h][b]={rmse:vals.length?avg(vals):null,unstableRollouts:avg(folds.flatMap(f=>f.regimes[regime].perSeed.map(x=>x.legacy[b][h].unstableRollouts)))};}}}
 report.families[family]={folds:FOLDS,untouchedConfirmationSeeds:96,summary,foldsDetail:folds};
}
report.mixedHorizon8={inDomain:report.families["mixed-dynamics"].summary.inDomain,shifted:report.families["mixed-dynamics"].summary.shifted};
const path=process.argv[2];if(path)fs.writeFileSync(path,JSON.stringify(report,null,2));else console.log(JSON.stringify(report,null,2));
