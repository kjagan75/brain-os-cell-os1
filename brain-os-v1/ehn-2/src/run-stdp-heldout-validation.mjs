import { runStdpHeldoutValidation, renderStdpHeldoutReport } from './stdp-heldout-validation.mjs';

const result = runStdpHeldoutValidation();
if (result.failures.length) {
  console.error(JSON.stringify(result.failures, null, 2));
  process.exitCode = 1;
}
console.log(renderStdpHeldoutReport(result));
