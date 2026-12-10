import { createRecoveryReviewBinding } from "./recovery-review.mjs";
import { buildDeterministicPlan } from "./deterministic-planner.mjs";

const BINDING_KEYS = ["taskId", "proposalId", "planTaskId", "taskDigest", "planDigest", "proposalDigest"];

function sameBinding(left, right) {
  return BINDING_KEYS.every(key => left?.[key] === right?.[key]);
}

function stable(value) {
  return JSON.stringify(value);
}

function comparePlans(originalPlan, revisedPlan, proposal) {
  const before = new Map(originalPlan.actions.map(action => [action.actionId, action]));
  const after = new Map(revisedPlan.actions.map(action => [action.actionId, action]));
  const actionIds = [...new Set([...before.keys(), ...after.keys()])].sort();
  const changes = actionIds.map(actionId => {
    const oldAction = before.get(actionId);
    const newAction = after.get(actionId);
    const change = !oldAction ? "added" : !newAction ? "removed" :
      stable(oldAction) === stable(newAction) ? "unchanged" : "changed";
    return Object.freeze({
      actionId,
      change,
      affectedCriterionIds: Object.freeze([...new Set([
        ...(oldAction?.satisfiesCriteria ?? []),
        ...(newAction?.satisfiesCriteria ?? [])
      ])]),
      originalStepId: oldAction?.stepId ?? null,
      revisedStepId: newAction?.stepId ?? null
    });
  });
  return Object.freeze({
    originalActionCount: originalPlan.actions.length,
    revisedActionCount: revisedPlan.actions.length,
    addedActionIds: Object.freeze(changes.filter(item => item.change === "added").map(item => item.actionId)),
    removedActionIds: Object.freeze(changes.filter(item => item.change === "removed").map(item => item.actionId)),
    changedActionIds: Object.freeze(changes.filter(item => item.change === "changed").map(item => item.actionId)),
    unchangedActionIds: Object.freeze(changes.filter(item => item.change === "unchanged").map(item => item.actionId)),
    proposalAffectedCriterionIds: Object.freeze([...proposal.affectedCriterionIds]),
    changes: Object.freeze(changes)
  });
}

/**
 * Convert one current, human-approved recovery proposal into a revised deterministic plan.
 * This operation rechecks the exact V0.2-4 task/proposal/plan binding and never executes.
 */
export function replanApprovedRecovery({
  task, originalPlan, proposal, reviewResult, cognitive, capabilities, registry
} = {}) {
  const currentBinding = createRecoveryReviewBinding({ task, plan: originalPlan, proposal });
  const record = reviewResult?.reviewRecord;
  if (reviewResult?.status !== "approved_for_replanning" ||
      reviewResult?.replanningAuthorized !== true ||
      reviewResult?.executionAuthorized !== false ||
      record?.decision !== "approve" ||
      record?.status !== "approved_for_replanning" ||
      !sameBinding(record.binding, currentBinding)) {
    throw new Error("a current V0.2-4 approved_for_replanning review bound to this task, proposal and plan is required");
  }

  const planned = buildDeterministicPlan({ task, cognitive, capabilities, registry });
  const comparison = comparePlans(originalPlan, planned.plan, proposal);
  return Object.freeze({
    status: "replanned",
    taskId: currentBinding.taskId,
    proposalId: currentBinding.proposalId,
    reviewId: record.reviewId,
    originalPlan,
    revisedPlan: planned.plan,
    plannerTrace: planned.trace,
    comparison,
    replanningAuthorized: true,
    executionAuthorized: false,
    executionPerformed: false,
    knowledgeMutated: false
  });
}
