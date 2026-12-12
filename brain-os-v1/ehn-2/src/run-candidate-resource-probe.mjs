import { runCandidateResourceProbe, renderCandidateResourceReport } from './candidate-resource-probe.mjs';

const result = runCandidateResourceProbe();
if (result.failures.length) {
  console.error(JSON.stringify(result.failures, null, 2));
  process.exitCode = 1;
}
console.log(renderCandidateResourceReport(result));
