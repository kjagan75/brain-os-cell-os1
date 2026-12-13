import {mkdtempSync,rmSync,copyFileSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {BrainOS} from "../src/brain.mjs";
import {createKeyLockWorld} from "../src/keylock-world.mjs";
import {createDisjointLayoutPartitions} from "../src/layout-partitions.mjs";

const root=mkdtempSync(join(tmpdir(),"brain-os-cross-layout-"));
const hash=value=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const ciMean=a=>{const m=mean(a),v=a.reduce((s,x)=>s+(x-m)**2,0)/(a.length-1);return {mean:m,lower95:m-1.96*Math.sqrt(v/a.length),upper95:m+1.96*Math.sqrt(v/a.length)};};
function bootstrap(diffs,seed=7319){
 let state=seed>>>0;const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 const samples=[];for(let b=0;b<3000;b++){let total=0;for(let i=0;i<diffs.length;i++)total+=diffs[Math.floor(rand()*diffs.length)];samples.push(total/diffs.length);}
 samples.sort((a,b)=>a-b);return {mean:mean(diffs),lower95:samples[74],upper95:samples[2924],n:diffs.length};
}
function wilson(success,n){
 const z=1.96,p=success/n,d=1+z*z/n,c=(p+z*z/(2*n))/d,h=z*Math.sqrt((p*(1-p)+z*z/(4*n))/n)/d;
 return {rate:p,lower95:Math.max(0,c-h),upper95:Math.min(1,c+h)};
}
function summarize(rows,key){
 const actions=rows.map(r=>r[key].steps),success=rows.filter(r=>r[key].success).length;
 return {episodes:rows.length,successes:success,successRate95:wilson(success,rows.length),meanActions:ciMean(actions),meanPredictionAccuracy:ciMean(rows.map(r=>r[key].predictionAccuracy??0)),meanModelDrivenDecisions:mean(rows.map(r=>r[key].modelDrivenDecisions??0)),meanSharedPriorDecisions:mean(rows.map(r=>r[key].sharedPriorDecisions??0)),meanSupportedPredictions:mean(rows.map(r=>r[key].supportedPredictions??0))};
}
function runOne(brain,seed,policy="learned"){
 const result=brain.runEpisode(createKeyLockWorld(seed),{maxSteps:100,policy});
 const trace=result.trace,checked=trace.filter(x=>x.learned.prediction.supported);
 return {success:result.success,steps:result.steps,predictionAccuracy:checked.length?checked.filter(x=>x.learned.predictionCorrect).length/checked.length:0,
  supportedPredictions:checked.length,modelDrivenDecisions:trace.filter(x=>x.decision.reason==="learned-model-multi-step").length,
  sharedPriorDecisions:trace.filter(x=>x.decision.reason==="shared-model-one-step-prior").length,informationGain:result.totalInformationGain};
}
try{
 const partitions=createDisjointLayoutPartitions();
 const manifest={training:partitions.training.map(({seed,signature})=>({seed,signature})),validation:partitions.validation.map(({seed,signature})=>({seed,signature})),test:partitions.test.map(({seed,signature})=>({seed,signature}))};
 const trainDir=join(root,"train"),trainDb=join(trainDir,"brain.sqlite");
 const {mkdirSync}=await import("node:fs");mkdirSync(trainDir);
 const trainer=new BrainOS(trainDb),trainingRows=[];
 for(const item of partitions.training)trainingRows.push({seed:item.seed,...runOne(trainer,item.seed)});
 const frozenSnapshot=trainer.freezeSharedModel(),frozenHash=hash(frozenSnapshot),sharedEntries=frozenSnapshot.transitions.length;
 trainer.close();
 // Validation is evaluated on an isolated frozen copy; it cannot train the model used for test.
 const validationDir=join(root,"validation");mkdirSync(validationDir);
 const validationDb=join(validationDir,"brain.sqlite");copyFileSync(trainDb,validationDb);
 const validationBrain=new BrainOS(validationDb);validationBrain.map.clear();validationBrain.transitions.clear();validationBrain.sharedModel.freeze();
 const validationWritesBefore=validationBrain.sharedModel.writeCount,validationRows=[];
 for(const item of partitions.validation)validationRows.push({seed:item.seed,...runOne(validationBrain,item.seed)});
 const validationSharedWrites=validationBrain.sharedModel.writeCount-validationWritesBefore;
 validationBrain.close();
 const frozenDir=join(root,"frozen"),adaptiveDir=join(root,"adaptive");mkdirSync(frozenDir);mkdirSync(adaptiveDir);
 const frozenDb=join(frozenDir,"brain.sqlite"),adaptiveDb=join(adaptiveDir,"brain.sqlite");
 copyFileSync(trainDb,frozenDb);copyFileSync(trainDb,adaptiveDb);
 const frozen=new BrainOS(frozenDb),adaptive=new BrainOS(adaptiveDb);
 // Strip episode-specific maps/transitions: only the shared relational model crosses partitions.
 frozen.map.clear();frozen.transitions.clear();adaptive.map.clear();adaptive.transitions.clear();
 frozen.sharedModel.freeze();adaptive.sharedModel.frozen=false;
 const frozenWritesBefore=frozen.sharedModel.writeCount,adaptiveWritesBefore=adaptive.sharedModel.writeCount;
 const frozenRows=[],adaptiveRows=[],coldRows=[];
 for(const item of partitions.test){
  frozenRows.push({seed:item.seed,...runOne(frozen,item.seed)});
  adaptiveRows.push({seed:item.seed,...runOne(adaptive,item.seed)});
  const d=join(root,"cold-"+item.seed);mkdirSync(d);const cold=new BrainOS(join(d,"brain.sqlite"));
  coldRows.push({seed:item.seed,...runOne(cold,item.seed)});cold.close();
 }
 const frozenWrites=frozen.sharedModel.writeCount-frozenWritesBefore;
 const adaptiveWrites=adaptive.sharedModel.writeCount-adaptiveWritesBefore;
 const frozenHashAfterTest=hash(frozen.sharedModel.snapshot());
 frozen.close();adaptive.close();
 const restarted=new BrainOS(frozenDb),restartHash=hash(restarted.sharedModel.snapshot());
 const restartEqual=restartHash===frozenHashAfterTest;
 const rows=partitions.test.map((x,i)=>({seed:x.seed,signature:x.signature,frozen:frozenRows[i],adaptive:adaptiveRows[i],coldStart:coldRows[i]}));
 const frozenVsCold=bootstrap(rows.map(r=>r.frozen.steps-r.coldStart.steps));
 const adaptiveVsFrozen=bootstrap(rows.map(r=>r.adaptive.steps-r.frozen.steps),991);
 const successFrozenMinusCold=bootstrap(rows.map(r=>(r.frozen.success?1:0)-(r.coldStart.success?1:0)),2027);
 const successAdaptiveMinusFrozen=bootstrap(rows.map(r=>(r.adaptive.success?1:0)-(r.frozen.success?1:0)),2028);
 const report={
  experiment:"BRAIN-OS Sprint 1.1.6 phase 3 confirmatory cross-layout transfer v3",
  protocol:{trainingLayouts:100,validationLayouts:30,testLayouts:50,testSeedStart:5000,actionBudget:100,seedFeature:false,absoluteCoordinatesInSharedEncoder:false,episodeMapsClearedBeforeValidationAndTest:true,validationUsesFrozenIsolatedCopy:true,validationSharedUpdatesAllowed:false,frozenSharedUpdatesAllowed:false,sharedModelPlanningHorizon:1,multiStepRolloutsRequireEpisodeLocalTransitions:true},
  partitionCounts:{training:partitions.training.length,validation:partitions.validation.length,test:partitions.test.length,uniqueSignatures:partitions.uniqueSignatures,pairwiseDisjoint:true},
  model:{entries:sharedEntries,trainingWrites:frozenSnapshot.writeCount,sha256:frozenHash,frozen:true,postTestWrites:frozenWrites,adaptiveTestWrites:adaptiveWrites,restartHash,restartIdentical:restartEqual},
  training:{successRate:trainingRows.filter(x=>x.success).length/trainingRows.length,meanActions:mean(trainingRows.map(x=>x.steps))},
  validation:{successRate:validationRows.filter(x=>x.success).length/validationRows.length,meanActions:mean(validationRows.map(x=>x.steps)),sharedModelWrites:validationSharedWrites},
  test:{frozenTransfer:summarize(rows,"frozen"),adaptive:summarize(rows,"adaptive"),coldStart:summarize(rows,"coldStart"),
   pairedActionDifferenceFrozenMinusCold:frozenVsCold,pairedActionDifferenceAdaptiveMinusFrozen:adaptiveVsFrozen,pairedSuccessDifferenceFrozenMinusCold:successFrozenMinusCold,pairedSuccessDifferenceAdaptiveMinusFrozen:successAdaptiveMinusFrozen},
  acceptance:{allPartitionSizesCorrect:partitions.training.length===100&&partitions.validation.length===30&&partitions.test.length===50,
   signaturesPairwiseDisjoint:partitions.uniqueSignatures===180,zeroFrozenTestWrites:frozenWrites===0,zeroValidationSharedWrites:validationSharedWrites===0,identicalRestart:restartEqual},
  manifest,rows
 };
 writeFileSync(join(root,"cross-layout-transfer-report.json"),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
 restarted.close();
 if(!report.acceptance.allPartitionSizesCorrect||!report.acceptance.signaturesPairwiseDisjoint||!report.acceptance.zeroFrozenTestWrites||!report.acceptance.zeroValidationSharedWrites||!report.acceptance.identicalRestart)process.exitCode=1;
}finally{rmSync(root,{recursive:true,force:true});}
