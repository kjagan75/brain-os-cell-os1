import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import {
  DESIGN, scoreObservationStream, exactOneSidedUpper95,
  restrictedEpisodeDelays, m15ControlledGeneratorStream,
  M15_CONTROLLED_NUISANCE_FAMILIES,
  M15_CONTROLLED_RECALL_FLOORS
} from './m15-3-6g1e2-5-2-nuisance-adaptive.mjs';
import {
  categoricalLogLikelihoodRatio, transitionLogLikelihoodRatio,
  mixturePredictiveProbabilities, CusumAccumulator,
  BayesianOnlineChangePoint
} from './m15-3-6g1e2-5-7-sequential-evidence.mjs';

const CATEGORIES = ['expected','degraded','hazard'];
const NUISANCE = M15_CONTROLLED_NUISANCE_FAMILIES;
const REGIMES = DESIGN.regimes;
const CALIBRATION = DESIGN.calibrationSeeds;
const CONFIRMATION = DESIGN.confirmationSeeds;
const HORIZON = DESIGN.horizon;
const ONSET = DESIGN.onset;
const DELAYED_ONSET = DESIGN.delayedOnset;
const ALLOWANCE = 0.05;
const BOCPD_HAZARD = 0.01;
const BOCPD_MAX_RUN = 128;
const BOOTSTRAPS = 1000;
const AUC_BOOTSTRAPS = 300;
const AUC_WINDOW = 70;
const BASELINE_THRESHOLDS = Object.freeze({
  'standard-forward': 1.324579341637009,
  'standard-side': 1.3125611787906293,
  'conveyor-forward': 1.324579341637009,
  'conveyor-side': 1.2298368982102654
});
const ARMS = Object.freeze(['adaptive-dirichlet-control','predictive-llr-cusum','transition-llr-cusum','bocpd']);

function hashSeed(value) {
  let h = 2166136261;
  for (const c of String(value)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0 || 1;
}
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
function quantile(values, q) {
  const sorted = [...values].sort((a,b)=>a-b);
  return sorted[Math.min(sorted.length-1, Math.ceil(q*sorted.length)-1)];
}
function bootstrap(values, key, reps=BOOTSTRAPS) {
  const random = rng(hashSeed(key)), n=values.length, samples=[];
  for(let b=0;b<reps;b++) {
    let total=0;
    for(let i=0;i<n;i++) total += values[Math.floor(random()*n)];
    samples.push(total/n);
  }
  return {
    estimate: values.reduce((a,b)=>a+b,0)/n,
    lower95: quantile(samples,.025), upper95: quantile(samples,.975),
    clusters:n, replicates:reps, unit:'independent seed trajectory'
  };
}
function betaRate(events, total) { return (events+1)/(total+2); }
function makeCounts() {
  return {
    observed:[1,1,1], missing:0, total:0,
    transitions:Array.from({length:3},()=>[1,1,1]),
    transitionTotals:[0,0,0]
  };
}
function addSequence(counts, sequence) {
  let previous=-1;
  for(const observation of sequence) {
    counts.total++;
    if(observation===null) { counts.missing++; previous=-1; continue; }
    const i=CATEGORIES.indexOf(observation);
    if(i<0) throw new Error('generator emitted an unknown category');
    counts.observed[i]++;
    if(previous>=0) { counts.transitions[previous][i]++; counts.transitionTotals[previous]++; }
    previous=i;
  }
}
function finalizeCounts(counts) {
  const observedTotal=counts.observed.reduce((a,b)=>a+b,0);
  const probabilities=counts.observed.map(x=>x/observedTotal);
  const transitionProbabilities=counts.transitions.map(row=>{
    const total=row.reduce((a,b)=>a+b,0);
    return row.map(x=>x/total);
  });
  return {
    probabilities,
    missingRate:betaRate(counts.missing,counts.total),
    transitionProbabilities
  };
}
function fitContext(context) {
  const nullCounts=makeCounts();
  for(const seed of CALIBRATION) for(const nuisance of NUISANCE) {
    addSequence(nullCounts,m15ControlledGeneratorStream(seed,context,'stationary',nuisance));
  }
  const nullModel=finalizeCounts(nullCounts);
  const alternatives=[];
  for(const regime of REGIMES) {
    const counts=makeCounts();
    for(const seed of CALIBRATION) for(const nuisance of NUISANCE) {
      addSequence(counts,m15ControlledGeneratorStream(seed,context,regime,nuisance));
    }
    alternatives.push(finalizeCounts(counts));
  }
  const weights=REGIMES.map(()=>1/REGIMES.length);
  const alternativeProbabilities=mixturePredictiveProbabilities(
    alternatives.map(x=>x.probabilities),weights
  );
  const alternativeTransitions=Array.from({length:3},(_,previous)=>
    mixturePredictiveProbabilities(alternatives.map(x=>x.transitionProbabilities[previous]),weights)
  );
  const alternativeMissingRate=alternatives.reduce((s,x)=>s+x.missingRate,0)/alternatives.length;
  const observedLogRatio=Math.log((1-alternativeMissingRate)/(1-nullModel.missingRate));
  const missingLogRatio=Math.log(alternativeMissingRate/nullModel.missingRate);
  return Object.freeze({
    nullProbabilities:nullModel.probabilities,
    alternativeProbabilities,
    nullTransitions:nullModel.transitionProbabilities,
    alternativeTransitions,
    nullMissingRate:nullModel.missingRate,
    alternativeMissingRate,
    observedLogRatio, missingLogRatio,
    alternativeFamily:REGIMES.map((regime,i)=>({regime,weight:weights[i],missingRate:alternatives[i].missingRate,probabilities:alternatives[i].probabilities})),
    transitionAlternativeFamily:alternatives.map((x,i)=>({regime:REGIMES[i],weight:weights[i],transitions:x.transitionProbabilities}))
  });
}
function scorePredictive(seq, model, transition=false) {
  const cusum=new CusumAccumulator({allowance:ALLOWANCE});
  const scores=[]; let previous=null;
  for(const observation of seq) {
    const evidence = transition
      ? transitionLogLikelihoodRatio({
          previousObservation:previous, observation, categories:CATEGORIES,
          nullInitial:model.nullProbabilities, alternativeInitial:model.alternativeProbabilities,
          nullTransitions:model.nullTransitions, alternativeTransitions:model.alternativeTransitions,
          missingLogRatio:model.missingLogRatio
        }) + (observation===null?0:model.observedLogRatio)
      : categoricalLogLikelihoodRatio({
          observation,categories:CATEGORIES,
          nullProbabilities:model.nullProbabilities,
          alternativeProbabilities:model.alternativeProbabilities,
          missingLogRatio:model.missingLogRatio
        }) + (observation===null?0:model.observedLogRatio);
    scores.push(cusum.update(evidence));
    previous=observation===null?null:observation;
  }
  return scores;
}
function scoreBocpd(seq) {
  const model=new BayesianOnlineChangePoint({
    categories:CATEGORIES, prior:[1,1,1], hazard:BOCPD_HAZARD, maxRunLength:BOCPD_MAX_RUN
  });
  return seq.map(x=>model.update(x).changeProbability);
}
function scoreArm(seq, arm, context, model) {
  if(arm==='adaptive-dirichlet-control') return scoreObservationStream(seq,'adaptive-dirichlet',context);
  if(arm==='predictive-llr-cusum') return scorePredictive(seq,model,false);
  if(arm==='transition-llr-cusum') return scorePredictive(seq,model,true);
  if(arm==='bocpd') return scoreBocpd(seq);
  throw new RangeError('unknown detector arm');
}
function findAlarms(scores, threshold, cooldown=3) {
  const alarms=[];
  for(let i=0;i<scores.length;i++) if(scores[i]>=threshold) { alarms.push(i); i+=cooldown; }
  return alarms;
}
function episodes(regime) {
  return regime==='recurring' ? [[70,98],[130,158]]
    : [[regime==='delayed-state'?DELAYED_ONSET:ONSET,HORIZON]];
}
function aucRank(positive, negative) {
  const sorted=[...negative].sort((a,b)=>a-b);
  let wins=0,ties=0;
  for(const value of positive) {
    let lo=0,hi=sorted.length;
    while(lo<hi) { const mid=(lo+hi)>>1; if(sorted[mid]<value) lo=mid+1; else hi=mid; }
    const firstEqual=lo;
    lo=0;hi=sorted.length;
    while(lo<hi) { const mid=(lo+hi)>>1; if(sorted[mid]<=value) lo=mid+1; else hi=mid; }
    const afterEqual=lo;
    wins+=firstEqual; ties+=afterEqual-firstEqual;
  }
  return (wins+0.5*ties)/(positive.length*negative.length);
}
function equalExposureAuc(stationary, event, key) {
  const s=stationary.map(x=>Math.max(...x.slice(0,AUC_WINDOW)));
  const e=event.map(x=>Math.max(...x.slice(0,AUC_WINDOW)));
  const estimate=aucRank(e,s), random=rng(hashSeed(key)), draws=[];
  for(let b=0;b<AUC_BOOTSTRAPS;b++) {
    const bs=Array.from({length:s.length},()=>s[Math.floor(random()*s.length)]);
    const be=Array.from({length:e.length},()=>e[Math.floor(random()*e.length)]);
    draws.push(aucRank(be,bs));
  }
  return {
    estimate,lower95:quantile(draws,.025),upper95:quantile(draws,.975),
    stationaryTrajectories:s.length,eventTrajectories:e.length,
    equalExposureObservations:AUC_WINDOW,
    resampling:'independent trajectory-cluster bootstrap',
    pairing:'unpaired across stationary and event trajectories'
  };
}
function evaluateTrajectory(scores, threshold, regime) {
  const alarms=findAlarms(scores,threshold), eps=episodes(regime);
  const hits=eps.map(([start,end])=>alarms.some(a=>a>=start&&a<end)?1:0);
  const delays=restrictedEpisodeDelays(alarms,eps,HORIZON);
  const onset=eps[0][0];
  return {
    recall:hits.reduce((a,b)=>a+b,0)/hits.length,
    delay:delays.reduce((a,b)=>a+b,0)/delays.length,
    preAlarm:alarms.some(a=>a<onset)?1:0,
    anyAlarm:alarms.length>0
  };
}
function makeModelReport(model) {
  return {
    nullProbabilities:model.nullProbabilities,
    alternativeProbabilities:model.alternativeProbabilities,
    nullTransitions:model.nullTransitions,
    alternativeTransitions:model.alternativeTransitions,
    nullMissingRate:model.nullMissingRate,
    alternativeMissingRate:model.alternativeMissingRate,
    observedLogRatio:model.observedLogRatio,
    missingLogRatio:model.missingLogRatio,
    alternativeFamily:model.alternativeFamily,
    transitionAlternativeFamily:model.transitionAlternativeFamily
  };
}

export function runControlledSequentialEvidenceEvaluation() {
  const calibrationModels={};
  for(const context of DESIGN.contexts) calibrationModels[context]=fitContext(context);
  const thresholds={}, calibrationMaxima=[];
  for(const context of DESIGN.contexts) {
    thresholds[context]={};
    for(const arm of ARMS) {
      const maxima=[];
      for(const seed of CALIBRATION) {
        let maximum=-Infinity;
        for(const nuisance of NUISANCE) {
          const seq=m15ControlledGeneratorStream(seed,context,'stationary',nuisance);
          const scores=scoreArm(seq,arm,context,calibrationModels[context]);
          for(const score of scores) if(score>maximum) maximum=score;
        }
        maxima.push(maximum);
      }
      const threshold=quantile(maxima,.95);
      if(arm==='adaptive-dirichlet-control' && Math.abs(threshold-BASELINE_THRESHOLDS[context])>1e-12) {
        throw new Error('control threshold failed exact reproduction for '+context+': '+threshold);
      }
      thresholds[context][arm]=threshold;
      calibrationMaxima.push({context,arm,threshold,calibrationSeedClusters:CALIBRATION.length,nuisanceFamilies:NUISANCE.length});
    }
  }

  const stationary=[],events=[],auc=[];
  for(const context of DESIGN.contexts) {
    const model=calibrationModels[context];
    for(const arm of ARMS) {
      const threshold=thresholds[context][arm];
      for(const nuisance of NUISANCE) {
        const stationaryScores=CONFIRMATION.map(seed=>{
          const seq=m15ControlledGeneratorStream(seed,context,'stationary',nuisance);
          return scoreArm(seq,arm,context,model);
        });
        const stationaryOutcomes=stationaryScores.map(scores=>findAlarms(scores,threshold).length?1:0);
        const stationaryCI=bootstrap(stationaryOutcomes,context+'|'+arm+'|'+nuisance+'|stationary');
        stationary.push({
          context,arm,nuisance,trajectories:CONFIRMATION.length,
          falseAlarm:stationaryCI,gatePass:stationaryCI.upper95<=.05
        });
        for(const regime of REGIMES) {
          const eventScores=CONFIRMATION.map(seed=>{
            const seq=m15ControlledGeneratorStream(seed,context,regime,nuisance);
            return scoreArm(seq,arm,context,model);
          });
          const perTrajectory=eventScores.map(scores=>evaluateTrajectory(scores,threshold,regime));
          const recall=bootstrap(perTrajectory.map(x=>x.recall),context+'|'+arm+'|'+nuisance+'|'+regime+'|recall');
          const delay=bootstrap(perTrajectory.map(x=>x.delay),context+'|'+arm+'|'+nuisance+'|'+regime+'|delay');
          const preEvents=perTrajectory.reduce((s,x)=>s+x.preAlarm,0);
          const preOnsetFalseAlarm={
            estimate:preEvents/CONFIRMATION.length,
            upper95:exactOneSidedUpper95(preEvents,CONFIRMATION.length),
            events:preEvents,trials:CONFIRMATION.length,clusters:CONFIRMATION.length,
            method:'one-sided-exact-Clopper-Pearson',confidence:.95
          };
          const recallPass=recall.lower95>=M15_CONTROLLED_RECALL_FLOORS[regime];
          const delayPass=delay.upper95<=60;
          const preOnsetPass=preOnsetFalseAlarm.upper95<=.05;
          events.push({
            context,arm,nuisance,regime,trajectories:CONFIRMATION.length,
            recall,restrictedMeanDelay:delay,preOnsetFalseAlarm,
            gate:{recallPass,delayPass,preOnsetPass,allPass:recallPass&&delayPass&&preOnsetPass}
          });
          const stationaryWindow=stationaryScores.map(x=>x.slice(0,AUC_WINDOW));
          const eventWindow=eventScores.map(scores=>{
            const start=regime==='delayed-state'?DELAYED_ONSET:ONSET;
            return scores.slice(start,start+AUC_WINDOW);
          });
          auc.push({
            context,arm,nuisance,regime,
            postOnset:equalExposureAuc(stationaryWindow,eventWindow,context+'|'+arm+'|'+nuisance+'|'+regime+'|post-auc'),
            preOnset:equalExposureAuc(
              stationaryWindow,
              eventScores.map(scores=>scores.slice(0,AUC_WINDOW)),
              context+'|'+arm+'|'+nuisance+'|'+regime+'|pre-auc'
            )
          });
        }
      }
    }
  }
  const candidateSummary=ARMS.map(arm=>{
    const st=stationary.filter(x=>x.arm===arm),ev=events.filter(x=>x.arm===arm);
    const stationFailures=st.filter(x=>!x.gatePass).length;
    const recallFailures=ev.filter(x=>!x.gate.recallPass).length;
    const delayFailures=ev.filter(x=>!x.gate.delayPass).length;
    const preFailures=ev.filter(x=>!x.gate.preOnsetPass).length;
    return {
      arm,stationaryStrata:st.length,stationaryFalseAlarmFailures:stationFailures,
      eventStrata:ev.length,recallFailures,delayFailures,preOnsetFailures:preFailures,
      allStrataPass:stationFailures===0&&recallFailures===0&&delayFailures===0&&preFailures===0
    };
  });
  return {
    schema:'m15.3.6g1e2-5-7e-v1',
    milestone:'M15.3.6G.1E.2.5.7E',
    experiment:'controlled generator-level sequential-evidence comparison',
    sourceGeneratorSchema:DESIGN.schema,
    design:{
      calibrationSeeds:CALIBRATION.length,confirmationSeeds:CONFIRMATION.length,
      calibrationSeedRange:[CALIBRATION[0],CALIBRATION.at(-1)],
      confirmationSeedRange:[CONFIRMATION[0],CONFIRMATION.at(-1)],
      calibrationAndConfirmationDisjoint:true,
      blindSeedsAccessed:false,reservedFinalTestSeedsAccessed:false,
      horizon:HORIZON,observationBudgetPerTrajectory:HORIZON,equalObservationBudget:true,equalComputeBudget:false,computeBudgetNote:'All arms consume the same 180 observations per trajectory; BOCPD performs more per-observation state updates than the one-step and CUSUM arms.',contexts:DESIGN.contexts,nuisanceFamilies:NUISANCE,
      eventRegimes:REGIMES,allArmsReceiveIdenticalPerTrajectorySequence:true,
      detectorInputAudit:{
        allowed:['observationStream','context','internalPastState'],
        forbidden:['regime','nuisance','eventOnset','eventType','futureObservations','generatorParameters'],
        labelsPassedToDetector:false,prequential:true
      },
      calibrationProtocol:'fit H0 and equal-weight regime-family H1 models on calibration seeds only; calibrate each arm threshold at pooled six-nuisance stationary trajectory-maximum q95; freeze all parameters before confirmation',
      cusumAllowance:ALLOWANCE,bocpdHazard:BOCPD_HAZARD,bocpdMaxRunLength:BOCPD_MAX_RUN,
      aucProtocol:'stationary and event windows each contain exactly '+AUC_WINDOW+' observations; cluster bootstrap is unpaired',
      bootstrapReplicates:BOOTSTRAPS,aucBootstrapReplicates:AUC_BOOTSTRAPS
    },
    thresholds,calibrationMaxima,baselineThresholdsReproduced:true,
    fittedModels:Object.fromEntries(Object.entries(calibrationModels).map(([k,v])=>[k,makeModelReport(v)])),
    stationary,events,auc,candidateSummary,
    acceptancePolicy:{
      stationaryFalseAlarmUpper95Max:.05,preOnsetFalseAlarmUpper95Max:.05,
      recallFloors:M15_CONTROLLED_RECALL_FLOORS,restrictedMeanDelayUpper95Max:60,
      allContextAllNuisanceAllRegime:true,noPooledAverageSubstitution:true,
      parametersFrozenBeforeConfirmation:true
    },
    conclusion:{
      softwareExecutionComplete:true,
      scientificAcceptance:candidateSummary.some(x=>x.allStrataPass)?'candidate-passes-synthetic-gates':'no-candidate-passes-all-synthetic-gates',
      candidateSelectionPerformed:false,promotionAuthorized:false,
      productionDetectorChanged:false,plannerRuntimeIntegration:false,
      realWorldPerformanceClaim:false
    },
    limitations:[
      'Synthetic categorical generator only; not evidence of real-world or AGI capability.',
      'The alternative predictive family is an equal-weight mixture over the five predeclared simulated event regimes; nuisance distributions are pooled during fitting.',
      'BOCPD treats missing categories as missing-at-random and does not separately score missingness; missingness-only performance is reported as a limitation.',
      'Confidence intervals are marginal by stratum, not simultaneous family-wise intervals.',
      'The unpaired equal-exposure AUC is descriptive and is not a causal estimate.',
      'No blind or reserved final-test seed was accessed.'
    ]
  };
}
export function writeControlledSequentialEvidenceReport(path=resolve('artifacts/m15-3-6g1e2-5-7e-controlled-evaluation.json')) {
  const report=runControlledSequentialEvidenceEvaluation();
  mkdirSync(dirname(path),{recursive:true});
  writeFileSync(path,JSON.stringify(report,null,2)+'\n');
  return report;
}
