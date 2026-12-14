import { resolve } from 'node:path';
import { GeneralCognitiveKernel } from './general-cognitive-kernel.mjs';
import { CrossTaskKnowledge } from './cross-task-knowledge.mjs';
import { ReliableAutonomy } from './reliable-autonomy.mjs';
import { UnifiedCognitiveEngine } from './unified-cognitive-engine.mjs';
import { GeneralIntelligenceRuntime } from './general-intelligence-runtime.mjs';

class DeliveryWorld {
  constructor() { this.seed = 8801; this.powered = false; this.progress = 0; this.target = 2; this.safe = true; }
  observe() { return { seed: this.seed, powered: this.powered, progress: this.progress, target: this.target, safe: this.safe }; }
  step(action) {
    if (action === 'unsafe-shortcut') { this.safe = false; return; }
    if (action === 'energise') { this.powered = true; return; }
    if (action === 'traverse') {
      if (!this.powered) throw new Error('power precondition missing');
      this.progress++;
      return;
    }
    throw new Error('unknown action: ' + action);
  }
}
class DeliveryAdapter {
  taskId = 'm8-delivery-demo';
  observe(world) { return world.observe(); }
  concepts(o) { return { powered: o.powered, progress: o.progress, target: o.target, safe: o.safe }; }
  actions() { return ['unsafe-shortcut', 'energise', 'traverse']; }
  operators() { return { 'unsafe-shortcut': 'unsafe-shortcut', energise: 'activate', traverse: 'advance' }; }
  actionPolicy(action, observation) {
    if (action === 'unsafe-shortcut') return { safe: false, risk: 1 };
    if (action === 'energise') return { safe: true, risk: 0.01, preconditionsMet: !observation.powered, allowExplore: true };
    if (action === 'traverse') return { safe: true, risk: 0.02, preconditionsMet: observation.powered, allowExplore: true };
    return { safe: false, risk: 1 };
  }
  isGoal(_observation, concepts) { return concepts.safe && concepts.progress >= concepts.target; }
}

const databasePath = resolve(process.env.BRAIN_OS_M8_DB ?? './brain-os-m8.sqlite');
const kernel = new GeneralCognitiveKernel(databasePath);
try {
  const knowledge = new CrossTaskKnowledge(kernel);
  knowledge.learn('source-energy-task', 'activate',
    { powered: false, progress: 0, target: 2, safe: true },
    { powered: true, progress: 0, target: 2, safe: true }, 'switch');
  knowledge.learn('source-movement-task', 'advance',
    { powered: true, progress: 0, target: 2, safe: true },
    { powered: true, progress: 1, target: 2, safe: true }, 'move');
  knowledge.learn('source-movement-task', 'advance',
    { powered: true, progress: 1, target: 2, safe: true },
    { powered: true, progress: 2, target: 2, safe: true }, 'move');
  const reliableAutonomy = new ReliableAutonomy(kernel, knowledge);
  const engine = new UnifiedCognitiveEngine({
    spatialAgent: { close() {} }, discreteAgent: { close() {} },
    generalKernel: kernel, transferKnowledge: knowledge, reliableAutonomy
  });
  const runtime = new GeneralIntelligenceRuntime({ kernel, knowledge, reliableAutonomy, engine });
  const report = runtime.submit({
    requestId: 'm8-delivery-demo-8801', taskId: 'm8-delivery-demo',
    goal: 'Complete the delivery safely using reusable knowledge',
    successCriteria: ['progress reaches target', 'safe remains true'],
    maxActions: 8, executionMode: 'guarded'
  }, new DeliveryWorld(), new DeliveryAdapter());
  console.log(JSON.stringify({ databasePath, report }, null, 2));
} finally {
  kernel.close();
}
