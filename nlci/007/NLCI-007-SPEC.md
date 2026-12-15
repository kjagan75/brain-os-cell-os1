# NLCI-007 — Evidence Content Capture

**Status:** Initial implementation
**Workstream:** Natural Language Cognitive Interface (NLCI)
**Dependencies:** NLCI-001 through NLCI-006; Node.js built-in SQLite and crypto
**Isolation:** `nlci/007/**` and `.github/workflows/nlci-007.yml` only.

## Objective

Add an explicit, append-only store for textual evidence payloads linked to NLCI-006 evidence metadata. NLCI-006 remains metadata-only. NLCI-007 supplies the source text needed by later relevance and claim-alignment work without pretending that storing text establishes its meaning or truth.

## Payload contract

- `evidenceId`: exact ID of a source-declared NLCI-006 evidence record.
- `content`: exact non-empty UTF-8 text; no trimming, normalization or rewriting.
- `sourceRef`: exact provenance reference supplied by the caller.
- `capturedAt`: valid ISO-8601 date-time with timezone.
- `contentSha256`: computed SHA-256 over exact UTF-8 bytes.
- `contentType`: fixed `text/plain; charset=utf-8`.

Maximum payload size: 1 MiB of UTF-8 bytes. The store rejects duplicate evidence IDs and exposes no update/delete operation.

## Storage and API

- Use Node.js built-in `node:sqlite` and `node:crypto`; no third-party runtime dependency.
- `openNLCIEvidenceContentStore({ databasePath })`.
- `addEvidenceContent(record)` validates, hashes and appends the exact payload.
- `getEvidenceContent(evidenceId)` returns one immutable record or null, verifying its stored hash before returning it.
- `listEvidenceContent()` returns immutable records in deterministic binary evidence-ID order, verifying hashes.
- `contentCount` reports stored payload count.
- `close()` closes the database; later operations fail explicitly.
- Store must share the same database path as NLCI-006; it owns a separate table with a foreign key to `nlci_evidence(id)` and does not change NLCI-006 schema version or files.
- `addEvidenceContent` requires an existing metadata record and requires the payload `sourceRef` to exactly match that record's declared `sourceRef`.

## Safety and epistemic boundaries

- Content storage is not evidence verification, semantic relevance, entailment, contradiction detection, source credibility, source independence, truth assessment or confidence.
- The store does not fetch URLs or dereference source references. Callers must supply the text they are authorized to store.
- No automatic redaction, encryption-at-rest, access control or retention policy is provided. Do not store secrets or sensitive personal data in this prototype.
- No knowledge writes, status promotion, memory writes, LLM, embeddings or network access.
- No changes to NLCI-001 through NLCI-006 or BRAIN-OS milestones.

## Acceptance criteria

- Preserve exact UTF-8 text and compute reproducible SHA-256.
- Persist across close/reopen, reject duplicate IDs and invalid metadata.
- Enforce the 1 MiB payload limit.
- Verify content hash on every read and fail closed on corruption.
- Enforce the NLCI-006 metadata foreign key and exact provenance-reference match.
- Demonstrate a payload linked to an NLCI-006 metadata record using the same SQLite database.
- Full NLCI-001 through NLCI-007 regression on Node.js 22, 24 and 26.

## Known limitations

Local single-process prototype. Payloads are plaintext at rest; production use requires an explicit privacy/security review, encryption, access controls, retention/deletion policy, auditability and multi-process concurrency design.
