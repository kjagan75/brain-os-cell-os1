import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BrainOsSourceRegistry } from "../../brain-os/learning/ingestion.mjs";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import {
  buildLanguageRelationCandidates,
  runLanguageRelationAcquisition
} from "../src/brain-os-language-relation-acquisition.mjs";

const recordedAt = "2026-12-08T12:00:00.000Z";
const source = {
  sourceId: "fixture:semantic-relations",
  name: "Semantic relation fixture",
  sourceType: "corpus",
  licence: "CC0-1.0",
  uri: "fixture://semantic-relations",
  register: "modern",
  languages: ["en", "ta"]
};

async function withStore(run) {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-relations-"));
  const store = new SqliteKnowledgeStore({ filePath: join(directory, "knowledge.sqlite") });
  try {
    await store.open();
    await store.addMany([
      { id: "ta:lexeme:nan", content: "நான்", metadata: { language: "ta", unitType: "lexeme" } },
      { id: "en:concept:first-person", content: "first-person pronoun", metadata: { language: "en", unitType: "concept" } },
      { id: "ta:grammar:sov", content: "Tamil subject-object-verb order", metadata: { language: "ta", unitType: "grammar-rule" } }
    ]);
    await run(store);
  } finally {
    if (store.count >= 0) await store.close();
    await rm(directory, { recursive: true, force: true });
  }
}

test("builds deterministic evidence-backed relationship candidates without validating them", () => {
  const result = buildLanguageRelationCandidates({
    language: "ta",
    source,
    recordedAt,
    relationships: [{
      from: "ta:lexeme:nan", to: "en:concept:first-person",
      type: "translates_to", confidence: 0.72,
      evidenceRefs: ["corpus-1:line-1"], locator: "line-1"
    }]
  });
  assert.equal(result.candidates.length, 1);
  assert.equal(result.candidates[0].status, "proposed");
  assert.equal(result.candidates[0].type, "translates_to");
  assert.equal(result.candidates[0].provenance.sourceType, "imported_knowledge");
  assert.deepEqual(result.candidates[0].evidenceRefs, ["corpus-1:line-1"]);
  const again = buildLanguageRelationCandidates({
    language: "ta", source, recordedAt,
    relationships: [{
      from: "ta:lexeme:nan", to: "en:concept:first-person",
      type: "translates_to", confidence: 0.72,
      evidenceRefs: ["corpus-1:line-1"], locator: "line-1"
    }]
  });
  assert.equal(result.candidates[0].id, again.candidates[0].id);
});

test("persists links through the existing SQLite knowledge store and survives restart", async () => {
  await withStore(async store => {
    const input = {
      language: "ta", source, recordedAt,
      sourceRegistry: new BrainOsSourceRegistry(),
      knowledgeStore: store,
      relationships: [
        {
          from: "ta:lexeme:nan", to: "en:concept:first-person",
          type: "translates_to", confidence: 0.72,
          evidenceRefs: ["corpus-1:line-1"], locator: "line-1"
        },
        {
          from: "ta:lexeme:nan", to: "ta:grammar:sov",
          type: "associated_with", confidence: 0.61,
          evidenceRefs: ["corpus-1:line-1", "grammar-ref-2"], locator: "line-1"
        }
      ]
    };
    const first = await runLanguageRelationAcquisition(input);
    assert.equal(first.accepted, 2);
    assert.equal(first.duplicates, 0);
    assert.ok(first.relations.every(item => item.status === "proposed"));
    assert.equal(store.listRelations().length, 2);

    const repeated = await runLanguageRelationAcquisition(input);
    assert.equal(repeated.accepted, 0);
    assert.equal(repeated.duplicates, 2);

    const relationId = first.relations[0].id;
    await store.close();
    await store.open();
    assert.equal(store.listRelations().length, 2);
    assert.equal(store.getRelation(relationId).status, "proposed");
    assert.equal(store.getRelationsFor("ta:lexeme:nan").length, 2);
  });
});

test("keeps malformed and missing-endpoint relationships unresolved", async () => {
  await withStore(async store => {
    const result = await runLanguageRelationAcquisition({
      language: "ta", source, recordedAt,
      sourceRegistry: new BrainOsSourceRegistry(),
      knowledgeStore: store,
      relationships: [
        {
          from: "ta:lexeme:nan", to: "missing",
          type: "translates_to", confidence: 0.8,
          evidenceRefs: ["evidence-1"], locator: "line-2"
        },
        {
          from: "ta:lexeme:nan", to: "ta:lexeme:nan",
          type: "associated_with", confidence: 0.8,
          evidenceRefs: ["evidence-2"], locator: "line-3"
        },
        {
          from: "ta:lexeme:nan", to: "ta:grammar:sov",
          type: "unknown-link", confidence: 0.8,
          evidenceRefs: ["evidence-3"], locator: "line-4"
        }
      ]
    });
    assert.equal(result.accepted, 0);
    assert.equal(store.listRelations().length, 0);
    assert.ok(result.diagnostics.some(item => item.reason?.includes("endpoints")));
    assert.ok(result.diagnostics.some(item => item.reason?.includes("self-relations")));
    assert.ok(result.diagnostics.some(item => item.reason?.includes("unsupported")));
  });
});

test("requires source evidence and explicit confidence for every proposed link", () => {
  const result = buildLanguageRelationCandidates({
    language: "en", source, recordedAt,
    relationships: [
      { from: "a", to: "b", type: "associated_with", confidence: 0.5, evidenceRefs: [], locator: "x" },
      { from: "a", to: "b", type: "associated_with", confidence: "likely", evidenceRefs: ["e"], locator: "y" }
    ]
  });
  assert.equal(result.candidates.length, 0);
  assert.equal(result.diagnostics.length, 2);
});
