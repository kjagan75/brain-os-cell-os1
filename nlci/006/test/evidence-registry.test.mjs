import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openNLCIEvidenceRegistry } from "../src/evidence-registry.mjs";
import { createEnglishInputRecord } from "../../001/src/english-input.mjs";
import { representEnglishSemantics } from "../../003/src/semantic-representation.mjs";
import { KnowledgeClassification } from "../../../e0042b/src/knowledge-classification.mjs";
import { groundEnglishSemantics } from "../../004/src/knowledge-grounding.mjs";
import { assessNLCIEvidence } from "../../005/src/evidence-assessment.mjs";

const at = "2026-12-15T12:00:00.000Z";
const evidenceRecord = (id, overrides = {}) => ({
  id,
  knowledgeId: "alice",
  stance: "supports",
  sourceType: "experiment",
  sourceRef: "experiment:" + id,
  recordedAt: at,
  ...overrides
});
function withDatabase(run) {
  const directory = mkdtempSync(join(tmpdir(), "nlci-006-"));
  const databasePath = join(directory, "evidence.sqlite");
  try { return run(databasePath); }
  finally { rmSync(directory, { recursive: true, force: true }); }
}

test("persists evidence records across close and reopen", () => withDatabase(path => {
  const first = openNLCIEvidenceRegistry({ databasePath: path });
  first.addEvidence(evidenceRecord("ev-1"));
  assert.equal(first.evidenceCount, 1);
  first.close();
  const second = openNLCIEvidenceRegistry({ databasePath: path });
  assert.deepEqual(second.getEvidence("ev-1"), evidenceRecord("ev-1"));
  assert.equal(second.evidenceCount, 1);
  second.close();
}));

test("exposes NLCI-005 listEvidence adapter in deterministic ID order", () => withDatabase(path => {
  const registry = openNLCIEvidenceRegistry({ databasePath: path });
  registry.addEvidence(evidenceRecord("ev-z"));
  registry.addEvidence(evidenceRecord("ev-a", { stance: "contradicts" }));
  const rows = registry.listEvidence();
  assert.deepEqual(rows.map(row => row.id), ["ev-a", "ev-z"]);
  assert.deepEqual(Object.keys(rows[0]).sort(), [
    "id", "knowledgeId", "recordedAt", "sourceRef", "sourceType", "stance"
  ]);
  registry.close();
}));

test("integrates the persistent registry directly with NLCI-005", () => withDatabase(path => {
  const input = createEnglishInputRecord({
    text: "Alice builds robots.",
    recordId: "nlci-006-integration",
    receivedAt: at
  });
  const semantic = representEnglishSemantics(input);
  const knowledge = new KnowledgeClassification({ records: [{
    id: "alice",
    content: "Alice",
    kind: "entity",
    status: "hypothesis",
    confidence: 0.6,
    tags: [],
    provenance: { sourceType: "user_input", sourceRef: "test", recordedAt: at },
    evidenceRefs: ["ev-1"]
  }] });
  const grounding = groundEnglishSemantics(semantic, knowledge);
  const registry = openNLCIEvidenceRegistry({ databasePath: path });
  registry.addEvidence(evidenceRecord("ev-1"));
  const assessment = assessNLCIEvidence(grounding, registry);
  const candidate = assessment.sentences.flatMap(s => s.clauses.flatMap(c => c.mentions))
    .flatMap(m => m.candidates)[0];
  assert.equal(candidate.assessment.metadataStatus, "support_only_metadata");
  assert.equal(candidate.assessment.resolvedEvidence[0].id, "ev-1");
  registry.close();
}));

test("preserves exact declared metadata strings without trimming", () => withDatabase(path => {
  const registry = openNLCIEvidenceRegistry({ databasePath: path });
  const source = evidenceRecord(" ev-spaced ", {
    knowledgeId: " knowledge ",
    sourceType: " experiment ",
    sourceRef: " source:ref "
  });
  registry.addEvidence(source);
  assert.deepEqual(registry.getEvidence(" ev-spaced "), source);
  registry.close();
}));

test("rejects duplicate IDs without replacing existing evidence", () => withDatabase(path => {
  const registry = openNLCIEvidenceRegistry({ databasePath: path });
  registry.addEvidence(evidenceRecord("ev-1"));
  assert.throws(() => registry.addEvidence(evidenceRecord("ev-1", { stance: "contradicts" })));
  assert.equal(registry.getEvidence("ev-1").stance, "supports");
  assert.equal(registry.evidenceCount, 1);
  registry.close();
}));

test("validates fields, stance and calendar-valid timestamps", () => withDatabase(path => {
  const registry = openNLCIEvidenceRegistry({ databasePath: path });
  assert.throws(() => registry.addEvidence(evidenceRecord(" ", {})), /id/);
  assert.throws(() => registry.addEvidence(evidenceRecord("ev-1", { stance: "maybe" })), /stance/);
  assert.throws(() => registry.addEvidence(evidenceRecord("ev-2", { recordedAt: "2026-02-31T12:00:00.000Z" })), /calendar/);
  assert.throws(() => registry.addEvidence(evidenceRecord("ev-3", { recordedAt: "2026-12-15" })), /ISO-8601/);
  assert.equal(registry.evidenceCount, 0);
  registry.close();
}));

test("returns immutable snapshots that cannot mutate persisted records", () => withDatabase(path => {
  const registry = openNLCIEvidenceRegistry({ databasePath: path });
  registry.addEvidence(evidenceRecord("ev-1"));
  const snapshot = registry.listEvidence();
  assert.equal(Object.isFrozen(snapshot[0]), true);
  assert.throws(() => { snapshot[0].stance = "contradicts"; }, TypeError);
  assert.equal(registry.getEvidence("ev-1").stance, "supports");
  registry.close();
}));

test("rejects operations after close", () => withDatabase(path => {
  const registry = openNLCIEvidenceRegistry({ databasePath: path });
  registry.close();
  assert.throws(() => registry.listEvidence(), /closed/);
  assert.throws(() => registry.addEvidence(evidenceRecord("ev-1")), /closed/);
}));

test("rejects unsupported database schema versions", () => withDatabase(path => {
  const database = new DatabaseSync(path);
  database.exec("PRAGMA user_version = 99");
  database.close();
  assert.throws(() => openNLCIEvidenceRegistry({ databasePath: path }), /unsupported.*schema version/);
}));
