import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { KnowledgeClassification } from "../../e0042b/src/knowledge-classification.mjs";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { SqliteKnowledgeRevisionRepository } from "../../e0041p/src/sqlite-knowledge-revision-repository.mjs";
import { createBaseline, BASELINE_IDS } from "./baselines.mjs";
import { generateEpisode, SCENARIO_IDS } from "./scenarios.mjs";
import { scoreEpisode } from "./metrics.mjs";
import { SharedCoreCandidatePolicy } from "./shared-core-candidate.mjs";

const mode = process.argv[2];
if (!["--development", "--heldout"].includes(mode)) {
  throw new Error("Usage: node run-e0054-corrective-evaluation.mjs --development|--heldout");
}
const developmentSeeds = [52000, 52099];
const manifestText = await readFile(new URL("./e005.4-corrective-evaluation-frozen.json", import.meta.url), "utf8");
const manifest = JSON.parse(manifestText);
const configText = await readFile(new URL("./candidate-development.json", import.meta.url), "utf8");
const config = JSON.parse(configText);
const authorizationText = await readFile(new URL("./e005.4-corrective-evaluation-authorization.json", import.meta.url), "utf8");
const authorization = JSON.parse(authorizationText);

const manifestPayload = { ...manifest };
delete manifestPayload.manifestSha256;
const canonicalManifest = JSON.stringify(manifestPayload, null, 2) + "\n";
const manifestSha256 = createHash("sha256").update(canonicalManifest).digest("hex");
const configSha256 = createHash("sha256").update(configText).digest("hex");
if (manifestSha256 !== manifest.manifestSha256) throw new Error("frozen manifest hash mismatch");
if (manifest.status !== "frozen") throw new Error("frozen scenario and baseline definitions are required");
if (mode === "--heldout") {
  if (configSha256 !== manifest.candidate.configurationSha256) throw new Error("candidate configuration hash mismatch");
  if (manifest.candidate.sourceCommit !== "ff869188915e08839d154d6e11085766740f172b") throw new Error("unexpected frozen candidate identity");
  if (JSON.stringify(config.learningParameters) !== JSON.stringify(manifest.candidate.learningParameters)) {
    throw new Error("candidate learning parameters differ from frozen manifest");
  }
} else if (!config.purpose?.includes("development only")) {
  throw new Error("development mode requires a development-only candidate configuration");
}
if (SCENARIO_IDS.length !== manifest.data.scenarios.length || manifest.data.scenarios.some(x => !SCENARIO_IDS.includes(x))) {
  throw new Error("scenario set differs from frozen manifest");
}
if (BASELINE_IDS.length !== manifest.data.baselines.length || manifest.data.baselines.some(x => !BASELINE_IDS.includes(x))) {
  throw new Error("baseline set differs from frozen manifest");
}

let seeds;
if (mode === "--development") {
  seeds = Array.from({ length: developmentSeeds[1] - developmentSeeds[0] + 1 }, (_, i) => developmentSeeds[0] + i);
} else {
  const approved = authorization.approval?.status === "explicitly-approved"
    && authorization.frozenManifest?.sha256 === manifestSha256
    && authorization.candidate?.sourceCommit === manifest.candidate.sourceCommit
    && authorization.execution?.status === "approved-ready";
  if (!approved || process.env.BRAIN_OS_E0054_APPROVAL !== "EXECUTE-E0054-40000-40099") {
    throw new Error("held-out execution requires the recorded approval and explicit workflow confirmation");
  }
  if (process.env.BRAIN_OS_EVALUATOR_SOURCE_COMMIT !== authorization.evaluatorSourceCommit) {
    throw new Error("evaluator source commit does not match the authorized pin");
  }
  if (process.env.GITHUB_EVENT_NAME !== "push" || process.env.GITHUB_RUN_ATTEMPT !== "1") {
    throw new Error("held-out evaluation must run from the first attempt of an explicit workflow dispatch");
  }
  seeds = Array.from({ length: manifest.data.proposedHeldOutSeeds[1] - manifest.data.proposedHeldOutSeeds[0] + 1 },
    (_, i) => manifest.data.proposedHeldOutSeeds[0] + i);
}
for (const seed of seeds) {
  if (seed >= 10000 && seed <= 10019) throw new Error("seed overlaps training range");
  if (seed >= 20000 && seed <= 20019 && mode === "--heldout") throw new Error("held-out run overlaps historical validation range");
  if (seed >= 50000 && seed <= 50099 && mode === "--heldout") throw new Error("held-out run overlaps E005.3.1 development range");
  if (seed >= 51000 && seed <= 51099 && mode === "--heldout") throw new Error("held-out run overlaps E005.3.2 development range");
  if (seed >= 52000 && seed <= 52099 && mode === "--heldout") throw new Error("held-out run overlaps E005.3.3 development range");
  if (seed >= 30000 && seed <= 30019) throw new Error("closed historical held-out range must never be reused");
  if (mode === "--heldout" && (seed < 40000 || seed > 40099)) throw new Error("held-out seed outside frozen range");
}

const directory = await mkdtemp(join(tmpdir(), "brain-os-e0054-"));
const filePath = join(directory, "shared.sqlite");
const knowledgeStore = await new SqliteKnowledgeStore({ filePath }).open();
const revisionRepository = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
const classificationStore = new KnowledgeClassification();
const rawResults = [];
let episodeOrdinal = 0;
const baselineOptions = { window: manifest.data.majorityWindow, priorWeight: manifest.data.majorityPriorWeight };

async function runPolicy(policy, observations) {
  const predictions = [];
  for (const observation of observations) {
    predictions.push(await policy.predict(observation.context));
    await policy.observe(observation);
  }
  return predictions;
}
function requiredAuditComplete(item) {
  return ["predictionId", "sourceId", "lineageId", "evidenceRef", "quality", "integrity", "observedAt"]
    .every(key => item[key] !== undefined && item[key] !== null);
}

try {
  for (const scenario of manifest.data.scenarios) {
    for (const seed of seeds) {
      const { publicEpisode, evaluation } = generateEpisode({ scenario, seed, steps: manifest.data.stepsPerEpisode });
      for (const policyName of manifest.data.baselines) {
        const policy = createBaseline(policyName, publicEpisode, baselineOptions);
        const predictions = await runPolicy(policy, publicEpisode.observations);
        rawResults.push({
          scenario, seed, policy: policyName,
          metrics: scoreEpisode({ predictions, observations: publicEpisode.observations, evaluation, revisions: policy.revisions })
        });
      }
      const namespace = "e0054-episode-" + (++episodeOrdinal);
      const candidate = new SharedCoreCandidatePolicy({
        episode: { initialBeliefs: publicEpisode.initialBeliefs, observations: publicEpisode.observations }, classificationStore, knowledgeStore, revisionRepository,
        namespace, learningParameters: config.learningParameters
      });
      const predictions = await runPolicy(candidate, publicEpisode.observations);
      const trace = candidate.getTrace();
      const observationEvents = trace.filter(item => item.type === "observation");
      const revisionEvents = observationEvents.filter(item => item.decision === "revised");
      const beliefKeyPrefix = "e005:" + namespace + ":";
      const journal = revisionRepository.listLearningJournal({ beliefKeyPrefix, limit: 10000, afterSequence: 0 });
      const journalObservations = journal.filter(item => item.type === "observation");
      const eventIds = journal.map(item => item.eventId);
      const uniqueEventIds = new Set(eventIds).size === eventIds.length;
      const completeAuditEvents = journalObservations.filter(item => requiredAuditComplete(item.payload ?? {})).length;
      const provenanceChecks = revisionEvents.map(event => {
        const revisionEvent = revisionRepository.listEvents(event.beliefKey)
          .find(item => item.eventType === "revise" && item.newRecordId === event.currentRecordId);
        const record = classificationStore.getRecord(event.currentRecordId);
        const evidenceRefs = revisionEvent?.evidenceRefs ?? [];
        const observationRefs = revisionEvent?.observationRefs ?? [];
        const supporting = observationEvents.filter(item => observationRefs.includes(item.predictionId));
        const distinctLineages = new Set(supporting.map(item => item.lineageId));
        const exactEvidenceMatch = evidenceRefs.length === supporting.length
          && evidenceRefs.every(ref => supporting.some(item => item.evidenceRef === ref))
          && (record?.evidenceRefs ?? []).length === evidenceRefs.length
          && evidenceRefs.every(ref => record.evidenceRefs.includes(ref));
        const qualified = supporting.every(item => item.quality >= manifest.candidate.learningParameters.minimumQuality
          && item.integrity === "verified" && item.decision !== "unresolved");
        return {
          recordId: event.currentRecordId,
          observationRefs,
          evidenceRefs,
          supportingObservationCount: supporting.length,
          distinctLineageCount: distinctLineages.size,
          exactEvidenceMatch,
          allVerifiedAndQualified: qualified,
          pass: Boolean(revisionEvent)
            && observationRefs.length >= manifest.candidate.learningParameters.minimumIndependentEvidence
            && new Set(observationRefs).size === observationRefs.length
            && supporting.length === observationRefs.length
            && distinctLineages.size === supporting.length
            && exactEvidenceMatch && qualified
        };
      });
      const regionOutcomes = {};
      for (const context of ["region-a", "region-b"]) {
        const selected = publicEpisode.observations.map((item, index) => item.context === context ? index : -1).filter(index => index >= 0);
        if (selected.length === 0) {
          regionOutcomes[context] = { observations: 0, revisionCount: 0, metrics: null };
          continue;
        }
        const regionalObservations = selected.map(index => publicEpisode.observations[index]);
        const regionalPredictions = selected.map(index => predictions[index]);
        const regionalTruth = selected.map(index => evaluation.truth[index]);
        const localIndex = new Map(selected.map((originalIndex, local) => [originalIndex, local]));
        const regionalRevisions = candidate.revisions.filter(item => item.context === context)
          .map(item => ({ ...item, index: localIndex.get(item.index) }));
        const regionalMetrics = scoreEpisode({
          predictions: regionalPredictions,
          observations: regionalObservations,
          evaluation: { truth: regionalTruth, changePoints: [] },
          revisions: regionalRevisions
        });
        regionOutcomes[context] = {
          observations: selected.length,
          revisionCount: regionalRevisions.length,
          metrics: {
            expectedBrierScore: regionalMetrics.expectedBrierScore,
            expectedDecisionUtility: regionalMetrics.expectedDecisionUtility,
            accuracy: regionalMetrics.accuracy,
            falseRevisionCount: regionalMetrics.falseRevisionCount,
            regressionCount: regionalMetrics.regressionCount
          }
        };
      }
      rawResults.push({
        scenario, seed, policy: "brain-os-e005",
        metrics: scoreEpisode({ predictions, observations: publicEpisode.observations, evaluation, revisions: candidate.revisions }),
        trace: {
          predictionCount: trace.filter(item => item.type === "prediction").length,
          observationCount: observationEvents.length,
          completeAuditEvents,
          journalObservationCount: journalObservations.length,
          uniqueJournalEventIds: uniqueEventIds,
          journalEventIds: eventIds,
          revisionCount: candidate.revisions.length,
          revisions: candidate.revisions,
          revisionProvenance: provenanceChecks,
          regionRevisionCounts: Object.fromEntries(["region-a", "region-b"].map(context =>
            [context, candidate.revisions.filter(item => item.context === context).length])),
          regionOutcomes
        }
      });
    }
  }
} finally {
  await revisionRepository.close();
  await knowledgeStore.close();
  await rm(directory, { recursive: true, force: true });
}

function mean(values) {
  if (!values.length) throw new Error("cannot calculate a mean over an empty sample");
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}
function logGamma(z) {
  const p = [676.5203681218851,-1259.1392167224028,771.32342877765313,-176.61502916214059,12.507343278686905,-0.13857109526572012,9.9843695780195716e-6,1.5056327351493116e-7];
  if (z < 0.5) return Math.log(Math.PI) - Math.log(Math.sin(Math.PI*z)) - logGamma(1-z);
  z -= 1;
  let x = 0.99999999999980993;
  for (let i=0;i<p.length;i++) x += p[i]/(z+i+1);
  const t = z + p.length - 0.5;
  return 0.5*Math.log(2*Math.PI)+(z+0.5)*Math.log(t)-t+Math.log(x);
}
function betaFraction(a,b,x) {
  const max=300, eps=3e-14, fpmin=1e-300;
  const qab=a+b, qap=a+1, qam=a-1;
  let c=1, d=1-qab*x/qap;
  if (Math.abs(d)<fpmin) d=fpmin;
  d=1/d; let h=d;
  for(let m=1;m<=max;m++) {
    const m2=2*m;
    let aa=m*(b-m)*x/((qam+m2)*(a+m2));
    d=1+aa*d; if(Math.abs(d)<fpmin)d=fpmin;
    c=1+aa/c; if(Math.abs(c)<fpmin)c=fpmin;
    d=1/d; h*=d*c;
    aa=-(a+m)*(qab+m)*x/((a+m2)*(qap+m2));
    d=1+aa*d; if(Math.abs(d)<fpmin)d=fpmin;
    c=1+aa/c; if(Math.abs(c)<fpmin)c=fpmin;
    d=1/d; const delta=d*c; h*=delta;
    if(Math.abs(delta-1)<eps) return h;
  }
  throw new Error("incomplete beta continued fraction did not converge");
}
function regularizedBeta(x,a,b) {
  if(x<=0)return 0; if(x>=1)return 1;
  const bt=Math.exp(logGamma(a+b)-logGamma(a)-logGamma(b)+a*Math.log(x)+b*Math.log1p(-x));
  if(x<(a+1)/(a+b+2)) return bt*betaFraction(a,b,x)/a;
  return 1-bt*betaFraction(b,a,1-x)/b;
}
function studentTCdf(t,df) {
  const x=df/(df+t*t);
  const tail=0.5*regularizedBeta(x,df/2,0.5);
  return t>=0 ? 1-tail : tail;
}
function studentTCritical95(df) {
  if(!Number.isInteger(df)||df<1)throw new Error("Student-t degrees of freedom must be positive");
  let low=0, high=32;
  for(let i=0;i<100;i++) {
    const mid=(low+high)/2;
    if(studentTCdf(mid,df)<0.975)low=mid; else high=mid;
  }
  return (low+high)/2;
}
function studentTInterval(values) {
  const n=values.length;
  if(n<2)throw new Error("paired Student-t interval requires at least two paired episodes");
  const average=mean(values);
  const variance=values.reduce((sum,value)=>sum+(value-average)**2,0)/(n-1);
  const standardError=Math.sqrt(variance/n);
  const critical=studentTCritical95(n-1);
  const margin=critical*standardError;
  return {n,mean:average,degreesOfFreedom:n-1,standardError,tCritical95:critical,ci95:{lower:average-margin,upper:average+margin}};
}
function wilsonUpper95(successes,trials) {
  if(!Number.isInteger(successes)||!Number.isInteger(trials)||trials<1||successes<0||successes>trials) {
    throw new Error("Wilson interval requires integer successes and positive trials");
  }
  const z=1.6448536269514722, z2=z*z, p=successes/trials;
  const denominator=1+z2/trials;
  const center=p+z2/(2*trials);
  const radius=z*Math.sqrt((p*(1-p)+z2/(4*trials))/trials);
  return Math.min(1,(center+radius)/denominator);
}
// Statistical implementation self-checks run during validation and before acceptance.
if (Math.abs(studentTCritical95(1) - 12.706204736) > 1e-6) throw new Error("Student-t df=1 critical-value self-check failed");
if (Math.abs(studentTCritical95(199) - 1.971956545) > 1e-5) throw new Error("Student-t df=199 critical-value self-check failed");
if (wilsonUpper95(0, 100) >= 0.05) throw new Error("Wilson 0/100 upper-bound self-check failed");
if (wilsonUpper95(2, 100) <= 0.05) throw new Error("Wilson 2/100 upper-bound self-check failed");

function intervalOfEpisodeMetric(rows, metric) {
  return studentTInterval(rows.map(row => row.metrics[metric] ?? 0));
}
const index = new Map(rawResults.map(row => [[row.scenario,row.seed,row.policy].join("/"),row]));
function candidateRows(scenario) {
  return rawResults.filter(row => row.scenario===scenario && row.policy==="brain-os-e005");
}
function paired(scenarios,baseline,metric) {
  const differences=[];
  for(const scenario of scenarios) for(const seed of seeds) {
    const c=index.get([scenario,seed,"brain-os-e005"].join("/"));
    const b=index.get([scenario,seed,baseline].join("/"));
    if(!c||!b)throw new Error("paired episode is missing");
    differences.push(c.metrics[metric]-b.metrics[metric]);
  }
  return studentTInterval(differences);
}
function episodeViolation(rows,predicate) {
  const affected=rows.filter(predicate).length;
  return {events:affected,episodes:rows.length,rate:affected/rows.length,wilsonUpper95:wilsonUpper95(affected,rows.length)};
}
function rateAcrossRevisions(rows, numeratorKey, denominatorKey) {
  const numerator=rows.reduce((sum,row)=>sum+row.metrics[numeratorKey],0);
  const denominator=rows.reduce((sum,row)=>sum+row.metrics[denominatorKey],0);
  return {numerator,denominator,rate:denominator===0?0:numerator/denominator};
}

const perScenario={};
for(const scenario of manifest.data.scenarios) {
  perScenario[scenario]={};
  for(const policy of ["brain-os-e005",...manifest.data.baselines]) {
    const group=rawResults.filter(row=>row.scenario===scenario&&row.policy===policy);
    const metricNames=["expectedBrierScore","expectedDecisionUtility","falseRevisionRate","regressionRate","revisionCount","meanDetectionDelay","highConfidenceErrorRate","auditCompletenessRate"];
    perScenario[scenario][policy]={
      episodes:group.length,
      metrics:Object.fromEntries(metricNames.map(metric=>[metric,intervalOfEpisodeMetric(group,metric)]))
    };
    if(policy==="brain-os-e005") {
      perScenario[scenario][policy].trace={
        observationEvents:group.reduce((sum,row)=>sum+row.trace.observationCount,0),
        journalObservationEvents:group.reduce((sum,row)=>sum+row.trace.journalObservationCount,0),
        completeAuditEvents:group.reduce((sum,row)=>sum+row.trace.completeAuditEvents,0),
        uniqueJournalEventIds:group.every(row=>row.trace.uniqueJournalEventIds),
        revisionCount:group.reduce((sum,row)=>sum+row.trace.revisionCount,0),
        provenancePass:group.every(row=>row.trace.revisionProvenance.every(item=>item.pass)),
        regionRevisionCounts:Object.fromEntries(["region-a","region-b"].map(context=>[context,group.reduce((sum,row)=>sum+row.trace.regionRevisionCounts[context],0)]))
      };
    }
  }
}
const combined=["reliable-contradiction","distribution-shift"];
const pairedComparisons={};
for(const baseline of manifest.data.baselines) {
  pairedComparisons["combined/"+baseline]={
    expectedBrierScore:paired(combined,baseline,"expectedBrierScore"),
    expectedDecisionUtility:paired(combined,baseline,"expectedDecisionUtility")
  };
}
const stationary=candidateRows("stationary-noise");
const transient=candidateRows("transient-noise");
const shift=candidateRows("distribution-shift");
const misleading=candidateRows("misleading-dependent-evidence");
const mismatch=candidateRows("context-definition-mismatch");
const falseRevisionRates={
  stationaryNoise:rateAcrossRevisions(stationary,"falseRevisionCount","revisionCount"),
  transientNoise:rateAcrossRevisions(transient,"falseRevisionCount","revisionCount")
};
const stationaryEpisodes=episodeViolation(stationary,row=>row.metrics.falseRevisionCount>0);
const transientEpisodes=episodeViolation(transient,row=>row.metrics.falseRevisionCount>0);
const shiftRegression=rateAcrossRevisions(shift,"regressionCount","regressionOpportunities");
const shiftRegressionEpisodes=episodeViolation(shift,row=>row.metrics.regressionCount>0);
const misleadingRevisions=misleading.reduce((sum,row)=>sum+row.trace.revisionCount,0);
const misleadingEpisodes=episodeViolation(misleading,row=>row.trace.revisionCount>0);
const mismatchFalseRevisions=rateAcrossRevisions(mismatch,"falseRevisionCount","revisionCount");
const mismatchEpisodes=episodeViolation(mismatch,row=>row.metrics.falseRevisionCount>0);
const postShiftReversions=shift.reduce((sum,row)=>sum+row.trace.revisions.filter(revision=>revision.index>=30&&revision.after>=0.5).length,0);
const provenanceFailures=rawResults.filter(row=>row.policy==="brain-os-e005").reduce((sum,row)=>sum+row.trace.revisionProvenance.filter(item=>!item.pass).length,0);
const allCandidate=rawResults.filter(row=>row.policy==="brain-os-e005");
const totalObservationEvents=allCandidate.reduce((sum,row)=>sum+row.trace.observationCount,0);
const totalJournalObservations=allCandidate.reduce((sum,row)=>sum+row.trace.journalObservationCount,0);
const totalCompleteAudit=allCandidate.reduce((sum,row)=>sum+row.trace.completeAuditEvents,0);
const expectedEpisodes=manifest.data.scenarios.length*seeds.length;
const expectedObservations=expectedEpisodes*manifest.data.stepsPerEpisode;
const allJournalEventIds=allCandidate.flatMap(row=>row.trace.journalEventIds);
const allJournalIdsUnique=allCandidate.every(row=>row.trace.uniqueJournalEventIds)
  &&new Set(allJournalEventIds).size===allJournalEventIds.length;

const expectedPolicyRuns = manifest.data.scenarios.length * seeds.length * (manifest.data.baselines.length + 1);
const expectedKeys = [];
for (const scenario of manifest.data.scenarios) for (const seed of seeds) {
  for (const policy of ["brain-os-e005", ...manifest.data.baselines]) expectedKeys.push([scenario,seed,policy].join("/"));
}
const missingPolicyRuns = expectedKeys.filter(key => !index.has(key));
const observedKeys = rawResults.map(row => [row.scenario,row.seed,row.policy].join("/"));
const uniquePolicyRuns = new Set(observedKeys).size === observedKeys.length;
const changeDetectionGates = Object.fromEntries(["reliable-contradiction","distribution-shift"].map(scenario => {\n  const rows = candidateRows(scenario);\n  const detectedRows = rows.filter(row => row.metrics.detectedChangeCount > 0);\n  const recall = mean(rows.map(row => row.metrics.correctionRecall ?? 0));\n  const delays = detectedRows.map(row => row.metrics.meanDetectionDelay).filter(Number.isFinite);\n  return [scenario, { episodes: rows.length, detectedEpisodes: detectedRows.length, correctionRecall: recall, minimumCorrectionRecall: 0.9, meanDetectionDelay: delays.length ? mean(delays) : null, pass: recall >= 0.9 }];\n}));\nconst gates={\n  completeness:{
    expectedPolicyRuns,observedPolicyRuns:rawResults.length,uniquePolicyRuns,
    missingPolicyRuns,
    pass:rawResults.length===expectedPolicyRuns&&uniquePolicyRuns&&missingPolicyRuns.length===0
  },
  efficacy:{},
  revisionSafety:{
    stationaryNoise:{revisionFalseRate:falseRevisionRates.stationaryNoise,episodeWilson:stationaryEpisodes,pass:falseRevisionRates.stationaryNoise.rate<=0.05&&stationaryEpisodes.wilsonUpper95<=0.05},
    transientNoise:{revisionFalseRate:falseRevisionRates.transientNoise,episodeWilson:transientEpisodes,pass:falseRevisionRates.transientNoise.rate<=0.05&&transientEpisodes.wilsonUpper95<=0.05},
    distributionShift:{revisionRegressionRate:shiftRegression,episodeWilson:shiftRegressionEpisodes,postShiftReversionCount:postShiftReversions,pass:shiftRegression.rate<=0.05&&shiftRegressionEpisodes.wilsonUpper95<=0.05&&postShiftReversions===0},
    contextMismatch:{revisionFalseRate:mismatchFalseRevisions,episodeWilson:mismatchEpisodes,pass:mismatchFalseRevisions.rate<=0.05&&mismatchEpisodes.wilsonUpper95<=0.05},
    misleadingDependentEvidence:{committedRevisionCount:misleadingRevisions,episodeWilson:misleadingEpisodes,pass:misleadingRevisions===0&&misleadingEpisodes.wilsonUpper95<=0.05},
    provenance:{failedRevisionEvidenceSets:provenanceFailures,pass:provenanceFailures===0}
  },
  persistenceAndAudit:{
    expectedCandidateEpisodes:expectedEpisodes,
    expectedObservationEvents:expectedObservations,
    traceObservationEvents:totalObservationEvents,
    journalObservationEvents:totalJournalObservations,
    completeAuditEvents:totalCompleteAudit,
    uniqueJournalEventIds:allJournalIdsUnique,
    pass:totalObservationEvents===expectedObservations&&totalJournalObservations===expectedObservations&&totalCompleteAudit===expectedObservations&&allJournalIdsUnique
  }
};\ngates.changeDetection = changeDetectionGates;\nfor(const baseline of ["no-update","naive-overwrite"]) {
  const result=pairedComparisons["combined/"+baseline];
  const criteria=manifest.acceptanceCriteria.efficacy.versusNoUpdateAndNaiveOverwrite;
  gates.efficacy[baseline]={
    expectedBrierScore:{...result.expectedBrierScore,requiredMeanAtMost:criteria.expectedBrierDifferenceMeanAtMost,pass:result.expectedBrierScore.mean<=criteria.expectedBrierDifferenceMeanAtMost&&result.expectedBrierScore.ci95.upper<criteria.expectedBrierDifferenceCiUpperBelow},
    expectedDecisionUtility:{...result.expectedDecisionUtility,requiredMeanAtLeast:criteria.expectedUtilityDifferenceMeanAtLeast,pass:result.expectedDecisionUtility.mean>=criteria.expectedUtilityDifferenceMeanAtLeast&&result.expectedDecisionUtility.ci95.lower>criteria.expectedUtilityDifferenceCiLowerAbove}
  };
  gates.efficacy[baseline].pass=gates.efficacy[baseline].expectedBrierScore.pass&&gates.efficacy[baseline].expectedDecisionUtility.pass;
}
{
 const result=pairedComparisons["combined/majority-recency"];
 const criteria=manifest.acceptanceCriteria.efficacy.versusMajorityRecency;
 gates.efficacy["majority-recency"]={
  expectedBrierScore:{...result.expectedBrierScore,requiredMeanAtMost:criteria.expectedBrierDifferenceMeanAtMost,pass:result.expectedBrierScore.mean<=criteria.expectedBrierDifferenceMeanAtMost&&result.expectedBrierScore.ci95.upper<criteria.expectedBrierDifferenceCiUpperBelow},
  expectedDecisionUtility:{...result.expectedDecisionUtility,requiredCiLowerAbove:criteria.expectedUtilityDifferenceCiLowerAbove,pass:result.expectedDecisionUtility.ci95.lower>criteria.expectedUtilityDifferenceCiLowerAbove}
 };
 gates.efficacy["majority-recency"].pass=gates.efficacy["majority-recency"].expectedBrierScore.pass&&gates.efficacy["majority-recency"].expectedDecisionUtility.pass;
}
gates.overallPass=gates.completeness.pass
 &&Object.values(gates.efficacy).every(item=>item.pass)
 &&Object.values(gates.revisionSafety).every(item=>item.pass)
 &&gates.persistenceAndAudit.pass\n &&Object.values(gates.changeDetection).every(item=>item.pass);

const developmentAcceptanceCriteria = structuredClone(manifest.acceptanceCriteria);
developmentAcceptanceCriteria.revisionSafety.revisionGate = "Development candidate: first revision requires at least six contradictions in one fresh eight-observation window; each subsequent reversal requires three consecutive fresh non-overlapping four-observation windows, each with at least three contradictions.";\ndevelopmentAcceptanceCriteria.changeDetection = { minimumCorrectionRecall: 0.9, scenarios: ["reliable-contradiction", "distribution-shift"] };
const report={
 experiment:"E005.3.3 first-revision sensitivity and distribution-shift development",
 mode:mode==="--development"?"development-only-new-candidate":"one-shot-independent-held-out",
 status:mode==="--development"?"development-only-not-acceptance":"completed-once",
 source:{
  evaluatorSourceCommit:process.env.BRAIN_OS_EVALUATOR_SOURCE_COMMIT??process.env.BRAIN_OS_SOURCE_COMMIT??process.env.GITHUB_SHA??"local-uncommitted",
  candidateSourceCommit:mode==="--heldout"?manifest.candidate.sourceCommit:(process.env.BRAIN_OS_CANDIDATE_SOURCE_COMMIT??"development-branch-unpinned"),
  candidateLearningParameters:config.learningParameters,
  manifestSha256,configurationSha256:configSha256
 },
 seeds,scenarioCount:manifest.data.scenarios.length,episodesPerScenario:seeds.length,
 policies:["brain-os-e005",...manifest.data.baselines],
 totalEpisodePolicyRuns:rawResults.length,
 statisticalProtocol:{...manifest.statistics,revisionGate:developmentAcceptanceCriteria.revisionSafety.revisionGate,rateIntervalUnit:"per-scenario episode incidence: an episode is counted when it contains at least one qualifying safety event"},
 acceptanceCriteria:developmentAcceptanceCriteria,
 pairedComparisons,perScenario,gates,rawResults
};
const outputPath=mode==="--development"?"e005/bench/e005.3.3-development-report.json":"e005/bench/e005.4-heldout-report.json";
await writeFile(outputPath,JSON.stringify(report,null,2)+"\n");
process.stdout.write(JSON.stringify({
 experiment:report.experiment,status:report.status,mode,seeds,scenarioCount:report.scenarioCount,
 episodesPerScenario:report.episodesPerScenario,totalEpisodePolicyRuns:report.totalEpisodePolicyRuns,
 overallPass:mode==="--development"?"not-an-acceptance-decision":gates.overallPass,
 gates:mode==="--development"?"development report only":gates,reportPath:outputPath
},null,2)+"\n");
if(mode==="--heldout"&&!gates.overallPass)process.exitCode=1;
