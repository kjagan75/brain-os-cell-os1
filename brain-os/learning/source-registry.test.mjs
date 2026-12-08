import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { BrainOsLicensedSourceRegistry } from "./licensed-source-registry.mjs";

const manifest = JSON.parse(await readFile(
  new URL("../../thirukkural/language-sources/manifest.v1.json", import.meta.url),
  "utf8"
));
const registry = () => new BrainOsLicensedSourceRegistry({ manifest });

function validGitSnapshot(revision = "77650b3f37c4b88d8fab3e3873460ced43524f0d") {
  return {
    revision,
    archiveSha256: "a".repeat(64),
    licenseEvidence: {
      verified: true,
      licenseId: "CC-BY-SA-4.0",
      evidenceUri: "https://github.com/UniversalDependencies/UD_Tamil-MWTT/blob/77650b3f37c4b88d8fab3e3873460ced43524f0d/LICENSE.txt",
      verifiedAt: "2026-12-08T10:00:00.000Z"
    },
    attributionVerified: true,
    shareAlikePlanAccepted: true
  };
}

test("registers the English and Tamil sources through the shared BRAIN-OS source contract", () => {
  const sources = registry().list();
  assert.ok(sources.some(source => source.sourceId === "wiktionary:en"));
  assert.ok(sources.some(source => source.sourceId === "wiktionary:ta"));
  assert.ok(sources.some(source => source.sourceId === "ud:en-ewt"));
  assert.ok(sources.some(source => source.sourceId === "ud:ta-mwtt"));
});

test("blocks ingestion until a pinned snapshot, checksum and licence evidence are recorded", () => {
  const sources = registry();
  const result = sources.checkIngestion("ud:ta-mwtt");
  assert.equal(result.allowed, false);
  assert.match(result.errors.join(" "), /snapshot/);
  assert.throws(() => sources.toP2Descriptor("ud:ta-mwtt"), /not ready for P2 ingestion/);
});

test("admits a pinned CC BY-SA snapshot and returns the shared P2 descriptor", () => {
  const sources = registry();
  sources.recordSnapshot("ud:ta-mwtt", validGitSnapshot());
  assert.equal(sources.checkIngestion("ud:ta-mwtt").allowed, true);
  const descriptor = sources.toP2Descriptor("ud:ta-mwtt");
  assert.equal(descriptor.sourceId, "ud:ta-mwtt");
  assert.equal(descriptor.sourceType, "corpus");
  assert.equal(descriptor.archiveSha256, "a".repeat(64));
});

test("rejects a Git archive whose commit differs from the manifest pin", () => {
  const sources = registry();
  assert.throws(() => sources.recordSnapshot("ud:ta-mwtt", {
    ...validGitSnapshot(),
    revision: "1111111111111111111111111111111111111111"
  }), /pinned Git commit/);
});

test("rejects missing or malformed archive checksums", () => {
  const sources = registry();
  assert.throws(() => sources.recordSnapshot("ud:ta-mwtt", {
    ...validGitSnapshot(),
    archiveSha256: "not-a-sha256"
  }), /SHA-256/);
});

test("rejects unverified or non-allowlisted licence evidence", () => {
  const sources = registry();
  assert.throws(() => sources.recordSnapshot("ud:ta-mwtt", {
    ...validGitSnapshot(),
    licenseEvidence: {
      ...validGitSnapshot().licenseEvidence,
      verified: false
    }
  }), /licence evidence/);
  assert.throws(() => sources.recordSnapshot("ud:ta-mwtt", {
    ...validGitSnapshot(),
    licenseEvidence: {
      ...validGitSnapshot().licenseEvidence,
      licenseId: "CC-BY-NC-SA-3.0"
    }
  }), /licence evidence/);
});

test("requires explicit attribution and share-alike handling", () => {
  const sources = registry();
  assert.throws(() => sources.recordSnapshot("ud:ta-mwtt", {
    ...validGitSnapshot(),
    attributionVerified: false
  }), /attribution and share-alike/);
});

test("requires item-level rights review for English EWT source text", () => {
  const sources = registry();
  const snapshot = {
    ...validGitSnapshot("491be069d36e378f67c29f183699eea88308ea42"),
    licenseEvidence: {
      ...validGitSnapshot().licenseEvidence,
      evidenceUri: "https://github.com/UniversalDependencies/UD_English-EWT/blob/491be069d36e378f67c29f183699eea88308ea42/LICENSE.txt"
    }
  };
  assert.throws(() => sources.recordSnapshot("ud:en-ewt", snapshot), /third-party content review/);
  sources.recordSnapshot("ud:en-ewt", {
    ...snapshot,
    thirdPartyContentReview: {
      completed: true,
      excludedUnclearedItems: true
    }
  });
  assert.equal(sources.checkIngestion("ud:en-ewt").allowed, true);
});

test("excludes Tamil TTB from the commercial-compatible profile", () => {
  const sources = registry();
  assert.equal(sources.checkIngestion("ud:ta-ttb").allowed, false);
  assert.throws(() => sources.recordSnapshot("ud:ta-ttb", validGitSnapshot("0000000000000000000000000000000000000000")), /excluded/);
});

test("requires a dated MediaWiki dump snapshot and current rights evidence", () => {
  const sources = registry();
  const snapshot = {
    revision: "20261201",
    archiveSha256: "b".repeat(64),
    licenseEvidence: {
      verified: true,
      licenseId: "CC-BY-SA-4.0",
      evidenceUri: "https://ta.wiktionary.org/w/api.php?action=query&meta=siteinfo&siprop=rightsinfo",
      verifiedAt: "2026-12-08T10:00:00.000Z"
    },
    attributionVerified: true,
    shareAlikePlanAccepted: true
  };
  sources.recordSnapshot("wiktionary:ta", snapshot);
  assert.equal(sources.checkIngestion("wiktionary:ta").allowed, true);
  assert.throws(() => sources.recordSnapshot("wiktionary:en", {
    ...snapshot,
    revision: "latest"
  }), /YYYYMMDD/);
});

test("does not allow excluded or unknown sources to enter P2", () => {
  const sources = registry();
  assert.equal(sources.checkIngestion("missing-source").allowed, false);
  assert.equal(sources.checkIngestion("tamil-virtual-academy").allowed, false);
});

test("carries source attribution and licence evidence into the shared P2 descriptor", () => {
  const sources = registry();
  const snapshot = validGitSnapshot();
  sources.recordSnapshot("ud:ta-mwtt", { ...snapshot, snapshotSha256: snapshot.archiveSha256 });
  const descriptor = sources.toP2Descriptor("ud:ta-mwtt");
  assert.equal(descriptor.attribution.title, "Universal Dependencies Tamil Modern Written Tamil Treebank");
  assert.ok(descriptor.attribution.acknowledgements.some(item => item.includes("Thomas Lehmann")));
  assert.equal(descriptor.licenceEvidenceUri, snapshot.licenseEvidence.evidenceUri);
  assert.equal(descriptor.shareAlikeRequired, true);
});
