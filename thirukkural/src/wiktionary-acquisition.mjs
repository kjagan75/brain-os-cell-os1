import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { SqliteIngestionRepository } from "../../e0041p/src/sqlite-ingestion-repository.mjs";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { KnowledgeClassification } from "../../e0042b/src/knowledge-classification.mjs";
import { BrainOsSourceRegistry } from "../../brain-os/learning/ingestion.mjs";
import { BrainOsLicensedSourceRegistry } from "../../brain-os/learning/licensed-source-registry.mjs";
import { runLanguageAcquisition } from "./brain-os-language-acquisition-core.mjs";
import { parseWiktionaryEntry } from "./wiktionary-entry-parser.mjs";

const manifestUrl = new URL("../language-sources/manifest.v1.json", import.meta.url);
const sha256 = value => createHash("sha256").update(value).digest("hex");
const nonEmpty = value => typeof value === "string" && value.trim().length > 0;

async function fetchJson(url, fetchImpl) {
  const response = await fetchImpl(url, {
    headers: { "user-agent": "BRAIN-OS-language-acquisition/1.0 (licensed-source importer)" }
  });
  if (!response.ok) throw new Error("MediaWiki API request failed (" + response.status + "): " + url);
  const result = await response.json();
  if (result.error) throw new Error("MediaWiki API error " + result.error.code + ": " + result.error.info);
  return result;
}

function apiUrl(base, values) {
  const url = new URL(base);
  url.search = "";
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined || value === null || value === "") url.searchParams.delete(key);
    else url.searchParams.set(key, String(value));
  }
  return url.toString();
}

function revisionContent(page) {
  const revision = page.revisions?.[0];
  return {
    revisionId: revision?.revid,
    timestamp: revision?.timestamp,
    user: revision?.user ?? null,
    wikitext: revision?.slots?.main?.content ?? revision?.slots?.main?.["*"] ?? revision?.content ?? null
  };
}

function buildSenseEntries(pages, { languageCode, targetLanguage, sourceId, sourceAttribution }) {
  const entries = [];
  for (const page of pages) {
    const revision = revisionContent(page);
    if (!Number.isInteger(revision.revisionId) || !nonEmpty(revision.timestamp) ||
        typeof revision.wikitext !== "string") continue;
    const pageUrl = new URL("/wiki/" + encodeURIComponent(page.title.replace(/ /g, "_")), page.sourceBase);
    pageUrl.searchParams.set("oldid", String(revision.revisionId));
    const pageDigest = sha256(revision.wikitext);
    const senses = parseWiktionaryEntry(revision.wikitext, { languageCode, targetLanguage });
    for (const sense of senses) {
      const locator = pageUrl.toString() + "#" + sense.section;
      const claims = [
        { type: "lexical-category", value: sense.pos, confidence: 0.95 },
        { type: "sense-definition", value: sense.definition, confidence: 0.8 }
      ];
      for (const translation of sense.translations) {
        claims.push({
          type: "translation-equivalent",
          value: {
            sourceLanguage: languageCode,
            sourceLemma: page.title,
            targetLanguage,
            targetLemma: translation,
            senseIndex: sense.senseIndex
          },
          confidence: 0.65
        });
      }
      entries.push({
        locator,
        text: page.title,
        recordedAt: revision.timestamp,
        sourceRevision: String(revision.revisionId),
        snapshotSha256: pageDigest,
        tokens: [{
          surface: page.title,
          lemma: page.title,
          category: sense.pos,
          position: 1,
          evidenceLocator: locator,
          attribution: {
            ...(sourceAttribution ?? {}),
            pageTitle: page.title,
            permanentRevisionUrl: locator,
            revisionId: revision.revisionId,
            lastEditor: revision.user ?? "Wiktionary contributors"
          },
          sourceSpan: {
            unit: "wiktionary-sense",
            languageSection: languageCode === "en" ? "English" : "Tamil",
            section: sense.section,
            senseIndex: sense.senseIndex,
            revisionId: revision.revisionId
          },
          claims
        }]
      });
    }
  }
  return entries;
}

/**
 * Load one resumable batch of Wiktionary pages through the MediaWiki Action API.
 * Cursor/checkpoint state and all extracted claims live in the shared E004.1P
 * SQLite database; no language-only store is created.
 */
export async function loadWiktionaryBatch({
  languageCode = "en",
  filePath = ".brain-os/brain-os.sqlite",
  maxPages = 100,
  startFrom = null,
  fetchImpl = globalThis.fetch
} = {}) {
  if (!["en", "ta"].includes(languageCode)) throw new TypeError("languageCode must be en or ta");
  if (!Number.isInteger(maxPages) || maxPages < 1 || maxPages > 5000) {
    throw new RangeError("maxPages must be an integer from 1 to 5000");
  }
  if (typeof fetchImpl !== "function") throw new TypeError("fetch implementation is required");

  const manifest = JSON.parse(await readFile(manifestUrl, "utf8"));
  const licensed = new BrainOsLicensedSourceRegistry({ manifest });
  const sourceId = "wiktionary:" + languageCode;
  const source = licensed.get(sourceId);
  if (!source || source.admissionStatus !== "candidate" ||
      source.acquisition.kind !== "mediawiki-api-snapshot") {
    throw new Error("Wiktionary source is not configured for API snapshot acquisition: " + sourceId);
  }
  const targetLanguage = languageCode === "en" ? "ta" : "en";

  const rightsResponse = await fetchJson(apiUrl(source.acquisition.apiUrl, {
    action: "query", meta: "siteinfo", siprop: "rightsinfo",
    format: "json", formatversion: 2
  }), fetchImpl);
  const rightsInfo = rightsResponse.query?.rightsinfo;
  const rightsText = [rightsInfo?.text, rightsInfo?.code].filter(Boolean).join(" ");
  if (!/Creative Commons Attribution-ShareAlike 4\.0 International|CC BY-SA 4\.0/i.test(rightsText)) {
    throw new Error("current Wiktionary rights metadata does not confirm CC BY-SA 4.0 for " + languageCode);
  }
  const rightsEvidenceUri = typeof rightsInfo?.url === "string" && rightsInfo.url.startsWith("https://")
    ? rightsInfo.url
    : "https://creativecommons.org/licenses/by-sa/4.0/";
  const repository = await new SqliteIngestionRepository({ filePath }).open();
  const startKey = startFrom ? sha256(startFrom).slice(0, 10) : "all";
  const checkpointId = "p44b-wiktionary-" + languageCode + "-" + startKey + "-cursor";
  let checkpoint = await repository.getRun(checkpointId) ?? {
    runId: checkpointId,
    sourceId,
    inputFingerprint: "wiktionary-cursor-v1:" + (startFrom ?? "all"),
    cursor: null,
    continueToken: null,
    pagesProcessed: 0,
    sensesProcessed: 0,
    acceptedRecords: 0,
    duplicateRecords: 0,
    rejectedRecords: 0,
    status: "paused",
    updatedAt: new Date().toISOString()
  };

  let processedThisRun = 0;
  let sensesProcessedThisRun = 0;
  let lastSnapshotSha256 = null;
  let lastBatchPages = 0;
  try {
    while (processedThisRun < maxPages && checkpoint.status !== "completed") {
      const pageLimit = Math.min(source.acquisition.pageBatchSize ?? 50, maxPages - processedThisRun);
      const query = {
        action: "query",
        generator: "allpages",
        gapnamespace: 0,
        gapfilterredir: "nonredirects",
        gaplimit: pageLimit,
        prop: "revisions",
        rvprop: "ids|timestamp|content|user",
        rvslots: "main",
        rvlimit: 1,
        format: "json",
        formatversion: 2,
        maxlag: 5
      };
      if (checkpoint.cursor) query.gapcontinue = checkpoint.cursor;
      if (checkpoint.continueToken) query.continue = checkpoint.continueToken;
      if (!checkpoint.cursor && startFrom && checkpoint.pagesProcessed === 0) query.gapfrom = startFrom;
      const response = await fetchJson(apiUrl(source.acquisition.apiUrl, query), fetchImpl);
      const pages = (Array.isArray(response.query?.pages) ? response.query.pages : [])
        .filter(page => page && page.ns === 0 && nonEmpty(page.title))
        .map(page => ({ ...page, sourceBase: source.uri }));
      const nextCursor = response.continue?.gapcontinue ?? null;
      const nextContinueToken = response.continue?.continue ?? null;
      if (pages.length === 0) {
        checkpoint.cursor = nextCursor;
        checkpoint.continueToken = nextContinueToken;
        checkpoint.status = nextCursor ? "paused" : "completed";
        checkpoint.updatedAt = new Date().toISOString();
        await repository.saveRun(checkpoint);
        break;
      }

      const pageRevisions = pages.map(page => ({
        title: page.title,
        revision: revisionContent(page).revisionId,
        timestamp: revisionContent(page).timestamp,
        content: revisionContent(page).wikitext
      }));
      const batchDigest = sha256(JSON.stringify({ rightsText, pageRevisions }));
      const maxTimestamp = Math.max(...pageRevisions.map(item => Date.parse(item.timestamp)).filter(Number.isFinite));
      if (!Number.isFinite(maxTimestamp)) throw new Error("Wiktionary batch has no valid page revision timestamps");
      const snapshotDate = new Date(maxTimestamp).toISOString().slice(0, 10).replace(/-/g, "");
      licensed.recordSnapshot(sourceId, {
        revision: snapshotDate,
        snapshotSha256: batchDigest,
        licenseEvidence: {
          verified: true,
          licenseId: "CC-BY-SA-4.0",
          evidenceUri: rightsEvidenceUri,
          verifiedAt: new Date().toISOString()
        },
        attributionVerified: true,
        shareAlikePlanAccepted: true
      });
      const descriptor = licensed.toP2Descriptor(sourceId);
      const sourceRegistry = new BrainOsSourceRegistry();
      sourceRegistry.register(descriptor);

      const entries = buildSenseEntries(pages, { languageCode, targetLanguage, sourceId, sourceAttribution: source.attribution });
      let batchResult = null;
      if (entries.length > 0) {
        const tokensByTitle = new Map();
        for (const entry of entries) {
          const bucket = tokensByTitle.get(entry.text) ?? [];
          bucket.push(entry.tokens[0]);
          tokensByTitle.set(entry.text, bucket);
        }
        const cursors = new Map();
        const analyse = title => {
          const candidates = tokensByTitle.get(title);
          if (!candidates?.length) throw new Error("no parsed Wiktionary senses for page: " + title);
          const index = cursors.get(title) ?? 0;
          const token = candidates[index];
          if (!token) throw new Error("Wiktionary sense cursor exceeded parsed senses for page: " + title);
          cursors.set(title, index + 1);
          return { engine: "conservative-wiktionary-wikitext-parser", tokens: [token] };
        };
        const runId = "p44b-wiktionary-" + languageCode + "-v1-" + batchDigest.slice(0, 20);
        const classificationStore = new KnowledgeClassification();
        let responseRun;
        do {
          cursors.clear();
          responseRun = await runLanguageAcquisition({
            entries,
            source: descriptor,
            recordedAt: snapshotDate.slice(0, 4) + "-" + snapshotDate.slice(4, 6) + "-" + snapshotDate.slice(6, 8) + "T00:00:00.000Z",
            language: languageCode,
            analyse,
            runId,
            sourceRegistry,
            repository,
            classificationStore,
            batchSize: 500
          });
        } while (responseRun.run.status === "paused");
        batchResult = responseRun.run;
      }

      checkpoint.pagesProcessed += pages.length;
      checkpoint.sensesProcessed += entries.length;
      sensesProcessedThisRun += entries.length;
      checkpoint.acceptedRecords += batchResult?.accepted ?? 0;
      checkpoint.duplicateRecords += batchResult?.duplicates ?? 0;
      checkpoint.rejectedRecords += batchResult?.rejected ?? 0;
      checkpoint.cursor = nextCursor;
      checkpoint.continueToken = nextContinueToken;
      checkpoint.status = nextCursor ? "paused" : "completed";
      checkpoint.lastBatchSnapshotSha256 = batchDigest;
      checkpoint.lastBatchPageCount = pages.length;
      checkpoint.updatedAt = new Date().toISOString();
      await repository.saveRun(checkpoint);

      processedThisRun += pages.length;
      lastSnapshotSha256 = batchDigest;
      lastBatchPages = pages.length;
      if (!nextCursor) break;
    }
  } finally {
    await repository.close();
  }

  const knowledgeStore = await new SqliteKnowledgeStore({ filePath }).open();
  let knowledgeRecordCount = 0;
  let claimTypes = [];
  let allHypotheses = true;
  let attributionPreserved = false;
  let licenceEvidencePreserved = false;
  try {
    const sourceRecords = knowledgeStore.list().filter(record =>
      record.metadata?.provenance?.sourceRef?.startsWith(sourceId + "#")
    );
    const payloads = sourceRecords.map(record => JSON.parse(record.content));
    knowledgeRecordCount = sourceRecords.length;
    claimTypes = [...new Set(payloads.map(payload => payload.claim?.type).filter(Boolean))].sort();
    allHypotheses = sourceRecords.every(record => record.metadata.status === "hypothesis");
    attributionPreserved = payloads.length > 0 && payloads.every(payload =>
      payload.provenance.attribution?.attributionModel === "Wiktionary contributors");
    licenceEvidencePreserved = payloads.length > 0 && payloads.every(payload =>
      payload.provenance.licenceEvidenceId === "CC-BY-SA-4.0" &&
      typeof payload.provenance.licenceEvidenceUri === "string" && payload.provenance.licenceEvidenceUri.startsWith("https://") &&
      Number.isFinite(Date.parse(payload.provenance.licenceEvidenceVerifiedAt)) && payload.provenance.shareAlikeRequired === true);
  } finally {
    await knowledgeStore.close();
  }

  return {
    sourceId,
    sourceLanguage: languageCode,
    targetLanguage,
    licence: "CC-BY-SA-4.0",
    pagesProcessedThisRun: processedThisRun,
    totalPagesProcessed: checkpoint.pagesProcessed,
    sensesProcessedThisRun,
    acceptedRecordsTotal: checkpoint.acceptedRecords,
    duplicateRecordsTotal: checkpoint.duplicateRecords,
    rejectedRecordsTotal: checkpoint.rejectedRecords,
    persistedKnowledgeRecordCount: knowledgeRecordCount,
    persistedClaimTypes: claimTypes,
    allClaimsRemainHypotheses: allHypotheses,
    attributionPreserved,
    licenceEvidencePreserved,
    lastBatchPages,
    lastSnapshotSha256,
    progressStatus: checkpoint.status,
    continuationAvailable: Boolean(checkpoint.cursor),
    checkpointId
  };
}
