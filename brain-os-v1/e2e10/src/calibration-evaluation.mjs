import { makeRng } from "./rng.mjs";
import { WORLDS, CONDITIONS, observeEpisode } from "./world.mjs";
import { learnInterventionalEffect } from "./learner.mjs";
import { fitIsotonicCalibrator, calibrateItems, calibrationMetrics } from "./calibration.mjs";

export const CALIBRATION_SEEDS = Object.freeze(Array.from({length:200},(_,i)=>2001+i));
export const FINAL_EVALUATION_SEEDS = Object.freeze(Array.from({length:200},(_,i)=>3001+i));

export function assertCalibrationSeedProtocol(calibration=CALIBRATION_SEEDS, evaluation=FINAL_EVALUATION_SEEDS) {
  if (new Set(calibration).size!==calibration.length || new Set(evaluation).size!==evaluation.length)
    throw new Error("Calibration and evaluation seeds must be unique");
  if (calibration.some(seed=>evaluation.includes(seed)))
    throw new Error("Calibration/evaluation seed leakage");
  if (calibration.some(seed=>seed>=3001&&seed<=3200) || evaluation.some(seed=>seed>=2001&&seed<=2200))
    throw new Error("Seed range violates frozen E2E-10.3 protocol");
  return true;
}

function casesForSeeds(seeds) {
  const cases=[];
  const condition=CONDITIONS[0];
  for (const world of WORLDS) for (const seed of seeds) {
    const rng=makeRng(seed*1009+WORLDS.indexOf(world)*97+CONDITIONS.indexOf(condition)*17);
    const rows=observeEpisode(rng,world,"intervention",600,condition);
    const learned=learnInterventionalEffect(rows);
    const expected=world!=="LATENT_CONFOUNDING";
    const predicted=learned.status==="causal-effect-supported";
    cases.push({seed,world,confidence:learned.confidence,correct:expected===predicted,
      status:learned.status,expected,predicted});
  }
  return cases;
}

function wilson(successes,total,z=1.959963984540054) {
  if (!total) return {lower:null,upper:null};
  const p=successes/total,z2=z*z,d=1+z2/total;
  const center=(p+z2/(2*total))/d;
  const half=z*Math.sqrt((p*(1-p)+z2/(4*total))/total)/d;
  return {lower:Math.max(0,center-half),upper:Math.min(1,center+half)};
}

function pairedBootstrapBrierDelta(raw,calibrated,replicates=2000) {
  const rng=makeRng(9012301), deltas=[];
  for(let r=0;r<replicates;r++) {
    let delta=0;
    for(let i=0;i<raw.length;i++) {
      const j=Math.floor(rng()*raw.length);
      const y=raw[j].correct?1:0;
      delta+=(calibrated[j].confidence-y)**2-(raw[j].confidence-y)**2;
    }
    deltas.push(delta/raw.length);
  }
  deltas.sort((a,b)=>a-b);
  return {replicates,lower:deltas[Math.floor(0.025*replicates)],upper:deltas[Math.floor(0.975*replicates)]};
}

export function runCalibrationEvaluation() {
  assertCalibrationSeedProtocol();
  const training=casesForSeeds(CALIBRATION_SEEDS);
  const finalRaw=casesForSeeds(FINAL_EVALUATION_SEEDS);
  const trainingCorrect=training.filter(x=>x.correct).length;
  const trainingIncorrect=training.length-trainingCorrect;
  const finalCorrect=finalRaw.filter(x=>x.correct).length;
  const finalIncorrect=finalRaw.length-finalCorrect;
  const labelsDiverse=trainingCorrect>0&&trainingIncorrect>0;
  const calibrator=fitIsotonicCalibrator(training.map(x=>({confidence:x.confidence,correct:x.correct})));
  const finalCalibrated=calibrateItems(calibrator,finalRaw);
  const rawMetrics=calibrationMetrics(finalRaw);
  const calibratedMetrics=calibrationMetrics(finalCalibrated);
  const rawAccuracy=finalCorrect/finalRaw.length;
  const calibratedAccuracy=finalCalibrated.filter(x=>x.correct).length/finalCalibrated.length;
  const delta=calibratedMetrics.brierScore-rawMetrics.brierScore;
  const pairedCI=pairedBootstrapBrierDelta(finalRaw,finalCalibrated);
  const improvementSupported=labelsDiverse&&pairedCI.upper<0;
  let interpretation;
  if(!labelsDiverse) interpretation="not identifiable: calibration training labels contain only one class; do not claim calibrated confidence";
  else if(pairedCI.upper<0) interpretation="calibration improves held-out Brier score";
  else if(pairedCI.lower>0) interpretation="calibration worsens held-out Brier score";
  else interpretation="no supported Brier improvement; retain raw confidence";
  return {
    protocol:{calibrationSeeds:[2001,2200],finalEvaluationSeeds:[3001,3200],
      calibrationSeedCount:CALIBRATION_SEEDS.length,finalSeedCount:FINAL_EVALUATION_SEEDS.length,
      primaryCondition:"MCAR_15",worlds:WORLDS,calibrationCases:training.length,finalCases:finalRaw.length},
    calibrationLabelBalance:{correct:trainingCorrect,incorrect:trainingIncorrect,
      correctRate:trainingCorrect/training.length,hasBothClasses:labelsDiverse},
    finalLabelBalance:{correct:finalCorrect,incorrect:finalIncorrect,
      correctRate:rawAccuracy,hasBothClasses:finalCorrect>0&&finalIncorrect>0},
    calibrator:{method:calibrator.method,blocks:calibrator.blocks},
    raw:{...rawMetrics,accuracy:rawAccuracy,accuracy95Wilson:wilson(finalCorrect,finalRaw.length)},
    calibrated:{...calibratedMetrics,accuracy:calibratedAccuracy,
      accuracy95Wilson:wilson(finalCalibrated.filter(x=>x.correct).length,finalCalibrated.length)},
    paired:{brierDeltaCalibratedMinusRaw:delta,brierDeltaBootstrap95:pairedCI,
      observedBrierImprovement:delta<0,improvementSupported,calibrationIdentifiable:labelsDiverse},
    interpretation,
    finalCases:finalRaw.map((item,index)=>({...item,calibratedConfidence:finalCalibrated[index].confidence}))
  };
}

if(import.meta.url===`file://${process.argv[1]}`) console.log(JSON.stringify(runCalibrationEvaluation(),null,2));
