import test from 'node:test';
import assert from 'node:assert/strict';
import { CompositionalPlanner, enumerateRoutes, executeCompositionalPlan } from '../src/compositional-planner.mjs';

const model = {
  evidenceRecords: 120,
  effects: [
    { objectType: 'key', property: 'activated', from: false, to: true, actionTypes: ['key|interact'] },
    { objectType: 'switch', property: 'activated', from: false, to: true, actionTypes: ['switch|activate'] },
    { objectType: 'lever', property: 'activated', from: false, to: true, actionTypes: ['lever|pull'] }
  ],
  dependencies: [
    { action: { objectType: 'switch', verb: 'activate' }, conditions: [{ feature: 'key.activated', value: true }], enablingActions: [{ feature: 'key.activated', value: true, action: 'key|interact' }] },
    { action: { objectType: 'lever', verb: 'pull' }, conditions: [{ feature: 'switch.activated', value: true }], enablingActions: [{ feature: 'switch.activated', value: true, action: 'switch|activate' }] }
  ]
};

test('C.4.4 derives a multi-step action order from learned dependencies', () => {
  const planner = new CompositionalPlanner(model);
  const observation = {
    start: 0, goal: 4, topology: { nodes: 5, edges: [[0,1],[1,4],[0,2],[2,3],[3,4]] },
    objects: [
      { entityId: 'k', type: 'key', node: 1, state: { activated: false } },
      { entityId: 's', type: 'switch', node: 2, state: { activated: false } },
      { entityId: 'l', type: 'lever', node: 3, state: { activated: false } }
    ]
  };
  const plan = planner.plan(observation);
  assert.equal(plan.status, 'planned');
  assert.deepEqual(plan.actions, [
    { objectType: 'key', verb: 'interact' },
    { objectType: 'switch', verb: 'activate' },
    { objectType: 'lever', verb: 'pull' }
  ]);
  assert.ok(plan.routes.length >= 2);
  assert.equal(plan.selectedRoute.length, 3);
});

test('C.4.4 abstains on causal cycles and action budgets that are too small', () => {
  const cyclic = { ...model, dependencies: [
    { action: { objectType: 'switch', verb: 'activate' }, enablingActions: [{ action: 'key|interact' }] },
    { action: { objectType: 'key', verb: 'interact' }, enablingActions: [{ action: 'switch|activate' }] }
  ] };
  const observation = { start: 0, goal: 1, topology: { nodes: 2, edges: [[0,1]] }, objects: [] };
  assert.equal(new CompositionalPlanner(cyclic).plan(observation).reason, 'causal-cycle');
  assert.equal(new CompositionalPlanner(model, { maxActions: 2 }).plan(observation).reason, 'action-budget-exceeded');
});

test('C.4.4 route enumeration returns distinct valid simple paths', () => {
  const observation = { start: 0, goal: 4, topology: { nodes: 5, edges: [[0,1],[1,4],[0,2],[2,3],[3,4],[1,2]] }, objects: [] };
  const routes = enumerateRoutes(observation);
  assert.ok(routes.length >= 2);
  for (const route of routes) {
    assert.equal(route[0], observation.start);
    assert.equal(route.at(-1), observation.goal);
    assert.equal(new Set(route).size, route.length);
  }
});
