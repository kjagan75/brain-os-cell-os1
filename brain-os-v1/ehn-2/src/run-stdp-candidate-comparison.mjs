import { runStdpCandidateComparison, renderStdpCandidateReport } from './stdp-candidate-comparison.mjs';

const result = runStdpCandidateComparison();
if (result.failures.length) {
  console.error(JSON.stringify(result.failures, null, 2));
  process.exitCode = 1;
}
console.log(renderStdpCandidateReport(result));
