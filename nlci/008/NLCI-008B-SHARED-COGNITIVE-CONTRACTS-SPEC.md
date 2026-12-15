# NLCI-008B — Shared Cognitive Contracts Specification

**Status:** Proposed contract baseline — awaiting review  
**Workstream:** Natural Language Cognitive Interface (NLCI)  
**Base:** BRAIN-OS `main` at `70d9f70137c4383922de681ff86b08729f7ca0fe`  
**Scope:** Contract specification only. No runtime implementation, schema migration, data movement, or changes to BRAIN-OS milestones.  
**Compatibility:** NLCI-001 through NLCI-007 schemaVersion 1 interfaces remain supported unchanged.

## 1. Objective

Define stable, versioned boundaries through which NLCI can provide language observations and candidate interpretations to the shared BRAIN-OS architecture.

NLCI remains an independently developed and tested capability. It is not a second cognitive core, knowledge graph, memory system, or authoritative evidence system.

The contracts in this specification are integration boundaries, not a claim that integration has already been implemented.

## 2. Architectural ownership

| Concern | Authoritative owner | NLCI responsibility |
|---|---|---|
| Raw language input | Observation/input boundary in BRAIN-OS | Produce and validate NLCI-001 input envelope |
| Language structure | NLCI language capability | NLCI-002 sentence, token, clause and utterance candidates |
| Language semantics | NLCI language capability | NLCI-003 source-aligned semantic candidates |
| Knowledge records and relations | E004.2B classification; E004.1P durable store | Read through adapters; never create or promote records during grounding |
| Evidence metadata and payload governance | Shared BRAIN-OS evidence contract/service (to be implemented or identified) | Resolve and interpret only through declared read-only capabilities |
| Ingestion lifecycle | BRAIN-OS shared ingestion pipeline | Supply a capability adapter only when explicit ingestion is authorized |
| Memory, reasoning, planning and action | BRAIN-OS cognitive core | Consume results through future integration adapters; no private substitute |

A NLCI capability result is not automatically a BRAIN-OS observation, knowledge record, memory, evidence item, hypothesis, or validated fact. Explicit mapping and authorization are required.

## 3. Contract envelope conventions

All new shared contracts MUST follow these conventions:

- `contractVersion` is a string in `major.minor` form, initially `1.0`.
- `recordType` is a stable, namespaced discriminator.
- `recordId` is a stable, non-empty identifier unique within its owning namespace.
- `createdAt` is a calendar-valid ISO-8601 timestamp with timezone.
- `provenance` identifies the origin and must not be inferred from content.
- `sourceRefs` preserve references to upstream records; they do not imply truth or identity.
- Unknown optional fields MUST be ignored by readers. Unknown major versions MUST be rejected explicitly.
- Readers MUST validate required fields and reject malformed records; they MUST NOT silently repair, normalize, or reinterpret source content.
- Records crossing a capability boundary MUST be treated as immutable snapshots. A consumer that needs to annotate a result creates a new result linked to the source record.
- IDs, timestamps, hashes, source references, and confidence values MUST retain their original meaning through adapters.
- An adapter MUST declare the contract versions it reads and writes.

Existing NLCI envelopes use `schemaVersion: 1`. They are not retroactively required to add `contractVersion`; adapters map them into the shared envelope without changing the original records.

## 4. Observation contract

### 4.1 Purpose

Represent something received by BRAIN-OS before interpretation. Text is one modality; future sensor, image, audio, telemetry, and structured-data observations must be able to use the same outer contract.

### 4.2 Logical shape

```json
{
  "contractVersion": "1.0",
  "recordType": "brain-os.observation",
  "recordId": "obs-unique-id",
  "modality": "text",
  "payload": {
    "mediaType": "text/plain",
    "language": "en",
    "text": "The exact source text."
  },
  "contentIntegrity": {
    "algorithm": "sha256",
    "digest": "hex-digest-of-exact-payload"
  },
  "provenance": {
    "sourceType": "user_input",
    "sourceRef": "stable-origin-reference",
    "observedAt": "2026-01-01T12:00:00.000Z"
  },
  "createdAt": "2026-01-01T12:00:00.000Z"
}
```

This is an illustrative shape, not an implementation-ready JSON Schema. The contract implementation must define strict validation and modality-specific payload rules.

### 4.3 Rules

1. Text payloads preserve exact input, including whitespace and Unicode code points. Hash the exact UTF-8 payload; do not normalize before hashing.
2. Language is a declared or detected attribute and MUST include its determination method/status. A declared language is not language detection.
3. `sourceRef` identifies origin only. It does not authenticate the source or verify a person's identity.
4. Observation time and ingestion/processing time are distinct when both are available.
5. Large or non-text payloads may be held by a governed content store and referenced by an immutable content locator and digest. The observation envelope must not copy large payloads unnecessarily.
6. Repeated receipt of identical content does not automatically mean the observations are duplicates; source identity, event identity and deduplication policy are separate decisions.
7. NLCI-001 remains the current raw-English input envelope. Its adapter may produce this observation shape, but must preserve its own record ID, text, hash, and provenance as source references.

## 5. Language representation contract

### 5.1 Purpose

Carry language-derived structure and semantic hypotheses while retaining exact links to the originating observation and source spans.

### 5.2 Logical shape

```json
{
  "contractVersion": "1.0",
  "recordType": "brain-os.representation.language",
  "recordId": "repr-unique-id",
  "observationRef": {
    "recordType": "brain-os.observation",
    "recordId": "obs-unique-id"
  },
  "producer": {
    "capability": "NLCI-003",
    "capabilityVersion": "1",
    "method": "bounded-rule-based"
  },
  "sourceTextIntegrity": {
    "algorithm": "sha256",
    "digest": "same-exact-source-text-digest"
  },
  "offsetUnit": "utf16-code-unit",
  "mentions": [],
  "predicates": [],
  "properties": [],
  "unresolvedReferences": [],
  "ambiguities": [],
  "coverage": {
    "status": "partial",
    "notes": []
  },
  "createdAt": "2026-01-01T12:00:01.000Z"
}
```

### 5.3 Rules

- NLCI-002 and NLCI-003 outputs remain capability-specific and retain their existing schemaVersion 1 contracts.
- The shared representation is an adapter projection, not a replacement or reinterpretation of those outputs.
- Every span MUST refer to the exact source observation and use an explicitly declared offset unit. For current NLCI outputs this is UTF-16 code units with half-open `[start, end)` ranges.
- A mention is a surface/referent candidate, not an entity identity.
- A predicate or property is a linguistic interpretation candidate, not an established event or fact.
- Negation, modality, tense, aspect, attribution, unresolved pronouns, and ambiguity MUST be preserved when present. Missing or unsupported analysis MUST remain unknown/unresolved, not be filled by guesswork.
- Producer identity and method/version MUST be recorded so later evaluation can compare different analyzers.
- No representation may write to knowledge, memory, evidence, or graph storage merely because it was produced.

## 6. Knowledge access contract

### 6.1 Ownership and adapter boundary

E004.2B remains the classification interface and E004.1P remains the durable SQLite knowledge store. NLCI MUST NOT create a parallel authoritative knowledge store.

The adapter boundary is logical and read-only for NLCI-004 grounding:

- `listKnowledgeRecords(query?)` returns a deterministic, bounded page of normalized knowledge-record snapshots.
- `getKnowledgeRecord(recordId)` returns one normalized snapshot or null.
- `listKnowledgeRelations(recordId?)` returns normalized relation snapshots when explicitly requested.
- `getKnowledgeRevision()` returns a revision/snapshot token when the backing implementation supports it.

These are proposed adapter method names, not existing methods that may be assumed to exist. An adapter over E004.2B and E004.1P must map their actual APIs and data shapes.

### 6.2 Normalized knowledge snapshot

A normalized snapshot must preserve at minimum:

- stable knowledge record ID;
- exact content and tags, if present;
- epistemic status;
- provenance;
- confidence value and its declared meaning, if present;
- evidence reference IDs;
- created/updated/revision information where available.

The adapter MUST NOT flatten away epistemic status, provenance, or evidence references. It MUST NOT translate missing metadata into stronger certainty.

### 6.3 Rules

1. NLCI grounding remains read-only and candidate-producing.
2. Lexical retrieval scores remain retrieval signals, not probabilities, confidence, or identity.
3. Equal candidates remain ambiguous. No adapter may choose an identity to satisfy a downstream API.
4. Refuted and superseded filtering continues to follow the current NLCI-004 policy; all excluded candidates must remain auditable as excluded if the integration needs that information.
5. Knowledge writes, relation creation, status promotion, and confidence updates require a separate authorized BRAIN-OS operation and its own evidence/review policy.
6. A persistent-store adapter must declare its snapshot consistency behavior. If a stable snapshot cannot be guaranteed, it must return a revision token or explicitly declare best-effort consistency.

## 7. Evidence access contract

### 7.1 Ownership decision

NLCI-006 and NLCI-007 are prototypes, not the authoritative evidence service. This specification does not select either database as the final store and does not migrate or delete their data.

BRAIN-OS must expose one governed evidence service/contract for shared use. The service may be backed by the existing SQLite database or another approved store, but NLCI must not own a competing authoritative registry.

### 7.2 Logical evidence metadata

A normalized evidence metadata snapshot must preserve:

- stable evidence ID;
- target knowledge/claim reference(s), with target type explicit;
- source-declared stance as a declaration, not a verified conclusion;
- source type and provenance reference;
- recorded/observed time;
- payload content reference and integrity digest when a payload exists;
- lifecycle/security metadata needed by the governing service.

The existing NLCI-006 fields (`id`, `knowledgeId`, `stance`, `sourceType`, `sourceRef`, `recordedAt`) map into this contract without changing their original meaning.

### 7.3 Read capabilities

The initial NLCI adapter is read-only:

- `getEvidence(evidenceId)` returns metadata or null.
- `listEvidenceForTarget(targetRef)` returns a deterministic bounded list.
- `getEvidencePayload(evidenceId)` is a separately permissioned capability and may return unavailable/denied without exposing payload bytes.
- `getEvidenceRevision()` returns a snapshot/revision token when supported.

These are proposed logical adapter operations, not claims that a shared service already exists.

### 7.4 Rules

1. Evidence metadata and evidence payload are separate logical resources with separate access controls.
2. A metadata record or source-declared stance does not prove that the payload exists, is relevant, entails a claim, is accurate, independent, credible, or true.
3. NLCI-005's current metadata counts and declared stance reporting remain descriptive only.
4. NLCI-007's exact-text preservation and digest checks are useful prototype behavior, but plaintext-at-rest storage MUST NOT become the shared production default without a security and privacy design.
5. Before any shared payload service is approved, specify encryption at rest/in transit, authorization, redaction policy, retention/deletion, audit, size limits, backup, and sensitive-data handling.
6. Evidence content must not be fetched from external source references implicitly. Retrieval requires an explicit source connector, licensing policy, and authorization.
7. No evidence operation may promote knowledge status or update a claim automatically.

## 8. Provenance, integrity and uncertainty

- Provenance describes where a record came from and the chain of transformations applied. It is not proof of truth.
- A digest detects content changes relative to the hashed bytes; it does not authenticate the author or source.
- Adapter transformations must record the producer, version, method and source references.
- Confidence values must carry a named interpretation and calibration status. Qualitative labels, lexical scores, heuristic scores and calibrated probabilities are not interchangeable.
- Unknown, unsupported, conflicting, ambiguous, stale, unavailable and access-denied states must remain distinct.
- An adapter must never silently convert missing data into a negative assertion or a low-confidence result into a fact.
- When a source is updated, the derived representation must retain the source revision/digest it was produced from.

## 9. Error and lifecycle semantics

All adapters must distinguish at least:

- `not_found`: requested identifier does not exist;
- `unavailable`: backing service is temporarily unavailable;
- `access_denied`: caller lacks permission;
- `invalid_contract`: record violates the declared contract;
- `unsupported_version`: major contract version is unsupported;
- `stale_snapshot`: source revision changed during a consistency-sensitive operation;
- `ambiguous`: multiple candidates remain and no unique selection is justified.

Errors must be structured and safe to log. They must not include evidence payload text, credentials, or other sensitive values by default.

Read operations must be bounded and deterministic. Pagination must use stable ordering and an opaque cursor or revision-bound continuation token. Adapters must not load an unbounded evidence or knowledge corpus into memory for a single NLCI request.

## 10. Backward compatibility and migration policy

1. NLCI-001 through NLCI-007 schemaVersion 1 outputs and APIs remain unchanged.
2. Shared-contract projections are additive adapters. Existing tests remain mandatory.
3. No in-place data migration is part of NLCI-008B.
4. NLCI-006/007 stores remain prototype stores until a separately reviewed migration/bridge plan exists.
5. Any future migration must define stable ID mapping, duplicate/conflict handling, provenance preservation, digest verification, rollback, and reconciliation reports.
6. No source branch or pull request is merged solely because its tests pass; architecture ownership and security requirements must also be satisfied.

## 11. Explicit non-goals

This milestone does not implement:

- shared runtime observation service;
- semantic representation adapter code;
- E004.1P/E004.2B adapters;
- shared evidence metadata or payload service;
- migration of NLCI-006/007 data;
- memory, episodic learning, entity resolution, coreference, reasoning, planning or response generation;
- semantic entailment, credibility, independence, truth assessment or confidence calibration;
- knowledge writes, graph mutation, automatic learning or status promotion;
- LLM, embedding, network, or external-source retrieval.

## 12. Acceptance criteria

The specification is ready for implementation planning only when review confirms:

1. Observation, representation, knowledge and evidence ownership are unambiguous.
2. NLCI-001 through NLCI-007 remain backward compatible.
3. Source text, hashes, provenance and source spans survive every proposed adapter unchanged.
4. E004.2B/E004.1P remain the shared knowledge authority; no duplicate knowledge graph is introduced.
5. NLCI-006/007 are explicitly treated as prototypes pending a shared evidence-service decision.
6. Evidence metadata and payload have separate authorization and security requirements.
7. Ambiguity, uncertainty, epistemic status and unavailable/access-denied states are preserved.
8. Read APIs are bounded, deterministic and revision-aware where supported.
9. No automatic knowledge writes, memory updates, or evidence-based status promotion are permitted.
10. The next implementation milestone can be designed without changing the existing NLCI version-1 contracts.

## 13. Review decisions required before NLCI-008C

The following are deliberately unresolved and must be decided from actual BRAIN-OS implementation constraints:

- The concrete shared observation entry point and whether it is part of the cognitive-cycle runtime or a separate observation service.
- The concrete mapping from NLCI-003 semantic candidates to BRAIN-OS representation/hypothesis types.
- Whether the shared evidence service extends E004.1P's existing SQLite database or uses a separately governed persistence component.
- How evidence payload authorization, encryption, redaction and retention are implemented.
- Whether NLCI-006/007 remain compatibility adapters, are bridged, or are retired after a verified migration.

NLCI-008C must not begin until these decisions are reviewed and the relevant shared interfaces are identified in the current BRAIN-OS runtime.
