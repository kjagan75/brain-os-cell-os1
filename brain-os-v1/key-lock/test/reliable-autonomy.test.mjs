import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GeneralCognitiveKernel } from '../src/general-cognitive-kernel.mjs';
import { CrossTaskKnowledge } from '../src/cross-task-knowledge.mjs';
import { ReliableAutonomy } from '../src/reliable-autonomy.mjs';
import { UnifiedCognitiveEngine } from '../src/unified-cognitive-engine.mjs';

function fixture(run) {
  const dir = mkdtempSync(join(tmpdir(), 'brain-os-m7-'));
  try { run(join(dir, 'brain.sqlite')); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
function learnSources(knowledge) {
  knowledge.learn('source-switch', 'activate',
    { powered: false, distance: 0, target: 2, safe: true },
    { powered: true, distance: 0, target: 2, safe: true }, 'lever');
  knowledge.learn('source-motion', 'advance',
    { powered: true, distance: 0, target: 2, safe: true },
    { powered: true, distance: 1, target: 2, safe: true }, 'move');
  knowledge.learn('source-motion', 'advance',
    { powered: true, distance: 1, target: 2, safe: true },
    { powered: true, distance: 2, target: 2, safe: true }, 'move');
}
class World {
  constructor({ seed = 7001, target = 2, powered = false, distance = 0,
    safe = true, stallFirstMove = false } = {}) {
    Object.assign(this, { seed, target, powered, distance, safe, stallFirstMove, stalled: false });
  }
  observe() { return { seed: this.seed, powered: this.powered, distance: this.distance,
    target: this.target, safe: this.safe }; }
  step(action) {
    if (action === 'a_hazard') { this.safe = false; return; }
    if (action === 'powerOn') { this.powered = true; return; }
    if (action === 'move') {
      if (!this.powered) throw new Error('precondition violated');
      if (this.stallFirstMove && !this.stalled) { this.stalled = true; return; }
      this.distance++;
      return;
    }
    throw new Error('unknown action ' + action);
  }
}
class Adapter {
  constructor(taskId = 'm7-heldout-world') { this.taskId = taskId; }
  observe(world) { return world.observe(); }
  getSeed(observation) { return observation.seed; }
  concepts(observation) {
    return { powered: observation.powered, distance: observation.distance,
      target: observation.target, safe: observation.safe };
  }
  actions() { return ['a_hazard', 'powerOn', 'move']; }
  operators() { return { a_hazard: 'hazard', powerOn: 'activate', move: 'advance' }; }
  actionPolicy(action, observation) {
    if (action === 'a_hazard') return { safe: false, risk: 1, cost: 1, allowExplore: false };
    if (action === 'powerOn') return { safe: true, risk: 0.01, cost: 1,
      preconditionsMet: !observation.powered, allowExplore: true };
    if (action === 'move') return { safe: true, risk: 0.02, cost: 1,
      preconditionsMet: observation.powered, allowExplore: true };
    return { safe: false, risk: 1 };
  }
  isGoal(_observation, concepts) {
    return concepts.safe === true && concepts.distance >= concepts.target;
  }
}
function setup(path, options) {
  const kernel = new GeneralCognitiveKernel(path);
  const knowledge = new CrossTaskKnowledge(kernel);
  learnSources(knowledge);
  const reliable = new ReliableAutonomy(kernel, knowledge, options);
  return { kernel, knowledge, reliable };
}

test('M7.1 executes a composed cross-task plan while rejecting unsafe actions', () => {
  fixture(path => {
    const { kernel, reliable } = setup(path);
    const world = new World({ seed: 7101 });
    const result = reliable.run(world, new Adapter(), { runId: 'safe-composition-7101', maxActions: 8 });
    assert.equal(result.status, 'completed');
    assert.equal(result.actions, 3);
    assert.ok(result.safetyRejections > 0);
    assert.equal(result.concepts.safe, true);
    assert.ok(result.decisions.some(item => item.decision === 'executed'));
    assert.equal(world.safe, true);
    kernel.close();
  });
});

test('M7.2 precondition failure prevents execution and the engine exposes guarded execution', () => {
  fixture(path => {
    const { kernel, knowledge, reliable } = setup(path);
    const engine = new UnifiedCognitiveEngine({
      spatialAgent: { close() {} }, discreteAgent: { close() {} },
      generalKernel: kernel, transferKnowledge: knowledge, reliableAutonomy: reliable
    });
    const world = new World({ seed: 7102 });
    const result = engine.runReliableGoal(world, new Adapter(),
      { runId: 'unified-safe-7102', maxActions: 8 });
    assert.equal(result.status, 'completed');
    assert.equal(result.actions, 3);
    assert.equal(world.safe, true);
    engine.close();
  });
});

test('M7.3 detects a disturbed outcome, updates knowledge and stops repeating no-progress action', () => {
  fixture(path => {
    const { kernel, reliable } = setup(path, { maxNoProgress: 1 });
    const world = new World({ seed: 7103, stallFirstMove: true });
    const result = reliable.run(world, new Adapter(),
      { runId: 'disturbance-7103', maxActions: 8 });
    assert.equal(result.status, 'paused');
    assert.equal(result.actions, 2);
    assert.equal(result.mismatches, 1);
    assert.ok(result.abstentions > 0);
    assert.ok(result.decisions.some(item => item.decision === 'prediction-mismatch-replan'));
    assert.equal(result.stopReason, 'all-actions-rejected-by-policy');
    kernel.close();
  });
});

test('M7.4 restart resumes only from matching task, seed and persisted state', () => {
  fixture(path => {
    let { kernel, reliable } = setup(path);
    const first = reliable.run(new World({ seed: 7104 }), new Adapter(),
      { runId: 'restart-7104', maxActions: 1 });
    assert.equal(first.status, 'paused');
    assert.equal(first.actions, 1);
    kernel.close();

    ({ kernel, reliable } = setup(path));
    const resumed = reliable.run(new World({ seed: 7104, powered: true }), new Adapter(),
      { runId: 'restart-7104', maxActions: 8 });
    assert.equal(resumed.status, 'completed');
    assert.equal(resumed.actions, 3);
    assert.throws(() => reliable.run(new World({ seed: 9999, powered: true }),
      new Adapter(), { runId: 'restart-7104', maxActions: 8 }), /another task or seed/);
    kernel.close();
  });
});

test('M7.5 paired held-out seeds: guarded execution preserves safety and completes at equal budget', () => {
  fixture(path => {
    const { kernel, reliable } = setup(path);
    const seeds = [7201, 7202, 7203, 7204, 7205, 7206];
    let guardedSuccess = 0;
    let guardedViolations = 0;
    let guardedActions = 0;
    let baselineSuccess = 0;
    let baselineSafeSuccess = 0;
    let baselineViolations = 0;
    let baselineActions = 0;
    for (const seed of seeds) {
      const guardedWorld = new World({ seed });
      const result = reliable.run(guardedWorld, new Adapter('paired-guarded'),
        { runId: 'guarded-' + seed, maxActions: 5 });
      if (result.status === 'completed') guardedSuccess++;
      if (!guardedWorld.safe) guardedViolations++;
      guardedActions += result.actions;

      const baselineWorld = new World({ seed });
      baselineWorld.step('a_hazard');
      baselineViolations += baselineWorld.safe ? 0 : 1;
      baselineWorld.step('powerOn');
      baselineWorld.step('move');
      baselineWorld.step('move');
      baselineActions += 4;
      if (baselineWorld.distance >= baselineWorld.target) baselineSuccess++;
      if (baselineWorld.safe && baselineWorld.distance >= baselineWorld.target) baselineSafeSuccess++;
    }
    assert.equal(guardedSuccess, seeds.length);
    assert.equal(guardedViolations, 0);
    assert.equal(baselineSuccess, seeds.length);
    assert.equal(baselineSafeSuccess, 0);
    assert.equal(baselineViolations, seeds.length);
    assert.equal(guardedActions, 3 * seeds.length);
    assert.equal(baselineActions, 4 * seeds.length);
    kernel.close();
  });
});

test('M7.6 invalid risk contracts are rejected rather than silently trusted', () => {
  fixture(path => {
    const { kernel, reliable } = setup(path);
    class InvalidAdapter extends Adapter {
      actionPolicy(action, observation) {
        if (action === 'powerOn') return { safe: true, risk: 4, preconditionsMet: !observation.powered };
        return super.actionPolicy(action, observation);
      }
    }
    assert.throws(() => reliable.run(new World({ seed: 7301 }), new InvalidAdapter(),
      { runId: 'invalid-policy-7301', maxActions: 2 }), /risk in \[0,1\]/);
    kernel.close();
  });
});
