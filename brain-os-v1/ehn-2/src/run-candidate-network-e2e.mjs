import { runCandidateNetworkE2E, renderCandidateNetworkReport } from './candidate-network-e2e.mjs';

const result = runCandidateNetworkE2E();
if (result.failures.length) {
  console.error(JSON.stringify(result.failures, null, 2));
  process.exitCode = 1;
}
console.log(renderCandidateNetworkReport(result));
