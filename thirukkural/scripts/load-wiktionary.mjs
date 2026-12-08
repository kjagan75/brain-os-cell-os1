import { loadWiktionaryBatch } from "../src/wiktionary-acquisition.mjs";

function option(name, fallback) {
  const index = process.argv.indexOf("--" + name);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

const languageCode = option("language", "en");
const filePath = option("db", ".brain-os/brain-os.sqlite");
const maxPages = Number(option("max-pages", "100"));
const startFrom = option("from", null);
const requireSenses = process.argv.includes("--require-senses");

try {
  const result = await loadWiktionaryBatch({ languageCode, filePath, maxPages, startFrom });
  if (requireSenses && result.sensesProcessedThisRun === 0) {
    throw new Error("No supported Wiktionary senses were extracted in this batch");
  }
  if (result.rejectedRecordsTotal > 0 || !result.allClaimsRemainHypotheses ||
      (result.sensesProcessedThisRun > 0 && (!result.attributionPreserved || !result.licenceEvidencePreserved))) {
    throw new Error("Wiktionary ingestion integrity check failed");
  }
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
} catch (error) {
  process.stderr.write((error.stack ?? error.message) + "\n");
  process.exitCode = 1;
}
