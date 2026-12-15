# NLCI-008F — Governed Shared Evidence Service Design and Security Gate

**Status:** Design proposal; security and architecture approval required before implementation  
**Workstream:** NLCI integration boundary only  
**Base:** BRAIN-OS main after NLCI-008E merge `4774ebf3b317b0e71235ce1e03699de03457fb7a`  
**Scope:** Service architecture, logical contracts, threat model, lifecycle, migration strategy and acceptance gates. No runtime service, database migration, payload storage, encryption implementation, data movement, or BRAIN-OS milestone changes.

## 1. Decision summary

BRAIN-OS must own one governed evidence service. NLCI-006 and NLCI-007 remain compatibility prototypes; neither becomes an authoritative shared store.

**Recommended direction:** extend the E004.1P SQLite persistence boundary with separate evidence-metadata and evidence-payload resources, accessed through a BRAIN-OS-owned service interface. The metadata and payload may share a database file initially, but they must not share authorization, query paths, retention assumptions or application capabilities. Payload bytes must be encrypted before persistence. A future storage adapter may move payloads to a dedicated encrypted object store without changing the logical API.

This is a proposal, not an approved technology choice. The service must not be implemented until the security gate in section 13 is accepted.

## 2. Scope and non-goals

In scope:
- authoritative ownership and service boundary;
- metadata and payload logical models;
- read/write capability separation;
- authorization, encryption, key management, audit, retention and deletion requirements;
- bounded listing, revisions, integrity and error semantics;
- prototype compatibility and migration approach;
- threat model and implementation acceptance criteria.

Explicitly out of scope:
- implementing evidence tables or APIs;
- storing, importing, migrating or deleting evidence;
- changing E004.1P or E004.2B;
- merging NLCI-007;
- NLCI-005 truth, entailment, relevance, credibility or source-independence assessment;
- automatic knowledge creation, confidence updates, status promotion or memory writes;
- external URL fetching, connector execution, LLM or embedding use;
- changes to any BRAIN-OS milestone.

## 3. Ownership and trust boundaries

| Component | Authority | Permitted responsibility |
|---|---|---|
| BRAIN-OS Evidence Service | Sole shared evidence authority | Validate, authorize, persist, version and audit evidence metadata/payload |
| E004.2B / E004.1P | Knowledge authority | Store knowledge records/relations and evidence reference IDs |
| NLCI-005 | Consumer | Descriptive metadata checks only; preserve declared stance as a source declaration |
| NLCI-006 | Legacy prototype | Read-only compatibility source during a separately approved transition |
| NLCI-007 | Legacy payload prototype; currently unmerged | No authority; no automatic ingestion |
| NLCI-008E | Knowledge read adapter | Read-only knowledge access; no evidence payload access |
| External source connector | Separate future capability | Retrieve only under explicit authorization and source policy; not part of this milestone |

NLCI must never connect directly to evidence tables or payload files. It receives a capability-scoped service adapter. Database credentials, encryption keys and storage paths are not exposed to NLCI.

A knowledge record's `evidenceRefs` are opaque identifiers. Their presence does not prove that the evidence exists, is accessible, supports the record, or is true.

## 4. Logical data model

### 4.1 Evidence metadata

The metadata resource is independently queryable and contains no evidence body or secret-bearing payload fields.

Required logical fields:
- `evidenceId`: immutable globally unique identifier;
- `contractVersion`: initially `1.0`;
- `targetRefs[]`: one or more typed references, each with `targetType` and `targetId`; initial target types include knowledge_record and knowledge_relation;
- `declaredStance`: supports, contradicts, contextual, or unknown; a source declaration only;
- `source`: declared source type and opaque source reference;
- `provenance`: producer, producer version, capture/recording time, and optional parent references;
- `payloadRef`: opaque internal payload identifier, absent when metadata-only evidence is explicitly allowed;
- `integrity`: digest algorithm, digest and byte length when payload exists;
- `createdAt`: service acceptance time;
- `lifecycle`: active, restricted, pending_deletion, deleted_tombstone;
- `revision`: service-assigned monotonically increasing metadata revision or opaque revision token.

Do not store raw source URLs with embedded credentials, access tokens, private headers, or payload text in metadata. If a source locator is needed, store a sanitized opaque reference in a separately permissioned source-reference capability.

### 4.2 Evidence payload

Payload is a separate logical resource:
- `payloadId`: immutable opaque identifier;
- `evidenceId`: owning evidence metadata identifier;
- `mediaType`: validated media type;
- `encoding`: explicit byte/text encoding where applicable;
- `plaintextDigest`: SHA-256 digest of exact original bytes;
- `plaintextByteLength`: bounded non-negative byte length;
- `ciphertext`: authenticated-encryption output only;
- `encryptionMetadata`: algorithm/version, key reference, nonce/IV, authentication tag and wrapped data-encryption key metadata;
- `createdAt`, `revision`, and deletion/tombstone state.

The logical contract never returns database rows or ciphertext to NLCI. A payload read returns authorized bytes plus validated media/integrity metadata, or a structured error. Plaintext is not written to ordinary logs, audit events, traces, exceptions or temporary files.

### 4.3 Separation invariant

Metadata read permission MUST NOT imply payload read permission. Listing metadata MUST NOT decrypt payloads. A payload read MUST re-check authorization against the evidence ID, tenant/owner scope (if applicable), lifecycle state and purpose. A payload reference is not a bearer token.

## 5. Proposed service API

These are logical interfaces, not existing methods and not an implementation commitment.

### Metadata capabilities
- `createEvidenceMetadata(input, authorizationContext)` — privileged append/create operation; validates provenance, targets, limits and idempotency key.
- `getEvidence(evidenceId, authorizationContext)` — returns immutable metadata snapshot or null.
- `listEvidenceForTarget(targetRef, {limit, cursor}, authorizationContext)` — deterministic bounded page, default 50, hard maximum 200.
- `getEvidenceRevision(evidenceId, authorizationContext)` — opaque revision token.
- `requestEvidenceDeletion(evidenceId, reasonCode, authorizationContext)` — privileged lifecycle request; does not silently erase audit history.

### Payload capabilities
- `storeEvidencePayload(evidenceId, payload, authorizationContext)` — distinct privileged capability; encrypts before persistence.
- `getEvidencePayload(evidenceId, authorizationContext)` — distinct payload-read permission; returns bytes only after authorization and integrity verification.
- `requestPayloadDeletion(evidenceId, reasonCode, authorizationContext)` — governed deletion workflow.

NLCI's initial adapter receives only `getEvidence`, `listEvidenceForTarget` and revision reads. Payload access is disabled by default and is not included in the NLCI-008F deliverable.

### Error contract
Return structured, non-sensitive errors:
- `not_found`
- `unavailable`
- `access_denied`
- `invalid_contract`
- `unsupported_version`
- `stale_snapshot`
- `payload_unavailable`
- `integrity_failure`
- `retention_expired`
- `size_limit_exceeded`
- `idempotency_conflict`

Do not collapse access denied, not found and unavailable into an empty list. Error details must not disclose whether a protected payload exists to an unauthorized caller.

## 6. Authorization and identity

Required controls:
1. Every operation receives a server-established authorization context; caller-supplied role strings are not trusted.
2. Use deny-by-default capability checks, least privilege and service-to-service identity.
3. Separate permissions for metadata read, metadata create, payload write, payload read, deletion request, deletion approval, audit read and key administration.
4. NLCI gets metadata-read only; it has no database access, payload-read, payload-write, key or deletion permissions.
5. Apply target/tenant/owner scope checks on every operation, not just at initial lookup.
6. Background jobs use dedicated workload identities and narrowly scoped permissions.
7. Human administrative access is time-bound, approved, attributable and audited.
8. Authorization failures must not reveal payload bytes, key references or sensitive metadata.

If multi-tenant use is not yet implemented, the design must still define the ownership boundary and prevent a later multi-tenant extension from relying on client-side filtering.

## 7. Encryption and key management

**At rest:** payload plaintext must be encrypted at the application/service boundary before any database, filesystem, backup or object-store write. Recommended baseline is envelope encryption using an authenticated-encryption algorithm such as AES-256-GCM, with a unique data-encryption key (DEK) per payload or tightly bounded payload group. A key-management service (KMS) or equivalent managed key provider wraps DEKs. The master/key-encryption key is never stored in the evidence database.

**In transit:** use authenticated TLS for all service and storage connections. Local development may use an explicitly marked test key provider; test keys must never be accepted in production.

**Integrity:** calculate SHA-256 over exact original bytes before encryption; verify after authorized decryption. A digest detects accidental or malicious byte changes relative to the expected digest; it does not authenticate the source or prove truth.

**Key operations:** define rotation, re-wrapping, revocation, compromise response, backup/restore and key destruction. Key administration is separate from evidence service administration. A key outage returns unavailable; it must never fall back to plaintext.

No key, DEK, nonce secret, credential or plaintext payload may be committed to source control or included in test fixtures that resemble production secrets.

## 8. Payload handling and privacy

- Enforce configurable maximum payload size before buffering; stream large payloads where supported.
- Allowlist supported media types; treat content as untrusted bytes.
- Do not execute, render, parse or dereference content merely because it was stored.
- Malware scanning/content-disarm may be a separate ingestion stage for applicable media; it must not change the original evidence bytes or digest.
- Redaction creates a new derived payload with explicit parent provenance; it never silently overwrites the original.
- Sensitive data classification and access policy must be explicit. Do not infer consent or legal basis from the presence of content.
- Avoid plaintext temporary files. If unavoidable, require encrypted ephemeral storage, restrictive permissions, bounded lifetime and cleanup verification.
- Logs, metrics and traces use evidence IDs and reason codes only; never raw payload text or unrestricted source references.

## 9. Retention, deletion and audit

Retention must be policy-driven by evidence class, owner/tenant and applicable purpose. No universal retention duration is assumed in this design.

Deletion workflow:
1. Record a deletion request with actor, reason code and time.
2. Mark metadata/payload as pending deletion and deny ordinary payload reads where policy requires.
3. Apply retention/legal-hold checks through an explicit policy decision.
4. Delete payload ciphertext and replicas/backups according to a documented purge schedule; destroy or revoke wrapped DEKs where cryptographic erasure is approved.
5. Preserve only a minimal tombstone and audit evidence necessary to prove the lifecycle event, subject to approved policy.
6. Reconcile metadata, payload, replicas, backups and key references; report incomplete deletion as a visible failure.

Audit events are append-only and capture actor/workload identity, operation, evidence ID, target reference, decision, policy version, timestamp and correlation ID. Audit logs must not contain payload contents or secrets. Audit read access is separately permissioned.

## 10. Consistency, revisions and bounded queries

- Evidence IDs are immutable and never reused.
- Metadata updates create a new revision; source-declared fields are not silently rewritten.
- Target listing uses a stable indexed order (for example, target type, target ID, evidence ID) and an opaque cursor bound to a snapshot/revision.
- Default page size 50; maximum 200; invalid limits fail explicitly.
- Cursor reuse after a relevant revision change returns `stale_snapshot`.
- Metadata and payload writes require an explicit transaction/outbox or reconciliation strategy; do not claim cross-resource atomicity unless implemented and tested.
- A metadata row referencing a missing payload is surfaced as payload_unavailable/integrity state, not hidden or treated as valid content.
- Concurrent writes use database constraints and idempotency keys; duplicate IDs cannot overwrite existing evidence.
- Service revision is distinct from E004.1P knowledge-store revision. No cross-store distributed transaction is assumed.

## 11. Persistence recommendation

Preferred first implementation boundary: BRAIN-OS-owned service backed by E004.1P's existing SQLite persistence component, using separate strict tables and indexes for evidence metadata, payload ciphertext, lifecycle/tombstones, idempotency and audit/outbox records.

Reasons:
- reuses an existing persistence boundary and avoids a new NLCI-owned authority;
- keeps knowledge evidence references and evidence service within one governed BRAIN-OS ownership boundary;
- allows a future payload-storage adapter without changing logical contracts.

Constraints:
- do not put evidence payload bytes into the existing generic knowledge `metadata_json`;
- do not expose the database handle or direct SQL to NLCI;
- do not assume the current E004.1P transaction/revision model provides evidence lifecycle guarantees;
- do not extend the existing schema until migration, backup, rollback and compatibility tests are designed;
- payload ciphertext and metadata must have independent retention and authorization paths.

A separate object store may be preferable when payload size/volume, backup isolation or operational scale requires it. The service contract should permit that later without NLCI changes. The final choice requires a capacity and operational review.

## 12. NLCI-006/007 compatibility and migration

- NLCI-006 remains a legacy metadata registry. Its fields map as follows: `id → evidenceId`, `knowledgeId → targetRefs[knowledge_record]`, `stance → declaredStance`, `sourceType/sourceRef → source`, `recordedAt → provenance.recordedAt`.
- The legacy stance remains a declaration; no truth or entailment meaning is added.
- NLCI-007 remains unmerged and is not imported automatically. Its plaintext-at-rest prototype must not be copied into production.
- First bridge should be read-only and explicitly enabled, with deterministic ID mapping and provenance preservation.
- Before any migration, produce a dry-run reconciliation report: source count, target count, duplicate IDs, missing targets, orphan payloads, digest mismatches, unsupported media, invalid timestamps, and records excluded by policy.
- Migration must be idempotent, restartable, auditable and reversible until a separately approved cutover.
- Do not delete legacy data until post-migration reconciliation, backup verification and a defined rollback window are complete.
- Existing NLCI-001..007 schemaVersion 1 APIs and tests remain unchanged.

## 13. Security approval gate — required before implementation

Every item below requires explicit review and acceptance. A passing test suite alone does not satisfy this gate.

- [ ] **Data classification:** identify evidence categories, sensitive-data classes, owners/tenants and permitted purposes.
- [ ] **Threat model:** review unauthorized metadata discovery, payload exfiltration, confused-deputy access, IDOR, privilege escalation, SQL injection, path traversal, malicious media, replay, insider access, backup leakage, log leakage, key compromise and denial of service.
- [ ] **Identity/authorization:** approve workload identity, role/capability matrix, target scoping, administrative access and audit-read policy.
- [ ] **Encryption:** approve authenticated encryption, envelope-encryption/KMS provider, DEK scope, rotation, revocation, backup and compromise response.
- [ ] **Transport:** approve TLS requirements and service authentication.
- [ ] **Payload limits:** approve maximum sizes, supported media types, streaming/buffering policy and abuse controls.
- [ ] **Privacy/redaction:** approve sensitive-data handling, redaction provenance and access policy.
- [ ] **Retention/deletion:** approve retention classes, legal-hold handling, purge/backup schedule, tombstone content and deletion verification.
- [ ] **Audit/operations:** approve append-only audit controls, monitoring, incident response, restore drills and service availability behavior.
- [ ] **Persistence/migration:** approve SQLite extension versus separate object store, schema migration, backup/rollback and NLCI-006/007 bridge plan.
- [ ] **API contract:** approve error semantics, pagination, revision consistency and metadata/payload separation.
- [ ] **Test evidence:** require security-focused tests and a reviewed operational runbook before enabling production payload access.

Until every required gate is accepted, implementation is blocked. A design-only PR may be merged only after architecture/security review; merging the document does not authorize implementation.

## 14. Implementation sequence after approval

1. **008F.1 — Contract and threat-model approval:** resolve the gate; publish approved ADR and capability matrix.
2. **008F.2 — Metadata-only service:** implement strict schema, append/create, get, bounded target listing, revision and audit; no payload bytes.
3. **008F.3 — Encrypted payload store:** implement KMS-backed envelope encryption, size/media controls, separate payload authorization, integrity verification and deletion lifecycle.
4. **008F.4 — Compatibility bridge:** read-only NLCI-006 adapter; no data migration until dry-run report is approved.
5. **008F.5 — Migration rehearsal:** test idempotency, reconciliation, backup, rollback and deletion behavior using synthetic data.
6. **008G — NLCI integration:** wire NLCI-005 metadata reads through the shared adapter; payload access remains opt-in and separately authorized.

Each increment requires tests on supported Node.js versions and must preserve NLCI-001..007 regression.

## 15. Acceptance criteria for this design milestone

- [x] BRAIN-OS is the sole proposed shared evidence authority.
- [x] Metadata and payload are separate logical resources and permissions.
- [x] Read/write capabilities and NLCI's metadata-only default are explicit.
- [x] Encryption, authorization, privacy, audit, retention, deletion and threat-model requirements are specified.
- [x] Bounded reads, revision semantics, integrity and error states are defined.
- [x] NLCI-006/007 remain prototypes with a controlled compatibility/migration path.
- [x] No service code, schema migration, payload data movement or BRAIN-OS milestone changes are included.
- [ ] Security and architecture gate is reviewed and accepted before implementation.

## 16. Explicit unresolved decisions

The design intentionally does not choose:
- a specific KMS vendor or deployment topology;
- a final per-payload versus per-tenant DEK granularity;
- exact evidence retention periods;
- exact supported media allowlist and maximum byte sizes;
- whether payload bytes initially reside in SQLite BLOBs or an encrypted object store;
- legal/privacy classification or retention obligations for each evidence category.

These require deployment, threat-model, operational and policy input. They must not be guessed in code.
