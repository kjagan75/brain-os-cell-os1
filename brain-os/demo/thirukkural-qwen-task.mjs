import { runCognitiveEngine } from "../../brain-os/runtime/cognitive-engine.mjs";
import { createQwenLanguageAdapter } from "../../thirukkural/src/qwen-language-model-adapter.mjs";

const DEFAULT_KURAL = "கற்க கசடறக் கற்பவை கற்றபின் நிற்க அதற்குத் தக.";
const criteria = [
  "Preserve the supplied Tamil couplet",
  "Translate the Tamil couplet into English using the configured translation capability",
  "Explain the meaning separately from the translation"
];

const capabilities = [
  {
    actionId: "language.identify-tamil-source",
    risk: "low",
    satisfiesCriteria: [criteria[0]],
    buildInput: () => ({ operation: "preserve supplied Tamil source" })
  },
  {
    actionId: "language.translate-with-qwen",
    risk: "consequential",
    satisfiesCriteria: [criteria[1]],
    buildInput: () => ({ operation: "invoke Qwen-MT Tamil-to-English adapter" })
  },
  {
    actionId: "language.explain-with-qwen",
    risk: "consequential",
    satisfiesCriteria: [criteria[2]],
    dependsOn: ["language.translate-with-qwen"],
    buildInput: () => ({ operation: "invoke Qwen explanation adapter after translation" })
  }
];
const registry = new Map(capabilities.map(item => [
  item.actionId,
  { actionId: item.actionId, risk: item.risk }
]));

/**
 * Runs the shared BRAIN-OS cognition/planning path, then invokes only the
 * explicitly requested, host-supplied Qwen language adapter actions.
 * The API calls are external side effects and occur only when this function
 * is explicitly called by the user-facing CLI or an embedding application.
 */
export async function runQwenThirukkuralTask({
  tamil = DEFAULT_KURAL,
  adapter = createQwenLanguageAdapter(),
  allowExternalProviderCalls = false,
  createdAt = "2026-12-10T12:00:00.000Z"
} = {}) {
  if (typeof tamil !== "string" || !tamil.trim()) throw new TypeError("Tamil input is required");
  if (allowExternalProviderCalls !== true) {
    throw new Error("external Qwen calls require explicit allowExternalProviderCalls: true");
  }
  if (!adapter || typeof adapter.translateTamilToEnglish !== "function" ||
      typeof adapter.explainTamilKural !== "function") {
    throw new TypeError("a Qwen-compatible language adapter is required");
  }
  const source = tamil.normalize("NFC").trim();
  const cognition = await runCognitiveEngine({
    taskId: "general-language-thirukkural-qwen",
    goal: "Translate the supplied Thirukkural from Tamil to English and explain its meaning",
    constraints: [
      "Preserve the exact supplied Tamil source",
      "Use the Qwen translation capability for the English rendering",
      "Keep translation and interpretation as separate outputs",
      "Treat model-generated outputs as unverified until independently reviewed"
    ],
    successCriteria: criteria,
    createdAt,
    retrieveKnowledge: async () => [{
      id: "request-tamil-source",
      content: source,
      kind: "concept",
      status: "observed",
      confidence: 1,
      tags: ["Tamil", "Thirukkural", "user-supplied-source"],
      provenance: { sourceType: "user_input", sourceRef: "current-task", recordedAt: createdAt },
      evidenceRefs: ["user-input:tamil-source"]
    }],
    capabilities,
    registry
  });

  const planned = cognition.planning.plan.actions.map(item => item.actionId);
  const requiredActions = capabilities.map(item => item.actionId);
  if (requiredActions.some(actionId => !planned.includes(actionId))) {
    throw new Error("BRAIN-OS plan did not cover every required translation capability");
  }

  const translation = await adapter.translateTamilToEnglish(source);
  const explanation = await adapter.explainTamilKural({
    tamil: source,
    english: translation.text
  });

  return Object.freeze({
    taskId: cognition.task.id,
    input: Object.freeze({ language: "Tamil", text: source }),
    output: Object.freeze({
      translation: Object.freeze({ language: "English", ...translation }),
      explanation: Object.freeze({ language: "English", ...explanation })
    }),
    cognitivePlanning: cognition,
    execution: Object.freeze({
      status: "completed",
      actions: Object.freeze([
        "language.translate-with-qwen",
        "language.explain-with-qwen"
      ]),
      externalProviderCalls: 2,
      externallyExecuted: true
    }),
    validation: Object.freeze({
      status: "not_independently_verified",
      humanReviewRequired: true,
      note: "A successful model response proves the provider returned text; it does not prove translation accuracy or interpretive correctness."
    })
  });
}

export { DEFAULT_KURAL };

if (process.argv[1] && import.meta.url.endsWith(process.argv[1])) {
  const tamil = process.argv.slice(2).join(" ").trim() || DEFAULT_KURAL;
  try {
    const result = await runQwenThirukkuralTask({ tamil, allowExternalProviderCalls: true });
    process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  } catch (error) {
    process.stderr.write(`BRAIN-OS Qwen Thirukkural task failed: ${error.message}\n`);
    process.exitCode = 1;
  }
}

