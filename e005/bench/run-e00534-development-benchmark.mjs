import { createHash } from "node:crypto";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { KnowledgeClassification } from "../../e0042b/src/knowledge-classification.mjs";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { SqliteKnowledgeRevisionRepository } from "../../e0041p/src/sqlite-knowledge-revision-repository.mjs";
import { createBaseline, BASELINE_IDS } from "./baselines.mjs";
import { generateEpisode, SCENARIO_IDS } from "./scenarios.mjs";
import { scoreEpisode } from "./metrics.mjs";
import { SharedCoreCandidatePolicy } from "./shared-core-candidate.mjs";
import { pageHinkleySignals, fixedWindowSignals, scoreDetectionSignals } from "./drift-evaluation.mjs";

const manifestText = await readFile(new URL("./e005.3.4-development-manifest.json", import.meta.url), "utf8");
const manifest = JSON.parse(manifestText);
const configText = await readFile(new URL("./candidate-sequential-development.json", import.meta.url), "utf8");
const config = JSON.parse(configText);
const manifestSha256 = createHash("sha256").update(manifestText).digest("hex");
const configSha256 = createHash("sha256").update(configText).digest("hex");
if (manifest.status !== "development-only" || manifest.executionAllowed !== true) {
  throw new Error("a development-only manifest is required");
}
if (JSON.stringify(manifest.data.scenarios) !== JSON.stringify(SCENARIO_IDS)) {
  throw new Error("scenario set differs from the E005.3.4 development manifest");
}
if (JSON.stringify(manifest.data.baselines) !== JSON.stringify(BASELINE_IDS)) {
  throw new Error("baseline set differs from the E005.3.4 development manifest");
}
const smokeMode = process.env.BRAIN_OS_E00534_SMOKE === "1";
const [firstSeed, lastSeed] = smokeMode ? [9000, 9000] : manifest.data.developmentSeeds;
if (!Number.isInteger(firstSeed) || !Number.isInteger(lastSeed) || firstSeed > lastSeed) {
  throw new Error("invalid development seed range");
}
const closedRanges = manifest.guardrails.permanentlyClosedRanges;
// A dry-run validates the manifest and runner wiring only. It must remain
// possible after the configured development range is consumed and closed.
if (process.env.BRAIN_OS_E00534_DRY_RUN !== "1") {
  for (let seed = firstSeed; seed <= lastSeed; seed += 1) {
    if (closedRanges.some(([start, end]) => seed >= start && seed <= end)) {
      throw new Error("development seed overlaps a permanently closed range: " + seed);
    }
  }
}
if (!smokeMode && (firstSeed !== 55000 || lastSeed !== 55099)) {
  throw new Error("this development runner is pinned to approved fresh seeds 55000–55099");
}
if (process.env.BRAIN_OS_E00534_DRY_RUN !== "1" && !smokeMode
    && JSON.stringify(manifest.guardrails.reservedDevelopmentRanges) !== JSON.stringify([[55000, 55099]])) {
  throw new Error("the fresh E005.3.4 development range must be explicitly reserved in the manifest");
}
const expectedPolicyEpisodes = manifest.data.scenarios.length
  * (lastSeed - firstSeed + 1) * (manifest.data.baselines.length + 2);
if (!smokeMode && manifest.data.expectedPolicyEpisodes !== expectedPolicyEpisodes) {
  throw new Error("development manifest policy-episode count is inconsistent");
}
if (!smokeMode && process.env.GITHUB_EVENT_NAME === "push"
    && process.env.GITHUB_RUN_ATTEMPT !== "1") {
  throw new Error("the reserved E005.3.4 development seed range may run only on the first workflow attempt");
}
if (process.env.BRAIN_OS_E00534_DRY_RUN === "1") {
  process.stdout.write(JSON.stringify({
    dryRun: true, experiment: manifest.experiment, seedRange: [firstSeed, lastSeed],
    scenarios: manifest.data.scenarios, policyCount: manifest.data.baselines.length + 2,
    expectedPolicyEpisodes, manifestSha256, configSha256
  }, null, 2) + "\\n");
  process.exit(0);
}

const directory = await mkdtemp(join(tmpdir(), "brain-os-e00534-"));
const filePath = join(directory, "shared.sqlite");
const knowledgeStore = await new SqliteKnowledgeStore({ filePath }).open();
const revisionRepository = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
const classificationStore = new KnowledgeClassification();
const rawResults = [];
let episodeOrdinal = 0;
let currentEvaluation = null;

async function runBaseline(policyName, publicEpisode) {
  const policy = createBaseline(policyName, publicEpisode, {
    window: manifest.data.majorityWindow,
    priorWeight: manifest.data.majorityPriorWeight
  });
  const predictions = [];
  for (const observation of publicEpisode.observations) {
    predictions.push(await policy.predict(observation.context));
    await policy.observe(observation);
  }
  return {
    policy: policyName,
    metrics: scoreEpisode({ predictions, observations: publicEpisode.observations, evaluation: currentEvaluation, revisions: policy.revisions })
  };
}

function requiredAuditComplete(item) {
  return ["predictionId", "sourceId", "lineageId", "evidenceRef", "quality", "integrity", "observedAt"]
    .every(key => item[key] !== undefined && item[key] !== null);
}

function revisionChangeDetection(revisions, evaluation) {
  const verifiedRevisions = revisions.filter(item => {
    const truth = evaluation.truth[item.index];
    return truth && ((item.after >= 0.5) === (truth.probability >= 0.5));
  }).map(item => ({ index: item.index, direction: item.after >= item.before ? "belief-increase" : "belief-decrease" }));
  return scoreDetectionSignals(verifiedRevisions, evaluation.changePoints);
}

async function runCandidate(publicEpisode, mode) {
  const ordinal = ++episodeOrdinal;
  const enabled = mode === "bidirectional-page-hinkley";
  const namespace = "e00534-episode-" + ordinal + (enabled ? "-detector" : "-control");
  const candidate = new SharedCoreCandidatePolicy({
    episode: { initialBeliefs: publicEpisode.initialBeliefs, observations: publicEpisode.observations },
    classificationStore, knowledgeStore, revisionRepository, namespace,
    learningParameters: config.learningParameters,
    driftDetectorOptions: config.driftDetectorOptions,
    driftDetectionEnabled: enabled
  });
  const predictions = [];
  for (const observation of publicEpisode.observations) {
    predictions.push(await candidate.predict(observation.context));
    await candidate.observe(observation);
  }
  const trace = candidate.getTrace();
  const observationEvents = trace.filter(item => item.type === "observation");
  const beliefKeyPrefix = "e005:" + namespace + ":";
  const journal = revisionRepository.listLearningJournal({ beliefKeyPrefix, limit: 10000, afterSequence: 0 });
  const eventIds = journal.map(item => item.eventId);
  const uniqueJournalEventIds = new Set(eventIds).size === eventIds.length;
  const journalObservations = journal.filter(item => item.type === "observation");
  const completeAuditEvents = journalObservations.filter(item => requiredAuditComplete(item.payload ?? {})).length;
  const revisionProvenance = observationEvents.filter(item => item.decision === "revised").map(item => {
    const revision = revisionRepository.listEvents(item.beliefKey)
      .find(event => event.eventType === "revise" && event.newRecordId === item.currentRecordId);
    const supporting = observationEvents.filter(event => revision?.observationRefs.includes(event.predictionId));
    const distinctLineages = new Set(supporting.map(event => event.lineageId));
    const record = classificationStore.getRecord(item.currentRecordId);
    const exactEvidenceMatch = Boolean(revision && record)
      && revision.evidenceRefs.length === supporting.length
      && revision.evidenceRefs.every(ref => supporting.some(event => event.evidenceRef === ref))
      && record.evidenceRefs.length === revision.evidenceRefs.length
      && revision.evidenceRefs.every(ref => record.evidenceRefs.includes(ref));
    return {
      recordId: item.currentRecordId,
      supportingObservationCount: supporting.length,
      distinctLineageCount: distinctLineages.size,
      exactEvidenceMatch,
      pass: Boolean(revision)
        && revision.observationRefs.length === supporting.length
        && distinctLineages.size === supporting.length
        && exactEvidenceMatch
        && supporting.every(event => event.quality >= config.learningParameters.minimumQuality
          && event.integrity === "verified" && event.decision !== "unresolved")
    };
  });
  const row = {
    policy: mode,
    metrics: scoreEpisode({ predictions, observations: publicEpisode.observations, evaluation: currentEvaluation, revisions: candidate.revisions }),
    revisionChangeDetection: revisionChangeDetection(candidate.revisions, currentEvaluation),
    detector: enabled ? {
      pageHinkley: scoreDetectionSignals(pageHinkleySignals(trace), currentEvaluation.changePoints),
      fixedWindow: scoreDetectionSignals(fixedWindowSignals(trace, config.fixedWindowOptions), currentEvaluation.changePoints)
    } : null,
    audit: {
      predictionCount: trace.filter(item => item.type === "prediction").length,
      observationCount: observationEvents.length,
      journalObservationCount: journalObservations.length,
      completeAuditEvents,
      auditCompletenessRate: journalObservations.length === 0 ? 1 : completeAuditEvents / journalObservations.length,
      uniqueJournalEventIds,
      journalEventCount: journal.length,
      revisionProvenancePass: revisionProvenance.every(event => event.pass),
      revisionProvenance
    },
    revisions: candidate.revisions
  };
  return row;
}

try {
  for (const scenario of manifest.data.scenarios) {
    for (let seed = firstSeed; seed <= lastSeed; seed += 1) {
      const { publicEpisode, evaluation } = generateEpisode({
        scenario, seed, steps: manifest.data.stepsPerEpisode
      });
      // Evaluator truth remains outside the policy call graph.
      currentEvaluation = evaluation;
      for (const policyName of manifest.data.baselines) {
        const baseline = await runBaseline(policyName, publicEpisode);
        rawResults.push({ scenario, seed, ...baseline });
      }
      const control = await runCandidate(publicEpisode, "e005-3.3-control");
      const detector = await runCandidate(publicEpisode, "bidirectional-page-hinkley");
      const revisionDecisionSignature = revisions => revisions.map(item => ({
        index: item.index, context: item.context, before: item.before, after: item.after,
        confirmationWindowContradictionCounts: item.confirmationWindowContradictionCounts,
        confirmationWindowEvidenceSize: item.confirmationWindowEvidenceSize,
        confirmationWindowsRequired: item.confirmationWindowsRequired,
        recentEvidenceWindowSize: item.recentEvidenceWindowSize,
        recentEvidenceContradictionCount: item.recentEvidenceContradictionCount
      }));
      // Compare decisions and gate metrics, not episode-specific IDs or source
      // references: control and detector runs intentionally have distinct provenance.
      const revisionsMatch = JSON.stringify(revisionDecisionSignature(control.revisions))
        === JSON.stringify(revisionDecisionSignature(detector.revisions));
      if (!revisionsMatch) {
        throw new Error("detector-only telemetry changed revision decisions for " + scenario + ":" + seed);
      }
      rawResults.push(
        { scenario, seed, ...control, controlAndDetectorRevisionDecisionsMatch: true },
        { scenario, seed, ...detector, controlAndDetectorRevisionDecisionsMatch: true }
      );
    }
  }
} finally {
  await revisionRepository.close();
  await knowledgeStore.close();
  await rm(directory, { recursive: true, force: true });
}

function mean(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}
function summarize(rows) {
  const byScenarioPolicy = new Map();
  for (const row of rows) {
    const key = row.scenario + "::" + row.policy;
    const items = byScenarioPolicy.get(key) ?? [];
    items.push(row);
    byScenarioPolicy.set(key, items);
  }
  return [...byScenarioPolicy.entries()].map(([key, items]) => {
    const [scenario, policy] = key.split("::");
    const revisionMetrics = items.map(item => item.revisionChangeDetection).filter(Boolean);
    const revisionChangePoints = revisionMetrics.reduce((sum, item) => sum + item.changePointCount, 0);
    const revisionDetectedChanges = revisionMetrics.reduce((sum, item) => sum + item.detectedChangeCount, 0);
    const revisionDelays = revisionMetrics.map(item => item.meanDetectionDelay).filter(Number.isFinite);
    const detectorRows = items.filter(item => item.detector);
    const summarizeDetector = detectorName => {
      const metrics = detectorRows.map(item => item.detector[detectorName]);
      const changePoints = metrics.reduce((sum, item) => sum + item.changePointCount, 0);
      const detected = metrics.reduce((sum, item) => sum + item.detectedChangeCount, 0);
      const falseChallengeEpisodes = metrics.filter(item => item.falseChallengeEpisode).length;
      const delays = metrics.map(item => item.meanDetectionDelay).filter(Number.isFinite);
      return {
        changePoints, detectedChangeCount: detected,
        detectionRecall: changePoints === 0 ? null : detected / changePoints,
        falseChallengeEpisodes,
        falseChallengeEpisodeRate: falseChallengeEpisodes / items.length,
        falseChallengeSignalCount: metrics.reduce((sum, item) => sum + item.falseChallengeCount, 0),
        meanDetectionDelay: mean(delays)
      };
    };
    return {
      scenario, policy, episodes: items.length,
      meanExpectedBrierScore: mean(items.map(item => item.metrics.expectedBrierScore)),
      meanExpectedDecisionUtility: mean(items.map(item => item.metrics.expectedDecisionUtility)),
      meanRevisionCount: mean(items.map(item => item.metrics.revisionCount)),
      revisionChangePoints,
      revisionDetectedChangeCount: revisionDetectedChanges,
      revisionDetectionRecall: revisionChangePoints === 0 ? null : revisionDetectedChanges / revisionChangePoints,
      meanRevisionDetectionDelay: mean(revisionDelays),
      falseRevisionEpisodes: items.filter(item => item.metrics.falseRevisionCount > 0).length,
      falseRevisionEpisodeRate: items.filter(item => item.metrics.falseRevisionCount > 0).length / items.length,
      regressionCount: items.reduce((sum, item) => sum + item.metrics.regressionCount, 0),
      auditCompletenessRate: mean(items.filter(item => item.audit).map(item => item.audit.auditCompletenessRate)),
      uniqueJournalEventIds: items.every(item => item.audit?.uniqueJournalEventIds !== false),
      revisionProvenancePass: items.every(item => (item.audit?.revisionProvenance ?? []).every(event => event.pass)),
      pageHinkley: detectorRows.length ? summarizeDetector("pageHinkley") : null,
      fixedWindow: detectorRows.length ? summarizeDetector("fixedWindow") : null
    };
  });
}
const summaries = summarize(rawResults);
const findSummary = (scenario, policy) => summaries.find(item => item.scenario === scenario && item.policy === policy);
const detectorPolicy = "bidirectional-page-hinkley";
const reliableRecall = findSummary("reliable-contradiction", detectorPolicy)?.pageHinkley?.detectionRecall ?? 0;
const moderateRecall = findSummary("distribution-shift", detectorPolicy)?.pageHinkley?.detectionRecall ?? 0;
const returnRecall = findSummary("return-to-baseline", detectorPolicy)?.pageHinkley?.detectionRecall ?? 0;
const returnSummary = findSummary("return-to-baseline", detectorPolicy)?.pageHinkley;
const falseRevisionScenarios = ["stationary-noise", "transient-noise", "misleading-dependent-evidence", "context-definition-mismatch"];
const falseRevisionPass = falseRevisionScenarios.every(scenario =>
  (findSummary(scenario, detectorPolicy)?.falseRevisionEpisodeRate ?? 1) <= manifest.evaluation.developmentGates.falseRevisionRateAtMost
);
const auditPass = rawResults.filter(item => item.audit).every(item =>
  item.audit.observationCount === manifest.data.stepsPerEpisode
  && item.audit.journalObservationCount === manifest.data.stepsPerEpisode
  && item.audit.completeAuditEvents === manifest.data.stepsPerEpisode
  && item.audit.auditCompletenessRate === 1
  && item.audit.uniqueJournalEventIds
  && item.audit.revisionProvenancePass
);
const controlParityPass = rawResults.filter(item => item.controlAndDetectorRevisionDecisionsMatch === true).length
  === manifest.data.scenarios.length * (lastSeed - firstSeed + 1) * 2;
const regressionPass = rawResults.filter(item => item.policy === detectorPolicy)
  .every(item => item.metrics.regressionCount === 0);
const overallPass = reliableRecall >= 0.9 && moderateRecall >= 0.9 && returnRecall >= 0.9
  && falseRevisionPass && auditPass && controlParityPass && regressionPass;

const report = {
  experiment: manifest.experiment,
  status: smokeMode ? "smoke-test" : "development-complete",
  mode: smokeMode ? "non-consuming-smoke" : "development-only",
  overallPass,
  sourceCommit: process.env.BRAIN_OS_SOURCE_COMMIT ?? null,
  manifestSha256, configSha256,
  seedRange: [firstSeed, lastSeed],
  scenarioCount: manifest.data.scenarios.length,
  episodesPerScenario: lastSeed - firstSeed + 1,
  policyCount: manifest.data.baselines.length + 2,
  totalPolicyEpisodes: rawResults.length,
  developmentGates: {
    reliableContradictionDetectionRecall: reliableRecall,
    moderateShiftDetectionRecall: moderateRecall,
    returnToBaselineChangeDetectionRecall: returnRecall,
    falseRevisionPass, auditPass, controlParityPass, regressionPass,
    returnToBaselineDetails: returnSummary
  },
  summaries,
  rawResults
};
process.stdout.write(JSON.stringify(report, null, 2) + "\n");
