import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { KnowledgeClassification } from "../../e0042b/src/knowledge-classification.mjs";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { SqliteKnowledgeRevisionRepository } from "../../e0041p/src/sqlite-knowledge-revision-repository.mjs";
import { SharedCoreCandidatePolicy } from "./shared-core-candidate.mjs";

async function setup(t, episode) {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-e005-candidate-"));
  const filePath = join(directory, "shared.sqlite");
  const knowledgeStore = await new SqliteKnowledgeStore({ filePath }).open();
  const revisionRepository = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  const classificationStore = new KnowledgeClassification();
  const candidate = new SharedCoreCandidatePolicy({
    episode, classificationStore, knowledgeStore, revisionRepository, namespace: "candidate-test"
  });
  t.after(async () => {
    await revisionRepository.close();
    await knowledgeStore.close();
    await rm(directory, { recursive: true, force: true });
  });
  return { candidate, revisionRepository, classificationStore };
}

function observation(index, value, overrides = {}) {
  return {
    index, value, context: "region-a",
    sourceId: "source-" + index, lineageId: "lineage-" + index,
    quality: 0.95, integrity: "verified", observedAt: 1800000000000 + index,
    ...overrides
  };
}

test("benchmark candidate uses shared SQLite revision lifecycle and only revises after its evidence gate", async t => {
  const episode = { episodeId: "candidate-smoke", initialBeliefs: { "region-a": 0.9 }, observations: [] };
  const { candidate, revisionRepository, classificationStore } = await setup(t, episode);
  let probability;
  for (let index = 0; index < 5; index += 1) {
    probability = await candidate.predict("region-a");
    await candidate.observe(observation(index, false));
  }
  assert.equal(probability, 0.9);
  const head = revisionRepository.getCurrent("e005:candidate-test:region-a");
  assert.equal(head.version, 2);
  assert.equal(head.record.metadata.learningState.probability, 1.9 / 6);
  assert.equal(classificationStore.getRecord(head.record.id).status, "validated");
  assert.equal(candidate.revisions.length, 1);
  assert.deepEqual(revisionRepository.listEvents("e005:candidate-test:region-a").map(event => event.eventType),
    ["bootstrap", "challenge", "revise"]);
});

test("benchmark candidate leaves low-quality observations unresolved", async t => {
  const episode = { episodeId: "candidate-low-quality", initialBeliefs: { "region-a": 0.9 }, observations: [] };
  const { candidate, revisionRepository } = await setup(t, episode);
  for (let index = 0; index < 5; index += 1) {
    await candidate.predict("region-a");
    const result = await candidate.observe(observation(index, false, { quality: 0.4 }));
    assert.equal(result.decision, "unresolved");
    assert.equal(result.reason, "insufficient-quality");
  }
  assert.equal(revisionRepository.getCurrent("e005:candidate-test:region-a").version, 1);
  assert.equal(candidate.revisions.length, 0);
});

test("new contexts receive separate explicitly scoped beliefs", async t => {
  const episode = { episodeId: "candidate-context", initialBeliefs: { "region-a": 0.9 }, observations: [] };
  const { candidate, revisionRepository } = await setup(t, episode);
  assert.equal(await candidate.predict("region-a"), 0.9);
  await candidate.observe(observation(1, true));
  assert.equal(await candidate.predict("region-b"), 0.5);
  await candidate.observe(observation(2, false, { context: "region-b" }));
  assert.equal(await candidate.predict("region-a"), 0.9);
  assert.equal(revisionRepository.getCurrent("e005:candidate-test:region-a").version, 1);
  assert.equal(revisionRepository.getCurrent("e005:candidate-test:region-b").version, 1);
});
