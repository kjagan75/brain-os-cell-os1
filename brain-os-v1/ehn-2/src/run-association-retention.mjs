import { runAssociationRetention, renderAssociationRetentionReport } from './association-retention.mjs';

const result = runAssociationRetention();
if (result.failures.length) {
  console.error(JSON.stringify(result.failures, null, 2));
  process.exitCode = 1;
}
console.log(renderAssociationRetentionReport(result));
