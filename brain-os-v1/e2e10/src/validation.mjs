import { WORLDS, CONDITIONS, observeEpisode } from "./world.mjs";
import { makeRng } from "./rng.mjs";
import { learnInterventionalEffect } from "./learner.mjs";
import { runInterventionPolicyComparison } from "./intervention-comparator.mjs";

export const TRAIN_SEEDS = Object.freeze(Array.from({length:20},(_,i)=>i+1));
export const HELD_OUT_SEEDS = Object.freeze(Array.from({length:20},(_,i)=>i+1001));
export const INTERVENTION_BUDGET = 600;

export function assertDisjointSeeds(train=TRAIN_SEEDS, heldOut=HELD_OUT_SEEDS) {
  const overlap = train.filter(seed=>heldOut.includes(seed));
  if (overlap.length) throw new Error(`Train/held-out seed leakage: ${overlap.join(",")}`);
  if (new Set(train).size!==train.length || new Set(heldOut).size!==heldOut.length)
    throw new Error("Seed sets must not contain duplicates");
  return true;
}

const FORBIDDEN = new Set(["world","label","oracle","u","h","hidden","equation","groundTruth","trueEffect"]);
export function auditLearnerInputs(rows) {
  const violations=[];
  for (let i=0;i<rows.length;i++) {
    for (const key of Object.keys(rows[i])) {
      if (FORBIDDEN.has(key) || /^(true|actual|latent|hidden)[A-Z_]/i.test(key))
        violations.push({row:i,key});
    }
  }
  return {passed:violations.length===0,violations};
}

export function wilsonInterval(successes,total,z=1.959963984540054) {
  if (!Number.isInteger(successes)||!Number.isInteger(total)||total<0||successes<0||successes>total)
    throw new RangeError("Require integer counts with 0 <= successes <= total");
  if (total===0) return {lower:null,upper:null};
  const p=successes/total, z2=z*z, d=1+z2/total;
  const center=(p+z2/(2*total))/d;
  const half=z*Math.sqrt((p*(1-p)+z2/(4*total))/total)/d;
  return {lower:Math.max(0,center-half),upper:Math.min(1,center+half)};
}

export function expectedCalibrationError(items,bins=10) {
  if (!Number.isInteger(bins)||bins<1) throw new RangeError("bins must be a positive integer");
  if (!items.length) return {ece:null,bins:[]};
  const groups=Array.from({length:bins},()=>[]);
  for (const item of items) {
    if (!(item.confidence>=0&&item.confidence<=1) || typeof item.correct!=="boolean")
      throw new TypeError("Each item requires confidence in [0,1] and boolean correctness");
    groups[Math.min(bins-1,Math.floor(item.confidence*bins))].push(item);
  }
  let ece=0;
  const report=groups.map((group,index)=>{
    const confidence=group.length?group.reduce((s,x)=>s+x.confidence,0)/group.length:null;
    const accuracy=group.length?group.filter(x=>x.correct).length/group.length:null;
    if(group.length) ece+=group.length/items.length*Math.abs(accuracy-confidence);
    return {bin:index,count:group.length,meanConfidence:confidence,accuracy};
  });
  return {ece,bins:report};
}

export function coverageReport(items) {
  const answered=items.filter(x=>x.status!=="undetermined");
  const correct=answered.filter(x=>x.correct).length;
  return {
    total:items.length,answered:answered.length,abstained:items.length-answered.length,
    coverage:items.length?answered.length/items.length:null,
    selectiveAccuracy:answered.length?correct/answered.length:null,
    coverage95Wilson:wilsonInterval(answered.length,items.length),
    selectiveAccuracy95Wilson:wilsonInterval(correct,answered.length)
  };
}

export function runHeldOutEvaluation() {
  assertDisjointSeeds();
  const cases=[];
  for(const condition of CONDITIONS) for(const world of WORLDS) for(const seed of HELD_OUT_SEEDS) {
    const rng=makeRng(seed*1009+WORLDS.indexOf(world)*97+CONDITIONS.indexOf(condition)*17);
    const rows=observeEpisode(rng,world,"intervention",INTERVENTION_BUDGET,condition);
    const audit=auditLearnerInputs(rows);
    if(!audit.passed) throw new Error("Learner-input leakage detected");
    const result=learnInterventionalEffect(rows);
    const expected=world!=="LATENT_CONFOUNDING";
    const predicted=result.status==="causal-effect-supported";
    cases.push({seed,world,condition:condition.name,status:result.status,
      confidence:result.confidence,correct:expected===predicted,expected,predicted});
  }
  const primary=cases.filter(x=>x.condition==="MCAR_15");
  const answered=primary.filter(x=>x.status!=="undetermined");
  const correct=answered.filter(x=>x.correct).length;
  const calibration=expectedCalibrationError(answered.map(x=>({confidence:x.confidence,correct:x.correct})));
  const interventionPolicyComparison=runInterventionPolicyComparison();
  return {
    protocol:{trainSeeds:TRAIN_SEEDS,heldOutSeeds:HELD_OUT_SEEDS,interventionBudget:INTERVENTION_BUDGET},
    heldOutCases:cases.length,
    primaryMCAR:{correct:primary.filter(x=>x.correct).length,total:primary.length,
      accuracy:primary.filter(x=>x.correct).length/primary.length,
      accuracy95Wilson:wilsonInterval(primary.filter(x=>x.correct).length,primary.length),
      coverage:coverageReport(primary),ece:calibration.ece,calibrationBins:calibration.bins},
    byWorldCondition:Object.fromEntries(WORLDS.flatMap(world=>CONDITIONS.map(condition=>{
      const cell=cases.filter(x=>x.world===world&&x.condition===condition.name);
      return [[world,condition.name].join("/"),{correct:cell.filter(x=>x.correct).length,total:cell.length,
        accuracy:cell.filter(x=>x.correct).length/cell.length,
        accuracy95Wilson:wilsonInterval(cell.filter(x=>x.correct).length,cell.length)}];
    }))),
    learnerInputAudit:"passed",
    comparator:interventionPolicyComparison
  };
}

if(import.meta.url===`file://${process.argv[1]}`) console.log(JSON.stringify(runHeldOutEvaluation(),null,2));
