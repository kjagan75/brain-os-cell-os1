import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { CausalDependencyLearner } from '../src/causal-dependency-learner.mjs';

const snapshot = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const learner = CausalDependencyLearner.restore(snapshot);
const model = learner.infer();
process.stdout.write(JSON.stringify({ hash: createHash('sha256').update(JSON.stringify(model)).digest('hex'), model }));
