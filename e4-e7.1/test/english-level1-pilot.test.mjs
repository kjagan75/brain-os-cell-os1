import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runEnglishLevel1Pilot } from "../src/english-level1-pilot.mjs";

test("English Level 1 persists alphabet knowledge, transfers to held-out letters and abstains on unknown input", async () => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-e4-e7-1-"));
  const databasePath = join(directory, "english.sqlite");
  try {
    const result = await runEnglishLevel1Pilot({ databasePath });
    assert.equal(result.interface.memory, "E004.1P SqliteKnowledgeStore");
    assert.equal(result.interface.retrieval, "E004.2B SqliteKnowledgeRetrieval");
    assert.equal(result.evaluation.heldOutKnownLetters, 3);
    assert.equal(result.evaluation.correctKnownLetters, 3);
    assert.equal(result.evaluation.accuracy, 1);
    assert.equal(result.evaluation.unknownProbeAbstained, true);
    assert.equal(result.evaluation.passed, true);

    const restarted = await runEnglishLevel1Pilot({ databasePath });
    assert.deepEqual(restarted.teachingRecords, result.teachingRecords);
    assert.equal(restarted.persistedRecordCount, result.persistedRecordCount);
    assert.equal(restarted.evaluation.passed, true);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("English Level 1 rejects inconsistent teaching input", async () => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-e4-e7-1-invalid-"));
  try {
    await assert.rejects(
      runEnglishLevel1Pilot({ databasePath: join(directory, "bad.sqlite"), alphabet: "abc", vowels: ["a","e"] }),
      /vowels must be unique members/
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
