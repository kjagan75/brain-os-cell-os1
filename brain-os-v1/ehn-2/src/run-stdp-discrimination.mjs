import { runStdpDiscrimination, renderStdpReport } from './stdp-discrimination.mjs';

const result = runStdpDiscrimination();
if (result.failures.length) {
  console.error(JSON.stringify(result.failures, null, 2));
  process.exitCode = 1;
}
console.log(renderStdpReport(result));
