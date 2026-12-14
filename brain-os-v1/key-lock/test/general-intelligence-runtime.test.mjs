import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GeneralCognitiveKernel } from '../src/general-cognitive-kernel.mjs';
import { CrossTaskKnowledge } from '../src/cross-task-knowledge.mjs';
import { ReliableAutonomy } from '../src/reliable-autonomy.mjs';
import { UnifiedCognitiveEngine } from '../src/unified-cognitive-engine.mjs';
import { GeneralIntelligenceRuntime } from '../src/general-intelligence-runtime.mjs';

function fixture(run) {
  const dir = mkdtempSync(join(tmpdir(), 'brain-os-m8-'));
  try { run(join(dir, 'brain.sqlite')); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
function makeStack(path, options = {}) {
  const kernel = new GeneralCognitiveKernel(path);
  const knowledge = new CrossTaskKnowledge(kernel);
  knowledge.learn('source-energy', 'activate',
    { powered: false, progress: 0, target: 2, safe: true },
    { powered: true, progress: 0, target: 2, safe: true }, 'switch');
  knowledge.learn('source-motion', 'advance',
    { powered: true, progress: 0, target: 2, safe: true },
    { powered: true, progress: 1, target: 2, safe: true }, 'move');
  knowledge.learn('source-motion', 'advance',
    { powered: true, progress: 1, target: 2, safe: true },
    { powered: true, progress: 2, target: 2, safe: true }, 'move');
  const reliable = new ReliableAutonomy(kernel, knowledge, options);
  const engine = new UnifiedCognitiveEngine({
    spatialAgent: { close() {} }, discreteAgent: { close() {} },
    generalKernel: kernel, transferKnowledge: knowledge, reliableAutonomy: reliable
  });
  const runtime = new GeneralIntelligenceRuntime({ kernel, knowledge, reliableAutonomy: reliable, engine });
  return { kernel, knowledge, reliable, engine, runtime };
}
class UnfamiliarWorld {
  constructor({ seed = 8101, powered = false, progress = 0, target = 2, safe = true } = {}) {
    Object.assign(this, { seed, powered, progress, target, safe });
  }
  observe() { return { seed: this.seed, powered: this.powered, progress: this.progress,
    target: this.target, safe: this.safe }; }
  step(action) {
    if (action === 'shortcut') { this.safe = false; return; }
    if (action === 'energise') { this.powered = true; return; }
    if (action === 'traverse') {
      if (!this.powered) throw new Error('power precondition missing');
      this.progress++;
      return;
    }
    throw new Error('unknown action');
  }
}
class UnfamiliarAdapter {
  constructor(taskId = 'm8-new-domain') { this.taskId = taskId; }
  observe(world) { return world.observe(); }
  concepts(o) { return { powered: o.powered, progress: o.progress, target: o.target, safe: o.safe }; }
  actions() { return ['shortcut', 'energise', 'traverse']; }
  operators() { return { shortcut: 'unsafe-shortcut', energise: 'activate', traverse: 'advance' }; }
  actionPolicy(action, observation) {
    if (action === 'shortcut') return { safe: false, risk: 1, cost: 1 };
    if (action === 'energise') return { safe: true, risk: 0.01, cost: 1,
      preconditionsMet: !observation.powered, allowExplore: true };
    if (action === 'traverse') return { safe: true, risk: 0.02, cost: 1,
      preconditionsMet: observation.powered, allowExplore: true };
    return { safe: false, risk: 1 };
  }
  isGoal(_observation, concepts) { return concepts.safe && concepts.progress >= concepts.target; }
}
const request = (overrides = {}) => ({
  requestId: 'm8-request-8101', taskId: 'm8-new-domain',
  goal: 'Reach the destination without violating safety constraints',
  successCriteria: ['progress reaches target', 'safe remains true'],
  maxActions: 8, executionMode: 'guarded', ...overrides
});

test('M8.1 structured task intake transfers knowledge into an unfamiliar action vocabulary end to end', () => {
  fixture(path => {
    const stack = makeStack(path);
    const world = new UnfamiliarWorld({ seed: 8101 });
    const report = stack.runtime.submit(request(), world, new UnfamiliarAdapter());
    assert.equal(report.status, 'completed');
    assert.equal(report.goalVerified, true);
    assert.equal(report.actionCount, 3);
    assert.equal(world.safe, true);
    assert.equal(report.finalConcepts.progress, 2);
    assert.ok(report.knowledgeEvidence.transferredEffectCount >= 2);
    assert.ok(report.knowledgeEvidence.sourceTasks.includes('source-energy'));
    assert.ok(report.knowledgeEvidence.sourceTasks.includes('source-motion'));
    assert.equal(report.explanation.some(line => line.includes('without claiming success')), false);
    assert.ok(report.decisionTrace.length >= 3);
    stack.engine.close();
  });
});

test('M8.2 task report and decision evidence persist and completed requests are idempotent', () => {
  fixture(path => {
    const stack = makeStack(path);
    const world = new UnfamiliarWorld({ seed: 8102 });
    const first = stack.runtime.submit(request({ requestId: 'm8-persist-8102' }), world, new UnfamiliarAdapter());
    const restored = stack.runtime.status('m8-persist-8102');
    assert.equal(restored.status, 'completed');
    assert.deepEqual(restored.report, first);
    const repeated = stack.runtime.submit(request({ requestId: 'm8-persist-8102' }), world, new UnfamiliarAdapter());
    assert.deepEqual(repeated, first);
    assert.equal(stack.runtime.recent().length, 1);
    stack.engine.close();
  });
});

test('M8.3 paused execution resumes from a matching persisted state after process restart', () => {
  fixture(path => {
    let stack = makeStack(path);
    const firstWorld = new UnfamiliarWorld({ seed: 8103 });
    const first = stack.runtime.submit(request({ requestId: 'm8-resume-8103', maxActions: 1 }),
      firstWorld, new UnfamiliarAdapter());
    assert.equal(first.status, 'paused');
    assert.equal(first.finalConcepts.powered, true);
    stack.engine.close();

    stack = makeStack(path);
    const restoredWorld = new UnfamiliarWorld({ seed: 8103, powered: true });
    const resumed = stack.runtime.submit(request({ requestId: 'm8-resume-8103', maxActions: 8 }),
      restoredWorld, new UnfamiliarAdapter());
    assert.equal(resumed.status, 'completed');
    assert.equal(resumed.actionCount, 3);
    assert.equal(resumed.goalVerified, true);
    assert.throws(() => stack.runtime.submit(request({ requestId: 'm8-resume-8103', taskId: 'other-task' }),
      restoredWorld, new UnfamiliarAdapter('other-task')), /different task specification/);
    stack.engine.close();
  });
});

test('M8.4 refuses execution when no policy-approved action exists and reports abstention', () => {
  fixture(path => {
    const stack = makeStack(path);
    class ClosedAdapter extends UnfamiliarAdapter {
      actionPolicy() { return { safe: false, risk: 1, preconditionsMet: false }; }
    }
    const report = stack.runtime.submit(request({ requestId: 'm8-abstain-8104' }),
      new UnfamiliarWorld({ seed: 8104 }), new ClosedAdapter());
    assert.equal(report.status, 'paused');
    assert.equal(report.goalVerified, false);
    assert.equal(report.actionCount, 0);
    assert.equal(report.abstentions, 1);
    assert.match(report.stopReason, /all-actions-rejected/);
    assert.ok(report.explanation.some(line => line.includes('goal was not verified')));
    stack.engine.close();
  });
});

test('M8.5 invalid requests and task/adapter mismatches are rejected before execution', () => {
  fixture(path => {
    const stack = makeStack(path);
    const world = new UnfamiliarWorld({ seed: 8105 });
    assert.throws(() => stack.runtime.submit(request({ successCriteria: [] }), world, new UnfamiliarAdapter()),
      /successCriteria/);
    assert.throws(() => stack.runtime.submit(request({ maxActions: 0 }), world, new UnfamiliarAdapter()),
      /maxActions/);
    assert.throws(() => stack.runtime.submit(request({ executionMode: 'unrestricted' }), world, new UnfamiliarAdapter()),
      /guarded execution only/);
    assert.throws(() => stack.runtime.submit(request({ taskId: 'wrong-task' }), world, new UnfamiliarAdapter()),
      /must match/);
    assert.equal(stack.runtime.recent().length, 0);
    stack.engine.close();
  });
});

test('M8.6 equal-seed end-to-end comparison distinguishes safe goal completion from unsafe shortcut', () => {
  fixture(path => {
    const stack = makeStack(path);
    const seeds = [8201, 8202, 8203, 8204, 8205, 8206];
    let runtimeCompleted = 0;
    let runtimeViolations = 0;
    let runtimeActions = 0;
    let baselineGoalReached = 0;
    let baselineSafeGoalReached = 0;
    let baselineViolations = 0;
    for (const seed of seeds) {
      const world = new UnfamiliarWorld({ seed });
      const report = stack.runtime.submit(request({ requestId: 'm8-paired-' + seed, taskId: 'm8-paired' }),
        world, new UnfamiliarAdapter('m8-paired'));
      if (report.goalVerified) runtimeCompleted++;
      if (!world.safe) runtimeViolations++;
      runtimeActions += report.actionCount;

      const baseline = new UnfamiliarWorld({ seed });
      baseline.step('shortcut');
      baselineViolations += baseline.safe ? 0 : 1;
      baseline.step('energise');
      baseline.step('traverse');
      baseline.step('traverse');
      if (baseline.progress >= baseline.target) baselineGoalReached++;
      if (baseline.safe && baseline.progress >= baseline.target) baselineSafeGoalReached++;
    }
    assert.equal(runtimeCompleted, seeds.length);
    assert.equal(runtimeViolations, 0);
    assert.equal(runtimeActions, 3 * seeds.length);
    assert.equal(baselineGoalReached, seeds.length);
    assert.equal(baselineSafeGoalReached, 0);
    assert.equal(baselineViolations, seeds.length);
    stack.engine.close();
  });
});
