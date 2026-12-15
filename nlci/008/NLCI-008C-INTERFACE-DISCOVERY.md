# NLCI-008C — Shared Interface Discovery and Architecture Decision Record

**Status:** Discovery complete; decisions proposed for review  
**Workstream:** NLCI only  
**Base:** BRAIN-OS main at `62c7479cd7ba093114aa482a5a995b8d04da441c`  
**Scope:** Read-only interface discovery and architecture recommendations. No runtime code, schema changes, data movement, or BRAIN-OS milestone changes.

## 1. Executive decision

NLCI should remain an independently tested language capability and integrate through thin, versioned adapters. BRAIN-OS remains the sole owner of shared observations, knowledge, evidence governance, memory, reasoning, planning and action.

The repository already has a shared ingestion pipeline and a task-oriented cognitive cycle, but it does **not** yet expose one general-purpose observation API or a governed shared evidence metadata-and-payload service. Do not pretend either exists.

Recommended sequence:

1. Define and test an explicit observation-ingress contract, reusing the shared ingestion lifecycle for authorized durable imports while keeping transient runtime observations separate.
2. Build read-only E004.2B/E004.1P knowledge adapters with bounded reads and revision-aware snapshots.
3. Define a shared evidence service in BRAIN-OS, preferably colocated with the existing E004.1P SQLite persistence boundary, with separate metadata and payload tables/capabilities and explicit security policy.
4. Only then connect NLCI-001..005 through adapters. Keep NLCI-006/007 as compatibility prototypes until a separately reviewed migration/bridge plan exists.

No implementation is authorized by this discovery document.

## 2. Interfaces verified in current main

### 2.1 Observation and ingestion

- `brain-os/learning/ingestion.mjs` exposes `BrainOsIngestionPipeline`.
- Its constructor requires a source registry, repository, E004 classification store and capability `adaptRecord`.
- `ingest({ runId, sourceId, records, batchSize })` performs source/provenance checks, deterministic fingerprints, duplicate detection, bounded checkpointing, quarantine and classification hand-off.
- `brain-os/learning/INGESTION_CONTRACT.md` documents the SQLite-backed repository and restart recovery.
- This is a durable ingestion lifecycle for registered/imported records. It is not a generic low-latency observation API and should not be forced to serve every transient user, sensor or robot observation.
- `brain-os/runtime/cognitive-cycle.mjs` exposes `runCognitiveCycle({ task, retrieveKnowledge, maxResults })`. It validates a goal task and retrieves/classifies knowledge for planning readiness. It does not accept a raw observation or language representation.

**Finding:** no dedicated shared observation service was identified in the inspected runtime. The exact runtime entry point for immediate observations remains an architecture gap. Durable source ingestion is available and can be reused for explicit imports.

### 2.2 Knowledge authority

- `e0042b/src/knowledge-classification.mjs` exposes `KnowledgeClassification`: `addRecord`, `addRelation`, `getRecord`, `getRelation`, `listRecords`, `listRelations`, `getRelationsFor`, and `snapshot`.
- Knowledge records preserve `id`, `content`, `kind`, `status`, numeric `confidence`, `tags`, `provenance`, and `evidenceRefs`.
- Allowed kinds include concept, entity, event, observation, rule, hypothesis, goal, skill, procedure, decision, plan, constraint and metric. Epistemic statuses include observed, inferred, hypothesis, validated, refuted and superseded.
- `e0041p/src/sqlite-knowledge-store.mjs` persists knowledge rows and relations. Its public record shape is `id/content/createdAt/metadata`, not the E004.2B normalized record shape. It exposes a revision counter and relation evidence references.
- The store has no dedicated evidence metadata or payload API. Arbitrary metadata JSON is not a substitute for a governed evidence service.
- Existing adapters such as `thirukkural/src/brain-os-knowledge-adapter.mjs` should be reviewed as examples, not assumed to be a universal contract.

**Decision:** E004.2B remains the classification boundary and E004.1P remains durable knowledge persistence. NLCI grounding is read-only. Add a normalization adapter that preserves status, provenance, confidence meaning, evidence references, relation data and store revision. Do not map heuristic lexical scores to E004 confidence.

### 2.3 NLCI semantic representation

- NLCI-003 produces source-aligned language candidates with SHA-256 source identity, UTF-16 code-unit offsets, sentences, clauses and mentions.
- NLCI-004 consumes NLCI-003 output and read-only E004.2B-style `listRecords()`. It produces lexical grounding candidates and explicitly labels scores as non-probabilistic lexical signals.
- NLCI-004 preserves unresolved pronouns, ambiguous ties, candidate epistemic status, provenance and evidence references.

**Proposed mapping policy:**

| NLCI output | Shared BRAIN-OS representation | Write policy |
|---|---|---|
| Source text/input envelope | Observation candidate with exact source hash and provenance | Ingress only through explicit authorized API |
| Mention | Entity/concept candidate with source span | Never assert identity from lexical match |
| Predicate/clause | Event/observation/hypothesis candidate | Preserve negation, modality, tense, attribution and ambiguity |
| Property | Candidate property attached to a candidate referent | No automatic knowledge mutation |
| Unresolved pronoun/ambiguity | Explicit unresolved reference/ambiguity | Must remain unresolved |
| Grounding candidate | Read-only link to existing knowledge record | No create, merge or status promotion |

The mapping must preserve source text and offsets exactly. Semantic candidates must not become validated knowledge merely because a parser produced them. Any future write requires a distinct authorized ingestion/review path.

### 2.4 Evidence

- NLCI-005 consumes a `listEvidence()` provider and checks reference existence, target match and source-declared stance metadata. It explicitly does not inspect payload text, determine relevance or truth, or change epistemic status.
- NLCI-006 is an NLCI-owned SQLite metadata registry with `getEvidence` and `listEvidence`.
- NLCI-007 is a separate evidence-content prototype and is not merged into main.
- E004.2B knowledge records/relations store evidence reference IDs, but the inspected E004.1P store has no complete shared evidence metadata-plus-payload service.

**Decision:** one BRAIN-OS-owned evidence service is required. Preferred persistence option is to extend the existing E004.1P SQLite database boundary with distinct evidence metadata and payload resources, rather than create another authoritative database/graph. This is a recommendation, not an approved schema change.

Minimum logical capabilities:
- metadata: `getEvidence(id)`, bounded `listEvidenceForTarget(targetRef, page)`, revision/snapshot token;
- payload: separately authorized `getEvidencePayload(id)`;
- lifecycle: immutable IDs, provenance, content digest, retention/deletion state and audit events;
- errors: not_found, unavailable, access_denied, invalid_contract, unsupported_version and stale_snapshot.

Metadata access must not imply payload access. Source-declared stance is not a verified conclusion. External source retrieval must never occur implicitly.

Before implementation, define encryption at rest/in transit, authorization model, redaction, retention/deletion, audit, backup, payload size limits, sensitive-data handling and threat model. NLCI-006/007 remain prototypes; do not migrate or merge them as the authority.

## 3. Decisions and confidence

| Decision | Recommendation | Status |
|---|---|---|
| Immediate observation entry point | Define a dedicated modality-neutral observation API; do not overload durable ingestion or task cycle | Proposed |
| Durable imported observations | Reuse BRAIN-OS ingestion pipeline and its provenance/checkpoint/quarantine lifecycle | Supported by existing code |
| Semantic mapping | Adapter projection to candidate representation; no automatic knowledge writes | Proposed |
| Knowledge authority | E004.2B + E004.1P, via normalized read-only adapter | Supported by existing code |
| Evidence persistence | Extend governed E004.1P persistence boundary with separate metadata/payload resources | Proposed; security design required |
| NLCI-006/007 disposition | Compatibility-only until migration/bridge is reviewed | Required guardrail |

## 4. Risks and unresolved details

1. **Observation lifecycle:** define identity, ordering, duplicate semantics, timestamps, modality payload references, retention and transient-vs-durable behavior.
2. **Representation schema:** inspect all NLCI-003 output fields and define a lossless adapter, including source spans and unresolved structures.
3. **Knowledge snapshots:** E004.2B is in-memory while E004.1P is durable. Define revision consistency and avoid unbounded reads.
4. **Confidence semantics:** E004.2B requires a number in [0,1], but a number alone does not define calibration. No NLCI lexical score may be copied into it.
5. **Evidence security:** no production payload service should be built before authorization, encryption, redaction, retention and audit decisions are documented.
6. **Ingestion atomicity:** the current ingestion contract notes that simultaneous multi-writer coordination for identical record IDs is not yet provided. NLCI integration must not assume distributed transaction guarantees.
7. **Compatibility:** NLCI-001..007 schemaVersion 1 contracts remain unchanged; all integration is additive and adapter-based.

## 5. Acceptance criteria for implementation planning

- [ ] Observation API ownership and transient/durable lifecycle are explicitly decided.
- [ ] NLCI-003 to shared-representation mapping is lossless and tested with ambiguity, negation, modality, tense, attribution and Unicode spans.
- [ ] Knowledge adapter has deterministic bounded reads and revision semantics, with no epistemic-status loss.
- [ ] Evidence metadata and payload have distinct APIs and authorization boundaries.
- [ ] Evidence security, retention, audit and deletion policies are approved before payload implementation.
- [ ] NLCI-006/007 compatibility and migration disposition is documented.
- [ ] Existing NLCI-001..007 tests remain mandatory; no legacy contract is weakened.
- [ ] No changes are made to BRAIN-OS milestones without separate explicit authorization.

## 6. Next implementation boundary

After review of this discovery record, split implementation into independently testable increments:

- **008D:** observation contract schema and adapter tests only; no runtime wiring.
- **008E:** read-only E004.2B/E004.1P knowledge adapter with revision-aware bounded reads.
- **008F:** evidence metadata service design/security gate; implementation only after security decisions.
- **008G:** NLCI language representation projection tests and compatibility integration.

Do not start evidence payload implementation or migrate NLCI-006/007 until the security gate is explicitly accepted. Do not modify BRAIN-OS milestones as part of these NLCI increments.
