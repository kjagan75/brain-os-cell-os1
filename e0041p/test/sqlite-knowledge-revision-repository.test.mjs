import test from "node:test";
import Database from "better-sqlite3";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteKnowledgeStore } from "../src/sqlite-knowledge-store.mjs";
import { SqliteKnowledgeRevisionRepository } from "../src/sqlite-knowledge-revision-repository.mjs";

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), "brain-os-e005-revision-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return join(dir, "shared.sqlite");
}
const record = (id, content) => ({
  id, content, createdAt: "2026-12-09T10:00:00.000Z",
  metadata: { kind: "rule", status: "validated", confidence: 0.9, provenance: { sourceType: "experiment", sourceRef: "fixture", recordedAt: "2026-12-09T10:00:00.000Z" }, evidenceRefs: ["ev-1"] }
});

test("bootstraps an existing E004 record and resolves it from the shared database", async t => {
  const filePath = await fixture(t);
  const store = await new SqliteKnowledgeStore({ filePath }).open();
  await store.add(record("v1", "Original belief"));
  const revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  const head = revisions.bootstrapBelief({ beliefKey: "claim:population", recordId: "v1", reason: "Explicitly registered existing E004 knowledge", evidenceRefs: ["ev-1"], confidence: 0.9 });
  assert.equal(head.record.id, "v1");
  assert.equal(head.version, 1);
  assert.equal(store.count, 1);
  assert.equal(revisions.listEvents("claim:population")[0].eventType, "bootstrap");
  await revisions.close();
  await store.close();
});

test("revision appends a new shared knowledge record and preserves historical version", async t => {
  const filePath = await fixture(t);
  const store = await new SqliteKnowledgeStore({ filePath }).open();
  await store.add(record("v1", "Original belief"));
  const revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  revisions.bootstrapBelief({ beliefKey: "claim:x", recordId: "v1", reason: "bootstrap" });
  const head = revisions.reviseBelief({
    beliefKey: "claim:x", expectedCurrentRecordId: "v1", newRecord: record("v2", "Corrected belief"),
    reason: "Reliable contradictory evidence", observationRefs: ["obs-2"], evidenceRefs: ["ev-2"],
    evaluatorDecision: { outcome: "revise", gate: "passed" }, confidenceBefore: 0.9, confidenceAfter: 0.96
  });
  assert.equal(head.record.id, "v2");
  assert.equal(head.version, 2);
  assert.equal(store.get("v1").content, "Original belief");
  assert.equal(store.get("v2").content, "Corrected belief");
  assert.deepEqual(revisions.listEvents("claim:x").map(e => e.eventType), ["bootstrap", "revise"]);
  assert.equal(store.count, 2);
  await revisions.close();
  const reopened = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  assert.equal(reopened.getCurrent("claim:x").record.id, "v2");
  assert.equal(reopened.getHistoricalRecord("v1").content, "Original belief");
  await reopened.close();
  await store.close();
});

test("explicit bootstrap rejects missing records and duplicate belief keys", async t => {
  const filePath = await fixture(t);
  const store = await new SqliteKnowledgeStore({ filePath }).open();
  await store.add(record("v1", "Belief"));
  const revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  assert.throws(() => revisions.bootstrapBelief({ beliefKey: "missing", recordId: "nope", reason: "test" }), /does not exist/);
  revisions.bootstrapBelief({ beliefKey: "claim:x", recordId: "v1", reason: "test" });
  assert.throws(() => revisions.bootstrapBelief({ beliefKey: "claim:x", recordId: "v1", reason: "duplicate" }), /already registered/);
  assert.equal(revisions.listEvents("claim:x").length, 1);
  await revisions.close();
  await store.close();
});

test("failed revision rolls back record, event and head atomically", async t => {
  const filePath = await fixture(t);
  const store = await new SqliteKnowledgeStore({ filePath }).open();
  await store.addMany([record("v1", "Original"), record("already-exists", "Collision")]);
  const revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  revisions.bootstrapBelief({ beliefKey: "claim:x", recordId: "v1", reason: "test" });
  const beforeCount = store.count;
  const beforeEvents = revisions.listEvents("claim:x").length;
  assert.throws(() => revisions.reviseBelief({
    beliefKey: "claim:x", expectedCurrentRecordId: "v1", newRecord: record("already-exists", "Conflict"),
    reason: "must rollback"
  }));
  assert.equal(store.count, beforeCount);
  assert.equal(revisions.listEvents("claim:x").length, beforeEvents);
  assert.equal(revisions.getCurrent("claim:x").record.id, "v1");
  await revisions.close();
  await store.close();
});

test("revision and its observation journal event commit atomically", async t => {
  const filePath = await fixture(t);
  const store = await new SqliteKnowledgeStore({ filePath }).open();
  await store.add(record("v1", "Original"));
  const revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  revisions.bootstrapBelief({ beliefKey: "claim:atomic", recordId: "v1", reason: "test" });
  revisions.appendLearningEvent({
    eventType: "prediction", beliefKey: "claim:atomic", predictionId: "prediction-atomic",
    payload: { predictionId: "prediction-atomic" }
  });
  const result = revisions.reviseBeliefWithLearningEvent({
    beliefKey: "claim:atomic", expectedCurrentRecordId: "v1",
    newRecord: record("v2", "Revised"), reason: "verified evidence",
    observationRefs: ["prediction-atomic"], evidenceRefs: ["ev-2"],
    evaluatorDecision: { gate: "passed" },
    learningEvent: {
      eventType: "observation", beliefKey: "claim:atomic", predictionId: "prediction-atomic",
      payload: { predictionId: "prediction-atomic", decision: "revised" }
    }
  });
  assert.equal(result.head.record.id, "v2");
  assert.deepEqual(revisions.listLearningJournal({ beliefKey: "claim:atomic" }).map(item => item.type),
    ["prediction", "observation"]);
  assert.equal(revisions.listEvents("claim:atomic").at(-1).eventType, "revise");
  await revisions.close();
  await store.close();
});

test("failed journal insert rolls back the new record, revision event and head update", async t => {
  const filePath = await fixture(t);
  const store = await new SqliteKnowledgeStore({ filePath }).open();
  await store.add(record("v1", "Original"));
  const revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  revisions.bootstrapBelief({ beliefKey: "claim:atomic-rollback", recordId: "v1", reason: "test" });
  revisions.appendLearningEvent({
    eventType: "observation", beliefKey: "claim:atomic-rollback", predictionId: "already-observed",
    payload: { predictionId: "already-observed", decision: "retain" }
  });
  const beforeEvents = revisions.listEvents("claim:atomic-rollback").length;
  assert.throws(() => revisions.reviseBeliefWithLearningEvent({
    beliefKey: "claim:atomic-rollback", expectedCurrentRecordId: "v1",
    newRecord: record("v2", "Must roll back"), reason: "test rollback",
    learningEvent: {
      eventType: "observation", beliefKey: "claim:atomic-rollback", predictionId: "already-observed",
      payload: { predictionId: "already-observed", decision: "revised" }
    }
  }), /UNIQUE constraint/);
  assert.equal(store.get("v2"), null);
  assert.equal(revisions.getCurrent("claim:atomic-rollback").record.id, "v1");
  assert.equal(revisions.listEvents("claim:atomic-rollback").length, beforeEvents);
  assert.equal(revisions.listLearningJournal({ beliefKey: "claim:atomic-rollback" }).length, 1);
  await revisions.close();
  await store.close();
});

test("optimistic concurrency rejects stale revisions and decisions", async t => {
  const filePath = await fixture(t);
  const store = await new SqliteKnowledgeStore({ filePath }).open();
  await store.add(record("v1", "Original"));
  const revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  revisions.bootstrapBelief({ beliefKey: "claim:x", recordId: "v1", reason: "test" });
  revisions.reviseBelief({ beliefKey: "claim:x", expectedCurrentRecordId: "v1", newRecord: record("v2", "Updated"), reason: "first" });
  assert.throws(() => revisions.reviseBelief({
    beliefKey: "claim:x", expectedCurrentRecordId: "v1", newRecord: record("v3", "Stale"), reason: "stale"
  }), /stale revision/);
  assert.throws(() => revisions.recordDecision({
    beliefKey: "claim:x", expectedCurrentRecordId: "v1", eventType: "challenge", reason: "stale"
  }), /stale decision/);
  assert.equal(store.get("v3"), null);
  assert.equal(revisions.getCurrent("claim:x").record.id, "v2");
  await revisions.close();
  await store.close();
});

test("challenge decision and observation journal commit atomically", async t => {
  const filePath = await fixture(t);
  const store = await new SqliteKnowledgeStore({ filePath }).open();
  await store.add(record("v1", "Original"));
  const revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  revisions.bootstrapBelief({ beliefKey: "claim:decision-atomic", recordId: "v1", reason: "test" });
  revisions.appendLearningEvent({
    eventId: "observation:duplicate", eventType: "observation",
    beliefKey: "claim:decision-atomic", predictionId: "duplicate",
    payload: { predictionId: "duplicate", decision: "retain" }
  });
  const beforeEvents = revisions.listEvents("claim:decision-atomic").length;
  assert.throws(() => revisions.recordDecisionWithLearningEvent({
    beliefKey: "claim:decision-atomic", expectedCurrentRecordId: "v1",
    eventType: "challenge", reason: "conflicting observation",
    observationRefs: ["duplicate"], evidenceRefs: ["ev-duplicate"],
    learningEvent: {
      eventId: "observation:duplicate", eventType: "observation",
      beliefKey: "claim:decision-atomic", predictionId: "duplicate",
      payload: { predictionId: "duplicate", decision: "challenge" }
    }
  }), /conflicting reuse of learning eventId/);
  assert.equal(revisions.getCurrent("claim:decision-atomic").status, "active");
  assert.equal(revisions.listEvents("claim:decision-atomic").length, beforeEvents);
  assert.equal(revisions.listLearningJournal({ beliefKey: "claim:decision-atomic" }).length, 1);

  const committed = revisions.recordDecisionWithLearningEvent({
    beliefKey: "claim:decision-atomic", expectedCurrentRecordId: "v1",
    eventType: "challenge", reason: "verified conflicting observation",
    observationRefs: ["prediction-2"], evidenceRefs: ["ev-2"],
    learningEvent: {
      eventId: "observation:prediction-2", eventType: "observation",
      beliefKey: "claim:decision-atomic", predictionId: "prediction-2",
      payload: { predictionId: "prediction-2", decision: "challenge" }
    }
  });
  assert.equal(committed.decision.eventType, "challenge");
  assert.equal(revisions.getCurrent("claim:decision-atomic").status, "challenged");
  assert.equal(revisions.listLearningJournal({ beliefKey: "claim:decision-atomic" }).length, 2);
  assert.throws(() => revisions.recordDecisionWithLearningEvent({
    beliefKey: "claim:decision-atomic", expectedCurrentRecordId: "v1",
    eventType: "challenge", reason: "duplicate concurrent challenge",
    learningEvent: {
      eventId: "observation:prediction-3", eventType: "observation",
      beliefKey: "claim:decision-atomic", predictionId: "prediction-3",
      payload: { predictionId: "prediction-3", decision: "challenge" }
    }
  }), /belief is no longer active/);
  assert.equal(revisions.listLearningJournal({ beliefKey: "claim:decision-atomic" }).length, 2);
  await revisions.close();
  await store.close();
});

test("challenge and reaffirm events append without changing the current version", async t => {
  const filePath = await fixture(t);
  const store = await new SqliteKnowledgeStore({ filePath }).open();
  await store.add(record("v1", "Original"));
  const revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  revisions.bootstrapBelief({ beliefKey: "claim:x", recordId: "v1", reason: "test" });
  revisions.recordDecisionWithLearningEvent({
    beliefKey: "claim:x", expectedCurrentRecordId: "v1", eventType: "challenge",
    reason: "conflicting observation", observationRefs: ["obs-1"],
    learningEvent: {
      eventId: "observation:obs-1", eventType: "observation", beliefKey: "claim:x",
      predictionId: "obs-1", payload: { predictionId: "obs-1", decision: "challenge" }
    }
  });
  assert.equal(revisions.getCurrent("claim:x").status, "challenged");
  revisions.recordDecisionWithLearningEvent({
    beliefKey: "claim:x", expectedCurrentRecordId: "v1", eventType: "reaffirm",
    reason: "independent check supports belief", evidenceRefs: ["ev-2"],
    learningEvent: {
      eventId: "observation:obs-2", eventType: "observation", beliefKey: "claim:x",
      predictionId: "obs-2", payload: { predictionId: "obs-2", decision: "retain" }
    }
  });
  assert.equal(revisions.getCurrent("claim:x").record.id, "v1");
  assert.equal(revisions.getCurrent("claim:x").status, "active");
  assert.equal(revisions.listLearningJournal({ beliefKey: "claim:x", eventType: "observation" }).length, 2);
  assert.deepEqual(revisions.listEvents("claim:x").map(e => e.eventType), ["bootstrap", "challenge", "reaffirm"]);
  await revisions.close();
  await store.close();
});


test("learning journal is append-only and survives closing and reopening the shared SQLite store", async t => {
  const filePath = await fixture(t);
  const store = await new SqliteKnowledgeStore({ filePath }).open();
  await store.add(record("v1", "Original belief"));
  let revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  revisions.bootstrapBelief({ beliefKey: "claim:journal", recordId: "v1", reason: "test" });
  revisions.appendLearningEvent({
    eventType: "prediction", beliefKey: "claim:journal", predictionId: "prediction-1",
    payload: { predictionId: "prediction-1", probability: 0.8, context: "region-a" },
    occurredAt: "2026-12-09T10:00:00.000Z"
  });
  revisions.appendLearningEvent({
    eventType: "observation", beliefKey: "claim:journal", predictionId: "prediction-1",
    payload: { predictionId: "prediction-1", value: true, decision: "retain" },
    occurredAt: "2026-12-09T10:01:00.000Z"
  });
  assert.throws(() => revisions.appendLearningEvent({
    eventType: "observation", beliefKey: "claim:journal", predictionId: "prediction-1",
    payload: { value: false }
  }), /UNIQUE constraint/);
  assert.equal(revisions.listLearningJournal().length, 2);
  await revisions.close();
  revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  const journal = revisions.listLearningJournal({ beliefKey: "claim:journal" });
  assert.deepEqual(journal.map(item => item.type), ["prediction", "observation"]);
  assert.equal(journal[0].payload.probability, 0.8);
  assert.equal(journal[1].payload.value, true);
  await revisions.close();
  await store.close();
});


test("hypothesis-comparison journal events are accepted and survive reopen", async t => {
  const filePath = await fixture(t);
  const store = await new SqliteKnowledgeStore({ filePath }).open();
  await store.add(record("v1", "Original"));
  let revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  revisions.bootstrapBelief({ beliefKey: "claim:hypothesis", recordId: "v1", reason: "test" });
  revisions.appendLearningEvent({
    eventType: "hypothesis-comparison", beliefKey: "claim:hypothesis",
    payload: { decision: "distinguished", selectedHypothesisId: "h-a" },
    occurredAt: "2026-12-09T10:00:00.000Z"
  });
  await revisions.close();
  revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  const journal = revisions.listLearningJournal({ beliefKey: "claim:hypothesis" });
  assert.equal(journal[0].type, "hypothesis-comparison");
  assert.equal(journal[0].payload.selectedHypothesisId, "h-a");
  await revisions.close();
  await store.close();
});


test("upgrades the existing learning journal schema without losing prior events", async t => {
  const filePath = await fixture(t);
  const legacy = new Database(filePath);
  legacy.exec(`
    CREATE TABLE knowledge_learning_journal(
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id TEXT NOT NULL UNIQUE,
      event_type TEXT NOT NULL CHECK(event_type IN ('prediction','observation','verification-selection')),
      belief_key TEXT NOT NULL,
      prediction_id TEXT,
      payload_json TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    INSERT INTO knowledge_learning_journal(event_id,event_type,belief_key,prediction_id,payload_json,occurred_at)
    VALUES('legacy-event','verification-selection','claim:legacy',NULL,'{"decision":"selected"}','2026-12-09T10:00:00.000Z');
  `);
  legacy.close();

  const revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  const prior = revisions.listLearningJournal({ beliefKey: "claim:legacy" });
  assert.equal(prior.length, 1);
  assert.equal(prior[0].type, "verification-selection");
  assert.equal(prior[0].payload.decision, "selected");
  revisions.appendLearningEvent({
    eventType: "hypothesis-comparison", beliefKey: "claim:legacy",
    payload: { decision: "ambiguous" }
  });
  assert.equal(revisions.listLearningJournal({ beliefKey: "claim:legacy" }).length, 2);
  await revisions.close();
});


test("learning journal retries are idempotent and conflicting event ID reuse is rejected", async t => {
  const filePath = await fixture(t);
  const store = await new SqliteKnowledgeStore({ filePath }).open();
  await store.add(record("v1", "Original"));
  const revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  revisions.bootstrapBelief({ beliefKey: "claim:idempotent", recordId: "v1", reason: "test" });

  const event = {
    eventId: "observation:idempotent",
    eventType: "observation",
    beliefKey: "claim:idempotent",
    predictionId: "prediction:idempotent",
    payload: { predictionId: "prediction:idempotent", decision: "retain" },
    occurredAt: "2026-12-09T10:00:00.000Z"
  };
  const first = revisions.appendLearningEvent(event);
  const retry = revisions.appendLearningEvent(event);
  assert.deepEqual(retry, first);
  assert.equal(revisions.listLearningJournal({ beliefKey: "claim:idempotent", eventType: "observation" }).length, 1);
  assert.throws(() => revisions.appendLearningEvent({
    ...event, payload: { predictionId: "prediction:idempotent", decision: "revise" }
  }), /conflicting reuse of learning eventId/);
  assert.equal(revisions.listLearningJournal({ beliefKey: "claim:idempotent", eventType: "observation" }).length, 1);

  const revisionEvent = {
    eventId: "observation:atomic-idempotent",
    eventType: "observation",
    beliefKey: "claim:idempotent",
    predictionId: "prediction:atomic-idempotent",
    payload: { predictionId: "prediction:atomic-idempotent", decision: "revised" },
    occurredAt: "2026-12-09T10:01:00.000Z"
  };
  const revisedRecord = record("v2", "Revised");
  const commit = () => revisions.reviseBeliefWithLearningEvent({
    beliefKey: "claim:idempotent", expectedCurrentRecordId: "v1",
    newRecord: revisedRecord, reason: "verified evidence",
    observationRefs: ["prediction:atomic-idempotent"], evidenceRefs: ["ev-2"],
    occurredAt: revisionEvent.occurredAt, learningEvent: revisionEvent
  });
  const committed = commit();
  const retried = commit();
  assert.equal(committed.head.record.id, "v2");
  assert.equal(retried.head.record.id, "v2");
  assert.equal(revisions.getCurrent("claim:idempotent").version, 2);
  assert.equal(revisions.listEvents("claim:idempotent").filter(item => item.eventType === "revise").length, 1);
  assert.equal(revisions.listLearningJournal({ beliefKey: "claim:idempotent", eventType: "observation" }).length, 2);
  assert.throws(() => revisions.reviseBeliefWithLearningEvent({
    beliefKey: "claim:idempotent", expectedCurrentRecordId: "v1",
    newRecord: record("v2", "Revised"), reason: "different reason",
    observationRefs: ["prediction:atomic-idempotent"], evidenceRefs: ["ev-2"],
    learningEvent: revisionEvent
  }), /does not match the committed revision/);
  assert.throws(() => revisions.reviseBeliefWithLearningEvent({
    beliefKey: "claim:idempotent", expectedCurrentRecordId: "v2",
    newRecord: record("v3", "Conflicting revision"), reason: "conflicting retry",
    learningEvent: { ...revisionEvent, payload: { decision: "different" } }
  }), /conflicting reuse of learning eventId/);

  const decisionEvent = {
    eventId: "observation:decision-idempotent",
    eventType: "observation",
    beliefKey: "claim:idempotent",
    predictionId: "prediction:decision-idempotent",
    payload: { predictionId: "prediction:decision-idempotent", decision: "challenge" },
    occurredAt: "2026-12-09T10:02:00.000Z"
  };
  const decisionArgs = {
    beliefKey: "claim:idempotent", expectedCurrentRecordId: "v2",
    eventType: "challenge", reason: "new evidence requires review",
    observationRefs: ["prediction:decision-idempotent"], evidenceRefs: ["ev-3"],
    evaluatorDecision: { action: "challenge" }, confidenceBefore: 0.8,
    confidenceAfter: 0.6, occurredAt: decisionEvent.occurredAt,
    learningEvent: decisionEvent
  };
  const firstDecision = revisions.recordDecisionWithLearningEvent(decisionArgs);
  const retryDecision = revisions.recordDecisionWithLearningEvent(decisionArgs);
  assert.deepEqual(retryDecision.decision, firstDecision.decision);
  assert.equal(revisions.listEvents("claim:idempotent").filter(item => item.eventType === "challenge").length, 1);
  assert.throws(() => revisions.recordDecisionWithLearningEvent({
    ...decisionArgs, confidenceAfter: 0.5
  }), /does not match the committed decision/);

  await revisions.close();
  await store.close();
});

test("P0.4 injected SQLite failures roll back every revision transaction boundary and allow retry", async t => {
  const cases = [
    {
      name: "revised record insert",
      trigger: `CREATE TRIGGER inject_revised_record BEFORE INSERT ON knowledge_records
        WHEN NEW.id='v2' BEGIN SELECT RAISE(ABORT,'injected revised-record failure'); END;`
    },
    {
      name: "revision event insert",
      trigger: `CREATE TRIGGER inject_revision_event BEFORE INSERT ON knowledge_revision_events
        WHEN NEW.event_type='revise' BEGIN SELECT RAISE(ABORT,'injected revision-event failure'); END;`
    },
    {
      name: "belief head update",
      trigger: `CREATE TRIGGER inject_head_update BEFORE UPDATE ON knowledge_revision_heads
        WHEN NEW.current_record_id='v2' BEGIN SELECT RAISE(ABORT,'injected head-update failure'); END;`
    },
    {
      name: "learning journal insert",
      trigger: `CREATE TRIGGER inject_learning_journal BEFORE INSERT ON knowledge_learning_journal
        WHEN NEW.event_id='observation:failure-boundary' BEGIN SELECT RAISE(ABORT,'injected journal failure'); END;`
    }
  ];

  for (const scenario of cases) {
    const filePath = await fixture(t);
    const store = await new SqliteKnowledgeStore({ filePath }).open();
    await store.add(record("v1", "Original"));
    const revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
    revisions.bootstrapBelief({ beliefKey: "claim:p04:" + scenario.name, recordId: "v1", reason: "test" });
    const beliefKey = "claim:p04:" + scenario.name;
    const faultDb = new Database(filePath);
    faultDb.exec(scenario.trigger);

    const commit = () => revisions.reviseBeliefWithLearningEvent({
      beliefKey, expectedCurrentRecordId: "v1",
      newRecord: record("v2", "Revised"),
      reason: "Atomic P0.4 fault injection",
      observationRefs: ["prediction-p04"], evidenceRefs: ["evidence-p04"],
      evaluatorDecision: { gate: "passed" }, confidenceBefore: 0.9, confidenceAfter: 0.95,
      learningEvent: {
        eventId: "observation:failure-boundary", eventType: "observation",
        beliefKey, predictionId: "prediction-p04",
        payload: { predictionId: "prediction-p04", decision: "revised" }
      }
    });

    assert.throws(commit, /injected/);
    assert.equal(revisions.getCurrent(beliefKey).record.id, "v1", scenario.name + " must preserve prior head");
    assert.equal(revisions.getCurrent(beliefKey).version, 1, scenario.name + " must preserve prior version");
    assert.equal(revisions.getHistoricalRecord("v2"), null, scenario.name + " must roll back inserted record");
    assert.deepEqual(revisions.listEvents(beliefKey).map(event => event.eventType), ["bootstrap"]);
    assert.equal(revisions.listLearningJournal({ beliefKey, eventType: "observation" }).length, 0);

    faultDb.exec("DROP TRIGGER " + (
      scenario.name === "revised record insert" ? "inject_revised_record" :
      scenario.name === "revision event insert" ? "inject_revision_event" :
      scenario.name === "belief head update" ? "inject_head_update" : "inject_learning_journal"
    ));
    commit();
    assert.equal(revisions.getCurrent(beliefKey).record.id, "v2");
    assert.equal(revisions.getCurrent(beliefKey).version, 2);
    assert.deepEqual(revisions.listEvents(beliefKey).map(event => event.eventType), ["bootstrap", "revise"]);
    assert.equal(revisions.listLearningJournal({ beliefKey, eventType: "observation" }).length, 1);

    faultDb.close();
    await revisions.close();
    await store.close();
  }
});

test("P0.4 injected challenge journal failure rolls back decision status and event", async t => {
  const filePath = await fixture(t);
  const store = await new SqliteKnowledgeStore({ filePath }).open();
  await store.add(record("v1", "Original"));
  const revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  revisions.bootstrapBelief({ beliefKey: "claim:p04:challenge", recordId: "v1", reason: "test" });
  const faultDb = new Database(filePath);
  faultDb.exec(`CREATE TRIGGER inject_challenge_journal BEFORE INSERT ON knowledge_learning_journal
    WHEN NEW.event_id='observation:challenge-fault' BEGIN SELECT RAISE(ABORT,'injected challenge journal failure'); END;`);

  const commit = () => revisions.recordDecisionWithLearningEvent({
    beliefKey: "claim:p04:challenge", expectedCurrentRecordId: "v1",
    eventType: "challenge", reason: "Verified conflicting evidence",
    observationRefs: ["prediction-challenge"], evidenceRefs: ["evidence-challenge"],
    learningEvent: {
      eventId: "observation:challenge-fault", eventType: "observation",
      beliefKey: "claim:p04:challenge", predictionId: "prediction-challenge",
      payload: { predictionId: "prediction-challenge", decision: "challenge" }
    }
  });

  assert.throws(commit, /injected challenge journal failure/);
  assert.equal(revisions.getCurrent("claim:p04:challenge").status, "active");
  assert.deepEqual(revisions.listEvents("claim:p04:challenge").map(event => event.eventType), ["bootstrap"]);
  assert.equal(revisions.listLearningJournal({ beliefKey: "claim:p04:challenge", eventType: "observation" }).length, 0);

  faultDb.exec("DROP TRIGGER inject_challenge_journal");
  commit();
  assert.equal(revisions.getCurrent("claim:p04:challenge").status, "challenged");
  assert.deepEqual(revisions.listEvents("claim:p04:challenge").map(event => event.eventType), ["bootstrap", "challenge"]);
  assert.equal(revisions.listLearningJournal({ beliefKey: "claim:p04:challenge", eventType: "observation" }).length, 1);

  faultDb.close();
  await revisions.close();
  await store.close();
});



test("learning journal keyset pagination reads beyond 10,000 rows without gaps or duplicates", async t => {
  const filePath = await fixture(t);
  const store = await new SqliteKnowledgeStore({ filePath }).open();
  await store.add(record("v1", "Original"));
  const revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  revisions.bootstrapBelief({ beliefKey: "page:one", recordId: "v1", reason: "pagination test" });

  for (let index = 0; index < 10005; index += 1) {
    revisions.appendLearningEvent({
      eventId: "page-event-" + index,
      eventType: "verification-selection",
      beliefKey: "page:one",
      payload: { index },
      occurredAt: "2026-12-09T10:00:00.000Z"
    });
  }
  revisions.appendLearningEvent({
    eventId: "other-namespace-event",
    eventType: "verification-selection",
    beliefKey: "page:two",
    payload: { index: -1 },
    occurredAt: "2026-12-09T10:00:00.000Z"
  });

  const first = revisions.listLearningJournal({ beliefKeyPrefix: "page:one", limit: 10000 });
  assert.equal(first.length, 10000);
  assert.equal(first[0].payload.index, undefined, "bootstrap is included in the first page");
  assert.equal(first[1].payload.index, 0);
  assert.equal(first.at(-1).payload.index, 9998);

  const second = revisions.listLearningJournal({
    beliefKeyPrefix: "page:one", limit: 10000, afterSequence: first.at(-1).sequence
  });
  assert.equal(second.length, 6);
  assert.equal(second[0].payload.index, 9999);
  assert.equal(second.at(-1).payload.index, 10004);
  assert.equal(new Set([...first, ...second].map(item => item.eventId)).size, 10006);
  assert.ok([...first, ...second].every(item => item.beliefKey === "page:one"));
  assert.throws(() => revisions.listLearningJournal({ limit: 100001 }), /limit must be an integer from 1 to 100000/);
  assert.throws(() => revisions.listLearningJournal({ afterSequence: -1 }), /afterSequence must be a non-negative safe integer/);

  await revisions.close();
  await store.close();
});
