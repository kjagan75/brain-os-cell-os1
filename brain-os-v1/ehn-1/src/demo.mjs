import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { HybridNeuronNetwork } from './engine.mjs';

const suppliedPath = process.argv[2];
const temporaryDirectory = suppliedPath ? null : mkdtempSync(join(tmpdir(), 'ehn-1-'));
const dbPath = suppliedPath ? resolve(suppliedPath) : join(temporaryDirectory, 'ehn-1.sqlite');

function createNetwork(path, restore = true) {
  const network = new HybridNeuronNetwork({ dbPath: path, restore });
  if (network.neurons.size === 0) {
    network.addNeuron('source');
    network.addNeuron('target');
    network.connect('source', 'target', { weight: 0.1, aPlus: 0.12, aMinus: 0.05, traceDecay: 0.8 });
  }
  return network;
}

function sourceOnlyProbe(network) {
  network.step({ source: 2 }, { learn: false });
  return network.step({}, { learn: false }).spikes.target;
}

try {
  let network = createNetwork(dbPath, false);
  const initialWeight = network.synapses[0].weight;
  const beforeTraining = sourceOnlyProbe(network);
  for (let i = 0; i < 8; i += 1) network.step({}, { learn: false });

  for (let pair = 0; pair < 12; pair += 1) {
    network.step({ source: 2 });
    network.step({ target: 2 });
    for (let idle = 0; idle < 7; idle += 1) network.step({});
  }

  for (let idle = 0; idle < 5; idle += 1) network.step({}, { learn: false });
  const learnedWeight = network.synapses[0].weight;
  const afterTraining = sourceOnlyProbe(network);
  network.save();
  const summary = network.summary();
  network.close();

  network = createNetwork(dbPath, true);
  const restoredWeight = network.synapses[0].weight;
  for (let idle = 0; idle < 5; idle += 1) network.step({}, { learn: false });
  const afterReload = sourceOnlyProbe(network);
  const finalSummary = network.summary();

  const report = {
    experiment: 'EHN-1 causal association learning',
    database: suppliedPath ? dbPath : '(temporary SQLite database)',
    initialWeight: Number(initialWeight.toFixed(4)),
    sourceOnlyTargetBeforeTraining: beforeTraining,
    trainingPairs: 12,
    learnedWeight: Number(learnedWeight.toFixed(4)),
    sourceOnlyTargetAfterTraining: afterTraining,
    restoredWeight: Number(restoredWeight.toFixed(4)),
    sourceOnlyTargetAfterReload: afterReload,
    beforeTrainingEvents: summary.experienceEvents,
    totalEventsAfterReloadProbe: finalSummary.experienceEvents,
    pass: !beforeTraining && afterTraining && afterReload && learnedWeight > initialWeight && restoredWeight === learnedWeight
  };
  console.log(JSON.stringify(report, null, 2));
  network.close();
  if (!report.pass) process.exitCode = 1;
} finally {
  if (temporaryDirectory) rmSync(temporaryDirectory, { recursive: true, force: true });
}
