import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GeneralCognitiveKernel } from '../src/general-cognitive-kernel.mjs';
import { AutonomousProblemSolver, discoverObservationFeatures } from '../src/autonomous-problem-solver.mjs';
import { AutonomousTaskAdapter } from '../src/task-adapter.mjs';
import { UnifiedCognitiveEngine } from '../src/unified-cognitive-engine.mjs';

function fixture(run) {
  const dir = mkdtempSync(join(tmpdir(), 'brain-os-m5-'));
  try { run(join(dir, 'brain.sqlite')); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
class GateWorld {
  constructor({ seed = 1, position = 0, goal = 2, gateOpen = false } = {}) {
    Object.assign(this, { seed, position, goal, gateOpen, stepCount: 0 });
  }
  observe() {
    return { seed: this.seed, step: this.stepCount,
      world: { position: this.position, goal: this.goal, gateOpen: this.gateOpen } };
  }
  step(action) {
    if (action === 'open') this.gateOpen = true;
    else if (action === 'advance') {
      if (this.gateOpen) this.position++;
    } else throw new Error('unknown action');
    this.stepCount++;
  }
}
class GateAdapter extends AutonomousTaskAdapter {
  observe(world) { return world.observe(); }
  actions() { return ['advance', 'open']; }
  isGoal(_observation, features) { return features['world.position'] >= features['world.goal']; }
}
function gateAdapter(taskId) { return new GateAdapter(taskId); }

test('M5.1 discovers nested features and excludes episode metadata', () => {
  const features = discoverObservationFeatures({
    seed: 8, step: 3, world: { position: 2, gate: { open: false }, label: 'north' }
  });
  assert.deepEqual(features, {
    'world.gate.open': false, 'world.label': 'north', 'world.position': 2
  });
});

test('M5.2 generates competing action-effect hypotheses with inspectable evidence', () => {
  fixture(path => {
    const kernel = new GeneralCognitiveKernel(path);
    const solver = new AutonomousProblemSolver(kernel);
    solver.learn('advance',
      { 'world.position': 0, 'world.gateOpen': true },
      { 'world.position': 1, 'world.gateOpen': true });
    solver.learn('advance',
      { 'world.position': 1, 'world.gateOpen': true },
      { 'world.position': 2, 'world.gateOpen': true });
    solver.learn('advance',
      { 'world.position': 2, 'world.gateOpen': true },
      { 'world.position': 4, 'world.gateOpen': true });
    const hypotheses = solver.hypothesisSummary();
    const position = hypotheses.find(h => h.action === 'advance' && h.feature === 'world.position');
    assert.equal(position.effect, 'delta');
    assert.equal(position.value, 1);
    assert.equal(position.evidence, 2);
    const alternative = hypotheses.find(h => h.action === 'advance' && h.feature === 'world.position' && h.value === 2);
    assert.equal(alternative.evidence, 1);
    kernel.close();
  });
});

test('M5.3 active experimentation selects unknown action effects and records information gain', () => {
  fixture(path => {
    const kernel = new GeneralCognitiveKernel(path);
    const solver = new AutonomousProblemSolver(kernel);
    const choice = solver.chooseExperiment(['advance', 'open'],
      { 'world.position': 0, 'world.gateOpen': false }, 1);
    assert.ok(choice);
    assert.ok(choice.informationGain > 0);
    kernel.close();
  });
});

test('M5.4 learned contextual action effects compose into a multi-step plan on a new goal', () => {
  fixture(path => {
    const kernel = new GeneralCognitiveKernel(path);
    const solver = new AutonomousProblemSolver(kernel);
    solver.learn('open', { 'world.position': 0, 'world.goal': 2, 'world.gateOpen': false },
      { 'world.position': 0, 'world.goal': 2, 'world.gateOpen': true });
    solver.learn('advance', { 'world.position': 0, 'world.goal': 2, 'world.gateOpen': true },
      { 'world.position': 1, 'world.goal': 2, 'world.gateOpen': true });
    const world = new GateWorld({ seed: 5004, goal: 4 });
    const plan = solver.plan(discoverObservationFeatures(world.observe()), gateAdapter('heldout'), ['advance', 'open']);
    assert.deepEqual(plan, ['open', 'advance', 'advance', 'advance', 'advance']);
    kernel.close();
  });
});

test('M5.5 autonomous solver explores, revises predictions, persists and resumes after restart', () => {
  fixture(path => {
    let kernel = new GeneralCognitiveKernel(path);
    let solver = new AutonomousProblemSolver(kernel);
    const world = new GateWorld({ seed: 5005, goal: 3 });
    const first = solver.run(world, gateAdapter('gate-task'), { goalId: 'm5-resume', maxActions: 2 });
    assert.equal(first.status, 'paused');
    assert.equal(first.actions, 2);
    kernel.close();

    kernel = new GeneralCognitiveKernel(path);
    solver = new AutonomousProblemSolver(kernel);
    const restored = new GateWorld({ seed: 5005, position: first.features['world.position'],
      goal: 3, gateOpen: first.features['world.gateOpen'] });
    const resumed = solver.run(restored, gateAdapter('gate-task'), { goalId: 'm5-resume', maxActions: 10 });
    assert.equal(resumed.status, 'completed');
    assert.ok(resumed.actions >= 3);
    assert.ok(solver.hypothesisSummary().length > 0);
    kernel.close();
  });
});

test('M5.6 knowledge transfers to a held-out goal while cold-start remains separately measurable', () => {
  fixture(path => {
    const kernel = new GeneralCognitiveKernel(path);
    const solver = new AutonomousProblemSolver(kernel);
    const source = new GateWorld({ seed: 5101, goal: 2 });
    const trained = solver.run(source, gateAdapter('source'), { goalId: 'source-5101', maxActions: 12 });
    assert.equal(trained.status, 'completed');
    const target = new GateWorld({ seed: 5102, goal: 4 });
    const before = solver.predict(discoverObservationFeatures(target.observe()), 'open');
    assert.equal(before.supported, true);
    const targetResult = solver.run(target, gateAdapter('target'), { goalId: 'target-5102', maxActions: 12 });
    assert.equal(targetResult.status, 'completed');
    assert.ok(targetResult.experiments.length > 0);
    const coldKernel = new GeneralCognitiveKernel(':memory:');
    const coldSolver = new AutonomousProblemSolver(coldKernel);
    const cold = new GateWorld({ seed: 5102, goal: 4 });
    const coldResult = coldSolver.run(cold, gateAdapter('cold'), { goalId: 'cold-5102', maxActions: 12 });
    assert.equal(coldResult.status, 'completed');
    assert.ok(Number.isInteger(coldResult.actions));
    assert.ok(targetResult.actions < coldResult.actions, `transfer actions ${targetResult.actions} should beat cold-start ${coldResult.actions}`);
    coldKernel.close();
    kernel.close();
  });
});


test('M5 autonomous goal execution is exposed by the unified cognitive engine', () => {
  fixture(path => {
    const kernel = new GeneralCognitiveKernel(path);
    const solver = new AutonomousProblemSolver(kernel);
    const engine = new UnifiedCognitiveEngine({
      spatialAgent: { close() {} }, discreteAgent: { close() {} },
      generalKernel: kernel, autonomousSolver: solver
    });
    const world = new GateWorld({ seed: 5201, goal: 2 });
    const result = engine.runAutonomousGoal(world, gateAdapter('unified-m5'), {
      goalId: 'unified-m5-5201', maxActions: 10
    });
    assert.equal(result.status, 'completed');
    engine.close();
  });
});


test('M5 infers a toggle only after observing both boolean directions', () => {
  fixture(path => {
    const kernel = new GeneralCognitiveKernel(path);
    const solver = new AutonomousProblemSolver(kernel);
    solver.learn('flip', { enabled: false }, { enabled: true });
    assert.equal(solver.hypothesisSummary()[0].effect, 'set');
    solver.learn('flip', { enabled: true }, { enabled: false });
    const hypothesis = solver.hypothesisSummary()[0];
    assert.equal(hypothesis.effect, 'toggle');
    assert.equal(hypothesis.evidence, 2);
    kernel.close();
  });
});
