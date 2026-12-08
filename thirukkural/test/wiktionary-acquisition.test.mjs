import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadWiktionaryBatch } from "../src/wiktionary-acquisition.mjs";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";

async function database(t) {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-wiktionary-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return join(directory, "brain-os.sqlite");
}

function page(title, revisionId, timestamp, definition, translation) {
  return {
    ns: 0,
    title,
    revisions: [{
      revid: revisionId,
      timestamp,
      user: "ExampleContributor",
      slots: {
        main: {
          content: [
            "==English==",
            "===Noun===",
            "# " + definition,
            "====Translations====",
            "* Tamil: {{t|ta|" + translation + "}}"
          ].join("\n")
        }
      }
    }]
  };
}

test("loads resumable Wiktionary page batches into shared SQLite with revision and sense evidence", async t => {
  const filePath = await database(t);
  const requests = [];
  const fetchImpl = async input => {
    const url = new URL(String(input));
    requests.push(url);
    if (url.searchParams.get("meta") === "siteinfo") {
      return new Response(JSON.stringify({
        query: {
          rightsinfo: {
            text: "Creative Commons Attribution-ShareAlike 4.0 International",
            url: "https://creativecommons.org/licenses/by-sa/4.0/"
          }
        }
      }), { status: 200 });
    }
    if (!url.searchParams.has("gapcontinue")) {
      return new Response(JSON.stringify({
        query: { pages: [page("virtue", 100, "2025-01-02T03:04:05Z", "A quality of being good.", "நேர்மை")] },
        continue: { gapcontinue: "next-page", continue: "gapcontinue||" }
      }), { status: 200 });
    }
    return new Response(JSON.stringify({
      query: { pages: [page("truth", 101, "2025-01-03T03:04:05Z", "The state of being true.", "உண்மை")] }
    }), { status: 200 });
  };

  const first = await loadWiktionaryBatch({
    languageCode: "en", filePath, maxPages: 1, startFrom: "virtue", fetchImpl
  });
  assert.equal(first.pagesProcessedThisRun, 1);
  assert.equal(first.sensesProcessedThisRun, 1);
  assert.equal(first.progressStatus, "paused");
  assert.equal(first.attributionPreserved, true);
  assert.equal(first.licenceEvidencePreserved, true);
  assert.equal(first.continuationAvailable, true);
  assert.ok(first.persistedClaimTypes.includes("translation-equivalent"));

  const second = await loadWiktionaryBatch({
    languageCode: "en", filePath, maxPages: 1, startFrom: "virtue", fetchImpl
  });
  assert.equal(second.pagesProcessedThisRun, 1);
  assert.equal(second.sensesProcessedThisRun, 1);
  assert.equal(second.progressStatus, "completed");
  assert.equal(second.totalPagesProcessed, 2);
  assert.equal(second.acceptedRecordsTotal, 2);
  assert.equal(second.rejectedRecordsTotal, 0);
  assert.equal(second.persistedKnowledgeRecordCount, 6);
  assert.equal(second.allClaimsRemainHypotheses, true);
  assert.equal(second.attributionPreserved, true);
  assert.equal(second.licenceEvidencePreserved, true);

  const resumedQuery = requests.find(url =>
    url.searchParams.get("generator") === "allpages" &&
    url.searchParams.get("gapcontinue") === "next-page"
  );
  assert.ok(resumedQuery);
  assert.equal(resumedQuery.searchParams.get("continue"), "gapcontinue||");

  const store = await new SqliteKnowledgeStore({ filePath }).open();
  try {
    const records = store.list().filter(record =>
      record.metadata.provenance.sourceRef.startsWith("wiktionary:en#")
    );
    const payloads = records.map(record => JSON.parse(record.content));
    assert.ok(payloads.some(payload => payload.provenance.attribution?.attributionModel === "Wiktionary contributors"));
    assert.ok(payloads.some(payload => payload.provenance.attribution?.lastEditor === "ExampleContributor"));
    assert.ok(payloads.some(payload => payload.provenance.attribution?.permanentRevisionUrl?.includes("oldid=100")));
    assert.ok(payloads.some(payload => payload.claim.type === "sense-definition" && payload.claim.value === "A quality of being good."));
    assert.ok(payloads.some(payload => payload.claim.type === "translation-equivalent" && payload.claim.value.targetLemma === "உண்மை"));
  } finally {
    await store.close();
  }
});
