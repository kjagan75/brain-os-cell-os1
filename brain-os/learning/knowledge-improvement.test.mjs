import test from "node:test";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { KnowledgeClassification, restoreKnowledgeClassification, knowledgeClassificationMetadata } from "../../e0042b/src/knowledge-classification.mjs";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { SqliteKnowledgeRevisionRepository } from "../../e0041p/src/sqlite-knowledge-revision-repository.mjs";
import { SharedKnowledgeLearningCycle } from "./knowledge-improvement.mjs";
import { BidirectionalPageHinkleyResidualDetector, ConfirmedResidualShiftDetector } from "./sequential-drift-detector.mjs";

const requireFromPersistence = createRequire(new URL("../../e0041p/package.json", import.meta.url));
const Database = requireFromPersistence("better-sqlite3");

async function setup(t, probability = 0.9, learningParameters = {}) {
  const dir = await mkdtemp(join(tmpdir(), "brain-os-e005-cycle-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const filePath = join(dir, "shared.sqlite");
  const sqlite = await new SqliteKnowledgeStore({ filePath }).open();
  const classification = new KnowledgeClassification();
  const createdAt = "2026-12-09T10:00:00.000Z";
  const record = {
    id: "belief-v1", content: "The measured outcome is usually positive",
    createdAt, metadata: { learningState: { probability, context: "region-a" } }
  };
  await sqlite.add(record);
  classification.addRecord({
    id: record.id, content: record.content, kind: "rule", status: "validated",
    confidence: 0.9, tags: [], provenance: { sourceType: "experiment", sourceRef: "fixture", recordedAt: createdAt },
    evidenceRefs: ["initial-evidence"]
  });
  const revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  const cycle = new SharedKnowledgeLearningCycle({ classificationStore: classification, revisionRepository: revisions, ...learningParameters });
  cycle.bootstrap({ beliefKey: "claim:region-a", recordId: record.id });
  t.after(async () => { await revisions.close(); await sqlite.close(); });
  return { cycle, revisions, classification, sqlite };
}
function observation(index, value, overrides = {}) {
  return {
    value, context: "region-a", sourceId: "source-" + index,
    lineageId: "lineage-" + index, evidenceRef: "evidence-" + index,
    quality: 0.95, integrity: "verified", observedAt: 1800000000000 + index,
    ...overrides
  };
}

test("SQLite journal migration preserves existing events and keeps drift telemetry append-only", async t => {
  const dir = await mkdtemp(join(tmpdir(), "brain-os-e005-journal-migration-"));
  const filePath = join(dir, "legacy.sqlite");
  t.after(() => rm(dir, { recursive: true, force: true }));
  const legacy = new Database(filePath);
  legacy.exec(`
    CREATE TABLE store_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
    INSERT INTO store_meta(key,value) VALUES('revision','0');
    INSERT INTO store_meta(key,value) VALUES('e005_revision_schema_version','3');
    CREATE TABLE knowledge_learning_journal(
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id TEXT NOT NULL UNIQUE,
      event_type TEXT NOT NULL CHECK(event_type IN ('prediction','observation','verification-selection','hypothesis-comparison','verification-execution')),
      belief_key TEXT NOT NULL,
      prediction_id TEXT,
      payload_json TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE INDEX knowledge_learning_journal_belief
      ON knowledge_learning_journal(belief_key, sequence);
    CREATE UNIQUE INDEX knowledge_learning_journal_prediction
      ON knowledge_learning_journal(prediction_id, event_type)
      WHERE prediction_id IS NOT NULL AND event_type IN ('prediction','observation');
    CREATE TRIGGER knowledge_learning_journal_no_update
      BEFORE UPDATE ON knowledge_learning_journal BEGIN
        SELECT RAISE(ABORT, 'knowledge learning journal is append-only');
      END;
    CREATE TRIGGER knowledge_learning_journal_no_delete
      BEFORE DELETE ON knowledge_learning_journal BEGIN
        SELECT RAISE(ABORT, 'knowledge learning journal is append-only');
      END;
    INSERT INTO knowledge_learning_journal(event_id,event_type,belief_key,prediction_id,payload_json,occurred_at)
      VALUES('legacy-observation','observation','claim:legacy','legacy-prediction','{"decision":"retain"}','2026-12-09T12:00:00.000Z');
  `);
  legacy.close();

  const repository = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  t.after(async () => { await repository.close(); });
  const historical = repository.listLearningJournal({ beliefKey: "claim:legacy" });
  assert.equal(historical.length, 1);
  assert.equal(historical[0].eventId, "legacy-observation");
  assert.equal(historical[0].sequence, 1);

  repository.appendLearningEvent({
    eventId: "drift:legacy:reset", eventType: "drift-detector",
    beliefKey: "claim:legacy",
    payload: { kind: "reset", context: "legacy", reason: "migration-test" },
    occurredAt: "2026-12-09T12:01:00.000Z"
  });
  const events = repository.listLearningJournal({ beliefKey: "claim:legacy" });
  assert.deepEqual(events.map(item => item.type), ["observation", "drift-detector"]);
  assert.deepEqual(events.map(item => item.sequence), [1, 2]);
  assert.throws(() => repository.appendLearningEvent({
    eventId: "drift:legacy:reset", eventType: "drift-detector",
    beliefKey: "claim:legacy",
    payload: { kind: "reset", context: "legacy", reason: "different-payload" },
    occurredAt: "2026-12-09T12:01:00.000Z"
  }), /conflicting reuse/);
});

test("accepted observations append residual telemetry and rejected evidence journals a detector reset", async t => {
  const { cycle, revisions, classification } = await setup(t, 0.9, {
    driftDetectorOptions: { delta: 0.02, threshold: 0.8, minimumObservations: 3 }
  });
  let prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
  const accepted = cycle.observe({
    predictionId: prediction.predictionId,
    observation: observation(1, true)
  });
  assert.equal(accepted.decision, "retain");
  prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
  const rejected = cycle.observe({
    predictionId: prediction.predictionId,
    observation: observation(2, false, { quality: 0.2 })
  });
  assert.equal(rejected.reason, "insufficient-quality");

  const events = revisions.listLearningJournal({
    beliefKey: "claim:region-a", eventType: "drift-detector"
  });
  assert.deepEqual(events.map(item => item.payload.kind), ["update", "reset"]);
  assert.equal(events[0].payload.residual, Math.abs(1 - 0.9));
  assert.equal(events[1].payload.reason, "insufficient-quality");
  assert.deepEqual(cycle.getDriftChallenges(), []);

  const restarted = new SharedKnowledgeLearningCycle({
    classificationStore: classification, revisionRepository: revisions,
    driftDetectorOptions: { delta: 0.02, threshold: 0.8, minimumObservations: 3 }
  });
  assert.deepEqual(restarted.getDriftChallenges(), []);
});

test("a replayed drift alert alone cannot change the knowledge head or revision status", async t => {
  const { cycle, revisions, classification } = await setup(t);
  const options = { delta: 0.02, threshold: 0.8, minimumObservations: 6 };
  const detector = new BidirectionalPageHinkleyResidualDetector(options);
  const before = revisions.getCurrent("claim:region-a");
  const revisionEventsBefore = revisions.listEvents("claim:region-a");
  let signal = false;
  let index = 0;
  const persistResidual = residual => {
    const result = detector.update(residual);
    revisions.appendLearningEvent({
      eventId: "drift:detector-only:" + index,
      eventType: "drift-detector",
      beliefKey: "claim:region-a",
      payload: {
        kind: "update", detector: "bidirectional-page-hinkley-residual", context: "region-a",
        predictionId: "detector-only-" + index, observationIndex: index, residual,
        result, snapshot: detector.snapshot(), resetAfterSignal: result.signal, options,
        signal: result.signal, recordedAt: "2026-12-09T12:00:00.000Z"
      },
      occurredAt: "2026-12-09T12:00:00.000Z"
    });
    index += 1;
    return result.signal;
  };
  for (let count = 0; count < 12; count += 1) persistResidual(0.05);
  for (let count = 0; count < 12 && !signal; count += 1) signal = persistResidual(0.9);
  assert.equal(signal, true, "fixture must produce and persist a detector alert");

  const restarted = new SharedKnowledgeLearningCycle({
    classificationStore: classification, revisionRepository: revisions
  });
  const after = revisions.getCurrent("claim:region-a");
  assert.deepEqual(restarted.getDriftChallenges(), [
    { beliefKey: "claim:region-a", context: "region-a" }
  ]);
  assert.equal(after.record.id, before.record.id);
  assert.equal(after.version, before.version);
  assert.equal(after.status, before.status);
  assert.deepEqual(revisions.listEvents("claim:region-a"), revisionEventsBefore);
});

test("interleaved contexts use independent detector state and replay independently", async t => {
  const { cycle, revisions, classification, sqlite } = await setup(t, 0.9, { minimumIndependentEvidence: 24, minimumContradictions: 24, firstRevisionEvidenceWindowSize: 24, firstRevisionMinimumContradictions: 24 });
  const secondRecord = {
    id: "belief-v2", content: "The measured outcome is usually positive in region B",
    createdAt: "2026-12-09T10:00:00.000Z",
    metadata: { learningState: { probability: 0.9, context: "region-b" } }
  };
  await sqlite.add(secondRecord);
  classification.addRecord({
    id: secondRecord.id, content: secondRecord.content, kind: "rule", status: "validated",
    confidence: 0.9, tags: [], provenance: { sourceType: "experiment", sourceRef: "fixture-b", recordedAt: secondRecord.createdAt },
    evidenceRefs: ["initial-evidence-b"]
  });
  cycle.bootstrap({ beliefKey: "claim:region-b", recordId: secondRecord.id });
  const submit = (context, index, value) => {
    const beliefKey = "claim:" + context;
    const prediction = cycle.predict({ beliefKey, context });
    return cycle.observe({
      predictionId: prediction.predictionId,
      observation: observation(index, value, {
        context, sourceId: context + "-source-" + index,
        lineageId: context + "-lineage-" + index,
        evidenceRef: context + "-evidence-" + index
      })
    });
  };
  // Warm each context independently with low residuals, interleaving updates.
  for (let index = 0; index < 16; index += 1) {
    submit("region-a", index, true);
    submit("region-b", index, true);
  }
  // Only region A changes regime. Region B continues its own stable stream.
  for (let index = 16; index < 24; index += 1) {
    submit("region-a", index, false);
    submit("region-b", index, true);
  }
  const challenges = cycle.getDriftChallenges();
  assert.ok(challenges.some(item => item.beliefKey === "claim:region-a" && item.context === "region-a"));
  assert.ok(!challenges.some(item => item.context === "region-b"));

  const before = revisions.getCurrent("claim:region-a");
  const revisionEventsBefore = revisions.listEvents("claim:region-a");
  const restarted = new SharedKnowledgeLearningCycle({
    classificationStore: classification, revisionRepository: revisions
  });
  assert.deepEqual(restarted.getDriftChallenges(), challenges);
  const after = revisions.getCurrent("claim:region-a");
  assert.equal(after.record.id, before.record.id);
  assert.equal(after.version, before.version);
  assert.deepEqual(revisions.listEvents("claim:region-a"), revisionEventsBefore);
});

test("confirmed residual alerts replay from the append-only journal without revising knowledge", async t => {
  const { cycle, revisions, classification } = await setup(t);
  const options = {
    baselineWindowSize: 12, comparisonWindowSize: 8,
    minimumEffect: 0.2, confidenceMultiplier: 2.35, confirmationsRequired: 1
  };
  const detector = new ConfirmedResidualShiftDetector(options);
  const before = revisions.getCurrent("claim:region-a");
  const revisionEventsBefore = revisions.listEvents("claim:region-a");
  const persist = (residual, index) => {
    const result = detector.update(residual);
    revisions.appendLearningEvent({
      eventId: "drift:confirmed:" + index,
      eventType: "drift-detector",
      beliefKey: "claim:region-a",
      payload: {
        kind: "update", detector: "confirmed-residual-shift", context: "region-a",
        predictionId: "confirmed-detector-" + index, observationIndex: index,
        residual, result, snapshot: detector.snapshot(), resetAfterSignal: false,
        options, signal: result.signal, recordedAt: "2026-12-09T12:00:00.000Z"
      },
      occurredAt: "2026-12-09T12:00:00.000Z"
    });
    return result.signal;
  };
  const baseline = [0.05, 0.12, 0.08, 0.18, 0.10, 0.04, 0.14, 0.07, 0.09, 0.11, 0.06, 0.13];
  const high = [0.35, 0.42, 0.38, 0.45, 0.40, 0.37, 0.44, 0.39];
  let index = 0;
  for (const residual of baseline) persist(residual, index++);
  let signal = false;
  for (const residual of high) signal = persist(residual, index++) || signal;
  assert.equal(signal, true, "fixture must persist a confirmed residual shift");

  const restarted = new SharedKnowledgeLearningCycle({
    classificationStore: classification, revisionRepository: revisions
  });
  const after = revisions.getCurrent("claim:region-a");
  assert.deepEqual(restarted.getDriftChallenges(), [
    { beliefKey: "claim:region-a", context: "region-a" }
  ]);
  assert.equal(after.record.id, before.record.id);
  assert.equal(after.version, before.version);
  assert.equal(after.status, before.status);
  assert.deepEqual(revisions.listEvents("claim:region-a"), revisionEventsBefore);
});

test("invalid observation validation does not consume its pending prediction", async t => {
  const { cycle, revisions } = await setup(t);
  const prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
  assert.throws(() => cycle.observe({
    predictionId: prediction.predictionId,
    observation: observation(1, true, { sourceId: "" })
  }), /observation.sourceId is required/);
  const result = cycle.observe({
    predictionId: prediction.predictionId,
    observation: observation(1, true)
  });
  assert.equal(result.decision, "retain");
  assert.deepEqual(revisions.listLearningJournal({ beliefKey: "claim:region-a" }).map(item => item.type),
    ["prediction", "observation", "drift-detector"]);
});

test("prediction is recorded before observation and carries current shared belief version", async t => {
  const { cycle } = await setup(t);
  const prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
  assert.equal(prediction.probability, 0.9);
  assert.equal(prediction.version, 1);
  assert.equal(cycle.getTrace()[0].type, "prediction");
});

test("one contradictory observation challenges but does not revise immutable knowledge", async t => {
  const { cycle, revisions } = await setup(t);
  const prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
  const result = cycle.observe({ predictionId: prediction.predictionId, observation: observation(1, false) });
  assert.equal(result.decision, "challenge");
  assert.equal(revisions.getCurrent("claim:region-a").record.id, "belief-v1");
  assert.equal(revisions.getCurrent("claim:region-a").status, "challenged");
});

test("failed atomic challenge commit preserves prediction for retry", async t => {
  const { cycle, revisions } = await setup(t);
  const prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
  const originalCommit = revisions.recordDecisionWithLearningEvent.bind(revisions);
  let failOnce = true;
  revisions.recordDecisionWithLearningEvent = args => {
    if (failOnce) {
      failOnce = false;
      throw new Error("injected challenge transaction failure");
    }
    return originalCommit(args);
  };
  const conflicting = observation(77, false);
  assert.throws(() => cycle.observe({
    predictionId: prediction.predictionId, observation: conflicting
  }), /injected challenge transaction failure/);
  assert.equal(revisions.getCurrent("claim:region-a").status, "active");
  assert.equal(revisions.listLearningJournal({ beliefKey: "claim:region-a", eventType: "observation" }).length, 0);

  const retried = cycle.observe({
    predictionId: prediction.predictionId, observation: conflicting
  });
  assert.equal(retried.decision, "challenge");
  assert.equal(revisions.getCurrent("claim:region-a").status, "challenged");
  assert.equal(revisions.listLearningJournal({ beliefKey: "claim:region-a", eventType: "observation" }).length, 1);
  assert.equal(revisions.listEvents("claim:region-a").filter(event => event.eventType === "challenge").length, 1);
});

test("a fresh independent confirmation window is required after the initial challenge", async t => {
  const { cycle, revisions, classification } = await setup(t, 0.9, {
    minimumIndependentEvidence: 5, minimumContradictions: 4, priorWeight: 3
  });
  let result;
  for (const [index, value] of [false, false, true, false, false, false].entries()) {
    const prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
    result = cycle.observe({ predictionId: prediction.predictionId, observation: observation(index, value) });
  }
  assert.equal(result.decision, "revised");
  const head = revisions.getCurrent("claim:region-a");
  assert.equal(head.version, 2);
  assert.equal(head.record.metadata.learningState.probability, 0.4625);
  assert.equal(classification.getRecord(head.record.id).status, "validated");
  assert.deepEqual(revisions.listEvents("claim:region-a").map(event => event.eventType), ["bootstrap", "challenge", "revise"]);

  const restarted = new SharedKnowledgeLearningCycle({
    classificationStore: classification, revisionRepository: revisions
  });
  const nextPrediction = restarted.predict({ beliefKey: "claim:region-a", context: "region-a" });
  const duplicateLineage = restarted.observe({
    predictionId: nextPrediction.predictionId,
    observation: observation(100, false, { lineageId: "lineage-4" })
  });
  assert.equal(duplicateLineage.decision, "unresolved");
  assert.equal(duplicateLineage.reason, "dependent-evidence-lineage");
});

test("failed revision persistence preserves prediction and confirmation window for same-process retry", async t => {
  const { cycle, revisions, classification } = await setup(t, 0.9, {
    minimumIndependentEvidence: 4, minimumContradictions: 3, priorWeight: 1
  });
  for (const [index, value] of [false, false, true, false].entries()) {
    const prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
    cycle.observe({ predictionId: prediction.predictionId, observation: observation(index + 1, value) });
  }

  const fifthPrediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
  const originalCommit = revisions.reviseBeliefWithLearningEvent.bind(revisions);
  let failOnce = true;
  revisions.reviseBeliefWithLearningEvent = args => {
    if (failOnce) {
      failOnce = false;
      throw new Error("injected revision transaction failure");
    }
    return originalCommit(args);
  };

  const fifthObservation = observation(5, false);
  assert.throws(() => cycle.observe({
    predictionId: fifthPrediction.predictionId,
    observation: fifthObservation
  }), /injected revision transaction failure/);
  assert.equal(revisions.getCurrent("claim:region-a").record.id, "belief-v1");
  assert.equal(revisions.getCurrent("claim:region-a").version, 1);
  assert.equal(revisions.listLearningJournal({ beliefKey: "claim:region-a", eventType: "observation" }).length, 4);

  const retried = cycle.observe({
    predictionId: fifthPrediction.predictionId,
    observation: fifthObservation
  });
  assert.equal(retried.decision, "revised");
  assert.equal(revisions.getCurrent("claim:region-a").version, 2);
  assert.equal(revisions.listEvents("claim:region-a").filter(event => event.eventType === "revise").length, 1);
  assert.equal(revisions.listLearningJournal({ beliefKey: "claim:region-a", eventType: "observation" }).length, 5);
  assert.equal(classification.getRecord(revisions.getCurrent("claim:region-a").record.id).status, "validated");
});

test("a challenged belief is reaffirmed after a later independent evidence window supports it", async t => {
  const { cycle, revisions } = await setup(t);
  let prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
  cycle.observe({ predictionId: prediction.predictionId, observation: observation(1, false) });
  for (const [index, value] of [true, true, true, true, true].entries()) {
    prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
    cycle.observe({ predictionId: prediction.predictionId, observation: observation(index + 2, value) });
  }
  assert.equal(revisions.getCurrent("claim:region-a").status, "active");
  assert.deepEqual(revisions.listEvents("claim:region-a").map(event => event.eventType), ["bootstrap", "challenge", "reaffirm"]);
});

test("a belief cannot be used to predict outside its registered context", async t => {
  const { cycle } = await setup(t);
  assert.throws(() => cycle.predict({ beliefKey: "claim:region-a", context: "region-b" }), /belief context mismatch/);
});

test("low-quality, unverified, dependent and context-mismatched evidence cannot revise", async t => {
  const { cycle, revisions } = await setup(t);
  const cases = [
    observation(1, false, { quality: 0.4 }),
    observation(2, false, { integrity: "unverified" }),
    observation(3, false, { context: "region-b" })
  ];
  for (const item of cases) {
    const prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
    assert.equal(cycle.observe({ predictionId: prediction.predictionId, observation: item }).decision, "unresolved");
  }
  let prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
  assert.equal(cycle.observe({ predictionId: prediction.predictionId, observation: observation(4, false) }).decision, "challenge");
  prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
  assert.equal(cycle.observe({ predictionId: prediction.predictionId, observation: observation(5, false, { lineageId: "lineage-4" }) }).decision, "unresolved");
  assert.equal(revisions.getCurrent("claim:region-a").version, 1);
});

test("consistent observations clear a pending contradiction sequence", async t => {
  const { cycle, revisions } = await setup(t);
  let prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
  cycle.observe({ predictionId: prediction.predictionId, observation: observation(1, false) });
  prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
  const retained = cycle.observe({ predictionId: prediction.predictionId, observation: observation(2, true) });
  assert.equal(retained.decision, "retain");
  prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
  cycle.observe({ predictionId: prediction.predictionId, observation: observation(3, false) });
  assert.equal(revisions.getCurrent("claim:region-a").version, 1);
});

test("stale predictions cannot revise a newer current head", async t => {
  const { cycle, revisions, classification, sqlite } = await setup(t);
  const stale = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
  const createdAt = "2026-12-09T10:01:00.000Z";
  const next = {
    id: "belief-v2", content: "Externally revised belief", createdAt,
    metadata: { learningState: { probability: 0.1, context: "region-a" } }
  };
  classification.addRecord({
    id: next.id, content: next.content, kind: "rule", status: "validated",
    confidence: 0.9, tags: [], provenance: { sourceType: "experiment", sourceRef: "concurrent-fixture", recordedAt: createdAt },
    evidenceRefs: ["external-evidence"]
  });
  revisions.reviseBelief({
    beliefKey: "claim:region-a", expectedCurrentRecordId: "belief-v1", newRecord: next,
    reason: "Concurrent independent revision", evidenceRefs: ["external-evidence"]
  });
  const result = cycle.observe({ predictionId: stale.predictionId, observation: observation(9, false) });
  assert.equal(result.decision, "unresolved");
  assert.equal(result.reason, "stale-prediction");
  assert.equal(revisions.getCurrent("claim:region-a").version, 2);
});


test("verification selector chooses the highest expected information gain per unit cost", async t => {
  const { cycle } = await setup(t);
  const result = cycle.selectVerification({
    beliefKey: "claim:region-a",
    context: "region-a",
    candidates: [
      {
        id: "uninformative", cost: 1,
        outcomes: [
          { id: "yes", likelihoodIfTrue: 0.5, likelihoodIfFalse: 0.5 },
          { id: "no", likelihoodIfTrue: 0.5, likelihoodIfFalse: 0.5 }
        ]
      },
      {
        id: "discriminating-check", cost: 1,
        outcomes: [
          { id: "positive", likelihoodIfTrue: 0.9, likelihoodIfFalse: 0.1 },
          { id: "negative", likelihoodIfTrue: 0.1, likelihoodIfFalse: 0.9 }
        ]
      },
      {
        id: "expensive-check", cost: 10,
        outcomes: [
          { id: "positive", likelihoodIfTrue: 0.99, likelihoodIfFalse: 0.01 },
          { id: "negative", likelihoodIfTrue: 0.01, likelihoodIfFalse: 0.99 }
        ]
      }
    ]
  });
  assert.equal(result.decision, "selected");
  assert.equal(result.selectedCheckId, "discriminating-check");
  assert.ok(result.expectedInformationGain > 0);
  assert.equal(cycle.getTrace().at(-1).type, "verification-selection");
});

test("verification selector reports no informative check and rejects invalid likelihood mass", async t => {
  const { cycle } = await setup(t);
  const result = cycle.selectVerification({
    beliefKey: "claim:region-a",
    context: "region-a",
    candidates: [{
      id: "uninformative", cost: 1,
      outcomes: [
        { id: "yes", likelihoodIfTrue: 0.5, likelihoodIfFalse: 0.5 },
        { id: "no", likelihoodIfTrue: 0.5, likelihoodIfFalse: 0.5 }
      ]
    }]
  });
  assert.equal(result.decision, "no-informative-check");
  assert.equal(result.selectedCheckId, null);
  assert.throws(() => cycle.selectVerification({
    beliefKey: "claim:region-a", context: "region-a",
    candidates: [{
      id: "invalid", cost: 1,
      outcomes: [
        { id: "yes", likelihoodIfTrue: 0.8, likelihoodIfFalse: 0.5 },
        { id: "no", likelihoodIfTrue: 0.8, likelihoodIfFalse: 0.5 }
      ]
    }]
  }), /must sum to one/);
});


test("learning cycle restores outstanding predictions and audit history from the shared journal", async t => {
  const { cycle, revisions, classification } = await setup(t);
  const prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
  const restartedCycle = new SharedKnowledgeLearningCycle({
    classificationStore: classification,
    revisionRepository: revisions
  });
  assert.equal(restartedCycle.getTrace()[0].type, "prediction");
  const result = restartedCycle.observe({
    predictionId: prediction.predictionId,
    observation: observation(90, true)
  });
  assert.equal(result.decision, "retain");
  const journal = revisions.listLearningJournal({ beliefKey: "claim:region-a" });
  assert.deepEqual(journal.map(item => item.type), ["prediction", "observation", "drift-detector"]);
  assert.equal(journal[1].payload.decision, "retain");
});


test("bounded hypothesis comparison ranks alternatives and persists its evidence audit", async t => {
  const { cycle, revisions } = await setup(t);
  const result = cycle.compareHypotheses({
    beliefKey: "claim:region-a", context: "region-a",
    minimumPosteriorMargin: 0.2,
    hypotheses: [
      { id: "mostly-positive", priorProbability: 0.5, likelihoods: { positive: 0.9, negative: 0.1 } },
      { id: "mostly-negative", priorProbability: 0.5, likelihoods: { positive: 0.1, negative: 0.9 } }
    ],
    observations: [1, 2, 3].map(index => ({
      id: "obs-" + index, outcome: "positive", lineageId: "lineage-" + index,
      context: "region-a", quality: 0.95, integrity: "verified"
    }))
  });
  assert.equal(result.decision, "distinguished");
  assert.equal(result.selectedHypothesisId, "mostly-positive");
  assert.ok(result.ranking[0].posteriorProbability > 0.98);
  assert.equal(revisions.getCurrent("claim:region-a").version, 1);
  assert.equal(revisions.listLearningJournal().at(-1).type, "hypothesis-comparison");
});

test("hypothesis comparison remains ambiguous when evidence does not distinguish alternatives", async t => {
  const { cycle } = await setup(t);
  const result = cycle.compareHypotheses({
    beliefKey: "claim:region-a", context: "region-a",
    hypotheses: [
      { id: "h-a", priorProbability: 0.5, likelihoods: { yes: 0.8, no: 0.2 } },
      { id: "h-b", priorProbability: 0.5, likelihoods: { yes: 0.2, no: 0.8 } }
    ],
    observations: [
      { id: "o-1", outcome: "yes", lineageId: "l-1", context: "region-a", quality: 0.95, integrity: "verified" },
      { id: "o-2", outcome: "no", lineageId: "l-2", context: "region-a", quality: 0.95, integrity: "verified" }
    ]
  });
  assert.equal(result.decision, "ambiguous");
  assert.equal(result.selectedHypothesisId, null);
});

test("hypothesis comparison rejects unbounded, dependent, unverified and context-mismatched evidence", async t => {
  const { cycle } = await setup(t);
  const hypotheses = [
    { id: "h-a", priorProbability: 0.5, likelihoods: { yes: 0.8 } },
    { id: "h-b", priorProbability: 0.5, likelihoods: { yes: 0.2 } }
  ];
  const base = { id: "o-1", outcome: "yes", lineageId: "l-1", context: "region-a", quality: 0.95, integrity: "verified" };
  assert.throws(() => cycle.compareHypotheses({
    beliefKey: "claim:region-a", context: "region-a", hypotheses: Array(9).fill(hypotheses[0]),
    observations: [base]
  }), /between 2 and 8/);
  assert.throws(() => cycle.compareHypotheses({
    beliefKey: "claim:region-a", context: "region-a", hypotheses,
    observations: [base, { ...base, id: "o-2" }]
  }), /independent evidence lineages/);
  assert.throws(() => cycle.compareHypotheses({
    beliefKey: "claim:region-a", context: "region-a", hypotheses,
    observations: [{ ...base, integrity: "unverified" }]
  }), /verified evidence/);
  assert.throws(() => cycle.compareHypotheses({
    beliefKey: "claim:region-a", context: "region-a", hypotheses,
    observations: [{ ...base, context: "region-b" }]
  }), /context mismatch/);
});


test("verification executor runs selected check and durably records verified, unavailable and failed outcomes", async t => {
  const { cycle, revisions } = await setup(t);
  const candidates = [{
    id: "check-region", cost: 2,
    outcomes: [
      { id: "positive", likelihoodIfTrue: 0.9, likelihoodIfFalse: 0.1 },
      { id: "negative", likelihoodIfTrue: 0.1, likelihoodIfFalse: 0.9 }
    ]
  }];
  const verified = await cycle.executeVerification({
    beliefKey: "claim:region-a", context: "region-a", candidates,
    executor: async ({ checkId }) => ({
      status: "verified", outcomeId: "positive", sourceId: checkId,
      lineageId: "verification-lineage-1", evidenceRef: "verification-evidence-1",
      quality: 0.95, integrity: "verified", observedAt: "2026-12-09T12:00:00.000Z"
    })
  });
  assert.equal(verified.status, "verified");
  assert.equal(verified.outcomeId, "positive");
  assert.equal(revisions.getCurrent("claim:region-a").version, 1);

  const unavailable = await cycle.executeVerification({
    beliefKey: "claim:region-a", context: "region-a", candidates,
    executor: async () => ({ status: "unavailable", reason: "source offline" })
  });
  assert.equal(unavailable.status, "unavailable");
  assert.equal(unavailable.reason, "source offline");

  const failed = await cycle.executeVerification({
    beliefKey: "claim:region-a", context: "region-a", candidates,
    executor: async () => { throw new Error("adapter error"); }
  });
  assert.equal(failed.status, "failed");
  assert.equal(failed.reason, "adapter error");

  const events = revisions.listLearningJournal({ beliefKey: "claim:region-a", eventType: "verification-execution" });
  assert.equal(events.length, 3);
  assert.deepEqual(events.map(item => item.payload.status), ["verified", "unavailable", "failed"]);
  await assert.rejects(cycle.executeVerification({
    beliefKey: "claim:region-a", context: "region-a", candidates,
    executor: "not-a-function"
  }), /executor is required/);
});


test("P0.4 fresh Node.js process restores pending evidence and commits a revision after restart", async t => {
  const dir = await mkdtemp(join(tmpdir(), "brain-os-e005-process-restart-"));
  const filePath = join(dir, "shared.sqlite");
  let sqlite = await new SqliteKnowledgeStore({ filePath }).open();
  let revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  let closed = false;
  t.after(async () => {
    if (!closed) {
      await revisions.close();
      await sqlite.close();
    }
    await rm(dir, { recursive: true, force: true });
  });

  const initial = {
    id: "p04-process-belief", content: "The service is available",
    kind: "rule", status: "validated", confidence: 0.9, tags: ["p04"],
    provenance: {
      sourceType: "experiment", sourceRef: "p04-process-restart",
      recordedAt: "2026-12-09T08:00:00.000Z"
    },
    evidenceRefs: ["initial-proof"]
  };
  await sqlite.add({
    id: initial.id, content: initial.content, metadata: {
      learningState: { probability: 0.9, context: "region-a" },
      classification: knowledgeClassificationMetadata(initial)
    }
  });
  const firstCycle = new SharedKnowledgeLearningCycle({
    classificationStore: new KnowledgeClassification({ records: [initial] }),
    revisionRepository: revisions,
    minimumIndependentEvidence: 2,
    minimumContradictions: 2,
    priorWeight: 1
  });
  firstCycle.bootstrap({ beliefKey: "p04:process", recordId: initial.id });
  const firstPrediction = firstCycle.predict({ beliefKey: "p04:process", context: "region-a" });
  const firstObservation = firstCycle.observe({
    predictionId: firstPrediction.predictionId,
    observation: {
      value: false, context: "region-a", sourceId: "process-source-a",
      lineageId: "process-lineage-a", quality: 0.95, integrity: "verified",
      observedAt: "2026-12-09T08:01:00.000Z"
    }
  });
  assert.equal(firstObservation.decision, "challenge");

  const confirmationPrediction = firstCycle.predict({ beliefKey: "p04:process", context: "region-a" });
  const confirmationObservation = firstCycle.observe({
    predictionId: confirmationPrediction.predictionId,
    observation: {
      value: false, context: "region-a", sourceId: "process-source-b",
      lineageId: "process-lineage-b", quality: 0.95, integrity: "verified",
      observedAt: "2026-12-09T08:01:30.000Z"
    }
  });
  assert.equal(confirmationObservation.decision, "challenge");

  const outstanding = firstCycle.predict({ beliefKey: "p04:process", context: "region-a" });
  await revisions.close();
  await sqlite.close();
  closed = true;

  const root = fileURLToPath(new URL("../../", import.meta.url));
  const childScript = `
    import { pathToFileURL } from "node:url";
    import { join } from "node:path";
    const [filePath, root, predictionId] = process.argv.slice(1);
    const load = path => import(pathToFileURL(join(root, path)).href);
    const [{ SqliteKnowledgeStore }, { SqliteKnowledgeRevisionRepository },
      { restoreKnowledgeClassification }, { SharedKnowledgeLearningCycle }] = await Promise.all([
        load("e0041p/src/sqlite-knowledge-store.mjs"),
        load("e0041p/src/sqlite-knowledge-revision-repository.mjs"),
        load("e0042b/src/knowledge-classification.mjs"),
        load("brain-os/learning/knowledge-improvement.mjs")
      ]);
    const store = await new SqliteKnowledgeStore({ filePath }).open();
    const repository = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
    const cycle = new SharedKnowledgeLearningCycle({
      classificationStore: restoreKnowledgeClassification(store),
      revisionRepository: repository,
      minimumIndependentEvidence: 2,
      minimumContradictions: 2,
      priorWeight: 1
    });
    if (!cycle.getTrace().some(item => item.type === "prediction" && item.predictionId === predictionId)) {
      throw new Error("fresh process did not restore the outstanding prediction");
    }
    const result = cycle.observe({
      predictionId,
      observation: {
        value: false, context: "region-a", sourceId: "process-source-c",
        lineageId: "process-lineage-c", quality: 0.95, integrity: "verified",
        observedAt: "2026-12-09T08:02:00.000Z"
      }
    });
    if (result.decision !== "revised") throw new Error("fresh process did not complete the confirmation window: " + JSON.stringify(result));
    await new Promise(resolve => process.stdout.write(JSON.stringify({
      decision: result.decision, currentRecordId: result.currentRecordId
    }), resolve));
    // Simulate process loss after SQLite has committed; intentionally do not close handles.
    process.exit(0);
  `;
  const child = spawnSync(process.execPath, [
    "--input-type=module", "-e", childScript, filePath, root, outstanding.predictionId
  ], { encoding: "utf8", timeout: 30000 });
  assert.equal(child.status, 0, child.stderr || child.stdout);
  const childResult = JSON.parse(child.stdout);
  assert.equal(childResult.decision, "revised");
  assert.ok(childResult.currentRecordId);

  sqlite = await new SqliteKnowledgeStore({ filePath }).open();
  revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  closed = false;
  const restoredClassification = restoreKnowledgeClassification(sqlite);
  const head = revisions.getCurrent("p04:process");
  assert.equal(head.version, 2);
  assert.equal(head.record.id, childResult.currentRecordId);
  assert.equal(restoredClassification.getRecord(head.record.id).status, "validated");
  assert.deepEqual(revisions.listEvents("p04:process").map(event => event.eventType),
    ["bootstrap", "challenge", "revise"]);
  assert.equal(revisions.listLearningJournal({
    beliefKey: "p04:process", eventType: "observation"
  }).length, 3);

  const afterRestart = new SharedKnowledgeLearningCycle({
    classificationStore: restoredClassification,
    revisionRepository: revisions,
    minimumIndependentEvidence: 2,
    minimumContradictions: 2,
    priorWeight: 1
  });
  const duplicatePrediction = afterRestart.predict({ beliefKey: "p04:process", context: "region-a" });
  const duplicateLineage = afterRestart.observe({
    predictionId: duplicatePrediction.predictionId,
    observation: {
      value: false, context: "region-a", sourceId: "process-source-b",
      lineageId: "process-lineage-b", quality: 0.95, integrity: "verified",
      observedAt: "2026-12-09T08:03:00.000Z"
    }
  });
  assert.equal(duplicateLineage.decision, "unresolved");
  assert.equal(duplicateLineage.reason, "dependent-evidence-lineage");
  await revisions.close();
  await sqlite.close();
  closed = true;
});



test("rejected evidence interrupts the confirmation window and cannot combine with later observations", async t => {
  const { cycle, revisions } = await setup(t, 0.9, {
    minimumIndependentEvidence: 5, minimumContradictions: 4, priorWeight: 3
  });
  const submit = (index, value, overrides = {}) => {
    const prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
    return cycle.observe({
      predictionId: prediction.predictionId,
      observation: observation(index, value, overrides)
    });
  };

  assert.equal(submit(1, false).decision, "challenge");
  submit(2, false);
  submit(3, false);
  const rejected = submit(4, false, { quality: 0.2 });
  assert.equal(rejected.decision, "unresolved");
  assert.equal(rejected.reason, "insufficient-quality");

  const firstAfterGap = submit(5, true);
  assert.equal(firstAfterGap.independentObservations, 1, "the old pre-gap evidence must not be restored into the window");
  for (const index of [6, 7, 8, 9, 10, 11, 12, 13, 14]) submit(index, true);
  assert.equal(revisions.getCurrent("claim:region-a").version, 1);
  assert.equal(revisions.getCurrent("claim:region-a").status, "active");
  assert.equal(revisions.listEvents("claim:region-a").filter(item => item.eventType === "revise").length, 0);
});

test("stale contradictory evidence cannot revise after the stream has returned to baseline", async t => {
  const { cycle, revisions } = await setup(t, 0.9, {
    minimumIndependentEvidence: 4, minimumContradictions: 3,
    firstRevisionEvidenceWindowSize: 8, firstRevisionMinimumContradictions: 4,
    priorWeight: 1
  });
  const submit = (index, value) => {
    const prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
    return cycle.observe({ predictionId: prediction.predictionId, observation: observation(index, value) });
  };

  assert.equal(submit(0, false).decision, "challenge");
  for (const [offset, value] of [false, false, false, false, false, false, true, true].entries()) {
    submit(1 + offset, value);
  }
  assert.equal(revisions.getCurrent("claim:region-a").version, 1,
    "six old-regime contradictions must not override two newest baseline observations");

  for (let index = 9; index < 12; index += 1) submit(index, true);
  assert.equal(revisions.getCurrent("claim:region-a").version, 1,
    "continued baseline evidence must keep the original belief active");
  assert.equal(revisions.getCurrent("claim:region-a").status, "challenged");

  // The inconclusive full window is discarded; a new sustained shift must
  // independently fill a fresh window after that reset.
  let finalResult;
  for (let index = 12; index < 28; index += 1) {
    finalResult = submit(index, false);
    if (revisions.getCurrent("claim:region-a").version === 2) break;
  }
  assert.equal(finalResult.decision, "revised",
    "a later sustained shift with a fresh recent tail must still be learnable");
  assert.equal(revisions.getCurrent("claim:region-a").version, 2);
  assert.equal(finalResult.recentEvidenceWindowSize, 2);
  assert.equal(finalResult.recentEvidenceContradictionCount, 2);
});

test("first revision uses a larger evidence window to retain moderate-shift sensitivity", async t => {
  const { cycle, revisions } = await setup(t, 0.9, {
    minimumIndependentEvidence: 4, minimumContradictions: 3,
    firstRevisionEvidenceWindowSize: 8, firstRevisionMinimumContradictions: 6, priorWeight: 1
  });
  const submit = (index, value) => {
    const prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
    return cycle.observe({ predictionId: prediction.predictionId, observation: observation(index, value) });
  };

  assert.equal(submit(0, false).decision, "challenge");
  for (const [offset, value] of [false, false, false, false, false, true, true, true].entries()) submit(1 + offset, value);
  assert.equal(revisions.getCurrent("claim:region-a").version, 1,
    "five contradictions in an eight-observation window must not pass a six-of-eight gate");

  for (const [offset, value] of [true, true, false, false, false, false, false, false].entries()) submit(9 + offset, value);
  assert.equal(revisions.getCurrent("claim:region-a").version, 2,
    "six contradictions in a fresh eight-observation window should permit a genuine first revision");
});

test("distribution-shift revisions require three fresh confirmation windows before reversing again", async t => {
  const { cycle, revisions } = await setup(t, 0.9, {
    minimumIndependentEvidence: 4, minimumContradictions: 3,
    subsequentConfirmationWindows: 3, priorWeight: 1
  });
  const submit = (index, value) => {
    const prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
    return cycle.observe({ predictionId: prediction.predictionId, observation: observation(index, value) });
  };

  assert.equal(submit(0, false).decision, "challenge");
  for (let index = 1; index <= 4; index += 1) submit(index, false);
  assert.equal(revisions.getCurrent("claim:region-a").version, 2);
  assert.ok(revisions.getCurrent("claim:region-a").record.metadata.learningState.probability < 0.5);

  assert.equal(submit(5, true).decision, "challenge");
  const noisyReverseWindows = [
    true, true, true, false,
    true, true, false, false,
    true, false, false, false
  ];
  for (const [offset, value] of noisyReverseWindows.entries()) submit(6 + offset, value);

  assert.equal(revisions.getCurrent("claim:region-a").version, 2,
    "two strong windows followed by an inconclusive third window must not reverse a revised belief");
  assert.equal(revisions.getCurrent("claim:region-a").status, "challenged");
  assert.equal(revisions.listEvents("claim:region-a").filter(item => item.eventType === "revise").length, 1);

  const sustainedReverseWindows = [
    true, true, true, false,
    true, true, true, false,
    true, true, true, false
  ];
  let secondRevision;
  for (const [offset, value] of sustainedReverseWindows.entries()) secondRevision = submit(18 + offset, value);
  assert.equal(secondRevision.decision, "revised",
    "three separate confirmation windows should still permit a sustained genuine reversal");
  const finalHead = revisions.getCurrent("claim:region-a");
  assert.equal(finalHead.version, 3);
  assert.equal(finalHead.record.metadata.learningState.priorProbability, 0.18,
    "the second revision must use the current belief as its prior");
  assert.ok(finalHead.record.metadata.learningState.probability > 0.5);
  assert.equal(revisions.listEvents("claim:region-a").filter(item => item.eventType === "revise").length, 2);
});


test("misleading syndicated evidence is rejected and cannot bridge a long evidence interruption", async t => {
  const { cycle, revisions } = await setup(t, 0.9, {
    minimumIndependentEvidence: 4, minimumContradictions: 3, priorWeight: 1
  });
  const submit = (index, value, overrides = {}) => {
    const prediction = cycle.predict({ beliefKey: "claim:region-a", context: "region-a" });
    return cycle.observe({
      predictionId: prediction.predictionId,
      observation: observation(index, value, overrides)
    });
  };

  assert.equal(submit(0, false).decision, "challenge");
  submit(1, false);
  submit(2, false);
  for (let index = 30; index < 45; index += 1) {
    const result = submit(index, false, {
      sourceId: "syndicated-copy-" + index,
      lineageId: "single-origin-misleading-report",
      quality: 0.35,
      integrity: "unverified"
    });
    assert.equal(result.decision, "unresolved");
    assert.equal(result.reason, "insufficient-quality");
  }
  for (let index = 45; index < 53; index += 1) submit(index, true);

  assert.equal(revisions.getCurrent("claim:region-a").version, 1);
  assert.equal(revisions.getCurrent("claim:region-a").status, "active");
  assert.equal(revisions.listEvents("claim:region-a").filter(item => item.eventType === "revise").length, 0);
  const journal = revisions.listLearningJournal({ beliefKey: "claim:region-a", eventType: "observation" });
  assert.equal(journal.filter(item => item.payload.integrity === "unverified").length, 15);
  assert.ok(journal.filter(item => item.payload.integrity === "unverified").every(item => item.payload.decision === "unresolved"));
});
