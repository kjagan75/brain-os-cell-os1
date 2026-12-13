import { runCognitiveEngine } from "../runtime/cognitive-engine.mjs";

const createdAt = "2026-12-10T12:00:00.000Z";
const provenance = {
  sourceType: "imported_knowledge",
  sourceRef: "demo-fixture:coasting-bicycle-physics",
  recordedAt: createdAt
};

// Controlled demonstration fixture. These records are supplied to the engine;
// this example does not claim that the fixture itself is a live knowledge source.
const memories = [
  {
    id: "inertia",
    content: "A moving bicycle continues moving when pedalling stops; inertia means motion does not require a continuous forward push.",
    kind: "concept", status: "validated", confidence: 0.96,
    tags: ["bicycle", "motion", "inertia"],
    provenance, evidenceRefs: ["fixture:physics:inertia"]
  },
  {
    id: "air-drag",
    content: "Air resistance acts opposite the bicycle's direction of motion and increases with speed.",
    kind: "rule", status: "validated", confidence: 0.94,
    tags: ["bicycle", "resistance", "air"],
    provenance, evidenceRefs: ["fixture:physics:air-resistance"]
  },
  {
    id: "rolling-resistance",
    content: "Tyre deformation and contact with the road create rolling resistance that opposes bicycle motion.",
    kind: "rule", status: "validated", confidence: 0.92,
    tags: ["bicycle", "resistance", "tyres"],
    provenance, evidenceRefs: ["fixture:physics:rolling-resistance"]
  },
  {
    id: "energy-transfer",
    content: "Air drag and rolling resistance reduce the bicycle's kinetic energy, transferring mechanical energy mainly into heat and some air movement.",
    kind: "concept", status: "validated", confidence: 0.9,
    tags: ["bicycle", "kinetic-energy", "heat"],
    provenance, evidenceRefs: ["fixture:physics:energy-transfer"]
  },
  {
    id: "immediate-stop-claim",
    content: "A bicycle stops immediately as soon as the rider stops pedalling.",
    kind: "hypothesis", status: "refuted", confidence: 0.99,
    tags: ["bicycle", "motion", "pedalling"],
    provenance, evidenceRefs: ["fixture:physics:counterexample"]
  }
];

const relation = {
  id: "inertia-contradicts-immediate-stop",
  from: "inertia",
  to: "immediate-stop-claim",
  type: "contradicts",
  status: "validated",
  confidence: 0.98,
  evidenceRefs: ["fixture:physics:counterexample"]
};

const criteria = [
  "Identify the forces that slow a coasting bicycle",
  "Explain why the bicycle continues moving after pedalling stops",
  "Explain where the bicycle's kinetic energy goes"
];

const capabilities = [
  {
    actionId: "reasoning.identify-resistive-forces",
    risk: "low",
    satisfiesCriteria: [criteria[0]],
    requiresValidatedKnowledge: ["air-drag", "rolling-resistance"],
    buildInput: () => ({ operation: "synthesise opposing forces", memoryIds: ["air-drag", "rolling-resistance"] })
  },
  {
    actionId: "reasoning.explain-inertia",
    risk: "low",
    satisfiesCriteria: [criteria[1]],
    requiresValidatedKnowledge: ["inertia"],
    buildInput: () => ({ operation: "explain continued motion", memoryIds: ["inertia"] })
  },
  {
    actionId: "reasoning.trace-energy-transfer",
    risk: "low",
    satisfiesCriteria: [criteria[2]],
    dependsOn: ["reasoning.identify-resistive-forces"],
    requiresValidatedKnowledge: ["energy-transfer"],
    buildInput: () => ({ operation: "trace energy dissipation", memoryIds: ["energy-transfer"] })
  }
];

const registry = new Map(capabilities.map(item => [
  item.actionId,
  { actionId: item.actionId, risk: item.risk }
]));

export async function runGeneralReasoningDemo() {
  const result = await runCognitiveEngine({
    taskId: "general-reasoning-coasting-bicycle",
    goal: "Explain why a bicycle slows down when the rider stops pedalling",
    constraints: [
      "Use only the supplied memory records",
      "Keep refuted claims visible but do not use them as validated evidence",
      "Distinguish retrieved facts from explanations and unknowns"
    ],
    successCriteria: criteria,
    createdAt,
    retrieveKnowledge: async query => {
      if (query.taskId !== "general-reasoning-coasting-bicycle") {
        throw new Error("unexpected task supplied to the demonstration memory adapter");
      }
      return [
        ...memories.filter(item => item.id !== "immediate-stop-claim").map(item => structuredClone(item)),
        {
          ...structuredClone(memories.find(item => item.id === "immediate-stop-claim")),
          retrievalTrace: {
            source: "associated",
            hop: 1,
            path: [{
              id: relation.id,
              from: relation.from,
              to: relation.to,
              type: relation.type,
              status: relation.status,
              confidence: relation.confidence,
              evidenceRefs: relation.evidenceRefs,
              traversal: "forward"
            }]
          }
        }
      ];
    },
    capabilities,
    registry
  });

  return result;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = await runGeneralReasoningDemo();
  console.log(JSON.stringify({
    goal: result.task.goal,
    retrievedMemoryIds: result.cognition.attention.selectedRecordIds,
    evidence: {
      validated: result.cognition.knowledge.validatedEvidence.map(item => item.id),
      provisional: result.cognition.knowledge.provisional.map(item => item.id),
      excluded: result.cognition.knowledge.excluded.map(item => item.id)
    },
    reasoning: {
      strategy: result.cognition.reasoning.strategy,
      selectedMemories: result.cognition.reasoning.selectedMemories.map(item => ({
        id: item.recordId, score: item.score, status: item.status, source: item.retrievalSource
      })),
      contradictions: result.cognition.reasoning.contradictions,
      knowledgeGaps: result.cognition.reasoning.knowledgeGaps
    },
    plan: result.planning.plan.actions,
    execution: result.execution.status,
    completion: result.completion.status,
    governance: result.governance
  }, null, 2));
}
