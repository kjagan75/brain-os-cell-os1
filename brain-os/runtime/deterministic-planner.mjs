import { validateGoalTask } from "./goal-task.mjs";

const MAX_STEPS = 20;
const MAX_INPUT_BYTES = 64 * 1024;

function nonEmpty(value, label) {
  if (typeof value !== "string" || !value.trim()) throw new TypeError(label + " must be a non-empty string");
  return value.trim();
}

function jsonInput(value, actionId) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("input builder for " + actionId + " must return a JSON object");
  }
  let encoded;
  try { encoded = JSON.stringify(value); }
  catch { throw new TypeError("input builder for " + actionId + " returned non-serializable data"); }
  if (encoded === undefined || Buffer.byteLength(encoded, "utf8") > MAX_INPUT_BYTES) {
    throw new RangeError("planned input for " + actionId + " exceeds the 64 KiB limit");
  }
  return JSON.parse(encoded);
}

/**
 * Build a deterministic, evidence-grounded plan from explicit capability declarations.
 * This is not a natural-language planner: every success criterion must map exactly to
 * one declared capability, and required validated knowledge must be present in cognition.
 */
export function buildDeterministicPlan({ task, cognitive, capabilities, registry } = {}) {
  const normalizedTask = validateGoalTask(task);
  if (!cognitive || typeof cognitive !== "object" || cognitive.taskId !== normalizedTask.id) {
    throw new Error("cognitive result must belong to the supplied task");
  }
  if (cognitive.stages?.retrievalCompleted !== true ||
      !Array.isArray(cognitive.knowledge?.validatedEvidence)) {
    throw new Error("cognitive retrieval must complete before planning");
  }
  if (!(registry instanceof Map)) throw new TypeError("registered action capability map is required");
  if (!Array.isArray(capabilities) || capabilities.length === 0) {
    throw new TypeError("capabilities must be a non-empty array");
  }
  if (capabilities.length > MAX_STEPS) throw new RangeError("capability catalogue exceeds the 20-step planning limit");

  const byId = new Map();
  for (const capability of capabilities) {
    if (!capability || typeof capability !== "object" || Array.isArray(capability)) {
      throw new TypeError("capability descriptor must be an object");
    }
    const actionId = nonEmpty(capability.actionId, "capability.actionId");
    if (byId.has(actionId)) throw new Error("duplicate capability actionId: " + actionId);
    if (!["low", "consequential"].includes(capability.risk)) throw new Error("capability risk is invalid: " + actionId);
    if (typeof capability.buildInput !== "function") throw new TypeError("capability buildInput is required: " + actionId);
    if (!Array.isArray(capability.satisfiesCriteria) ||
        capability.satisfiesCriteria.some(item => typeof item !== "string" || !item.trim())) {
      throw new TypeError("satisfiesCriteria must be a string array: " + actionId);
    }
    const dependsOn = capability.dependsOn ?? [];
    const requiresValidatedKnowledge = capability.requiresValidatedKnowledge ?? [];
    if (!Array.isArray(dependsOn) || dependsOn.some(item => typeof item !== "string" || !item.trim()) ||
        new Set(dependsOn).size !== dependsOn.length) {
      throw new TypeError("dependsOn must be a unique string array: " + actionId);
    }
    if (!Array.isArray(requiresValidatedKnowledge) ||
        requiresValidatedKnowledge.some(item => typeof item !== "string" || !item.trim()) ||
        new Set(requiresValidatedKnowledge).size !== requiresValidatedKnowledge.length) {
      throw new TypeError("requiresValidatedKnowledge must be a unique string array: " + actionId);
    }
    const registered = registry.get(actionId);
    if (!registered) throw new Error("capability is not registered: " + actionId);
    if (registered.risk !== capability.risk) throw new Error("capability risk differs from registered action: " + actionId);
    byId.set(actionId, {
      actionId, risk: capability.risk,
      satisfiesCriteria: [...capability.satisfiesCriteria],
      dependsOn: [...dependsOn],
      requiresValidatedKnowledge: [...requiresValidatedKnowledge],
      buildInput: capability.buildInput
    });
  }

  const coverage = new Map();
  for (const criterion of normalizedTask.successCriteria) {
    const matches = [...byId.values()].filter(item => item.satisfiesCriteria.includes(criterion));
    if (matches.length === 0) throw new Error("no registered capability covers success criterion: " + criterion);
    if (matches.length > 1) throw new Error("ambiguous capability coverage for success criterion: " + criterion);
    coverage.set(criterion, matches[0].actionId);
  }

  const selected = new Set(coverage.values());
  const includeDependencies = actionId => {
    const capability = byId.get(actionId);
    if (!capability) throw new Error("required capability dependency is not declared: " + actionId);
    for (const dependency of capability.dependsOn) {
      if (!byId.has(dependency)) throw new Error("required capability dependency is not declared: " + dependency);
      if (!selected.has(dependency)) {
        selected.add(dependency);
        includeDependencies(dependency);
      }
    }
  };
  for (const actionId of [...selected]) includeDependencies(actionId);

  const validatedById = new Map(cognitive.knowledge.validatedEvidence.map(record => [record.id, record]));
  for (const actionId of selected) {
    const capability = byId.get(actionId);
    for (const evidenceId of capability.requiresValidatedKnowledge) {
      const record = validatedById.get(evidenceId);
      if (!record || record.status !== "validated" || !Array.isArray(record.evidenceRefs) || record.evidenceRefs.length === 0) {
        throw new Error("required validated knowledge is unavailable for " + actionId + ": " + evidenceId);
      }
    }
  }

  // Stable Kahn topological sort: ties are resolved by actionId, never by model output.
  const indegree = new Map([...selected].map(id => [id, 0]));
  const outgoing = new Map([...selected].map(id => [id, []]));
  for (const actionId of selected) {
    for (const dependency of byId.get(actionId).dependsOn) {
      if (!selected.has(dependency)) throw new Error("planner dependency closure failed: " + dependency);
      indegree.set(actionId, indegree.get(actionId) + 1);
      outgoing.get(dependency).push(actionId);
    }
  }
  const ready = [...selected].filter(id => indegree.get(id) === 0).sort();
  const ordered = [];
  while (ready.length) {
    const current = ready.shift();
    ordered.push(current);
    for (const next of outgoing.get(current).sort()) {
      indegree.set(next, indegree.get(next) - 1);
      if (indegree.get(next) === 0) {
        ready.push(next);
        ready.sort();
      }
    }
  }
  if (ordered.length !== selected.size) throw new Error("capability dependency cycle detected");
  if (ordered.length > MAX_STEPS) throw new RangeError("generated plan exceeds the 20-step limit");

  const stepIdByAction = new Map(ordered.map((actionId, index) =>
    [actionId, normalizedTask.id + ":step:" + (index + 1)]
  ));
  const actions = ordered.map(actionId => {
    const capability = byId.get(actionId);
    const criterionIds = normalizedTask.successCriteria
      .filter(criterion => coverage.get(criterion) === actionId);
    const evidenceRecordIds = [...new Set(capability.requiresValidatedKnowledge)].sort();
    const input = jsonInput(capability.buildInput({
      task: structuredClone(normalizedTask),
      cognitive: structuredClone(cognitive),
      criteria: [...criterionIds]
    }), actionId);
    return {
      stepId: stepIdByAction.get(actionId),
      actionId,
      input,
      dependsOn: capability.dependsOn.map(id => stepIdByAction.get(id)),
      satisfiesCriteria: criterionIds,
      evidenceRecordIds,
      risk: capability.risk
    };
  });

  return Object.freeze({
    plan: Object.freeze({
      schemaVersion: 1,
      taskId: normalizedTask.id,
      actions: Object.freeze(actions.map(action => Object.freeze(action)))
    }),
    trace: Object.freeze({
      strategy: "deterministic_explicit_capability_coverage",
      taskId: normalizedTask.id,
      selectedCapabilityIds: Object.freeze(ordered),
      criterionCoverage: Object.freeze(normalizedTask.successCriteria.map(criterion => ({
        criterion, actionId: coverage.get(criterion)
      }))),
      requiredEvidenceRecordIds: Object.freeze([...new Set(actions.flatMap(action => action.evidenceRecordIds))].sort()),
      derivedFromCognitiveOutput: true,
      modelUsed: false,
      completion: "not_evaluated"
    })
  });
}
