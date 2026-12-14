import { resolve } from 'node:path';
import { runBenchmark } from './key-lock.mjs';

const databasePath = resolve(process.env.BRAIN_OS_KEYLOCK_DB ?? './brain-os-key-lock.sqlite');
const report = runBenchmark({
  databasePath,
  trainingSeeds: Number(process.env.BRAIN_OS_TRAINING_SEEDS ?? 24),
  evaluationSeeds: Number(process.env.BRAIN_OS_EVALUATION_SEEDS ?? 20)
});
console.log(JSON.stringify({
  experiment: 'BRAIN-OS integrated Key-Lock learning, prediction, planning and SQLite restart',
  databasePath,
  report
}, null, 2));
