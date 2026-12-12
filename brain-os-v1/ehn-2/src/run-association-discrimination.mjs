import { runAssociationDiscrimination, renderAssociationReport } from './association-discrimination.mjs';

const result = runAssociationDiscrimination();
if (result.failures.length) {
  console.error(JSON.stringify(result.failures, null, 2));
  process.exitCode = 1;
}
console.log(renderAssociationReport(result));
