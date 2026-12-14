import { analyseTamil } from "./tamil-language.mjs";
import {
  buildLanguageAcquisitionRecords,
  runLanguageAcquisition
} from "./brain-os-language-acquisition-core.mjs";

/** Tamil adapter: language-specific analysis plugs into the shared acquisition core. */
export function buildTamilAcquisitionRecords({ entries, source, recordedAt }) {
  return buildLanguageAcquisitionRecords({
    entries, source, recordedAt, language: "ta", analyse: analyseTamil
  });
}

/** Preserve the existing Tamil API while routing execution through shared BRAIN-OS ingestion. */
export function runTamilAcquisition({
  entries, source, recordedAt, runId, sourceRegistry, repository,
  classificationStore, batchSize = 25
}) {
  return runLanguageAcquisition({
    entries, source, recordedAt, language: "ta", analyse: analyseTamil,
    runId, sourceRegistry, repository, classificationStore, batchSize
  });
}
