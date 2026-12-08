import { BrainOsSourceRegistry } from "./ingestion.mjs";

const SHA256 = /^[a-f0-9]{64}$/i;
const GIT_SHA = /^[a-f0-9]{40}$/i;
const ISO_DATE = value => typeof value === "string" && Number.isFinite(Date.parse(value));
const HTTPS = value => {
  try { return new URL(value).protocol === "https:"; }
  catch { return false; }
};

const COMMERCIAL_COMPATIBLE = new Set(["CC-BY-SA-4.0", "CC-BY-4.0"]);
const nonEmpty = value => typeof value === "string" && value.trim().length > 0;

/**
 * Adds a licence and immutable-snapshot admission gate around the shared P2
 * BrainOsSourceRegistry. It is metadata/control-plane functionality only:
 * it does not download, parse, approve, or store language knowledge.
 */
export class BrainOsLicensedSourceRegistry {
  #registry = new BrainOsSourceRegistry();
  #manifest;
  #profile;
  #snapshots = new Map();

  constructor({ manifest, profile = "commercial-compatible" }) {
    if (!manifest || manifest.schemaVersion !== 1 || !Array.isArray(manifest.sources)) {
      throw new TypeError("manifest schemaVersion 1 and sources[] are required");
    }
    if (profile !== "commercial-compatible" && profile !== "research-only") {
      throw new TypeError("unsupported source licence profile");
    }
    this.#manifest = structuredClone(manifest);
    this.#profile = profile;
    const ids = new Set();
    for (const source of this.#manifest.sources) {
      this.#validateManifestSource(source);
      if (ids.has(source.sourceId)) throw new Error(`duplicate sourceId: ${source.sourceId}`);
      ids.add(source.sourceId);
      this.#registry.register({
        sourceId: source.sourceId,
        name: source.name,
        sourceType: source.sourceType,
        licence: source.licenceDeclaration,
        uri: source.uri,
        register: source.register ?? "standard",
        languages: source.languages
      });
    }
  }

  #validateManifestSource(source) {
    if (!source || !nonEmpty(source.sourceId) || !nonEmpty(source.name) ||
        !["dictionary", "corpus"].includes(source.sourceType) ||
        !HTTPS(source.uri) || !Array.isArray(source.languages) || source.languages.length === 0 ||
        !nonEmpty(source.licenceDeclaration) ||
        !["candidate", "excluded"].includes(source.admissionStatus) ||
        !source.acquisition || !["git-archive", "mediawiki-dump", "mediawiki-api-snapshot"].includes(source.acquisition.kind) ||
        !Array.isArray(source.acquisition.expectedLicenseIds) ||
        source.acquisition.expectedLicenseIds.length === 0) {
      throw new TypeError(`invalid language source manifest entry: ${source?.sourceId ?? "unknown"}`);
    }
    if (source.admissionStatus === "candidate" && source.acquisition.kind === "git-archive") {
      if (!GIT_SHA.test(source.acquisition.revision ?? "") ||
          !HTTPS(source.acquisition.archiveUrl) ||
          !HTTPS(source.acquisition.licenseEvidenceUrl)) {
        throw new TypeError(`git source requires a full commit SHA and HTTPS archive/licence URLs: ${source.sourceId}`);
      }
    } else if (source.admissionStatus === "candidate" && source.acquisition.kind === "mediawiki-dump" &&
        (!HTTPS(source.acquisition.apiUrl) || !HTTPS(source.acquisition.dumpIndexUrl))) {
      throw new TypeError(`MediaWiki dump source requires HTTPS API and dump index URLs: ${source.sourceId}`);
    } else if (source.admissionStatus === "candidate" && source.acquisition.kind === "mediawiki-api-snapshot" &&
        !HTTPS(source.acquisition.apiUrl)) {
      throw new TypeError(`MediaWiki API snapshot source requires an HTTPS API URL: ${source.sourceId}`);
    }
  }

  get(sourceId) {
    const source = this.#registry.get(sourceId);
    if (!source) return null;
    const manifestSource = this.#manifest.sources.find(item => item.sourceId === sourceId);
    const snapshot = this.#snapshots.get(sourceId);
    return {
      ...source,
      admissionStatus: manifestSource.admissionStatus,
      acquisition: structuredClone(manifestSource.acquisition),
      attribution: manifestSource.attribution ? structuredClone(manifestSource.attribution) : null,
      snapshot: snapshot ? structuredClone(snapshot) : null
    };
  }

  list() {
    return this.#manifest.sources.map(source => this.get(source.sourceId));
  }

  /**
   * Record a verified, immutable source snapshot. For git archives the
   * revision must equal the manifest's pinned commit. MediaWiki dumps must
   * provide a dated dump revision. The archive checksum is calculated by the
   * acquisition adapter after download; this registry independently checks
   * the supplied digest format and the licence/attribution evidence.
   */
  recordSnapshot(sourceId, snapshot) {
    const source = this.#manifest.sources.find(item => item.sourceId === sourceId);
    if (!source) throw new Error(`unknown source: ${sourceId}`);
    if (source.admissionStatus === "excluded") throw new Error(`source is excluded by policy: ${sourceId}`);
    const snapshotDigest = snapshot?.snapshotSha256 ?? snapshot?.archiveSha256;
    if (!snapshot || !nonEmpty(snapshot.revision) || !SHA256.test(snapshotDigest ?? "")) {
      throw new TypeError("snapshot requires a revision and a 64-character SHA-256 content checksum");
    }
    if (source.acquisition.kind === "git-archive" && snapshot.revision !== source.acquisition.revision) {
      throw new Error("snapshot revision does not match the manifest's pinned Git commit");
    }
    if (["mediawiki-dump", "mediawiki-api-snapshot"].includes(source.acquisition.kind) && !/^\d{8}$/.test(snapshot.revision)) {
      throw new TypeError("MediaWiki snapshot revision must be a YYYYMMDD dump date");
    }
    const evidence = snapshot.licenseEvidence;
    if (!evidence || evidence.verified !== true ||
        !source.acquisition.expectedLicenseIds.includes(evidence.licenseId) ||
        !HTTPS(evidence.evidenceUri) || !ISO_DATE(evidence.verifiedAt)) {
      throw new Error("source licence evidence is missing, unverified, or not on the manifest allowlist");
    }
    if (this.#profile === "commercial-compatible" &&
        !COMMERCIAL_COMPATIBLE.has(evidence.licenseId)) {
      throw new Error(`licence is not admitted by the commercial-compatible profile: ${evidence.licenseId}`);
    }
    if (snapshot.attributionVerified !== true || snapshot.shareAlikePlanAccepted !== true) {
      throw new Error("attribution and share-alike handling must be explicitly confirmed");
    }
    if (source.thirdPartyContentReviewRequired &&
        (snapshot.thirdPartyContentReview?.completed !== true ||
         snapshot.thirdPartyContentReview?.excludedUnclearedItems !== true)) {
      throw new Error("third-party content review must confirm that uncleared items are excluded");
    }
    const stored = { ...structuredClone(snapshot), snapshotSha256: snapshotDigest };
    this.#snapshots.set(sourceId, stored);
    return structuredClone(stored);
  }

  checkIngestion(sourceId) {
    const source = this.#manifest.sources.find(item => item.sourceId === sourceId);
    if (!source) return { allowed: false, errors: [`unknown source: ${sourceId}`] };
    const errors = [];
    if (source.admissionStatus !== "candidate") errors.push("source is not admitted as a candidate");
    const snapshot = this.#snapshots.get(sourceId);
    if (!snapshot) errors.push("no verified immutable source snapshot is registered");
    if (snapshot && !SHA256.test(snapshot.snapshotSha256 ?? snapshot.archiveSha256 ?? "")) errors.push("snapshot checksum is invalid");
    if (source.thirdPartyContentReviewRequired &&
        (snapshot?.thirdPartyContentReview?.completed !== true ||
         snapshot?.thirdPartyContentReview?.excludedUnclearedItems !== true)) {
      errors.push("third-party content review is incomplete");
    }
    return { allowed: errors.length === 0, errors };
  }

  /** Return a normal P2 source descriptor only after the licence gate passes. */
  toP2Descriptor(sourceId) {
    const result = this.checkIngestion(sourceId);
    if (!result.allowed) throw new Error(`source is not ready for P2 ingestion: ${result.errors.join("; ")}`);
    const source = this.#registry.get(sourceId);
    const manifestSource = this.#manifest.sources.find(item => item.sourceId === sourceId);
    const snapshot = this.#snapshots.get(sourceId);
    return {
      ...source,
      uri: source.uri,
      sourceRevision: snapshot.revision,
      snapshotSha256: snapshot.snapshotSha256 ?? snapshot.archiveSha256,
      archiveSha256: snapshot.snapshotSha256 ?? snapshot.archiveSha256,
      licenceEvidenceUri: snapshot.licenseEvidence.evidenceUri,
      licenceEvidenceId: snapshot.licenseEvidence.licenseId,
      licenceEvidenceVerifiedAt: snapshot.licenseEvidence.verifiedAt,
      attribution: manifestSource.attribution ? structuredClone(manifestSource.attribution) : null,
      shareAlikeRequired: manifestSource.shareAlikeRequired ?? false
    };
  }

  get profile() { return this.#profile; }
  get manifestVersion() { return this.#manifest.schemaVersion; }
}
