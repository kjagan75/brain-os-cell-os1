import { resolve } from 'node:path';
import { statSync } from 'node:fs';
import { runBenchmark } from './key-lock.mjs';

const databasePath = resolve(process.env.BRAIN_OS_KEYLOCK_DB ?? './brain-os-key-lock.sqlite');
const wallStart = process.hrtime.bigint();
const cpuStart = process.cpuUsage();
const report = runBenchmark({
  databasePath,
  trainingSeeds: Number(process.env.BRAIN_OS_TRAINING_SEEDS ?? 24),
  evaluationSeeds: Number(process.env.BRAIN_OS_EVALUATION_SEEDS ?? 20)
});
const cpu = process.cpuUsage(cpuStart);
const resource = process.resourceUsage();
const resources = {
  node: process.version,
  platform: process.platform,
  architecture: process.arch,
  wallTimeMs: Number(process.hrtime.bigint() - wallStart) / 1e6,
  cpuUserMs: cpu.user / 1000,
  cpuSystemMs: cpu.system / 1000,
  peakRssBytes: resource.maxRSS * 1024,
  databaseSizeBytes: statSync(databasePath).size,
  totalInteractions: report.restart.experiencesAfterEvaluation
};
console.log(JSON.stringify({
  experiment: 'BRAIN-OS integrated Key-Lock learning, prediction, planning and SQLite restart',
  sourceCommit: process.env.BRAIN_OS_SOURCE_COMMIT ?? null,
  databasePath,
  resources,
  report
}, null, 2));
