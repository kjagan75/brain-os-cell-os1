const KEY_LOCK_GOAL_SPEC_DEFINITION = {
  id: 'key-lock-v1',
  description: 'Acquire the key and reach the goal tile.',
  successCondition: { path: 'done', equals: true },
  subgoals: [
    { id: 'acquire-key', completionCondition: { path: 'hasKey', equals: true } },
    { id: 'reach-goal', completionCondition: { path: 'done', equals: true } }
  ]
};

const UNSAFE_PATH_SEGMENTS = new Set(['__proto__', 'prototype', 'constructor']);

function readPath(value, path) {
  return path.split('.').reduce((current, key) =>
    current !== null && current !== undefined ? current[key] : undefined, value);
}

function validateCondition(condition, label) {
  const validSyntax = typeof condition?.path === 'string' &&
    /^[A-Za-z_$][\\w$]*(\\.[A-Za-z_$][\\w$]*)*$/.test(condition.path);
  const safeSegments = validSyntax &&
    condition.path.split('.').every(segment => !UNSAFE_PATH_SEGMENTS.has(segment));
  if (!condition || !safeSegments || !Object.hasOwn(condition, 'equals')) {
    throw new TypeError(label + ' must contain a safe property path and an equals value');
  }
}

export class GoalSpecification {
  constructor(definition = DEFAULT_KEY_LOCK_GOAL_SPEC) {
    if (!definition || typeof definition.id !== 'string' || !definition.id.trim()) {
      throw new TypeError('goal specification requires a non-empty id');
    }
    if (!Array.isArray(definition.subgoals) || definition.subgoals.length === 0) {
      throw new TypeError('goal specification requires at least one subgoal');
    }
    validateCondition(definition.successCondition, 'successCondition');
    const ids = new Set();
    for (const subgoal of definition.subgoals) {
      if (!subgoal || typeof subgoal.id !== 'string' || !subgoal.id.trim() || ids.has(subgoal.id)) {
        throw new TypeError('subgoal identifiers must be non-empty and unique');
      }
      ids.add(subgoal.id);
      validateCondition(subgoal.completionCondition, 'subgoal completionCondition');
    }
    this.definition = structuredClone(definition);
    this.serialized = JSON.stringify(this.definition);
  }

  isComplete(observation) {
    const condition = this.definition.successCondition;
    return readPath(observation, condition.path) === condition.equals;
  }

  activeSubgoal(observation) {
    if (this.isComplete(observation)) return 'completed';
    const pending = this.definition.subgoals.find(subgoal =>
      readPath(observation, subgoal.completionCondition.path) !== subgoal.completionCondition.equals
    );
    return pending?.id ?? 'verify-goal';
  }

  get id() { return this.definition.id; }
  toJSON() { return structuredClone(this.definition); }
}

export const DEFAULT_KEY_LOCK_GOAL_SPEC = Object.freeze(KEY_LOCK_GOAL_SPEC_DEFINITION);
