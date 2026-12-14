import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildScenario,
  loadPrerequisiteManifest,
  runIntegratedValidation,
  selectGroundedKnowledge
} from "../src/integrated-validation.mjs";
import { KnowledgeClassification } from "../../e0042b/src/knowledge-classification.mjs";

test("scenario keeps hypotheses, observations, validated knowledge and semantic relations distinct", () => {
  const scenario = buildScenario();
  const classification = new KnowledgeClassification(scenario);
  assert.equal(classification.getRecord("hypothesis-cold-start").status, "hypothesis");
  assert.equal(classification.getRecord("rule-provisioned-concurrency").status, "validated");
  assert.deepEqual(classification.getRecord("hypothesis-cold-start").evidenceRefs, []);
  assert.equal(classification.getRelationsFor("observation-cold-start").length, 2);
});

test("grounded retrieval excludes hypotheses and requires evidence plus activation", () => {
  const classification = new KnowledgeClassification(buildScenario());
  const selected = selectGroundedKnowledge(classification, {
    neurons: [
      { id: "hypothesis-cold-start", activation: 1 },
      { id: "rule-provisioned-concurrency", activation: 0.9 }
    ]
  });
  assert.deepEqual(selected.map(record => record.id), ["rule-provisioned-concurrency"]);
  const noActivation = selectGroundedKnowledge(classification, {
    neurons: [{ id: "rule-provisioned-concurrency", activation: 0.1 }]
  });
  assert.deepEqual(noActivation, []);
});

test("prerequisite manifest covers E001 through E004 and keeps E004.2B review-pending", async () => {
  const manifest = await loadPrerequisiteManifest();
  const stages = new Map(manifest.stages.map(stage => [stage.stage, stage]));
  for (const stage of ["E001", "E002", "E003.1", "E003.2", "E003.3", "E003.4", "E003.5", "E004.1", "E004.1P", "E004.1G", "E004.2A", "E004.2B"]) {
    assert.ok(stages.has(stage), "missing " + stage);
  }
  assert.equal(stages.get("E004.2B").status, "ci-passed-review-pending");
  assert.equal(stages.get("E004.1G").status, "passed");
});

test("integrated cognitive path persists, restarts, activates and retrieves evidence-backed knowledge", async () => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-civ001-"));
  const filePath = join(directory, "knowledge.json");
  try {
    const report = await runIntegratedValidation({ filePath });
    assert.equal(report.experiment, "CIV-001");
    assert.equal(report.knowledgeRecords, 4);
    assert.equal(report.semanticRelations, 2);
    assert.equal(report.persistedRevision, 1);
    assert.equal(report.prerequisiteEvidenceEntries, 12);
    assert.equal(report.prerequisiteGateStatus, "review-pending");
    assert.equal(report.readinessBlockers.length, 1);
    assert.ok(report.activationWaves >= 3);
    assert.deepEqual(report.groundedResultIds, ["rule-provisioned-concurrency"]);
    assert.ok(report.excludedFromGroundedOutput.includes("hypothesis-cold-start"));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
