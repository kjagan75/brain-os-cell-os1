# NLCI-008D — Shared Observation Contract v1.0

**Status:** Initial contract/schema and contract-shape tests  
**Scope:** Schema and tests only. No runtime service, adapter wiring, persistence, ingestion, data movement, or BRAIN-OS milestone changes.

## 1. Purpose

Define a modality-neutral envelope for observations entering the shared BRAIN-OS cognitive architecture. NLCI text input is the first producer, but the contract also accommodates image, audio, video, sensor, telemetry and structured observations.

An observation is evidence that a source supplied some content at a time. It is not, by itself, a validated fact, semantic interpretation, belief, event classification or knowledge record.

## 2. Files

- `schemas/observation-contract-1.0.schema.json`: JSON Schema Draft 2020-12.
- `test/observation-contract.test.mjs`: schema-shape and contract-fixture tests.
- `.github/workflows/nlci-008d.yml`: Node.js 22/24/26 contract tests plus unchanged NLCI-001..006 regression.

## 3. Envelope

Required fields:

| Field | Meaning |
|---|---|
| `contractVersion` | Shared contract version; fixed at `1.0` |
| `recordType` | Fixed discriminator `observation` |
| `observationId` | Producer-assigned bounded identifier |
| `observedAt` | Time the source says the observation occurred |
| `receivedAt` | Time the receiving boundary accepted it |
| `source` | Modality, source type and source identifier |
| `provenance` | Producer identity/version and capture time; optional parent observation IDs |
| `content` | Media type, SHA-256 digest and exactly one content representation |

The schema rejects unknown top-level, source, provenance and content properties. Extensible future metadata belongs under the optional `extensions` object. A future incompatible change requires a new major contract version.

## 4. Content representations

Exactly one representation is permitted:

1. `inline_text`: source text retained inline.
2. `structured_value`: structured JSON object retained inline.
3. `external_ref`: opaque reference to content held elsewhere.

The digest is a SHA-256 lowercase hexadecimal digest declared for the represented content. This schema does not compute or verify the digest, authenticate the producer, dereference external references, or establish source trust. Those operations belong to later governed ingestion/storage boundaries.

For inline text, producers should calculate the digest over the exact UTF-8 bytes of the original text without trimming, normalization or rewriting. For structured values and external payloads, the canonical byte serialization and digest verification rules must be fixed by the producer/storage adapter before production interoperability is claimed. This milestone deliberately does not invent a cross-language canonical JSON algorithm.

External references are opaque identifiers, not URLs to fetch automatically. Access authorization, retention, encryption and payload handling are outside this schema.

## 5. Time and provenance semantics

- `observedAt`, `receivedAt` and `capturedAt` are distinct timestamps.
- The schema uses JSON Schema `date-time` format. Implementations should enforce valid RFC 3339 date-time values.
- Clock accuracy and ordering are not guaranteed by the envelope.
- `parentObservationIds` records lineage only; it does not assert causality.
- `sourceType` is a declared category, not proof of identity or trustworthiness.

## 6. Non-goals and safety boundaries

This contract does not:
- create or update E004.2B knowledge records;
- assign epistemic status or calibrated confidence;
- interpret language or resolve references;
- create evidence conclusions;
- persist observations or provide a shared runtime observation API;
- grant access to evidence payloads;
- trigger external retrieval, tools, plans or actions.

The existing NLCI-001 schemaVersion 1 envelope remains unchanged. A future adapter may project it into this shared contract; that adapter is not part of 008D.

## 7. Acceptance criteria

- [x] Versioned, modality-neutral JSON Schema exists.
- [x] Text, structured and external-reference content forms are represented separately.
- [x] Exactly one content representation is required.
- [x] Source, provenance and integrity metadata are explicit.
- [x] Contract tests cover valid and invalid fixture shapes.
- [x] CI runs the new tests and existing NLCI-001..006 regression on Node.js 22, 24 and 26.
- [x] No runtime wiring, persistence, migration or BRAIN-OS milestone changes.

## 8. Deferred decisions

Before runtime integration, separately decide:
- canonical serialization and digest verification for structured values;
- source identity/authentication and trust policy;
- observation deduplication, ordering and idempotency;
- transient versus durable observation lifecycle;
- external payload access, security, retention, deletion and audit;
- exact shared observation ingress API and authorization model.
