import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { SqliteIngestionRepository } from "../../e0041p/src/sqlite-ingestion-repository.mjs";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { KnowledgeClassification } from "../../e0042b/src/knowledge-classification.mjs";
import { BrainOsSourceRegistry } from "../../brain-os/learning/ingestion.mjs";
import { BrainOsLicensedSourceRegistry } from "../../brain-os/learning/licensed-source-registry.mjs";
import { runLanguageAcquisition } from "../src/brain-os-language-acquisition-core.mjs";
import { parseConllu } from "../src/ud-conllu-parser.mjs";

const sha256 = value => createHash("sha256").update(value).digest("hex");
const here = new URL("../language-sources/manifest.v1.json", import.meta.url);

async function fetchBytes(url, fetchImpl) {
  const response = await fetchImpl(url, { headers: { "user-agent": "BRAIN-OS-language-acquisition/1.0" } });
  if (!response.ok) throw new Error("source fetch failed (" + response.status + "): " + url);
  return Buffer.from(await response.arrayBuffer());
}

function parseDbArgument(argv) {
  const index = argv.indexOf("--db");
  return index >= 0 ? argv[index + 1] : ".brain-os/brain-os.sqlite";
}

/**
 * Download one pinned, rights-checked Tamil corpus release and ingest its
 * lexical/morphological/syntactic observations through shared P2/E004.
 */
export async function loadTamilMwttCorpus({
  filePath = ".brain-os/brain-os.sqlite",
  fetchImpl = globalThis.fetch,
  recordedAt
} = {}) {
  if (typeof fetchImpl !== "function") throw new TypeError("fetch implementation is required");
  const manifest = JSON.parse(await readFile(here, "utf8"));
  const licensed = new BrainOsLicensedSourceRegistry({ manifest });
  const source = licensed.get("ud:ta-mwtt");
  if (!source || source.admissionStatus !== "candidate") throw new Error("Tamil MWTT source is not an admitted candidate");
  const revision = source.acquisition.revision;
  const rawBase = "https://raw.githubusercontent.com/UniversalDependencies/UD_Tamil-MWTT/" + revision + "/";
  const conlluUrl = rawBase + "ta_mwtt-ud-test.conllu";
  const licenseUrl = rawBase + "LICENSE.txt";
  const readmeUrl = rawBase + "README.md";

  const [conlluBytes, licenseBytes, readmeBytes] = await Promise.all([
    fetchBytes(conlluUrl, fetchImpl),
    fetchBytes(licenseUrl, fetchImpl),
    fetchBytes(readmeUrl, fetchImpl)
  ]);
  const licenseText = licenseBytes.toString("utf8");
  const readmeText = readmeBytes.toString("utf8");
  if (!/Creative Commons License Attribution-ShareAlike 4\.0 International/i.test(licenseText)) {
    throw new Error("pinned Tamil MWTT licence notice does not confirm CC BY-SA 4.0");
  }
  if (!/permitting us to use the sentences from his text/i.test(readmeText)) {
    throw new Error("pinned Tamil MWTT README does not contain the source-sentence permission acknowledgement");
  }

  const snapshotDigest = sha256(conlluBytes);
  const verifiedAt = new Date().toISOString();
  licensed.recordSnapshot("ud:ta-mwtt", {
    revision,
    snapshotSha256: snapshotDigest,
    licenseEvidence: {
      verified: true,
      licenseId: "CC-BY-SA-4.0",
      evidenceUri: source.acquisition.licenseEvidenceUrl,
      verifiedAt
    },
    attributionVerified: true,
    shareAlikePlanAccepted: true
  });
  const descriptor = licensed.toP2Descriptor("ud:ta-mwtt");
  const sourceRegistry = new BrainOsSourceRegistry();
  sourceRegistry.register(descriptor);

  const sentences = parseConllu(conlluBytes.toString("utf8"), { sourceUrl: conlluUrl });
  if (sentences.length === 0) throw new Error("pinned Tamil MWTT corpus contains no parsed sentences");
  const entries = sentences.map(sentence => ({
    locator: sentence.locator,
    text: sentence.text,
    tokens: sentence.tokens
  }));
  const tokenCount = entries.reduce((sum, entry) => sum + entry.tokens.length, 0);
  const recorded = recordedAt ?? ((source.acquisition.revisionDate ?? "2026-01-01") + "T00:00:00.000Z");
  const runId = "p44b-ud-ta-mwtt-v2-" + snapshotDigest.slice(0, 20);
  const classificationStore = new KnowledgeClassification();
  const repository = await new SqliteIngestionRepository({ filePath }).open();
  let finalResult;
  try {
    const cursors = new Map();
    const analyse = text => {
      const matching = entries.filter(entry => entry.text === text);
      if (matching.length === 0) throw new Error("sentence was not found in the pinned corpus");
      const key = text;
      const cursor = cursors.get(key) ?? 0;
      const selected = matching[Math.min(cursor, matching.length - 1)];
      cursors.set(key, cursor + 1);
      return {
        engine: "pinned-ud-conllu-annotation-adapter",
        tokens: selected.tokens.map((token, index) => ({
          surface: token.surface,
          lemma: token.lemma,
          category: token.upos,
          claims: token.claims,
          position: index + 1,
          sourceLine: token.sourceLine,
          tokenId: token.id
        }))
      };
    };

    let response;
    do {
      cursors.clear();
      response = await runLanguageAcquisition({
        entries,
        source: descriptor,
        recordedAt: recorded,
        language: "ta",
        analyse,
        runId,
        sourceRegistry,
        repository,
        classificationStore,
        batchSize: 500
      });
    } while (response.run.status === "paused");
    finalResult = response;
  } finally {
    await repository.close();
  }

  const unresolvedObservations = finalResult.diagnostics.filter(item => item.status === "unresolved").length +
    finalResult.diagnostics.reduce((sum, item) => sum + (item.unknownTokens?.length ?? 0), 0);
  if (finalResult.run.status !== "completed" || finalResult.run.rejected !== 0 ||
      finalResult.run.total !== tokenCount || unresolvedObservations !== 0) {
    throw new Error("Tamil MWTT ingestion acceptance failed: " + JSON.stringify({
      status: finalResult.run.status, total: finalResult.run.total, tokenCount,
      rejected: finalResult.run.rejected, unresolvedObservations,
      unresolvedSamples: finalResult.diagnostics.filter(item => item.status === "unresolved").slice(0, 50)
    }));
  }

  // Reopen the same E004.1P database independently and verify durable, queryable claims.
  const knowledgeStore = await new SqliteKnowledgeStore({ filePath }).open();
  let knowledgeRecordCount;
  let knowledgeClaimTypes;
  let allClaimsRemainHypotheses;
  let attributionPreserved;
  let licenceEvidencePreserved;
  let retainedEvidenceCount;
  try {
    const persisted = knowledgeStore.list();
    const sourceKnowledge = persisted.filter(record =>
      record.metadata?.provenance?.sourceRef?.startsWith("ud:ta-mwtt#")
    );
    const payloads = sourceKnowledge.map(record => JSON.parse(record.content));
    knowledgeRecordCount = sourceKnowledge.length;
    knowledgeClaimTypes = [...new Set(payloads.map(payload => payload.claim?.type).filter(Boolean))].sort();
    allClaimsRemainHypotheses = sourceKnowledge.every(record => record.metadata.status === "hypothesis");
    attributionPreserved = payloads.every(payload => payload.provenance.attribution?.acknowledgements?.length > 0);
    licenceEvidencePreserved = payloads.every(payload => payload.provenance.licenceEvidenceId === "CC-BY-SA-4.0" &&
      typeof payload.provenance.licenceEvidenceUri === "string" && payload.provenance.licenceEvidenceUri.startsWith("https://") &&
      Number.isFinite(Date.parse(payload.provenance.licenceEvidenceVerifiedAt)) && payload.provenance.shareAlikeRequired === true);
    retainedEvidenceCount = sourceKnowledge.reduce((sum, record) => sum + (record.metadata.evidenceRefs?.length ?? 0), 0);
    if (knowledgeRecordCount === 0 ||
        !["lemma", "lexical-category", "syntax", "morphology"].every(type => knowledgeClaimTypes.includes(type)) ||
        !allClaimsRemainHypotheses || !attributionPreserved || !licenceEvidencePreserved ||
        retainedEvidenceCount < knowledgeRecordCount) {
      throw new Error("persisted Tamil knowledge failed evidence/status verification");
    }
  } finally {
    await knowledgeStore.close();
  }

  return {
    sourceId: descriptor.sourceId,
    sourceRevision: revision,
    snapshotSha256: snapshotDigest,
    licence: "CC-BY-SA-4.0",
    sentenceCount: sentences.length,
    tokenCount,
    persistedKnowledge: { knowledgeRecordCount, knowledgeClaimTypes, allClaimsRemainHypotheses, attributionPreserved, licenceEvidencePreserved, retainedEvidenceCount },
    ingestion: {
      status: finalResult.run.status,
      acceptedRecords: finalResult.run.accepted,
      duplicateRecords: finalResult.run.duplicates,
      rejectedRecords: finalResult.run.rejected,
      unresolvedObservations
    },
    database: filePath
  };
}

if (process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href) {
  const filePath = parseDbArgument(process.argv.slice(2));
  try {
    const result = await loadTamilMwttCorpus({ filePath });
    process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  } catch (error) {
    process.stderr.write((error.stack ?? error.message) + "\n");
    process.exitCode = 1;
  }
}
