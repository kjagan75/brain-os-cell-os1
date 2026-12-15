import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openNLCIEvidenceRegistry } from "../../006/src/evidence-registry.mjs";
import { openNLCIEvidenceContentStore } from "../src/evidence-content-store.mjs";

const at = "2026-12-15T17:00:00.000Z";
const payload = (evidenceId, overrides = {}) => ({
  evidenceId,
  content: "  Alice's experiment: ΔE = 2.5.\n",
  sourceRef: "lab:experiment-42",
  capturedAt: at,
  ...overrides
});
function seedMetadata(path, evidenceId, sourceRef = "lab:experiment-42") {
  const registry = openNLCIEvidenceRegistry({ databasePath: path });
  registry.addEvidence({
    id: evidenceId, knowledgeId: "alice", stance: "supports",
    sourceType: "experiment", sourceRef, recordedAt: at
  });
  registry.close();
}
function withDatabase(run) {
  const directory = mkdtempSync(join(tmpdir(), "nlci-007-"));
  const databasePath = join(directory, "nlci.sqlite");
  try { return run(databasePath); }
  finally { rmSync(directory, { recursive: true, force: true }); }
}

test("stores exact UTF-8 content and computes SHA-256 over exact bytes", () => withDatabase(path => {
  const store = openNLCIEvidenceContentStore({ databasePath: path });
  const input = payload("ev-1");
  const saved = store.addEvidenceContent(input);
  assert.equal(saved.content, input.content);
  assert.equal(saved.contentSha256, createHash("sha256").update(input.content, "utf8").digest("hex"));
  assert.equal(saved.contentType, "text/plain; charset=utf-8");
  store.close();
}));

test("persists content across close and reopen", () => withDatabase(path => {
  const first = openNLCIEvidenceContentStore({ databasePath: path });
  first.addEvidenceContent(payload("ev-1"));
  first.close();
  const second = openNLCIEvidenceContentStore({ databasePath: path });
  assert.equal(second.getEvidenceContent("ev-1").content, payload("ev-1").content);
  assert.equal(second.contentCount, 1);
  second.close();
}));

test("shares a database with NLCI-006 metadata without changing its adapter", () => withDatabase(path => {
  const metadata = openNLCIEvidenceRegistry({ databasePath: path });
  metadata.addEvidence({
    id: "ev-1", knowledgeId: "alice", stance: "supports",
    sourceType: "experiment", sourceRef: "lab:experiment-42", recordedAt: at
  });
  const content = openNLCIEvidenceContentStore({ databasePath: path });
  content.addEvidenceContent(payload("ev-1"));
  assert.equal(metadata.listEvidence()[0].id, content.getEvidenceContent("ev-1").evidenceId);
  assert.equal(metadata.listEvidence()[0].stance, "supports");
  assert.equal(metadata.listEvidence().length, 1);
  content.close();
  metadata.close();
}));

test("lists deterministically and returns immutable snapshots", () => withDatabase(path => {
  const store = openNLCIEvidenceContentStore({ databasePath: path });
  store.addEvidenceContent(payload("ev-z"));
  store.addEvidenceContent(payload("ev-a"));
  const rows = store.listEvidenceContent();
  assert.deepEqual(rows.map(row => row.evidenceId), ["ev-a", "ev-z"]);
  assert.equal(Object.isFrozen(rows[0]), true);
  assert.throws(() => { rows[0].content = "tampered"; }, TypeError);
  store.close();
}));

test("rejects payloads without matching metadata or with mismatched provenance", () => withDatabase(path => {
  const registry = openNLCIEvidenceRegistry({ databasePath: path });
  registry.addEvidence({
    id: "ev-1", knowledgeId: "alice", stance: "supports",
    sourceType: "experiment", sourceRef: "declared:source", recordedAt: at
  });
  registry.close();
  const store = openNLCIEvidenceContentStore({ databasePath: path });
  assert.throws(() => store.addEvidenceContent(payload("unknown")), /metadata record does not exist/);
  assert.throws(() => store.addEvidenceContent(payload("ev-1")), /sourceRef must match/);
  store.close();
}));

test("rejects duplicate IDs without replacing original payload", () => withDatabase(path => {
  const store = openNLCIEvidenceContentStore({ databasePath: path });
  store.addEvidenceContent(payload("ev-1"));
  assert.throws(() => store.addEvidenceContent(payload("ev-1", { content: "replacement" })));
  assert.equal(store.getEvidenceContent("ev-1").content, payload("ev-1").content);
  store.close();
}));

test("validates fields and calendar-valid timestamps", () => withDatabase(path => {
  const store = openNLCIEvidenceContentStore({ databasePath: path });
  assert.throws(() => store.addEvidenceContent(payload(" ", {})), /evidenceId/);
  assert.throws(() => store.addEvidenceContent(payload("ev-1", { content: "" })), /non-empty/);
  assert.throws(() => store.addEvidenceContent(payload("ev-2", { sourceRef: " " })), /sourceRef/);
  assert.throws(() => store.addEvidenceContent(payload("ev-3", { capturedAt: "2026-02-31T12:00:00.000Z" })), /calendar/);
  assert.throws(() => store.addEvidenceContent(payload("ev-4", { capturedAt: "2026-12-15" })), /ISO-8601/);
  assert.equal(store.contentCount, 0);
  store.close();
}));

test("rejects payloads larger than 1 MiB measured in UTF-8 bytes", () => withDatabase(path => {
  const store = openNLCIEvidenceContentStore({ databasePath: path });
  assert.throws(() => store.addEvidenceContent(payload("ev-large", {
    content: "é".repeat(524289)
  })), /1 MiB/);
  store.close();
}));

test("detects payload corruption on read", () => withDatabase(path => {
  const store = openNLCIEvidenceContentStore({ databasePath: path });
  store.addEvidenceContent(payload("ev-1"));
  const db = new DatabaseSync(path);
  db.prepare("UPDATE nlci_evidence_content SET content = ? WHERE evidence_id = ?")
    .run("altered payload", "ev-1");
  db.close();
  assert.throws(() => store.getEvidenceContent("ev-1"), /integrity check failed/);
  store.close();
}));

test("rejects operations after close", () => withDatabase(path => {
  const store = openNLCIEvidenceContentStore({ databasePath: path });
  store.close();
  assert.throws(() => store.listEvidenceContent(), /closed/);
  assert.throws(() => store.addEvidenceContent(payload("ev-1")), /closed/);
}));
