import fs from "node:fs";
import {StabilityConstrainedWorldModel} from "../src/stability-constrained-world-model.mjs";
const FAMILIES=["delayed-memory","threshold-switch","mixed-dynamics"],H=[1,2,4,8],FOLDS=24,SEED_BASE=Number(process.env.BRAIN_OS_DEV_SEED_BASE??19000000);
if(!Number.isSafeInteger(SEED_BASE)||SEED_BASE!==19000000)throw new Error("C.7.2.7 development seed base is pinned to 19,000,000");
const avg=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:0,root=a=>Math.sqrt(avg(a));
function rng(seed){let x=seed>>>0;return()=>{x=(1664525*x+1013904223)>>>0;return x/4294967296;};}
function make(seed,family,shift=false){const random=rng(seed);let x=.18+random()*.08,prev=.12,prevAction=0;const out=[];
 for(let i=0;i<260;i++){const action=[(random()*2-1)*(shift?1.8:1)];let y;
  if(family==="delayed-memory")y=(shift?.48:.55)*x+(shift?.48:.32)*prev+.25*action[0];
  else if(family==="threshold-switch")y=.58*x+.24*action[0]+(x>(shift?.35:.5)?(shift?.17:.08):(shift?-.16:-.07));
  else y=(shift?.42:.55)*x+(shift?.38:.22)*prev+(shift?.16:.09)*prevAction+.22*action[0]+(x>(shift?.4:.52)?.09:0);
  y+=(random()-.5)*.018;out.push({state:[x],action,previousState:[prev],previousAction:[prevAction],nextState:[y]});prev=x;prevAction=action[0];x=y;
 }return out;}
function partition(fi,fold){const start=SEED_BASE+fi*100000+fold*12;return {train:[0,1,2,3].map(i=>start+i),validation:[4,5].map(i=>start+i),calibration:[6,7].map(i=>start+i),evaluation:[8,9,10,11].map(i=>start+i)};}
function windows(rows,h){const out=[];for(let i=0;i<=rows.length-h-1;i+=3)out.push({i,start:rows[i],actions:rows.slice(i,i+h).map(x=>x.action),truth:rows[i+h-1].nextState});return out;}
function candidateScore(model,index,h,rows){const errors=[];let unstable=0,total=0;for(const w of windows(rows,h)){total++;const r=model.rolloutCandidateForHorizon(index,h,w.start,w.actions);if(!r.stable){unstable++;continue;}errors.push(...r.states[h-1].map((v,j)=>v-w.truth[j]));}return {rmse:errors.length?root(errors.map(x=>x*x)):Infinity,unstable,total};}
function selectedScore(model,h,rows){const errors=[],covered=[],widths=[];let unstable=0,total=0,marginSum=0,minMargin=Infinity;
 for(const w of windows(rows,h)){total++;const r=model.rolloutForHorizon(h,w.start,w.actions);if(!r.stable){unstable++;continue;}const pred=r.states[h-1],e=Math.sqrt(avg(pred.map((v,j)=>(v-w.truth[j])**2)));errors.push(...pred.map((v,j)=>v-w.truth[j]));const innovation=w.i>0?root(model.predictForHorizon(1,rows[w.i-1]).map((v,j)=>v-rows[w.i].state[j]) .map(x=>x*x)):0;const risk=model.risk(w.start,r,innovation),radius=model.interval(h,risk);covered.push(e<=radius?1:0);widths.push(radius*2);const margin=1-r.maxAbs/model.frozen.limit;marginSum+=margin;minMargin=Math.min(minMargin,margin);}
 return {rmse:errors.length?root(errors.map(x=>x*x)):Infinity,coverage:avg(covered),unstableRollouts:unstable,totalRollouts:total,meanIntervalWidth:avg(widths),minStabilityMargin:covered.length?minMargin:0,meanStabilityMargin:covered.length?marginSum/covered.length:0};
}
function spearman(a,b){const rank=x=>{const ix=x.map((v,i)=>({v,i})).sort((p,q)=>p.v-q.v),out=Array(x.length);for(let i=0;i<ix.length;){let j=i+1;while(j<ix.length&&ix[j].v===ix[i].v)j++;const r=(i+j-1)/2+1;for(let k=i;k<j;k++)out[ix[k].i]=r;i=j;}return out;};const x=rank(a),y=rank(b),mx=avg(x),my=avg(y);return avg(x.map((v,i)=>(v-mx)*(y[i]-my)))/(Math.sqrt(avg(x.map(v=>(v-mx)**2))*avg(y.map(v=>(v-my)**2)))||1);}
const report={schemaVersion:1,benchmark:"C.7.2.7 horizon selection regret diagnosis",mode:"development",sourceCommit:process.env.BRAIN_OS_SOURCE_COMMIT??null,protocol:{seedNamespace:"19,000,000+",seedBase:SEED_BASE,foldsPerFamily:FOLDS,trainSeedsPerFold:4,validationSeedsPerFold:2,calibrationSeedsPerFold:2,evaluationSeedsPerFold:4,evaluationSeedsPerFamily:96,pairedEvaluation:true,selectionStrategies:["legacy","all-candidate-robust"],candidateRankingUsesValidationOnly:true,heldOutSeedsUsedForSelectorFitting:false,confirmationNamespaceReserved:"11,000,000+",frozen18mArtifactModified:false},families:{}};
for(let fi=0;fi<FAMILIES.length;fi++){const family=FAMILIES[fi],folds=[];
 for(let f=0;f<FOLDS;f++){const p=partition(fi,f),train=p.train.flatMap(s=>make(s,family).slice(0,240)),validation=p.validation.flatMap(s=>[{regime:"inDomain",rows:make(s,family).slice(0,240)},{regime:"shifted",rows:make(s,family,true).slice(0,240)}]),calibration=p.calibration.flatMap(s=>[make(s,family).slice(0,240),make(s,family,true).slice(0,240)]);
  const legacy=new StabilityConstrainedWorldModel({selectionPolicy:"legacy"}).fit({train,validation,calibration}),robust=new StabilityConstrainedWorldModel({selectionPolicy:"all-candidate-robust"}).fit({train,validation,calibration});
  if(JSON.stringify(legacy.candidates.map(c=>[c.kind,c.lambda]))!==JSON.stringify(robust.candidates.map(c=>[c.kind,c.lambda])))throw new Error("candidate pool parity failed");
  const fold={fold:f,seedPartition:p,candidateCount:legacy.candidates.length,selectedByHorizon:{legacy:legacy.selectedIdentityByHorizon,robust:robust.selectedIdentityByHorizon},horizons:{}};
  for(const h of H){const evalByRegime={},candidateEvalByRegime={},ranking={};
   const valScores=legacy.candidates.map(c=>Math.max(c.validation.byH[h].byRegime.inDomain.rmse,c.validation.byH[h].byRegime.shifted.rmse));
   const valRank=legacy.candidates.map(c=>c.validation.byH[h].rmse);
   for(const [regime,shift] of [["inDomain",false],["shifted",true]]){const perSeed=p.evaluation.map(seed=>{const rows=make(seed,family,shift),candidateScores=legacy.candidates.map((c,i)=>candidateScore(legacy,i,h,rows)),oracle=Math.min(...candidateScores.map(x=>x.rmse)),a=selectedScore(legacy,h,rows),b=selectedScore(robust,h,rows);
      const regret=x=>Math.max(0,(x.rmse-oracle)/Math.max(1e-9,oracle));
      const trueThreshold=family==="threshold-switch"?(shift?.35:.5):family==="mixed-dynamics"?(shift?.4:.52):null,thresholdNearShare=trueThreshold===null?null:avg(windows(rows,h).map(w=>Math.abs(w.start.state[0]-trueThreshold)<.05?1:0)),thresholdDistance=trueThreshold===null?null:avg(windows(rows,h).map(w=>Math.abs(w.start.state[0]-trueThreshold)));
      return {seed,legacy:{...a,oracleRegret:regret(a)},robust:{...b,oracleRegret:regret(b)},candidateScores:candidateScores.map((x,i)=>({kind:legacy.candidates[i].kind,lambda:legacy.candidates[i].lambda,...x})),oracleCandidate:legacy.candidates[candidateScores.findIndex(x=>x.rmse===oracle)]?.kind,thresholdDistance,thresholdNearShare,nearThreshold:thresholdNearShare===null?false:thresholdNearShare>=.25};});
     const meanCandidate=legacy.candidates.map((c,i)=>avg(perSeed.map(s=>s.candidateScores[i].rmse))),rho=spearman(valScores,meanCandidate);
     const summarize=key=>({rmse:avg(perSeed.map(s=>s[key].rmse)),coverage:avg(perSeed.map(s=>s[key].coverage)),unstableRollouts:avg(perSeed.map(s=>s[key].unstableRollouts)),selectionRegret:avg(perSeed.map(s=>s[key].oracleRegret)),p90SelectionRegret:[...perSeed.map(s=>s[key].oracleRegret)].sort((a,b)=>a-b)[Math.floor(.9*(perSeed.length-1))],meanIntervalWidth:avg(perSeed.map(s=>s[key].meanIntervalWidth)),minStabilityMargin:Math.min(...perSeed.map(s=>s[key].minStabilityMargin))});
     evalByRegime[regime]={legacy:summarize("legacy"),robust:summarize("robust"),perSeed};
     candidateEvalByRegime[regime]={validationToHeldoutSpearman:rho,validationRank:valRank,heldoutMeanRmse:meanCandidate,legacySelectorChosen:legacy.selectedIdentityByHorizon[h],robustSelectorChosen:robust.selectedIdentityByHorizon[h]};
     ranking[regime]={validationToHeldoutSpearman:rho};
   }
   const all=evalByRegime.inDomain.perSeed.concat(evalByRegime.shifted.perSeed),near=all.filter(x=>x.nearThreshold),far=all.filter(x=>!x.nearThreshold);
   fold.horizons[h]={byRegime:evalByRegime,candidateRanking:candidateEvalByRegime,thresholdProximity:{nearCount:near.length,farCount:far.length,nearLegacyRegret:avg(near.map(x=>x.legacy.oracleRegret)),farLegacyRegret:avg(far.map(x=>x.legacy.oracleRegret)),nearRobustRegret:avg(near.map(x=>x.robust.oracleRegret)),farRobustRegret:avg(far.map(x=>x.robust.oracleRegret))}};
  }
  folds.push(fold);
 }
 const summary={};for(const h of H){summary[h]={};for(const regime of ["inDomain","shifted"]){summary[h][regime]={};for(const strategy of ["legacy","robust"]){const seeds=folds.flatMap(f=>f.horizons[h].byRegime[regime].perSeed);summary[h][regime][strategy]={rmse:avg(seeds.map(x=>x[strategy].rmse)),coverage:avg(seeds.map(x=>x[strategy].coverage)),unstableRollouts:avg(seeds.map(x=>x[strategy].unstableRollouts)),selectionRegret:avg(seeds.map(x=>x[strategy].oracleRegret)),p90SelectionRegret:[...seeds.map(x=>x[strategy].oracleRegret)].sort((a,b)=>a-b)[Math.floor(.9*(seeds.length-1))],meanIntervalWidth:avg(seeds.map(x=>x[strategy].meanIntervalWidth)),minStabilityMargin:Math.min(...seeds.map(x=>x[strategy].minStabilityMargin))};}summary[h][regime].validationToHeldoutSpearman=avg(folds.map(f=>f.horizons[h].candidateRanking[regime].validationToHeldoutSpearman));}
  summary[h].thresholdProximity={nearLegacyRegret:avg(folds.flatMap(f=>[f.horizons[h].thresholdProximity.nearLegacyRegret])),farLegacyRegret:avg(folds.flatMap(f=>[f.horizons[h].thresholdProximity.farLegacyRegret])),nearRobustRegret:avg(folds.flatMap(f=>[f.horizons[h].thresholdProximity.nearRobustRegret])),farRobustRegret:avg(folds.flatMap(f=>[f.horizons[h].thresholdProximity.farRobustRegret]))};}
 report.families[family]={folds:FOLDS,evaluationSeedsPerFamily:96,summary,foldsDetail:folds};
}
const out=process.argv[2];if(out)fs.writeFileSync(out,JSON.stringify(report,null,2));else console.log(JSON.stringify(report,null,2));
