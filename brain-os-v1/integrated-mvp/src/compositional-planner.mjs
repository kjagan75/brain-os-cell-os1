function adjacency(observation) {
  const graph = new Map(Array.from({ length: observation.topology.nodes }, (_, node) => [node, new Set()]));
  for (const [a,b] of observation.topology.edges) {
    graph.get(a)?.add(b); graph.get(b)?.add(a);
  }
  return graph;
}

export function enumerateRoutes(observation, { limit = 12 } = {}) {
  const graph = adjacency(observation), routes = [];
  function visit(node, seen, path) {
    if (routes.length >= limit) return;
    if (node === observation.goal) { routes.push(path); return; }
    for (const next of [...(graph.get(node) ?? [])].sort((a,b) => a-b)) {
      if (seen.has(next)) continue;
      const nextSeen = new Set(seen); nextSeen.add(next);
      visit(next, nextSeen, [...path, next]);
      if (routes.length >= limit) return;
    }
  }
  visit(observation.start, new Set([observation.start]), [observation.start]);
  return routes.sort((a,b) => a.length-b.length || JSON.stringify(a).localeCompare(JSON.stringify(b)));
}

function topologicalActionOrder(model) {
  const nodes = new Set((model.effects ?? []).flatMap(effect => effect.actionTypes ?? []));
  const edges = new Map();
  for (const dependency of model.dependencies ?? []) {
    const dependent = dependency.action.objectType + '|' + dependency.action.verb;
    nodes.add(dependent);
    for (const enabling of dependency.enablingActions ?? []) {
      nodes.add(enabling.action);
      if (enabling.action !== dependent) {
        if (!edges.has(enabling.action)) edges.set(enabling.action, new Set());
        edges.get(enabling.action).add(dependent);
      }
    }
  }
  const indegree = new Map([...nodes].map(node => [node, 0]));
  for (const targets of edges.values()) for (const target of targets) indegree.set(target, (indegree.get(target) ?? 0) + 1);
  const ready = [...nodes].filter(node => indegree.get(node) === 0).sort();
  const ordered = [];
  while (ready.length) {
    const current = ready.shift(); ordered.push(current);
    for (const target of edges.get(current) ?? []) {
      indegree.set(target, indegree.get(target)-1);
      if (indegree.get(target) === 0) { ready.push(target); ready.sort(); }
    }
  }
  if (ordered.length !== nodes.size) return { order: [], cycle: true };
  return { order: ordered, cycle: false };
}

export class CompositionalPlanner {
  constructor(model, { maxActions = 64, maxRoutes = 12 } = {}) {
    if (!model || !Array.isArray(model.effects) || !Array.isArray(model.dependencies)) throw new TypeError('A validated causal model is required');
    this.model = structuredClone(model);
    this.maxActions = maxActions;
    this.maxRoutes = maxRoutes;
    Object.freeze(this);
  }

  plan(observation) {
    if (!observation?.topology || !Array.isArray(observation.objects)) throw new TypeError('A complete observation is required');
    const actionOrder = topologicalActionOrder(this.model);
    if (actionOrder.cycle) return { status: 'abstain', reason: 'causal-cycle', actions: [], routes: [] };
    const actions = actionOrder.order.map(key => {
      const separator = key.indexOf('|');
      return { objectType: key.slice(0, separator), verb: key.slice(separator + 1) };
    });
    if (actions.length === 0) return { status: 'abstain', reason: 'no-supported-actions', actions: [], routes: [] };
    if (actions.length > this.maxActions) return { status: 'abstain', reason: 'action-budget-exceeded', actions: [], routes: [] };
    const routes = enumerateRoutes(observation, { limit: this.maxRoutes });
    if (routes.length === 0) return { status: 'abstain', reason: 'no-route', actions: [], routes: [] };
    return { status: 'planned', actions, routes, selectedRoute: routes[0], modelEvidenceRecords: this.model.evidenceRecords ?? 0 };
  }
}

export function executeCompositionalPlan(task, observation, plan, { maxActions = 64 } = {}) {
  if (plan?.status !== 'planned') return { success: false, actionsTaken: 0, reason: plan?.reason ?? 'no-plan' };
  let actionsTaken = 0, current = observation;
  for (const step of plan.actions) {
    const candidates = current.objects.filter(object => object.type === step.objectType);
    for (const candidate of candidates) {
      if (actionsTaken >= maxActions) return { success: false, actionsTaken, reason: 'budget-exhausted' };
      const outcome = task.step({ entityId: candidate.entityId, verb: step.verb });
      actionsTaken++;
      current = outcome.observation;
      if (outcome.goalReached) return { success: true, actionsTaken, observation: current, reason: 'goal-reached' };
      if (outcome.changed) break;
    }
  }
  return { success: false, actionsTaken, observation: current, reason: 'plan-exhausted' };
}
