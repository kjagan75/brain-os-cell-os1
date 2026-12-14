import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GeneralCognitiveKernel } from '../src/general-cognitive-kernel.mjs';
import { CrossTaskKnowledge } from '../src/cross-task-knowledge.mjs';
import { UnifiedCognitiveEngine } from '../src/unified-cognitive-engine.mjs';

function fixture(run) {
  const dir = mkdtempSync(join(tmpdir(), 'brain-os-m6-'));
  try { run(join(dir, 'brain.sqlite')); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}

class TaskEnvironment {
  constructor({ powered = false, distance = 0, target = 2, seed = 9001 } = {}) {
    Object.assign(this, { powered, distance, target, seed, steps: 0 });
  }
  observe() {
    return { seed: this.seed, step: this.steps,
      machine: { powered: this.powered, distance: this.distance, target: this.target } };
  }
  step(action) {
    if (action === 'lever') this.powered = true;
    else if (action === 'move') { if (this.powered) this.distance++; }
    else if (action === 'a_walk') { if (this.powered) this.distance++; }
    else if (action === 'z_powerUp') this.powered = true;
    else throw new Error('unknown local action: ' + action);
    this.steps++;
  }
}

class TransferAdapter {
  constructor(taskId, actionMap) {
    this.taskId = taskId;
    this.actionMap = actionMap;
  }
  observe(environment) { return environment.observe(); }
  concepts(observation) {
    return { powered: observation.machine.powered,
      distance: observation.machine.distance, target: observation.machine.target };
  }
  actions() { return Object.keys(this.actionMap); }
  operators() { return this.actionMap; }
  isGoal(_observation, concepts) { return concepts.distance >= concepts.target; }
}
const sourcePowerAdapter = new TransferAdapter('source-power-switch', { lever: 'activate' });
const sourceMotionAdapter = new TransferAdapter('source-motion-device', { move: 'advance' });
const targetAdapter = () => new TransferAdapter('heldout-composite-relay',
  { a_walk: 'advance', z_powerUp: 'activate' });

function acquireSourceKnowledge(knowledge) {
  knowledge.learn('source-power-switch', 'activate',
    { powered: false, distance: 0, target: 2 },
    { powered: true, distance: 0, target: 2 }, 'lever');
  knowledge.learn('source-motion-device', 'advance',
    { powered: true, distance: 0, target: 2 },
    { powered: true, distance: 1, target: 2 }, 'move');
  knowledge.learn('source-motion-device', 'advance',
    { powered: true, distance: 1, target: 2 },
    { powered: true, distance: 2, target: 2 }, 'move');
}

test('M6.1 learns canonical operator effects independently of source task IDs', () => {
  fixture(path => {
    const kernel = new GeneralCognitiveKernel(path);
    const knowledge = new CrossTaskKnowledge(kernel);
    acquireSourceKnowledge(knowledge);
    const summary = knowledge.summary();
    assert.ok(summary.some(row => row.operator === 'activate' && row.role === 'powered'));
    assert.ok(summary.some(row => row.operator === 'advance' && row.role === 'distance'));
    const motion = summary.find(row => row.operator === 'advance' && row.role === 'distance');
    assert.deepEqual(motion.sourceTasks, ['source-motion-device']);
    kernel.close();
  });
});

test('M6.2 composes two separately learned capabilities in a held-out third task', () => {
  fixture(path => {
    const kernel = new GeneralCognitiveKernel(path);
    const knowledge = new CrossTaskKnowledge(kernel);
    acquireSourceKnowledge(knowledge);
    const target = new TaskEnvironment({ seed: 9002, target: 2 });
    const result = knowledge.run(target, targetAdapter(),
      { goalId: 'novel-relay-9002', maxActions: 8 });
    assert.equal(result.status, 'completed');
    assert.equal(result.actions, 3);
    assert.ok(result.transferredEvidence > 0);
    assert.deepEqual(result.concepts, { distance: 2, powered: true, target: 2 });
    kernel.close();
  });
});

test('M6.3 transferred and cold-start agents solve the same held-out task with equal budgets', () => {
  fixture(path => {
    const kernel = new GeneralCognitiveKernel(path);
    const knowledge = new CrossTaskKnowledge(kernel);
    acquireSourceKnowledge(knowledge);
    const transferred = knowledge.run(new TaskEnvironment({ seed: 9010, target: 2 }),
      targetAdapter(), { goalId: 'paired-transfer-9010', maxActions: 8 });

    const coldKernel = new GeneralCognitiveKernel(':memory:');
    const coldKnowledge = new CrossTaskKnowledge(coldKernel);
    const cold = coldKnowledge.run(new TaskEnvironment({ seed: 9010, target: 2 }),
      targetAdapter(), { goalId: 'paired-cold-9010', maxActions: 8 });

    assert.equal(transferred.status, 'completed');
    assert.equal(cold.status, 'completed');
    assert.equal(transferred.actions, 3);
    assert.equal(cold.actions, 4);
    assert.ok(transferred.actions < cold.actions);
    assert.ok(transferred.transferredEvidence > 0);
    coldKernel.close();
    kernel.close();
  });
});

test('M6.4 knowledge provenance and learned operators survive SQLite restart', () => {
  fixture(path => {
    let kernel = new GeneralCognitiveKernel(path);
    let knowledge = new CrossTaskKnowledge(kernel);
    acquireSourceKnowledge(knowledge);
    kernel.close();

    kernel = new GeneralCognitiveKernel(path);
    knowledge = new CrossTaskKnowledge(kernel);
    const prediction = knowledge.predict('advance',
      { powered: true, distance: 5, target: 9 });
    assert.equal(prediction.supported, true);
    assert.equal(prediction.concepts.distance, 6);
    assert.ok(prediction.evidence[0].sourceTasks.includes('source-motion-device'));
    kernel.close();
  });
});

test('M6.5 unified cognitive engine exposes cross-task goal execution', () => {
  fixture(path => {
    const kernel = new GeneralCognitiveKernel(path);
    const knowledge = new CrossTaskKnowledge(kernel);
    acquireSourceKnowledge(knowledge);
    const engine = new UnifiedCognitiveEngine({
      spatialAgent: { close() {} }, discreteAgent: { close() {} },
      generalKernel: kernel, transferKnowledge: knowledge
    });
    const result = engine.runTransferGoal(new TaskEnvironment({ seed: 9020 }),
      targetAdapter(), { goalId: 'unified-transfer-9020', maxActions: 8 });
    assert.equal(result.status, 'completed');
    assert.equal(result.actions, 3);
    engine.close();
  });
});

test('M6.6 a paused novel task resumes after restart without losing transferred knowledge', () => {
  fixture(path => {
    let kernel = new GeneralCognitiveKernel(path);
    let knowledge = new CrossTaskKnowledge(kernel);
    acquireSourceKnowledge(knowledge);
    const firstWorld = new TaskEnvironment({ seed: 9030, target: 3 });
    const first = knowledge.run(firstWorld, targetAdapter(),
      { goalId: 'resume-transfer-9030', maxActions: 1 });
    assert.equal(first.status, 'paused');
    assert.equal(first.actions, 1);
    kernel.close();

    kernel = new GeneralCognitiveKernel(path);
    knowledge = new CrossTaskKnowledge(kernel);
    const restoredWorld = new TaskEnvironment({ seed: 9030, powered: true, distance: 0, target: 3 });
    const resumed = knowledge.run(restoredWorld, targetAdapter(),
      { goalId: 'resume-transfer-9030', maxActions: 8 });
    assert.equal(resumed.status, 'completed');
    assert.equal(resumed.actions, 3);
    assert.ok(resumed.transferredEvidence > 0);
    kernel.close();
  });
});
