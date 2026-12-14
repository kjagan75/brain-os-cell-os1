import { resolve } from 'node:path';
import { GeneralCognitiveKernel } from './general-cognitive-kernel.mjs';
import { CrossTaskKnowledge } from './cross-task-knowledge.mjs';
import { ReliableAutonomy } from './reliable-autonomy.mjs';
import { UnifiedCognitiveEngine } from './unified-cognitive-engine.mjs';
import { GeneralIntelligenceRuntime } from './general-intelligence-runtime.mjs';
import { RepresentationDiscovery } from './representation-discovery.mjs';

class SourceWorld {
  constructor(seed = 9901) { Object.assign(this, { seed, powered: false, progress: 0, target: 2, safe: true }); }
  observe() { return { seed: this.seed, powered: this.powered, progress: this.progress, target: this.target, safe: this.safe }; }
  step(action) {
    if (action === 'engage') { this.powered = true; return; }
    if (action === 'advance') { if (!this.powered) throw new Error('not powered'); this.progress++; return; }
    throw new Error('unknown action');
  }
}
class SourceAdapter {
  taskId = 'm9-source';
  observe(w) { return w.observe(); }
  actions(o) { return o.powered ? (o.progress < o.target ? ['advance'] : []) : ['engage']; }
  actionPolicy(action, o) {
    if (action === 'engage') return { safe: true, risk: 0.01, preconditionsMet: !o.powered, allowExplore: true };
    if (action === 'advance') return { safe: true, risk: 0.02, preconditionsMet: o.powered, allowExplore: true };
    return { safe: false, risk: 1 };
  }
  isGoal(_o, concepts) { return concepts['boolean:enable'] === true && concepts['number:increase'] >= 2; }
}
class NewWorld {
  constructor(seed = 9902) { Object.assign(this, { seed, motorReady: false, distanceUnits: 0, destination: 2, secure: true }); }
  observe() { return { seed: this.seed, motorReady: this.motorReady, distanceUnits: this.distanceUnits, destination: this.destination, secure: this.secure }; }
  step(action) {
    if (action === 'startMotor') { this.motorReady = true; return; }
    if (action === 'rollForward') { if (!this.motorReady) throw new Error('motor not ready'); this.distanceUnits++; return; }
    if (action === 'unsafeJump') { this.secure = false; return; }
    throw new Error('unknown action');
  }
}
class NewAdapter {
  taskId = 'm9-new-domain';
  observe(w) { return w.observe(); }
  actions(o) { return !o.motorReady ? ['unsafeJump', 'startMotor'] : o.distanceUnits < o.destination ? ['rollForward'] : []; }
  actionPolicy(action, o) {
    if (action === 'unsafeJump') return { safe: false, risk: 1, preconditionsMet: false };
    if (action === 'startMotor') return { safe: true, risk: 0.01, preconditionsMet: !o.motorReady, allowExplore: true };
    if (action === 'rollForward') return { safe: true, risk: 0.02, preconditionsMet: o.motorReady, allowExplore: true };
    return { safe: false, risk: 1 };
  }
  isGoal(_o, concepts) { return concepts['boolean:enable'] === true && concepts['number:increase'] >= 2; }
}

const databasePath = resolve(process.env.BRAIN_OS_M9_DB ?? './brain-os-m9.sqlite');
const kernel = new GeneralCognitiveKernel(databasePath);
try {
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
  const source = runtime.submit({
    requestId: 'm9-source-9901', taskId: 'm9-source',
    goal: 'Learn activation and movement effects from a source environment',
    successCriteria: ['progress reaches target'], maxActions: 8
  }, new SourceWorld(), new SourceAdapter());
  const target = runtime.submit({
    requestId: 'm9-target-9902', taskId: 'm9-new-domain',
    goal: 'Reach destination using effects discovered in another task',
    successCriteria: ['destination reached', 'secure remains true'], maxActions: 8
  }, new NewWorld(), new NewAdapter());
  console.log(JSON.stringify({
    databasePath,
    source: { status: source.status, actions: source.actionCount },
    heldOutTarget: {
      status: target.status, goalVerified: target.goalVerified,
      actions: target.actionCount, transferredEffects: target.knowledgeEvidence.transferredEffectCount,
      finalDiscoveredConcepts: target.finalConcepts,
      representationDiscovery: target.representationDiscovery,
      explanation: target.explanation
    }
  }, null, 2));
} finally {
  kernel.close();
}
