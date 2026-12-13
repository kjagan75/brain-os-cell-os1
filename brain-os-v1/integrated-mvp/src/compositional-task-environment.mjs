import { createHash } from 'node:crypto';

const privatePrograms = new WeakMap();
const clone = value => JSON.parse(JSON.stringify(value));
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

export function seededRandom(seed) {
  let state = (Number(seed) >>> 0) + 0x6D2B79F5;
  return () => {
    let value = state += 0x6D2B79F5;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 0x100000000;
  };
}

function shuffle(items, random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

const topologyGenerators = {
  branchedTwoRoute: () => ({ nodes: 9, edges: [[0,1],[1,2],[2,8],[0,3],[3,4],[4,5],[5,8],[1,6],[4,7]], start: 0, goal: 8 }),
  cyclicSharedPrerequisite: () => ({ nodes: 10, edges: [[0,1],[1,2],[2,3],[3,0],[2,4],[4,5],[5,6],[6,7],[7,4],[7,9],[0,8]], start: 0, goal: 9 }),
  sequentialRooms: () => ({ nodes: 11, edges: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8],[8,9],[9,10],[2,8]], start: 0, goal: 10 }),
  conditionalBridge: () => ({ nodes: 10, edges: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8],[8,9],[2,6],[1,8]], start: 0, goal: 9 })
};

function validateProgram(program) {
  if (!program || !Array.isArray(program.rules) || program.rules.length < 2) throw new TypeError('A composed task requires at least two latent rules');
  const ids = new Set();
  for (const rule of program.rules) {
    if (!rule || typeof rule.objectType !== 'string' || typeof rule.verb !== 'string' || typeof rule.fact !== 'string') throw new TypeError('Each latent rule needs objectType, verb and fact');
    if (ids.has(rule.fact)) throw new TypeError('Latent fact names must be unique');
    ids.add(rule.fact);
    if (!Array.isArray(rule.requires)) throw new TypeError('Each rule requires an explicit prerequisite array');
  }
  for (const rule of program.rules) for (const prerequisite of rule.requires) if (!ids.has(prerequisite)) throw new TypeError('Unknown prerequisite fact');
}

export function createCompositionalTask({ seed = 1, program, distractorsPerRule = 2, topology = 'branchedTwoRoute' } = {}) {
  validateProgram(program);
  if (!Number.isInteger(distractorsPerRule) || distractorsPerRule < 1) throw new RangeError('At least one same-type distractor is required per rule');
  const topologyFactory = topologyGenerators[topology];
  if (!topologyFactory) throw new RangeError('Unknown topology generator: ' + topology);
  const random = seededRandom(seed);
  const graph = topologyFactory();
  const nodeOrder = shuffle(Array.from({ length: graph.nodes }, (_, i) => i), random);
  const remap = new Map(Array.from({ length: graph.nodes }, (_, i) => [i, nodeOrder[i]]));
  const edges = shuffle(graph.edges.map(([a,b]) => [remap.get(a), remap.get(b)]), random);
  const objects = [];
  const hiddenRules = [];
  let serial = 0;
  for (const rule of program.rules) {
    const candidates = [];
    const offset = Math.floor(random() * graph.nodes);
    for (let i = 0; i <= distractorsPerRule; i++) {
      const entityId = 'entity-' + seed + '-' + serial++;
      candidates.push({ entityId, type: rule.objectType, node: remap.get((offset + i) % graph.nodes), state: { activated: false } });
    }
    const selected = Math.floor(random() * candidates.length);
    const target = candidates[selected];
    objects.push(...candidates);
    hiddenRules.push({ ...clone(rule), targetId: target.entityId });
  }
  const visibleObjects = shuffle(objects, random);
  const observation = {
    start: remap.get(graph.start), goal: remap.get(graph.goal),
    topology: { nodes: graph.nodes, edges },
    objects: visibleObjects
  };
  const runtime = { facts: new Set(), terminal: false, steps: 0 };
  const task = Object.freeze({
    observe() { return clone(observation); },
    reset() {
      runtime.facts.clear(); runtime.terminal = false; runtime.steps = 0;
      for (const object of observation.objects) object.state.activated = false;
      return clone(observation);
    },
    step(action) {
      if (runtime.terminal) return { observation: clone(observation), changed: false, goalReached: true, steps: runtime.steps };
      if (!action || typeof action.entityId !== 'string' || typeof action.verb !== 'string') throw new TypeError('Action must contain entityId and verb');
      runtime.steps++;
      const rule = hiddenRules.find(item => item.targetId === action.entityId && item.verb === action.verb);
      let changed = false;
      if (rule && rule.requires.every(fact => runtime.facts.has(fact)) && !runtime.facts.has(rule.fact)) {
        runtime.facts.add(rule.fact);
        observation.objects.find(item => item.entityId === action.entityId).state.activated = true;
        changed = true;
      }
      runtime.terminal = hiddenRules.every(item => runtime.facts.has(item.fact));
      return { observation: clone(observation), changed, goalReached: runtime.terminal, steps: runtime.steps };
    }
  });
  privatePrograms.set(task, {
    rules: clone(hiddenRules), programHash: hash(program), seed, topology,
    facts: runtime.facts
  });
  return task;
}

// Evaluator-only access. The returned report must never be passed to a learner or policy.
export function scoreCompositionalTask(task) {
  const hidden = privatePrograms.get(task);
  if (!hidden) throw new TypeError('Unknown task instance');
  return {
    programHash: hidden.programHash,
    seed: hidden.seed,
    topology: hidden.topology,
    criticalEntityIds: hidden.rules.map(rule => rule.targetId),
    ruleFacts: hidden.rules.map(rule => rule.fact),
    discoveredFacts: [...hidden.facts]
  };
}

export const C4_TOPOLOGIES = Object.freeze(Object.keys(topologyGenerators));
