import { PersistentKnowledgeStore } from "../../e0041/src/knowledge-store.mjs";
import { DeterministicActivationEngine } from "../../e0042a/src/activation-engine.mjs";
import { KnowledgeClassification } from "../../e0042b/src/knowledge-classification.mjs";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
export const PREREQUISITE_MANIFEST = resolve(HERE, "../evidence/prerequisite-manifest.json");

const provenance = (sourceRef, sourceType = "experiment") => ({
  sourceType,
  sourceRef,
  recordedAt: "2026-12-07T00:00:00.000Z"
});

export function buildScenario() {
  const records = [
    {
      id: "goal-reduce-latency",
      content: "Identify evidence-backed ways to reduce request latency",
      kind: "goal",
      status: "observed",
      confidence: 1,
      tags: ["goal", "latency"],
      provenance: provenance("civ001:task-brief", "user_input"),
      evidenceRefs: ["civ001:task-brief"]
    },
    {
      id: "hypothesis-cold-start",
      content: "Cold starts may contribute to tail latency",
      kind: "hypothesis",
      status: "hypothesis",
      confidence: 0.72,
      tags: ["latency", "cold-start"],
      provenance: provenance("civ001:initial-hypothesis", "system_inference"),
      evidenceRefs: []
    },
    {
      id: "observation-cold-start",
      content: "Controlled measurements show elevated first-request latency after idle periods",
      kind: "observation",
      status: "observed",
      confidence: 0.94,
      tags: ["measurement", "cold-start"],
      provenance: provenance("civ001:controlled-measurement-01"),
      evidenceRefs: ["civ001:measurement-01"]
    },
    {
      id: "rule-provisioned-concurrency",
      content: "Provisioned concurrency reduces cold-start contribution for the tested Lambda workload",
      kind: "rule",
      status: "validated",
      confidence: 0.88,
      tags: ["validated", "latency", "lambda"],
      provenance: provenance("civ001:controlled-experiment-02"),
      evidenceRefs: ["civ001:experiment-02", "civ001:measurement-01"]
    }
  ];

  const relations = [
    {
      id: "rel-hypothesis-observation",
      from: "hypothesis-cold-start",
      to: "observation-cold-start",
      type: "associated_with",
      status: "proposed",
      confidence: 0.7,
      provenance: provenance("civ001:relationship-review", "system_inference"),
      evidenceRefs: []
    },
    {
      id: "rel-observation-rule",
      from: "observation-cold-start",
      to: "rule-provisioned-concurrency",
      type: "supports",
      status: "validated",
      confidence: 0.88,
      provenance: provenance("civ001:controlled-experiment-02"),
      evidenceRefs: ["civ001:experiment-02"]
    }
  ];

  return { records, relations };
}

export function selectGroundedKnowledge(classification, activationState, {
  minimumActivation = 0.5,
  minimumConfidence = 0.7
} = {}) {
  const activations = new Map(activationState.neurons.map(neuron => [neuron.id, neuron.activation]));
  return classification.listRecords()
    .filter(record =>
      record.status === "validated" &&
      record.evidenceRefs.length > 0 &&
      record.confidence >= minimumConfidence &&
      (activations.get(record.id) ?? 0) >= minimumActivation
    )
    .sort((a, b) => b.confidence - a.confidence || a.id.localeCompare(b.id));
}

export async function loadPrerequisiteManifest() {
  const manifest = JSON.parse(await readFile(PREREQUISITE_MANIFEST, "utf8"));
  if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.stages)) {
    throw new Error("invalid CIV-001 prerequisite manifest");
  }
  return manifest;
}

export async function runIntegratedValidation({ filePath } = {}) {
  if (!filePath) throw new Error("filePath is required");
  const scenario = buildScenario();
  const classification = new KnowledgeClassification(scenario);
  const initialSnapshot = classification.snapshot();

  const store = new PersistentKnowledgeStore({ filePath });
  await store.open();
  await store.add({
    id: "civ001-cognitive-snapshot-v1",
    content: "CIV-001 structured cognitive knowledge snapshot",
    metadata: initialSnapshot
  });
  const persistedRevision = store.revision;
  await store.close();

  const restartedStore = new PersistentKnowledgeStore({ filePath });
  await restartedStore.open();
  const storedEnvelope = restartedStore.get("civ001-cognitive-snapshot-v1");
  if (!storedEnvelope) throw new Error("cognitive snapshot missing after restart");
  const restored = new KnowledgeClassification(storedEnvelope.metadata);
  await restartedStore.close();

  const engine = new DeterministicActivationEngine({
    neurons: [
      { id: "goal-reduce-latency", activation: 0, threshold: 0.5, decayRate: 1 },
      { id: "hypothesis-cold-start", activation: 0, threshold: 0.5, decayRate: 1 },
      { id: "observation-cold-start", activation: 0, threshold: 0.5, decayRate: 1 },
      { id: "rule-provisioned-concurrency", activation: 0, threshold: 0.6, decayRate: 0 }
    ],
    // These are explicit attention-routing links, not an automatic conversion
    // of semantic relations into excitatory/inhibitory synapses.
    synapses: [
      { id: "attention-goal-hypothesis", from: "goal-reduce-latency", to: "hypothesis-cold-start", kind: "excitatory", weight: 0.9 },
      { id: "attention-hypothesis-observation", from: "hypothesis-cold-start", to: "observation-cold-start", kind: "excitatory", weight: 0.8 },
      { id: "attention-observation-rule", from: "observation-cold-start", to: "rule-provisioned-concurrency", kind: "excitatory", weight: 0.8 }
    ]
  });
  const activation = engine.run({ stimuli: { "goal-reduce-latency": 1 }, maxWaves: 4 });
  const grounded = selectGroundedKnowledge(restored, activation.state);

  const manifest = await loadPrerequisiteManifest();
  const expectedStages = [
    "E001", "E002", "E003.1", "E003.2", "E003.3", "E003.4", "E003.5",
    "E004.1", "E004.1P", "E004.1G", "E004.2A", "E004.2B"
  ];
  const stageMap = new Map(manifest.stages.map(stage => [stage.stage, stage]));
  const acceptedEvidenceStatuses = new Set(["passed", "ci-passed-review-pending"]);
  const missingEvidence = expectedStages.filter(stage => !stageMap.has(stage) || !acceptedEvidenceStatuses.has(stageMap.get(stage).status));
  if (missingEvidence.length) throw new Error("missing prerequisite evidence: " + missingEvidence.join(", "));

  return {
    experiment: "CIV-001",
    scope: "E001-E004 cognitive foundation",
    prerequisiteEvidenceEntries: expectedStages.length,
    prerequisiteGateStatus: "review-pending",
    readinessBlockers: [
      "E004.2B classification is CI-green but PR #6 review and merge remain pending."
    ],
    persistedRevision,
    knowledgeRecords: restored.recordCount,
    semanticRelations: restored.relationCount,
    activationWaves: activation.waves.length,
    activationStopReason: activation.stopReason,
    groundedResultIds: grounded.map(record => record.id),
    excludedFromGroundedOutput: restored.listRecords()
      .filter(record => record.status !== "validated" || record.evidenceRefs.length === 0)
      .map(record => record.id),
    evidenceManifest: "civ001/evidence/prerequisite-manifest.json",
    limitations: [
      "E001-E003 are independently completed synthetic experiments; this test consumes their recorded evidence references and does not rerun or combine their learning algorithms.",
      "E004.1G graph adapter validation remains a separately executed prerequisite; CIV-001 exercises typed semantic relations in the classification registry, not a live Neo4j or SQLite graph backend.",
      "The scenario is a bounded integration test, not autonomous natural-language understanding, general reasoning or AGI.",
      "E004.2B remains review-pending until PR #6 is reviewed and merged."
    ]
  };
}
