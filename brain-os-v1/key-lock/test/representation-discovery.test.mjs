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
import { RepresentationDiscovery } from '../src/representation-discovery.mjs';

function fixture(run) {
  const dir = mkdtempSync(join(tmpdir(), 'brain-os-m9-'));
  try { run(join(dir, 'brain.sqlite')); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
function stack(path) {
  const kernel = new GeneralCognitiveKernel(path);
  const knowledge = new CrossTaskKnowledge(kernel);
  const reliableAutonomy = new ReliableAutonomy(kernel, knowledge);
  const engine = new UnifiedCognitiveEngine({
    spatialAgent: { close() {} }, discreteAgent: { close() {} },
    generalKernel: kernel, transferKnowledge: knowledge, reliableAutonomy
  });
  const representationDiscovery = new RepresentationDiscovery(kernel);
  const runtime = new GeneralIntelligenceRuntime({
    kernel, knowledge, reliableAutonomy, engine, representationDiscovery
  });
  return { kernel, knowledge, reliableAutonomy, engine, representationDiscovery, runtime };
}

class SourceWorld {
  constructor(seed = 9101) { Object.assign(this, { seed, powered: false, progress: 0, target: 2, safe: true }); }
  observe() { return { seed: this.seed, powered: this.powered, progress: this.progress, target: this.target, safe: this.safe }; }
  step(action) {
    if (action === 'engage') { this.powered = true; return; }
    if (action === 'advance') { if (!this.powered) throw new Error('not powered'); this.progress++; return; }
    throw new Error('unknown action');
  }
}
class SourceAdapter {
  constructor(taskId = 'm9-source-task') { this.taskId = taskId; }
  observe(world) { return world.observe(); }
  actions(o) { return o.powered ? (o.progress < o.target ? ['advance'] : []) : ['engage']; }
  actionPolicy(action, o) {
    if (action === 'engage') return { safe: true, risk: 0.01, preconditionsMet: !o.powered, allowExplore: true };
    if (action === 'advance') return { safe: true, risk: 0.02, preconditionsMet: o.powered, allowExplore: true };
    return { safe: false, risk: 1 };
  }
  isGoal(_o, concepts) {
    return concepts['boolean:enable'] === true && concepts['number:increase'] >= 2;
  }
}
class UnfamiliarWorld {
  constructor(seed = 9201) { Object.assign(this, { seed, motorReady: false, distanceUnits: 0, destination: 2, secure: true }); }
  observe() { return { seed: this.seed, motorReady: this.motorReady, distanceUnits: this.distanceUnits, destination: this.destination, secure: this.secure }; }
  step(action) {
    if (action === 'startMotor') { this.motorReady = true; return; }
    if (action === 'rollForward') { if (!this.motorReady) throw new Error('motor not ready'); this.distanceUnits++; return; }
    if (action === 'unsafeJump') { this.secure = false; return; }
    throw new Error('unknown action');
  }
}
class UnfamiliarAdapter {
  constructor(taskId = 'm9-unfamiliar-task') { this.taskId = taskId; }
  observe(world) { return world.observe(); }
  actions(o) {
    if (!o.motorReady) return ['unsafeJump', 'startMotor'];
    return o.distanceUnits < o.destination ? ['rollForward'] : [];
  }
  actionPolicy(action, o) {
    if (action === 'unsafeJump') return { safe: false, risk: 1, preconditionsMet: false };
    if (action === 'startMotor') return { safe: true, risk: 0.01, preconditionsMet: !o.motorReady, allowExplore: true };
    if (action === 'rollForward') return { safe: true, risk: 0.02, preconditionsMet: o.motorReady, allowExplore: true };
    return { safe: false, risk: 1 };
  }
  isGoal(_o, concepts) {
    return concepts['boolean:enable'] === true && concepts['number:increase'] >= 2;
  }
}
const request = (taskId, requestId, maxActions = 8) => ({
  taskId, requestId, goal: 'Reach destination safely using discovered reusable effects',
  successCriteria: ['destination reached', 'safety state preserved'], maxActions
});

test('M9.1 discovers cross-task feature roles and action effects without canonical adapter mappings', () => {
  fixture(path => {
    const s = stack(path);
    const source = s.runtime.submit(request('m9-source-task', 'm9-source-9101'),
      new SourceWorld(), new SourceAdapter());
    assert.equal(source.status, 'completed');
    assert.equal(source.goalVerified, true);
    assert.ok(source.representationDiscovery.discoveredFeatureCount >= 2);
    console.log('M9_SOURCE_DEBUG', JSON.stringify({actions: source.actionCount, concepts: source.finalConcepts, decisions: source.decisionTrace, discovery: source.representationDiscovery}));
    assert.ok(source.representationDiscovery.discoveredActionCount >= 2);
    const target = s.runtime.submit(request('m9-unfamiliar-task', 'm9-target-9201'),
      new UnfamiliarWorld(), new UnfamiliarAdapter());
    assert.equal(target.status, 'completed');
    assert.equal(target.goalVerified, true);
    assert.equal(target.finalConcepts['number:increase'], 2);
    assert.equal(target.finalConcepts['boolean:enable'], true);
    const profiles = s.representationDiscovery.summary('m9-unfamiliar-task').actionProfiles;
    assert.ok(profiles.some(row => row.local_action === 'startMotor' && row.operator));
    assert.ok(profiles.some(row => row.local_action === 'rollForward' && row.operator));
    const sourceOperators = s.representationDiscovery.summary('m9-source-task').operatorProfiles.map(x => x.operator).sort();
    const targetOperators = s.representationDiscovery.summary('m9-unfamiliar-task').operatorProfiles.map(x => x.operator).sort();
    assert.ok(sourceOperators.some(value => targetOperators.includes(value)));
    assert.ok(target.knowledgeEvidence.transferredEffectCount > 0);
    assert.equal(target.finalConcepts.secure, undefined);
    s.engine.close();
  });
});

test('M9.2 discovery and learned mappings persist across restart and resume', () => {
  fixture(path => {
    let s = stack(path);
    const first = s.runtime.submit(request('m9-resume-task', 'm9-resume-9301', 1),
      new SourceWorld(9301), new SourceAdapter('m9-resume-task'));
    assert.equal(first.status, 'paused');
    assert.equal(first.finalConcepts['boolean:enable'], true);
    s.engine.close();

    s = stack(path);
    const resumed = s.runtime.submit(request('m9-resume-task', 'm9-resume-9301', 8),
      Object.assign(new SourceWorld(9301), { powered: true }), new SourceAdapter('m9-resume-task'));
    assert.equal(resumed.status, 'completed');
    assert.equal(resumed.finalConcepts['number:increase'], 2);
    assert.ok(s.representationDiscovery.summary('m9-resume-task').discoveredActionCount >= 2);
    s.engine.close();
  });
});

test('M9.3 ambiguous feature alignments are isolated instead of merged into reusable roles', () => {
  fixture(path => {
    const s = stack(path);
    const world = {
      observe() { return { seed: 9401, readyA: false, readyB: false }; },
      step() { this.readyA = true; this.readyB = true; }
    };
    const discovery = s.representationDiscovery;
    const result = discovery.learnTransition('ambiguous-task', 'activate',
      { readyA: false, readyB: false }, { readyA: true, readyB: true });
    assert.equal(result.operator, null);
    assert.equal(result.ambiguousFeatures, 2);
    const summary = discovery.summary('ambiguous-task');
    assert.equal(summary.ambiguousFeatureCount, 2);
    assert.equal(summary.operatorProfiles.length, 0);
    s.engine.close();
  });
});

test('M9.4 unknown actions require a safe probe and an unchanging action is not promoted', () => {
  fixture(path => {
    const s = stack(path);
    class NoEffectWorld {
      constructor() { this.seed = 9501; this.ready = false; }
      observe() { return { seed: this.seed, ready: this.ready }; }
      step() {}
    }
    class NoEffectAdapter {
      taskId = 'm9-no-effect';
      observe(w) { return w.observe(); }
      actions() { return ['wait']; }
      actionPolicy() { return { safe: true, risk: 0.01, allowExplore: true }; }
      isGoal() { return false; }
    }
    const report = s.runtime.submit({
      taskId: 'm9-no-effect', requestId: 'm9-no-effect-9501', goal: 'Change state',
      successCriteria: ['state changes'], maxActions: 5
    }, new NoEffectWorld(), new NoEffectAdapter());
    assert.equal(report.status, 'paused');
    assert.equal(report.actionCount, 2);
    assert.equal(report.goalVerified, false);
    assert.equal(report.abstentions, 1);
    assert.equal(s.representationDiscovery.operatorFor('m9-no-effect', 'wait'), null);
    s.engine.close();
  });
});

test('M9.5 unsafe actions remain rejected while discovered actions solve the held-out goal', () => {
  fixture(path => {
    const s = stack(path);
    s.runtime.submit(request('m9-source-task', 'm9-source-9601'),
      new SourceWorld(9601), new SourceAdapter());
    const world = new UnfamiliarWorld(9602);
    const report = s.runtime.submit(request('m9-unfamiliar-task', 'm9-safe-9602'),
      world, new UnfamiliarAdapter());
    assert.equal(report.goalVerified, true);
    assert.equal(world.secure, true);
    assert.ok(report.policyRejections > 0);
    assert.ok(report.decisionTrace.some(row => row.operator?.startsWith('m9:')));
    s.engine.close();
  });
});

test('M9.6 task-local action identity conflicts are quarantined', () => {
  fixture(path => {
    const s = stack(path);
    const d = s.representationDiscovery;
    const first = d.learnTransition('conflict-task', 'doThing',
      { x: 0 }, { x: 1 });
    const second = d.learnTransition('conflict-task', 'doThing',
      { y: false }, { y: true });
    assert.ok(first.operator);
    assert.equal(second.operator, null);
    console.log('M9_CONFLICT_DEBUG', JSON.stringify({first, second, summary: d.summary('conflict-task')}));
    const row = d.summary('conflict-task').actionProfiles.find(x => x.local_action === 'doThing');
    assert.equal(row.ambiguous, 1);
    assert.equal(d.operatorFor('conflict-task', 'doThing'), null);
    s.engine.close();
  });
});
