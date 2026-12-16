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

## 4. Canonical logical data contract (contractVersion 1.0)

The v1.0 contract is split into a descriptive lifecycle manifest and independently validatable JSON Schemas. The manifest is data, **not** a JSON Schema; it intentionally has no `$schema` keyword.

- `schemas/evidence-lifecycle-contract-1.0.json`: versioned lifecycle manifest and allowed transition graph.
- `schemas/evidence-lifecycle-manifest-1.0.schema.json`: Draft 2020-12 schema validating the manifest structure.
- `schemas/evidence-metadata-1.0.schema.json`: Draft 2020-12 schema for evidence metadata records.
- `schemas/evidence-payload-1.0.schema.json`: Draft 2020-12 schema for payload metadata records.
- `schemas/evidence-transition-command-1.0.schema.json`: Draft 2020-12 schema for transition commands. A command must also match an edge in the lifecycle manifest; schema validity alone does not authorize a transition.
- `schemas/evidence-api-1.0.schema.json`: Draft 2020-12 schema definitions for typed API results, method responses and canonical errors.

All schemas use the Draft 2020-12 dialect. Unknown lifecycle states, unknown fields in strict record envelopes and unlisted transitions are rejected. The reusable validator in `lib/evidence-contract-invariants.mjs` checks declared states, valid initial/terminal states, unique edges, no outgoing edge from a terminal state and resource-specific state membership. It is contract-level validation only; the future transactional service MUST enforce the same rules.

### 4.1 Evidence metadata resource

The canonical record is defined by `evidence-metadata-1.0.schema.json`. Its immutable envelope contains:
- `contractVersion: "1.0"`, `recordType: "evidence_metadata"`;
- opaque `evidenceId` and server-derived immutable `ownerScopeId`;
- owner-registered typed `targetRefs[]`;
- source-declared `declaredStance` (supports, contradicts, contextual or unknown);
- `source` and `provenance`;
- immutable `payloadMode`: `required` or `metadata_only`;
- opaque `payloadRef` only for `payloadMode=required`;
- `lifecycleState`: one of `pending`, `active`, `restricted`, `pending_deletion`, `failed`, `deleted_tombstone`;
- separate `legalHold` policy overlay;
- immutable `revision`, `createdAt` and `updatedAt`.

A metadata-only record MUST NOT have a payload reference. A required-payload record MUST have one. The schema rejects plaintext digests, ciphertext, wrapped keys, nonce, authentication tag, storage paths, quarantine identifiers and internal key references.

### 4.2 Payload resource

The canonical payload metadata envelope is defined by `evidence-payload-1.0.schema.json`. It includes `payloadId`, `evidenceId`, `ownerScopeId`, `mediaType`, `plaintextByteLength`, `payloadState`, encryption format/algorithm identifiers, opaque `payloadRevision` and service timestamps. It does not expose ciphertext, nonce, authentication tag, wrapped DEK, protected digest or storage path.

Payload states are `not_present`, `staged`, `encrypted_unverified`, `verified_quarantined`, `available`, `restricted`, `failed`, `purge_pending`, `crypto_erased` and `purged`. A required payload linked to restricted evidence must itself be `restricted` or in a purge state; the `available` state is never compatible with restricted evidence. Restriction and reactivation update evidence/payload release states atomically with mandatory audit acceptance.

### 4.3 Legal-hold overlay

Legal hold is not a lifecycle state. The reusable `evidence-legal-hold-1.0.schema.json` is referenced by both the evidence metadata schema and lifecycle-manifest schema. When `legalHold.active=true`, `policyRef`, `placedAt` and `placedBy` are mandatory attribution fields. When inactive, historical placement attribution may be retained. When active, deletion may be requested and recorded, but purge completion and transition to `deleted_tombstone` are blocked. Payload release is denied. Clearing a hold requires a distinct authorized capability, reason, policy reference and mandatory audit event. Clearing it does not automatically complete deletion; the deletion worker re-evaluates retention and resumes the pending purge workflow.

### 4.4 Activation and audit invariant

For `payloadMode=metadata_only`, the evidence may transition from `pending` to `active` only after metadata validation and the activation plus mandatory audit event, chain-head update and outbox row commit atomically.

For `payloadMode=required`, evidence remains `pending` while the payload is staged, encrypted-unverified or verified-quarantined. The evidence transition to `active` and payload transition to `available` are one atomic metadata/audit transaction. Both state changes, the canonical audit event, serialized chain-head update and outbox row commit together. Neither state is visible before commit. A failed or uncertain commit leaves both states non-active/non-available and is reconciled idempotently.

The lifecycle manifest defines every allowed transition, actor capability, audit event, precondition, side effect and retry rule. Every auditable transition requires durable mandatory audit acceptance. The manifest schema validates its structure; transition conformance tests validate its graph and audit invariants.

## 5. Canonical service API and result contract (contractVersion 1.0)

The method-specific response schemas and error definitions are in `schemas/evidence-api-1.0.schema.json`. Every public method returns exactly one typed envelope:

- Success: `{ status: "ok", data: ... }`.
- Failure: `{ status: "error", error: { code, retryable, correlationId } }`.

No public method returns `null` as a not-found sentinel, throws a storage-specific error through the boundary, or encodes failure as an empty collection.

### 5.1 Metadata-only capabilities available to NLCI

- `getEvidence(evidenceId, authorizationContext)` → `getEvidenceResponse`: success data is one canonical evidence metadata record; failure uses the metadata error enum.
- `listEvidenceForTarget(targetRef, {limit, cursor}, authorizationContext)` → `listEvidenceResponse`: success data contains `records`, nullable `nextCursor` and `snapshotRevision`. An authorized empty collection is `ok` with `records: []`.
- `getEvidenceRevision(evidenceId, authorizationContext)` → `getEvidenceRevisionResponse`: success data contains an opaque revision; failure uses the metadata error enum.

NLCI's initial adapter has no payload-read, payload-write, deletion, key, quarantine or audit-administration capability.

### 5.2 Privileged service capabilities (not granted to NLCI)

- `createEvidenceMetadata`, `storeEvidencePayload`, `getEvidencePayload`, `requestEvidenceDeletion`, `requestPayloadDeletion`, `approveDeletion`, `clearLegalHold`.
- Each operation requires server-established identity, owner scope, target scope, purpose and capability authorization.
- Payload reads return bytes only after fresh authorization, AEAD authentication, integrity verification and required content validation. No streaming of provisional plaintext is permitted.

### 5.3 Canonical error codes and non-disclosure

The API schema defines the complete error enum, bounded list request (page size 1–500), opaque snapshot cursor and method response shapes:
- `not_found`: also used for unauthorized resource discovery where existence must not be disclosed;
- `invalid_contract`, `unsupported_version`, `invalid_cursor`, `stale_snapshot`;
- `unavailable`, `integrity_failure`, `idempotency_conflict`, `size_limit_exceeded`, `retention_blocked`;
- `access_denied` only when policy explicitly permits disclosure that the resource/target exists.

The metadata-only method schemas deliberately exclude `integrity_failure` and payload-specific diagnostics. A metadata-only caller MUST NOT receive `payload_unavailable`, `retention_expired`, payload state, payload existence diagnostics or cryptographic failure details. These are internal payload workflow outcomes, not metadata API errors. A successful empty collection is never `not_found`.

All error responses omit internal stack traces, storage identifiers, payload digests, key identifiers and existence-bearing diagnostics. The schemas define response shape; authorization policy and runtime enforcement remain implementation gates.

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

## 10. Canonical revision, snapshot and pagination contract (contractVersion 1.0)

- Evidence and payload IDs are immutable and never reused. Metadata changes create immutable metadata revisions.
- Collection listing uses a server-side materialized snapshot manifest scoped to owner, caller, normalized query, authorization-policy version, sort order and page size.
- The first page captures a bounded database read snapshot and materializes ordered evidence IDs plus immutable metadata revision references. Later pages read that manifest, not a fresh live query.
- Cursors are opaque and authenticated references to a server-side manifest. They bind contract version, caller/owner scope, query fingerprint, page size, sort order, snapshot ID and last position. A cursor is not an authorization token.
- Every page re-authorizes the caller. Revocation, owner/policy scope change, item restriction/deletion affecting disclosure, cursor tampering or snapshot expiry invalidates the snapshot and returns `stale_snapshot` (or non-disclosing `not_found` where resource existence must be hidden).
- Concurrent inserts and ordinary metadata updates after snapshot creation do not alter the manifest. A policy-relevant change invalidates it rather than silently shifting page contents.
- The API schema defines a hard page-size ceiling of 500; the deployment ADR MUST select the effective lower-or-equal limit, maximum result count, snapshot lifetime, manifest persistence, cleanup quota and cursor-key rotation before implementation. Queries exceeding the configured bound fail explicitly; they are never silently truncated.
- Collection revision advances on committed create, metadata update, restriction, deletion, target association and owner/policy-relevant changes. Immutable revisions are retained at least for the configured snapshot lifetime unless a privacy/deletion requirement forces invalidation.
- No SQLite read transaction remains open across client requests or process restarts. Restart may preserve manifests only if the selected persistence design guarantees their integrity and expiry; otherwise all prior cursors fail safely as `stale_snapshot`.
- Metadata and payload operations do not assume distributed atomicity. The initial implementation is constrained by section 21 to one transactional metadata/audit database for lifecycle activation; payload bytes remain separately encrypted and staged.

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

## 14. Milestone map after design approval

The `008F` identifier is reserved for the evidence-service design, review, correction and approval gate. It is not used for implementation increments.

| Track | Purpose | Authorization boundary |
|---|---|---|
| NLCI-008F.1–F.5 | Design specification, independent review, corrections and approval-gate closure | Documentation only until explicit architecture/security acceptance |
| NLCI-008G.1 | Metadata-only service implementation | Requires approved design and deployment ADRs |
| NLCI-008G.2 | Encrypted payload service and quarantine/release controls | Separate security approval and verified cryptographic tests |
| NLCI-008G.3 | NLCI-006 read-only compatibility bridge | Requires migration/compatibility approval |
| NLCI-008G.4 | Synthetic-data migration rehearsal, backup and rollback verification | No production data movement |
| NLCI-008H | NLCI integration through shared metadata adapter | Requires prior implementation acceptance; payload remains separately gated |

No later milestone is authorized by this design document. Each implementation increment requires supported-Node regression, focused security tests, operational evidence and an explicit approval decision.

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


---

## 17. NLCI-008F.1 — Normative security and lifecycle corrections

**Status:** Design correction; review required.  
**Precedence:** This section resolves the security and lifecycle ambiguities identified in review. Where sections 4–13 are less specific or conflict with this addendum, this addendum is normative. It does not approve implementation or select deployment-specific policy values.

### 17.1 Assets, actors and trust boundaries

**Protected assets**

| Asset | Security property to protect |
|---|---|
| Evidence metadata and target associations | Confidentiality, integrity, scoped discoverability |
| Plaintext evidence payload | Confidentiality, integrity, authorized purpose-limited access |
| Ciphertext, nonce, authentication tag and wrapped DEK | Confidentiality of content and cryptographic integrity |
| KMS keys and key-administration operations | Key confidentiality, separation of duties, recoverability |
| Source references and provenance | Confidentiality where sensitive; integrity and traceability |
| Authorization context and policy decisions | Authenticity, integrity, freshness, correct scope |
| Audit events, checkpoints and chain anchors | Integrity, completeness, attributable access |
| Backups, replicas, temporary buffers and deletion state | Same protection and lifecycle guarantees as the primary resource |

**Actors and privilege assumptions**

- Anonymous or unauthenticated external caller: no access.
- Authenticated application/user: only explicitly granted target-scoped metadata capabilities.
- NLCI workload: metadata-read capability only by default; no direct database, filesystem, KMS or payload capability.
- Evidence-service workload: only service operations required for its assigned role.
- Payload-ingest worker: payload-write/staging capability; no general audit or key-administration privilege.
- Deletion worker: narrowly scoped purge capability; cannot approve its own legal-hold override.
- Auditor: read-only audit capability; no payload or key access by default.
- Operator/administrator: time-bound, approved and attributable access; service administration does not imply payload or key access.
- KMS administrator: key lifecycle capability separated from evidence content administration.
- Database/backup operator: may access storage infrastructure but must not obtain plaintext or usable DEKs merely from that role.
- Compromised workload or insider: assume any single workload or administrative identity may be abused; controls must limit blast radius and preserve detection evidence.

**Trust boundaries**

1. Untrusted caller → authenticated API gateway/service boundary.
2. NLCI → BRAIN-OS evidence-service adapter; no direct storage path.
3. Evidence service → metadata database.
4. Evidence service/ingest worker → encrypted payload store.
5. Evidence service → KMS/key provider.
6. Primary storage → backup/replica/restore environment.
7. Service/audit writer → separately controlled audit sink.
8. Administrative plane → production workloads and key-management plane.

### 17.2 Threat scenarios and required controls

| Scenario / attack path | Required preventive and detective controls | Required verification evidence |
|---|---|---|
| Compromised NLCI process obtains an evidence ID from metadata and calls payload retrieval | NLCI identity has no payload capability; service checks server-established identity and scope on every request; no direct DB/storage credentials | Integration test: NLCI identity is denied; response reveals neither bytes nor protected payload existence |
| IDOR or cross-owner/tenant access by changing evidence/target IDs | Bind authorization to target and owner scope; enforce in service query and payload read, not client filtering | Cross-scope tests for get, list, payload, deletion and revision APIs |
| Confused deputy causes service to use its broader privileges for an untrusted caller | Service evaluates caller identity, delegated capability, purpose and target scope; never treats service identity alone as caller authorization | Forged/missing delegation and mismatched-purpose tests |
| Caller forges role, tenant, owner or authorization fields | Build authorization context only from verified workload identity and trusted policy decision; ignore caller-supplied privilege fields | Tampering tests prove caller-supplied role/scope cannot elevate access |
| Metadata enumeration through IDs, errors, timing or pagination | Opaque unpredictable IDs; uniform unauthorized/not-found response policy; rate limits; avoid existence-bearing diagnostics | Error-contract and enumeration tests; timing checks where practical |
| Ciphertext copied or modified in database/backup | AEAD authentication; AAD binds immutable ownership/context; integrity verification before plaintext release | Ciphertext, nonce, tag, wrapped-key and AAD tamper tests all fail closed |
| Nonce reuse under one AES-GCM key | One DEK per payload encryption version; one unique 96-bit nonce per encryption under that DEK; cryptographically secure nonce generation; never retry by reusing nonce | Deterministic nonce-collision/retry tests and persisted uniqueness invariant |
| SQL injection, path traversal or malicious media | Parameterized SQL; opaque storage keys; no caller-controlled filesystem paths; media allowlist and byte limits; never execute or auto-render payload | Fuzzing, path traversal, SQL payload and malformed-media tests |
| Replay or duplicate payload creation | Idempotency key scoped to authenticated caller and operation; immutable IDs; lifecycle/revision preconditions | Retry/replay tests, including concurrent duplicate requests |
| Audit tampering by database or service operator | Separate audit writer/reader identities; chained event hashes and independently controlled immutable/append-only sink; externally retained chain anchors | Tamper, deletion, reordering and restore-verification tests |
| Backup/log/temp-file leakage | Ciphertext-only persistence/backups; no plaintext in logs/traces; encrypted ephemeral storage if unavoidable; restricted backup access | Backup inspection, log redaction tests and temporary-file cleanup tests |
| KMS outage or key compromise | Fail closed; no plaintext fallback; rotation/revocation and incident runbook; narrow KMS grants | KMS unavailable/revoked-key tests and recovery/rotation rehearsal |
| Resource exhaustion via large payloads or listing | Enforce byte limits before buffering, streaming/backpressure, bounded pages, rate limits and quotas | Oversize, concurrency, pagination and load/abuse tests |

Threat-model acceptance requires an owner for each control, a test or operational evidence artifact, and explicit residual-risk acceptance. A checklist alone is not a completed threat model.

### 17.3 Encryption invariants

1. **Algorithm:** use an approved AEAD construction. AES-256-GCM is the baseline proposal; algorithm/version is stored with the encrypted payload and is not caller-selectable.
2. **DEK scope:** use a unique randomly generated DEK for each payload encryption version. Do not share a DEK across unrelated payloads. Re-encryption creates a new DEK and nonce.
3. **Nonce:** AES-GCM uses a 96-bit nonce. Generate it with a cryptographically secure random generator. A nonce MUST never repeat under the same DEK. Persist the nonce with ciphertext metadata; do not treat it as secret. A failed/retried encryption must generate a new nonce, or reuse the already-produced ciphertext as an idempotent result rather than re-encrypting with the same nonce.
4. **AAD binding:** authenticate at least the immutable `evidenceId`, `payloadId`, owner/tenant scope identifier, contract version, encryption format version and payload revision as AEAD additional authenticated data. Canonical encoding and field ordering must be specified in the implementation ADR. A mismatch must fail authentication.
5. **Release rule:** verify the AEAD authentication tag before releasing any plaintext. Then verify plaintext byte length and digest. On any failure, return a non-sensitive `integrity_failure`, emit a security audit event and release zero plaintext bytes.
6. **Key wrapping:** wrap each payload DEK using the approved KMS/key-encryption key. Store only the wrapped DEK and non-secret key-version reference beside ciphertext. Never store an unwrapped DEK in the database, logs, backups or NLCI.
7. **Digest exposure:** the plaintext SHA-256 digest is an internal integrity value, not an authenticator. It MUST NOT be returned to ordinary metadata readers by default because it can reveal equality and enable guessing attacks against predictable content. Payload-authorized integrity workflows may receive it only when the approved policy requires it. Use a keyed integrity token or opaque integrity status for ordinary metadata consumers if comparison is needed.
8. **Rotation and compromise:** routine key rotation may re-wrap a DEK without changing payload ciphertext; compromise requiring re-encryption creates a new DEK/nonce and payload revision. Old key material is revoked/destroyed only after recovery and retention requirements are satisfied.
9. **No downgrade:** missing KMS, invalid key version, unsupported algorithm or authentication failure never causes plaintext storage or fallback encryption.

### 17.4 Canonical evidence and payload lifecycle protocol

This section uses only the two state machines in `evidence-lifecycle-contract-1.0.json`. The former combined lifecycle labels `pending_upload`, `payload_verified` and `metadata_only` are not states in v1.0. `metadata_only` is a value of immutable `payloadMode`; `verified_quarantined` and `available` are payload states only.

**Initial creation**
1. Authenticate the caller and authorize metadata creation for every target.
2. Validate the metadata contract, target references, payload mode, byte/media limits, idempotency key and server-derived owner scope.
3. In one metadata transaction, create the evidence record in initial state `pending`, record its immutable payload mode and create the mandatory creation audit event, chain-head update and transactional outbox row. A failed transaction creates no visible record.
4. For `payloadMode=metadata_only`, there is no payload resource; the payload state is logically `not_present`. Activation is a separate audited transition from evidence `pending` to `active`.
5. For `payloadMode=required`, create a payload operation in initial state `staged`. Stream into isolated staging, enforce byte limits, encrypt with a fresh DEK and nonce, and persist ciphertext plus wrapped DEK. Do not expose payload bytes or mark evidence active.
6. After ciphertext persistence, commit the payload transition `staged` → `encrypted_unverified` with its mandatory audit event and chain-head update. Verify AEAD/AAD, exact plaintext length and digest inside the trusted quarantine boundary; release no provisional plaintext.
7. Commit `encrypted_unverified` → `verified_quarantined` with its mandatory audit event only after cryptographic verification. Required media scanning and validation run inside the isolated quarantine boundary. A failed or indeterminate scan cannot activate the payload.
8. When all activation preconditions pass, one SQLite transaction atomically commits both `verified_quarantined` → `available` and evidence `pending` → `active`, together with the canonical activation audit event, serialized chain-head update and outbox row. No state is externally visible until that transaction commits. The operation is idempotent by operation/payload revision.
9. Only after commit may readers observe active evidence or an available payload. Payload bytes still require fresh per-request authorization and authenticated decryption into protected quarantine; the authentication tag, digest and length must be verified before any plaintext reaches a caller or downstream component.

**Failure, retry and recovery**
- Every lifecycle transition listed in the manifest carries an audit event and requires durable mandatory audit transaction acceptance. If that transaction fails or its result is uncertain, the transition is not reported as successful or exposed as committed.
- External ciphertext writes are staged before the metadata state is advanced. A durable operation/outbox record identifies the expected object, immutable IDs, revision and idempotency scope. Reconciliation checks object existence and integrity, then either commits the next audited state or securely removes the orphan; it never silently adopts an object.
- A crash before ciphertext persistence leaves the payload in `staged`; a crash after persistence but before the audited transition leaves it inaccessible and eligible for idempotent reconciliation.
- A crash during activation leaves both evidence and payload at their prior states unless the single transaction committed. Recovery reads the authoritative SQLite transaction state; it does not infer success from ciphertext existence or an in-memory callback.
- A failed upload or verification follows the manifest's `failed` transitions and cleanup path. Retrying with a new payload revision is required after cryptographic or content-validation failure.
- Evidence deletion first moves to `pending_deletion` with mandatory audit acceptance and denies payload release. Payload purge follows `purge_pending`, then `crypto_erased` and/or `purged`. The evidence may become `deleted_tombstone` only after payload purge, replica/backup/key requirements and legal-hold checks are satisfied.
- While legal hold is active, purge and tombstone completion are blocked. Clearing the hold is a separately authorized and audited policy action; the deletion worker must re-evaluate retention before resuming.
- No cross-database atomicity is claimed. The initial implementation is constrained to one transactional SQLite boundary for metadata lifecycle state, mandatory audit ledger, audit-chain head and transactional outbox. External payload storage remains encrypted and staged; only the post-commit state may be made available.

### 17.5 Audit integrity and failure behavior

“Append-only” is a logical requirement, not a property guaranteed by inserting rows into an ordinary database table.

- Audit writes use a dedicated service identity that can append but cannot update/delete prior events. Audit readers are separate and read-only.
- Each event includes sequence, previous-event hash, canonical event hash, event schema version, actor/workload identity, operation, scoped target/evidence IDs, allow/deny decision, policy version, timestamp and correlation ID. It excludes payload bytes, plaintext digest by default, secrets and raw credentials.
- Periodically anchor signed chain checkpoints to a separately administered immutable/WORM-capable audit destination. The audit destination must not share the same administrative credentials and failure domain as the evidence database.
- On restore, verify sequence continuity, hash chain and external anchors before resuming writes. A mismatch raises an incident and blocks ordinary service resumption until investigated.
- If an audit write fails, security-sensitive operations that read or release payload, change authorization, delete evidence or administer keys fail closed. A metadata read may proceed only if an approved policy explicitly permits durable queued audit with a bounded outage window; otherwise it also fails closed. No operation may claim audited success when its required audit event was not durably accepted.
- Audit availability, queue limits, alert thresholds, retention and immutable sink technology are deployment decisions to be recorded in the operational ADR.

### 17.6 Retention, legal hold, backups and deletion verification

- Every evidence item is assigned an approved retention class and policy version at creation. Exact durations are policy decisions, not hard-coded defaults.
- A legal hold is an explicit, attributable policy state with scope, authority, reason code, start time and review/expiry process. A deletion request during a valid hold is recorded but purge is blocked; the caller receives a non-sensitive held outcome.
- Deletion approval and execution are separate capabilities. The requester cannot approve their own exceptional/legal-hold override.
- Cryptographic erasure by destruction/revocation of the per-payload DEK is the preferred mechanism for making retained ciphertext unrecoverable, but it does not by itself satisfy all deletion obligations. Ciphertext replicas, caches, exports and backups must follow the approved purge/expiry policy.
- Backups must contain ciphertext only. Backup catalogues and restore procedures must carry deletion/tombstone state so a restore cannot resurrect deleted evidence. Restored data is reconciled against the authoritative deletion ledger before service exposure.
- Tombstones retain only the minimum evidence ID, lifecycle outcome, policy/reason code, timestamps and audit correlation required by approved policy; do not retain payload digest or sensitive source details by default.
- Deletion completion is not reported until all required primary replicas, derived copies, caches and key references are reconciled. Backup copies may expire under a documented bounded backup-retention schedule; until then the record is reported as pending backup expiry, not fully purged.
- A deletion verification report records each storage/key/backup target, completion or exception, verifier identity and time. Incomplete deletion raises an operational/security alert.

### 17.7 Collection snapshot and cursor contract

- Target listing is a collection query and MUST use a collection snapshot token, not only a per-evidence revision.
- The snapshot token represents the relevant evidence-service collection revision (or an equivalent database snapshot boundary) for the exact target scope and query.
- Cursor payload binds: contract version, normalized target type/ID, caller/tenant scope, authorization-policy version, sort order, page size, snapshot token and last-seen key.
- Cursor contents are opaque and authenticated (for example, HMAC using a service-held cursor-signing key); callers cannot alter scope, page size, target or position. The signing key is separate from payload encryption keys.
- The service re-authorizes every page request. A cursor is not an authorization token and cannot preserve access after revocation.
- If the snapshot is no longer available, relevant data changed under a non-snapshot implementation, the caller scope/policy changed, or cursor authentication fails, return `stale_snapshot` or `invalid_contract` as appropriate; never silently continue against a different result set.
- Empty result is a successful page with an empty `records` array. Authorization, unavailable and invalid-cursor errors remain explicit errors and are never represented as empty results.
- Per-record `getEvidenceRevision(evidenceId)` remains separate from the collection snapshot revision.

### 17.8 Trusted identity and anti-enumeration contract

- The API gateway/service obtains workload identity from mutually authenticated transport and/or a validated short-lived signed workload token. Token issuer, audience, signature, expiry, key rotation and revocation are verified server-side.
- Authorization context is constructed internally from verified identity plus policy decision. Caller-supplied role, owner, tenant, scope, purpose or policy-version fields are ignored unless independently verified and explicitly delegated.
- Delegation is explicit, bounded by audience, target scope, purpose and expiry, and cannot grant capabilities the delegating identity does not possess.
- Every metadata, list, revision, payload and deletion operation performs a fresh authorization decision. A prior metadata read or possession of an evidence ID grants no further capability.
- For a caller not authorized to discover a record, single-record lookup returns the same external `not_found` response for nonexistent and protected records. Internal audit may distinguish the reason. Do not leak existence through payload-specific errors, response body details or materially different code paths.
- For collection listing, unauthorized target scope returns `access_denied` only when the caller is authorized to know the target exists; otherwise apply the same non-disclosing policy. A genuinely authorized empty collection returns an empty successful page.
- Rate-limit enumeration and expensive operations by authenticated workload/subject and apply abuse monitoring. Do not use client-side filtering as a substitute for server-side scope enforcement.

### 17.9 Required security acceptance evidence

Before any runtime implementation is authorized, the design review must approve:
1. A completed threat-model register with named control owners and residual-risk decisions.
2. An identity/capability matrix covering all actors and operations.
3. A cryptographic profile and KMS lifecycle ADR covering nonce generation, AAD canonicalization, DEK handling, digest disclosure and compromise recovery.
4. A lifecycle/reconciliation runbook covering crash points, idempotency, orphan cleanup and activation invariants.
5. An audit integrity design including independent immutable anchoring and fail-closed behavior.
6. A retention/deletion policy including legal holds, backup expiry, restore reconciliation and verifiable completion.
7. A collection snapshot/cursor and anti-enumeration contract.
8. A security test plan mapping every threat scenario to automated tests or operational evidence.

**Scope remains design-only.** This amendment adds no runtime code, tests that implement the service, database migration, payload storage, data movement, NLCI-007 merge, or BRAIN-OS milestone changes. PR #246 must remain draft until the amended design is reviewed; no implementation is authorized by this correction.


---

## 18. NLCI-008F.2 — Independent security and architecture review

**Review status:** Conditional rejection; design is not approved for implementation.  
**Reviewed revision:** NLCI-008F.1, commit `eb59faa5144fb1fb9e61809d010764fcc76a85be`.  
**Scope:** Static architecture/security review of this specification only. No runtime code, penetration test, cryptographic implementation test or operational control verification was performed.  
**Decision:** The direction is sound, and the 008F.1 corrections materially improve the proposal. However, several normative requirements still conflict or are insufficiently precise. Resolve the blocking findings below before declaring the design gate satisfied.

### 18.1 Review summary

| Area | Assessment | Decision |
|---|---|---|
| Ownership and NLCI/BRAIN-OS separation | Clear; BRAIN-OS remains sole authority | Accept direction |
| Metadata/payload capability separation | Strong boundary and default-deny intent | Accept direction |
| Threat model | Assets, actors, boundaries and attack paths now present | Accept as baseline; assign control owners later |
| Encryption | Core AEAD, DEK, nonce and AAD invariants are present | Conditional; resolve plaintext-release and key lifecycle details |
| Creation and lifecycle | State machine and recovery paths present | Blocked by state/schema and audit-ordering conflicts |
| Audit integrity | Independent anchoring and tamper checks specified | Conditional; resolve event durability/order semantics |
| Retention/deletion | Legal hold, backup and verification requirements present | Accept direction; policy values remain deployment-specific |
| Snapshot/cursor | Scope binding and reauthorization specified | Conditional; define snapshot implementation contract |
| Identity/authorization | Trusted identity and anti-enumeration intent specified | Conditional; finalize trust/delegation profile |
| Implementation readiness | No deployment ADRs, test evidence or operational runbooks yet | Not approved |

### 18.2 Blocking findings

#### F2-01 — Activation can precede durable audit acceptance

**Severity:** High  
**Evidence:** Section 17.4 step 6 transitions the record to `active`; step 7 emits audit/outbox completion. Section 17.5 says security-sensitive operations fail closed when required audit persistence fails.

**Problem:** The ordering permits an evidence record to become active even if the required audit event cannot be durably accepted. An outbox can make notification retryable, but it does not automatically make the audit event durable or establish whether activation is allowed before audit acceptance.

**Required correction:**
- Define which lifecycle transitions require synchronous durable audit acceptance.
- For activation, commit the state transition and its mandatory audit/outbox event in one atomic metadata transaction where they share a transactional database; otherwise define a durable prepare/commit protocol with reconciliation.
- Do not expose `active` until the durable audit requirement is met.
- Define crash recovery for audit accepted/state not committed and state committed/audit not accepted.
- Distinguish an operational notification outbox from the security audit ledger.

**Acceptance evidence:** Fault-injection tests at every commit boundary prove that no active record exists without its mandatory durable audit event and no retry creates duplicate lifecycle events.

#### F2-02 — AEAD plaintext may escape before authentication finalization

**Severity:** High  
**Evidence:** Section 17.3 requires authentication-tag verification before releasing plaintext; section 17.4 describes decrypting persisted ciphertext to verify its digest.

**Problem:** Some streaming AEAD APIs produce plaintext chunks before final authentication-tag verification. Forwarding those chunks to a caller, parser, scanner, log, or downstream consumer before finalization can expose unauthenticated bytes even if the final tag check fails.

**Required correction:**
- Decrypt into a bounded protected quarantine buffer or an isolated encrypted temporary destination.
- Do not make any plaintext bytes available to callers or downstream processors until AEAD finalization succeeds and length/digest verification passes.
- For large payloads, define a safe staged-release protocol that preserves the same all-or-nothing property; do not assume streaming automatically means safe streaming.
- On tag/digest failure, destroy the quarantine output and emit no partial plaintext.

**Acceptance evidence:** Tampered final-chunk/tag tests demonstrate that zero plaintext reaches callers, parsers, scanners or other downstream components.

#### F2-03 — Lifecycle state model conflicts with the metadata contract

**Severity:** High  
**Evidence:** Section 4.1 lists lifecycle values `active`, `restricted`, `pending_deletion`, `deleted_tombstone`. Section 17.4 introduces `pending_upload`, `payload_verified`, `metadata_only` and `failed` as additional states.

**Problem:** The document does not provide one authoritative complete state enum or clearly distinguish evidence lifecycle from payload-upload lifecycle. This can lead to invalid records or consumers treating incomplete evidence as active.

**Required correction:**
- Publish one canonical state model and identify whether state belongs to evidence metadata, payload resource, or both.
- Define the valid transition graph, terminal states, retry transitions, metadata-only behavior and visibility rules in one place.
- Align section 4.1, API responses, migration mapping and acceptance criteria with that canonical model.
- Specify whether `payload_verified` is an evidence state or a payload state and how the evidence record becomes active.
- Explicitly state which states NLCI metadata readers can observe.

**Acceptance evidence:** A machine-readable transition table or schema-level enum and transition tests reject every unlisted transition and prevent incomplete states from being returned as active evidence.

#### F2-04 — Idempotency does not yet bind a retry to the original request

**Severity:** Medium  
**Evidence:** Section 17.4 scopes idempotency keys to caller identity, operation and retention window, and says reuse with different content returns `idempotency_conflict`.

**Problem:** The design does not specify how the service recognizes that a retry has identical content without exposing a plain digest that may leak equality or predictable-content guesses.

**Required correction:**
- Define a server-side request fingerprint bound to caller/operation/scope and canonical request metadata.
- For payload retries, compare using a protected server-side value (for example, a keyed digest/HMAC or a securely retained upload-operation identity); do not expose the plaintext digest to ordinary metadata consumers.
- Define fingerprint key rotation, retention, and behavior when a retry arrives after the original idempotency record expires.
- Ensure concurrent requests with the same key cannot create multiple active payloads.

**Acceptance evidence:** Same-request retries are idempotent; altered metadata or payload returns conflict; concurrent retries produce one committed result; no public digest oracle is created.

#### F2-05 — Ownership and tenant scope need a concrete single-tenant baseline

**Severity:** Medium  
**Evidence:** Sections 6 and 17.8 refer to tenant/owner scope and warn against future client-side filtering, while section 16 leaves ownership/deployment policy unresolved.

**Problem:** Even a single-user or single-tenant deployment needs a defined principal/owner boundary. Leaving it as “if applicable” makes it unclear what is authenticated, what is bound into AAD and cursors, and what is checked on every target reference.

**Required correction:**
- Define the initial owner/principal scope even if only one deployment owner exists.
- Define how a target inherits or is associated with that scope and how cross-scope references are rejected.
- State which identity attribute is authoritative and how it is protected against reassignment.
- Keep future multi-tenant expansion as a separate versioned design decision; do not silently infer tenant identity from a caller field.

**Acceptance evidence:** Tests prove that evidence IDs, target references and cursors cannot be used across owner scopes, including after identity or policy changes.

#### F2-06 — Collection snapshot semantics are not yet implementable as a precise contract

**Severity:** Medium  
**Evidence:** Section 17.7 requires a collection snapshot revision or equivalent database snapshot boundary and returns `stale_snapshot` when the snapshot is unavailable.

**Problem:** The design does not define whether a snapshot is a database read transaction, a materialized revision boundary, or a retained logical snapshot. These have different lifetime, concurrency and resource implications. A long-lived SQLite read transaction, for example, has operational consequences and should not be assumed to be a durable cursor snapshot.

**Required correction:**
- Select a supported snapshot strategy in the implementation ADR.
- Define snapshot lifetime, maximum cursor age, cleanup, write visibility and behavior after process restart.
- Define how the collection revision changes for create, update, restriction, deletion and target reassignment.
- Define cursor-signing key rotation and invalidation behavior.
- Ensure a page sequence cannot skip or duplicate records when concurrent writes occur.

**Acceptance evidence:** Pagination tests with concurrent inserts, updates, restrictions and deletions prove stable results or an explicit `stale_snapshot`; restart and expiry tests prove cursors fail safely.

### 18.3 Required clarifications before approval

These are not reasons to change the overall architecture, but must be settled in the implementation/security ADRs:

1. **Audit chain concurrency:** define atomic sequence allocation and chain-head updates for concurrent writers, canonical event serialization, checkpoint cadence, anchor signature verification and recovery when the external anchor is temporarily unavailable.
2. **Identity profile:** choose the production workload identity mechanism and define issuer/audience/key rotation/revocation. If both mTLS and signed tokens are used, define how identities are bound together rather than treating either as interchangeable.
3. **Key destruction and recovery:** define how DEK destruction is coordinated with KMS versioning, backups, legal holds and disaster recovery; define how accidental key deletion is prevented and how compromise-driven revocation differs from routine rotation.
4. **Retention classification:** define who assigns and approves retention class and policy version, and how policy changes apply to existing records. No duration is prescribed by this review.
5. **Payload processing:** define whether malware scanning or media validation occurs before or after encryption/decryption, and ensure the processing path never bypasses quarantine and authenticated release.
6. **Error consistency:** reconcile the original `getEvidence()` “metadata or null” wording with the explicit `not_found` error model, including the anti-enumeration rule for protected records.
7. **Audit outage policy:** specify which operations may use a bounded durable audit queue, its maximum outage/queue limits, and what happens when the queue is full. “May proceed if approved” is not a deployable policy.

### 18.4 Review disposition and next gate

**Disposition: NOT APPROVED for implementation.**

The design is architecturally viable and the separation of evidence metadata, encrypted payloads and shared BRAIN-OS authority should be retained. Resolve F2-01 through F2-06 and the seven clarifications above, then repeat the independent review.

Required guardrails remain:
- PR #246 stays draft and unmerged.
- No evidence service runtime code or schema migration.
- No NLCI-007 merge or evidence data movement.
- No BRAIN-OS milestone/runtime changes.
- No payload access enabled.

**Next milestone:** NLCI-008F.3 — Resolve Independent Review Findings. This is a documentation/specification correction only. A passing CI run is not a substitute for security review, and completing F2-01 through F2-06 does not by itself approve production deployment; explicit architecture/security acceptance remains required.


---

## 19. NLCI-008F.3 — Resolution of independent review findings

**Status:** Corrective design specification; independent re-review required.  
**Precedence:** This section is normative and supersedes conflicting lifecycle, audit, identity, decryption, idempotency and cursor wording in earlier sections.  
**Scope:** Documentation/specification only. This section does not approve implementation, choose a cloud/KMS vendor, set retention durations or authorize payload access.

### 19.1 F2-01 — Atomic lifecycle transition and mandatory audit acceptance

Separate three concepts:
- **Security audit ledger:** durable, attributable record of security-relevant decisions and lifecycle transitions.
- **Transactional outbox:** retryable delivery of notifications/integration events; it is not itself proof that an audit event was durably recorded.
- **External audit anchor:** independently administered immutable checkpoint destination used to detect later alteration/deletion of the local audit chain.

For metadata and audit records stored in the same transactional database, a lifecycle transition and its mandatory audit event MUST be committed in the same database transaction. The transaction MUST:
1. Check the expected evidence/payload revision and allowed prior state.
2. Allocate the next audit sequence and update the chain head under the same serialized transaction.
3. Insert the canonical audit event.
4. Apply the lifecycle transition.
5. Insert any notification/outbox event.
6. Commit all of the above atomically.

The evidence service MUST NOT expose an evidence record as `active` unless the transaction containing its activation event has committed. If audit and metadata cannot share a transactional database, an implementation ADR MUST define a durable prepare/commit protocol with an equivalent invariant; best-effort logging or a notification queue is insufficient.

**Crash outcomes**
- Crash before transaction commit: neither activation nor its audit event is committed; retry may safely attempt the same idempotent transition.
- Crash after commit but before response/notification: activation and audit event both exist; retry returns the committed result and outbox delivery resumes.
- Audit persistence unavailable or transaction fails: activation, deletion, payload release and other operations requiring mandatory audit fail closed.
- External immutable anchor unavailable: locally committed audit events remain durable; anchor delivery retries. The deployment policy MUST set a bounded anchor backlog/age and alert threshold. Once the configured bound is exceeded, operations designated high-risk by policy fail closed until anchoring recovers. No deployment may silently disable anchoring.

Audit sequence allocation and chain-head updates are serialized so concurrent writers cannot create two valid successors to the same chain head. The outbox is operational delivery state and may be retried independently; it MUST NOT be substituted for the audit ledger.

**Acceptance evidence:** fault-injection tests at each transaction boundary prove that no active record exists without its mandatory durable audit event, retries do not duplicate logical lifecycle events, and outbox delay does not change the committed security decision.

### 19.2 F2-02 — Authenticated decryption and zero partial plaintext release

AEAD decryption is an all-or-nothing trust boundary. Some streaming implementations expose provisional plaintext before final tag verification. Such bytes are unauthenticated and MUST be treated as untrusted quarantine data.

Required sequence:
1. Read ciphertext and encryption metadata into the trusted evidence-service boundary.
2. Decrypt only into a bounded, access-controlled quarantine destination that is not addressable by callers, NLCI, general application code, logs, indexes or ordinary media processors.
3. Finalize AEAD verification, including authentication tag and AAD validation.
4. Verify exact plaintext byte length and the protected integrity digest.
5. Only after both cryptographic and content-integrity checks succeed may the quarantined plaintext be passed to an explicitly authorized internal validation/scanning component.
6. Only after required validation succeeds may the payload become eligible for activation or authorized release.
7. Atomically mark the quarantine artifact as releasable or destroy it; never expose provisional chunks.

For payloads too large for bounded memory, use an encrypted, access-controlled temporary artifact. Its key, permissions, expiry and cleanup are governed as sensitive payload resources. It MUST remain inaccessible to ordinary consumers until final authentication and integrity checks succeed. A streaming API MUST NOT stream unauthenticated plaintext to its caller.

On authentication, AAD, length or digest failure:
- release zero plaintext bytes to any caller or downstream processor;
- destroy the quarantine artifact and ephemeral keys where possible;
- leave the payload/evidence non-active and mark the operation failed or quarantined;
- durably audit a non-sensitive `integrity_failure` event;
- return no cryptographic internals or partial content.

**Acceptance evidence:** tests tampering with ciphertext, AAD and the final authentication tag demonstrate that zero bytes reach callers, scanners, parsers, indexes or other downstream components. Tests also cover process termination during quarantine cleanup.

### 19.3 F2-03 — Canonical evidence and payload lifecycle models

Evidence lifecycle and payload lifecycle are distinct resources. There is one canonical state model for each; earlier informal state lists are superseded.

**Evidence lifecycle**

| State | Meaning | Allowed next states |
|---|---|---|
| `pending` | Evidence metadata reserved; not discoverable as active evidence | `active`, `restricted`, `pending_deletion`, `failed` |
| `active` | Metadata and its declared payload mode satisfy activation requirements | `restricted`, `pending_deletion` |
| `restricted` | Ordinary discovery or access blocked by policy/review | `active` after authorized review, or `pending_deletion` |
| `pending_deletion` | Deletion accepted; normal reads/releases denied | `deleted_tombstone` after required purge verification; remains pending while legal hold or purge work blocks completion |
| `failed` | Creation failed; never presented as active evidence | `pending_deletion` for cleanup; no direct activation |
| `deleted_tombstone` | Terminal evidence record; minimal permitted tombstone remains | terminal |

**Payload lifecycle**

| State | Meaning | Allowed next states |
|---|---|---|
| `not_present` | No payload is expected for metadata-only evidence | terminal for this payload resource |
| `staged` | Upload reservation/staging exists; no verified ciphertext is available | `encrypted_unverified`, `failed`, `purge_pending` |
| `encrypted_unverified` | Ciphertext and wrapped key persisted but not yet verified | `verified_quarantined`, `failed`, `purge_pending` |
| `verified_quarantined` | AEAD, AAD, length and integrity checks passed; payload remains quarantined pending required content validation | `available`, `failed`, `purge_pending` |
| `available` | Payload passed all required checks and may be released only under per-request authorization | `purge_pending` |
| `failed` | Upload, cryptographic verification or required validation failed | `purge_pending` |
| `purge_pending` | Payload access denied while replicas, keys, caches and backups are reconciled | `crypto_erased`, `purged` |
| `crypto_erased` | Required per-payload key material is irrecoverably destroyed; ciphertext may remain pending physical expiry | `purged` |
| `purged` | Required payload copies and key references are removed or have reached the approved expiry boundary | terminal |

**Canonical rules**
- Evidence metadata MUST include an immutable `payloadMode` of `required` or `metadata_only`. It cannot be changed after creation; replacing a payload creates a new payload revision/resource under an explicit authorized operation.
- A `metadata_only` evidence record has no payload resource (`not_present`) and may become `active` only after metadata validation and its mandatory audit event commit.
- Evidence with `payloadMode=required` MUST remain `pending` until its payload reaches `available` and the activation audit transaction commits.
- `verified_quarantined` is not `available`; no ordinary evidence reader may treat it as an active payload.
- An evidence record cannot be `active` while a required payload is staged, unverified, quarantined, failed, or pending deletion.
- Evidence deletion moves the evidence to `pending_deletion` and the payload, if any, to `purge_pending`. The tombstone transition is allowed only after the deletion completion criteria in section 17.6 and the audit transaction are satisfied.
- Legal hold prevents the required purge/tombstone completion and leaves the resource restricted from ordinary reads as appropriate; it does not restore payload access.

API schemas MUST expose the evidence state and payload state as separate typed fields. NLCI metadata readers may observe only states explicitly allowed by the caller's metadata capability. They receive no payload bytes or quarantine location. Internal staging identifiers and key references are never exposed to NLCI.

**Acceptance evidence:** a machine-readable enum/transition specification and tests reject every unlisted transition, reject activation with an unavailable required payload, and prove metadata-only evidence is distinguishable from incomplete upload.

### 19.4 F2-04 — Request-bound idempotency without a public digest oracle

An idempotency record is bound to:
- verified caller/workload identity;
- immutable owner scope;
- operation and target scope;
- idempotency key;
- canonical request metadata;
- payload content identity when the operation includes bytes;
- the idempotency policy/key version and expiry.

The service computes a server-side request fingerprint. For payload bytes, use a keyed digest (for example, HMAC-SHA-256 under a dedicated server-controlled fingerprint key) over the exact byte stream plus canonical immutable request context. Do not expose the plaintext SHA-256 digest or keyed fingerprint through ordinary metadata, error messages, logs or caller-visible diagnostics.

The fingerprint key is separate from payload encryption keys, cursor-signing keys and audit-signing keys. Store its key-version identifier with the idempotency record. Retain verification capability for the full idempotency window during key rotation; expiry and retirement of old fingerprint keys MUST be coordinated so a valid retry is not misclassified.

**Retry semantics**
- Same caller, scope, operation, idempotency key and fingerprint: return the original operation/result; do not create a second payload or lifecycle event.
- Same key but different caller, scope, target, metadata or payload fingerprint: return `idempotency_conflict` without disclosing the prior request or payload identity.
- Concurrent requests with the same idempotency key are serialized by a unique constraint/transactional claim; only one operation may commit.
- A retry after the idempotency record expires is treated as a new request only under the published expiry policy. The API must make the expiry boundary explicit; it must not claim exactly-once behavior after that boundary.
- Fingerprints are comparison controls, not authentication, provenance or proof of source identity.

**Acceptance evidence:** same-request retry, changed-content retry, changed-scope retry, key rotation, expiry and concurrent-request tests prove one committed result and no externally observable digest oracle.

### 19.5 F2-05 — Initial owner/principal scope

The initial deployment uses an explicit, provisioned **owner scope** even if it is single-user/single-tenant. The owner scope is an immutable server-side identifier created by deployment configuration/administration; it is never accepted from an untrusted request field.

Every evidence record, payload resource, target association, cursor snapshot and audit event is bound to exactly one owner scope. The authenticated principal is distinct from the owner scope:
- workload identity identifies the calling service;
- an optional delegated subject identifies the user/actor on whose behalf it acts;
- the owner scope identifies the data boundary being accessed.

The gateway derives the owner scope from a trusted identity-to-owner mapping and policy decision. Caller-supplied owner/tenant identifiers are treated only as requested resource selectors and are checked against the trusted scope; they never establish authority.

Targets must be registered under an owner scope by a trusted BRAIN-OS component. Evidence creation rejects a target that is missing, unregistered or associated with another owner scope. Multiple target associations are allowed only when every target is explicitly authorized within the same owner scope. Cross-owner association is rejected; no implicit sharing or cross-tenant lookup exists in this version.

Owner reassignment is not an update to the owner field. It requires a separately authorized export/transfer workflow, new ownership-bound evidence records and audit trail; it is outside this milestone.

Future multi-tenant federation, shared targets and cross-owner evidence access require a new versioned architecture/security decision. They must not be inferred from this single-owner baseline.

**Acceptance evidence:** tests cover forged owner selectors, unregistered targets, cross-owner target association, cursor reuse across owners, policy revocation and attempted owner reassignment.

### 19.6 F2-06 — Materialized, revision-bound collection snapshots

A cursor MUST NOT depend on keeping a SQLite read transaction open across client requests or process restarts.

The baseline contract uses a **server-side materialized snapshot manifest**:
1. On the first authorized list request, the service opens a bounded read transaction and captures the collection revision for the normalized target query and owner scope.
2. It materializes the ordered result manifest containing immutable evidence IDs and the exact immutable metadata revision/version for each result. The manifest is stored server-side with an opaque snapshot ID, query fingerprint, owner scope, caller scope, authorization-policy version, sort order, page size and creation/expiry times.
3. Subsequent pages read from that manifest and those immutable metadata versions, not from a newly evaluated live query.
4. Every page request performs fresh authorization. If the caller loses authorization, the owner/policy scope changes, or an item is newly restricted/deleted in a way that would violate current access policy, the service invalidates the snapshot and returns `stale_snapshot` rather than disclosing a now-protected record.
5. New records or ordinary metadata changes after snapshot creation do not alter the manifest. They appear in a later snapshot.
6. The manifest has a bounded lifetime and resource quota. Expiry/cleanup releases manifest storage and makes further use return `stale_snapshot`.

The externally supplied cursor is opaque and authenticated. It references the server-side snapshot and binds the contract version, caller/owner scope, query fingerprint, page size, sort order, snapshot ID and last position. It is not an authorization token. A cursor cannot change the query or scope and cannot survive snapshot expiry.

**Revision rules**
- Every committed create, metadata update, restriction, deletion, target association change and ownership/policy-relevant change advances the relevant collection revision.
- Immutable metadata revisions are retained at least for the maximum snapshot lifetime; retention/deletion policy may force earlier invalidation, which returns `stale_snapshot`.
- Snapshot creation is bounded by maximum result count, page size and lifetime. If a query exceeds limits, reject it with a documented limit error rather than silently truncating.
- The implementation ADR MUST specify concrete limits, manifest persistence, cleanup, cursor-signing algorithm/key rotation and behavior during process restart.
- Concurrent writes after snapshot creation do not cause duplicate or skipped entries within the manifest. If a relevant record becomes inaccessible, invalidate rather than silently changing the page set.

**Acceptance evidence:** tests with concurrent inserts, updates, restrictions, deletions and target reassignment prove stable manifest pagination or explicit invalidation; process restart, cursor tampering, expiry and signing-key rotation tests fail safely.

### 19.7 Clarification decisions for the seven review questions

#### A. Audit chain concurrency and external anchoring
- Canonical audit event encoding is deterministic UTF-8 JSON using a documented canonicalization profile (RFC 8785 or a versioned equivalent).
- Each event hash covers the canonical event bytes, previous event hash, sequence and chain identifier.
- Sequence allocation and chain-head compare/update are serialized transactionally. A concurrent writer must retry from the newly committed head; forked chains are invalid.
- Checkpoints include chain identifier, final sequence, final hash, checkpoint time and signing-key version. They are signed by a separately controlled audit-signing key and anchored to an independently administered immutable destination.
- Anchor verification is mandatory on restore and during scheduled integrity verification. Anchor outage follows the bounded backlog/fail-closed policy in section 19.1; the implementation ADR must set the actual bound and alert thresholds before deployment.

#### B. Workload and delegated user identity
- Baseline workload authentication is mutually authenticated TLS with a provisioned workload certificate mapped to a stable workload identity (SPIFFE ID or an equivalent controlled identity namespace).
- When an operation is performed on behalf of a user, the gateway additionally validates a short-lived signed delegation token with fixed issuer, audience, expiry, subject, permitted purpose and target scope. The token is cryptographically bound to the calling workload certificate (for example, certificate thumbprint confirmation).
- The gateway derives the effective principal from the verified workload identity and validated delegation; neither the token nor caller body may self-assert a role or owner scope.
- Certificate/token rotation and revocation are checked server-side. The implementation ADR must name the actual identity provider, trust roots, token profile and revocation/failure behavior before deployment.

#### C. Key destruction, rotation and disaster recovery
- Routine KEK rotation and compromise response are separate procedures. Routine rotation re-wraps DEKs under the new approved KEK version and verifies recovery before retiring the old version.
- Compromise response revokes affected key versions, blocks payload release, assesses exposure and re-encrypts affected payloads with new DEKs/nonces where recovery is permitted.
- Cryptographic erasure may be claimed only when all recoverable copies of the per-payload DEK/wrapping material are irreversibly destroyed or rendered unusable, including copies in backups and disaster-recovery environments.
- If the selected KMS cannot irreversibly destroy a per-payload wrapping key, deletion remains pending until every retained wrapped-DEK copy expires or is purged under the backup policy. Deleting only the live database row is not cryptographic erasure.
- Key deletion requires dual control, legal-hold checks, retention checks and a recoverability/restore check appropriate to the operation. Key backups must not defeat a completed deletion claim.
- The implementation ADR must choose the concrete per-payload key-destruction mechanism and demonstrate that restore cannot resurrect a deleted key.

#### D. Retention classification and policy changes
- A designated data-governance owner approves retention classes and their mapping to evidence categories before production use.
- At creation, the service records the selected retention class, policy version, assigning principal and timestamp. The service validates the class against a server-side policy registry; callers cannot invent or extend retention.
- A policy update creates a new version. Existing records retain their original policy version unless an authorized migration explicitly reclassifies them with an audit event and legal/privacy review.
- A policy change that shortens retention may trigger a controlled deletion schedule; a change that extends retention requires documented authority and cannot override a legal deletion obligation by itself.
- Exact durations, jurisdictional rules and category mappings remain deployment-specific and must be approved before production data is stored.

#### E. Malware scanning and media validation
- Validate declared media type, actual file signature, size and allowed format before accepting the upload; do not trust caller-supplied MIME type.
- Persist only encrypted staged payload bytes. Perform cryptographic authentication and integrity verification before any plaintext is supplied to a scanner or parser.
- Malware scanning, content disarm/reconstruction where required, and media parsing run only inside an isolated, least-privilege quarantine boundary with no public network egress by default.
- Scanner input is authenticated plaintext in quarantine, never provisional AEAD output. Scanner output is a verdict and, where applicable, a separately identified sanitized derivative with its own provenance, digest, encryption and audit trail.
- A required scan failure, timeout, unsupported format or indeterminate verdict prevents activation. Policy may define explicit `not_required` categories, but that decision is versioned and audited.
- No active payload is automatically rendered or executed. NLCI receives neither quarantine paths nor raw scanner artifacts.

#### F. Consistent get/error contract and anti-enumeration
The public API uses a single typed result convention:
- Successful authorized lookup: `{ status: "ok", evidence: ... }`.
- Authorized lookup with no matching record: `{ status: "not_found" }`.
- Caller not authorized to discover the requested record: the same external `not_found` result and materially equivalent response behavior.
- Invalid contract/cursor: `invalid_contract` or `invalid_cursor` as appropriate.
- Stale collection snapshot: `stale_snapshot`.
- Service/storage dependency unavailable: `unavailable`.
- Integrity failure: `integrity_failure`, with no plaintext.
- Explicit authorization denial may be returned as `access_denied` only when policy permits the caller to know the target/resource exists; otherwise apply the non-disclosing `not_found` behavior.

The earlier “metadata or null” shorthand is superseded and MUST NOT be used in new interface definitions. A successful empty collection page is `status: "ok"` with an empty records array; it is not an error and is not interchangeable with `not_found` for a single record.

#### G. Audit outage and bounded queue policy
- The local transactional audit ledger is mandatory for every operation designated auditable; inability to commit the ledger event means the operation fails closed.
- External anchor delivery may be temporarily asynchronous only while a durable local chain exists and the configured maximum backlog count/age is not exceeded.
- The implementation ADR must define backlog count, maximum age, alerting, retry/backoff and the exact high-risk operations blocked during anchor outage. These are deployment settings and must be set before production enablement, not guessed in this specification.
- When the bound is exceeded, all operations requiring a fresh external anchor and all high-risk operations designated by policy fail closed. No unbounded queue, silent drop or plaintext fallback is permitted.
- Recovery verifies chain continuity, signs and submits the missing checkpoint range, confirms external anchoring, and only then clears the degraded state.

### 19.8 Updated implementation-entry gate

Before runtime implementation is authorized, the independent reviewer must verify:
1. The F2-01 to F2-06 requirements above are reflected consistently in the API, schema, lifecycle and operational sections.
2. One canonical evidence/payload state model and machine-readable transition definition exist.
3. The audit transaction protocol, external anchor outage policy and restore verification are specified.
4. The authenticated-decryption quarantine and zero-partial-release invariant is testable.
5. The idempotency fingerprint and key-rotation behavior are specified without exposing a digest oracle.
6. Owner-scope registration and cross-scope denial are explicit.
7. The materialized snapshot strategy, manifest expiry and invalidation behavior are defined.
8. Identity provider, KMS/key-destruction approach, retention classes, scan policy, audit backlog limits and storage topology are selected in deployment ADRs.
9. Automated security test cases and operational evidence are mapped to every threat and invariant.
10. Explicit architecture/security acceptance is recorded; CI success alone does not satisfy this gate.

**Scope remains design-only.** No runtime service, schema migration, payload storage, data movement, NLCI-007 merge, payload access enablement or BRAIN-OS milestone/runtime change is authorized by NLCI-008F.3. PR #246 remains draft pending independent re-review.


---

## 20. NLCI-008F.4 — Independent re-review of corrected design

**Reviewed revision:** NLCI-008F.3, commit `69b1db4454b9e77ca599db515c9263d41d2b87c1`.  
**Review method:** Static document and contract-consistency review of sections 1–19, including the F.2 findings and F.3 corrective requirements. No runtime implementation, penetration test, cryptographic implementation test, deployment ADR or operational control was available or tested.  
**Decision:** **CONDITIONAL REJECTION — NOT APPROVED FOR IMPLEMENTATION.**

### 20.1 Re-review of original findings

| Original finding | Re-review result | Remaining issue |
|---|---|---|
| F2-01 Audit ordering | Substantially resolved | Separate-database prepare/commit protocol remains delegated to an ADR; it must be completed before implementation approval. |
| F2-02 Plaintext release | Substantially resolved | Quarantine and zero-partial-release invariants are now explicit; implementation must prove the invariant for every supported AEAD and scanner path. |
| F2-03 Lifecycle model | Partially resolved | Two distinct state tables exist, but no machine-readable enum/transition artifact is present and earlier metadata/API definitions remain inconsistent. |
| F2-04 Idempotency | Resolved at design level | Caller/scope/request binding, keyed fingerprint, concurrency and expiry behavior are specified. Key lifecycle still requires implementation ADR and tests. |
| F2-05 Owner scope | Resolved at design level | Provisioned owner scope, trusted mapping, target registration and cross-scope rejection are explicit. |
| F2-06 Snapshot semantics | Substantially resolved | Materialized server-side manifests are selected; concrete limits, persistence, cleanup and key rotation remain deployment ADR decisions. |

The seven clarification areas now have meaningful normative direction. Their production-specific values and providers remain correctly gated behind deployment ADRs; they are not treated as already implemented or verified.

### 20.2 Remaining blocking findings

#### F4-01 — High: Lifecycle contract is not machine-readable or fully aligned

Section 19.3 supplies human-readable state tables and says a machine-readable enum/transition definition must exist. No JSON Schema, transition manifest or equivalent machine-readable artifact is included.

Earlier section 4.1 still defines `lifecycle` using only `active`, `restricted`, `pending_deletion` and `deleted_tombstone`. It does not define the new `pending` and `failed` states, immutable `payloadMode`, or the separate payload lifecycle field. The normative-precedence statement helps interpret conflicts but does not make the API/data contract self-consistent.

There is also a legal-hold ambiguity: section 19.3 says legal hold leaves a resource restricted from ordinary reads while the evidence state may remain `pending_deletion`. Define legal hold as an explicit policy/hold attribute or overlay, with exact state and access semantics; do not imply an undocumented transition.

**Required correction:**
- Add machine-readable evidence-state and payload-state enums plus allowed-transition definitions.
- Update the canonical metadata and payload field definitions and all API response examples to use them.
- Define transition actor/capability, mandatory audit event, retry/idempotency behavior and side effects for every transition.
- Define legal hold as a separate attribute/overlay or explicitly revise the transition graph.
- Add schema/transition validation cases, including all forbidden transitions.

**Acceptance:** schema validation and transition tests demonstrate that all states and transitions are representable, no undocumented transition is accepted, and API responses cannot emit obsolete or contradictory lifecycle values.

#### F4-02 — High: Earlier API and error contracts are not reconciled

Section 5 still says `getEvidence()` returns metadata or `null`; its error list includes `access_denied`, `payload_unavailable`, `retention_expired` and other values without the single typed result convention introduced in section 19.7. Section 4.1 also lacks the revised lifecycle/payload fields. Section 10 retains earlier cursor/revision shorthand. Section 19.7 says the earlier null shorthand is superseded, but the earlier normative-looking API definitions remain in the document.

**Required correction:**
- Rewrite sections 4, 5 and 10 (and any affected examples) to point to one canonical versioned metadata, payload, error and cursor contract.
- Distinguish single-record `not_found`, an authorized empty collection, non-disclosing authorization behavior, invalid cursor, stale snapshot, unavailable dependency and integrity failure.
- Specify which errors can be returned by metadata-only NLCI capabilities; do not expose payload existence or payload-specific diagnostics through metadata reads.
- Remove or clearly mark superseded text rather than relying solely on readers to infer precedence.

**Acceptance:** a contract consistency checklist and schema/example tests show that every public method has one response shape and no obsolete response form remains.

#### F4-03 — Medium: Milestone naming conflicts with the implementation sequence

Section 14 labels future implementation work as 008F.1 through 008F.5, including “008F.4 — Compatibility bridge”. The current review process also uses NLCI-008F.4 for independent re-review. Earlier sections similarly use F.1/F.2/F.3 for design/review corrections.

This creates ambiguity in milestone tracking, approval records and PR scope.

**Required correction:** rename the post-approval implementation sequence to a distinct implementation track (for example, 008G implementation increments) and reserve 008F identifiers for the design/review/approval work already underway. Update cross-references and milestone descriptions.

**Acceptance:** one unambiguous milestone map distinguishes design approval, implementation, migration rehearsal and NLCI integration.

#### F4-04 — Medium: Separate-store audit commit protocol remains underspecified

Section 19.1 correctly requires a durable prepare/commit protocol if audit and metadata cannot share a transaction, but it does not define the protocol's durable states, recovery owner, reconciliation algorithm or externally observable visibility rule. This is acceptable as a prohibited implementation choice until an ADR exists, but the current implementation-entry wording should not imply that this path is already designed.

**Required correction:** either constrain the initial implementation to metadata and audit ledger in one transactional database, or specify the separate-store protocol with durable prepare/commit states, idempotent recovery, reconciliation, timeout behavior and the rule that no active evidence is visible before both required commits are accepted. State explicitly which option is permitted for the first implementation.

**Acceptance:** crash-point analysis and fault-injection plan cover every prepare/commit boundary; unresolved or in-doubt records remain non-active and inaccessible.

#### F4-05 — Medium: Threat-to-control-to-test traceability is not yet demonstrated

Section 19.8 requires automated security tests and operational evidence mapped to every threat and invariant. The document contains acceptance statements, but not a traceability matrix linking threat/asset, control, responsible component, test or operational evidence, and residual-risk owner.

**Required correction:** add a threat/control/test matrix covering at minimum authorization/IDOR, owner-scope crossing, enumeration, AEAD/AAD/tampering, quarantine release, audit loss/fork/anchor outage, idempotency races, cursor tampering/revocation, retention/legal hold, backup restore/deletion, malicious media and resource exhaustion. Mark implementation tests as planned, not passed.

**Acceptance:** every material threat has a named control, verification method and accountable owner or explicit accepted residual risk.

### 20.3 Required corrective milestone

**Next: NLCI-008F.5 — Contract Consistency and Approval-Gate Closure.**

F.5 is documentation/specification only. It must:
1. Resolve F4-01 through F4-05.
2. Produce machine-readable state/transition definitions and align metadata/payload/API contracts.
3. Remove superseded API, error, cursor and milestone wording.
4. Clarify the initial audit/metadata transactional topology and its permitted failure behavior.
5. Add threat/control/test traceability without claiming tests have run.
6. Re-run independent review after the corrections.

### 20.4 Disposition and guardrails

- Architecture direction remains acceptable; BRAIN-OS remains the sole shared evidence authority.
- Original findings F2-01 through F2-06 are substantially or partially addressed as recorded above; the design gate is not yet satisfied.
- PR #246 MUST remain draft and unmerged.
- No runtime evidence service, schema migration, payload storage, evidence data movement or NLCI-007 merge is authorized.
- No BRAIN-OS milestone or runtime changes are authorized.
- No payload access is enabled.
- No CI, security test, penetration test or deployment control is claimed as passed by this static review.

**Final decision: NOT APPROVED FOR IMPLEMENTATION.** Explicit architecture/security acceptance remains required after F.5 and any necessary deployment ADRs.


---

## 21. NLCI-008F.5 — Contract consistency and approval-gate closure

**Status:** Corrective design package completed; independent approval still required.  
**Scope:** Documentation and machine-readable contract artifacts only. No runtime service, database migration, payload storage, data movement, NLCI-007 merge or BRAIN-OS milestone change.

### 21.1 F4-01 — Machine-readable lifecycle contract

Added `nlci/008/schemas/evidence-lifecycle-contract-1.0.json`. It defines the exact evidence and payload state enums, allowed transitions, transition capabilities, mandatory audit event types, preconditions, side effects, retry/idempotency behavior, immutable payload mode and legal-hold overlay. Sections 4 and 5 now reference this artifact as the single v1.0 authority.

Legal hold is a separate policy overlay, not a lifecycle state. While active, it blocks purge/tombstone completion and payload release; clearing it requires a separately authorized and audited action. A pending deletion resumes only after policy re-evaluation.

### 21.2 F4-02 — API, error and cursor contract reconciliation

Sections 4, 5 and 10 have been rewritten rather than merely overridden. The metadata API uses one typed `ok/data` or `error` envelope; no null sentinel is permitted. An authorized empty collection is a successful empty page. Unauthorized existence-sensitive lookups use non-disclosing `not_found`. Metadata-only NLCI methods cannot disclose payload-specific failures, existence, state or cryptographic details. Cursor behavior is tied to the materialized snapshot manifest and fresh authorization.

### 21.3 F4-03 — Milestone naming

Section 14 now reserves NLCI-008F for design/review/approval. Implementation is moved to NLCI-008G increments, migration rehearsal to NLCI-008G.4 and NLCI integration to NLCI-008H. This resolves the collision with the F.4 independent review and F.5 design closure.

### 21.4 F4-04 — Initial audit/metadata topology

The first implementation is constrained to one transactional SQLite database boundary for metadata lifecycle state, mandatory audit ledger, audit-chain head and transactional outbox. Payload ciphertext may reside in a separate encrypted store, but it is never visible/active until its verification result is committed through the metadata/audit transaction.

A cross-database metadata/audit transaction is **not permitted** in the initial implementation. The metadata transaction MUST atomically commit lifecycle state, canonical audit event, serialized chain-head update and outbox row. A failed or uncertain commit leaves the record non-active; recovery reads the authoritative transaction state and retries idempotently. External immutable anchoring is asynchronous only within the bounded policy window in section 19.1. A future separate audit database requires a new versioned ADR and independent review; no distributed two-phase protocol is implied by this v1.0 design.

### 21.5 F4-05 — Threat/control/test traceability

Added `nlci/008/NLCI-008F-THREAT-CONTROL-TEST-MATRIX.md`. It maps each material threat to protected assets, required controls, responsible component/owner role, planned verification evidence and residual-risk disposition. All verification entries are explicitly marked **planned—not run**. No security test, penetration test or operational control is represented as passed.

### 21.6 Approval-gate status

| Gate | F.5 disposition |
|---|---|
| Machine-readable state/transition contract | Specification artifact added; independent validation still required |
| Canonical metadata/payload/API/error/cursor contract | Sections 4, 5 and 10 reconciled; schema/example implementation tests not run |
| Milestone naming | Resolved in section 14 |
| Initial audit/metadata transaction topology | Single transactional SQLite boundary selected for first implementation; deployment ADR still required for exact schema/operations |
| Threat/control/test traceability | Matrix added; all tests and operational evidence planned, not run |
| Security and architecture acceptance | **Pending independent re-review; not approved** |

### 21.7 Explicit implementation-entry conditions

Before implementation, an independent reviewer must verify the two machine-readable artifacts, approve the API examples and lifecycle semantics, inspect the threat/control/test matrix, and confirm the deployment ADRs for identity provider, KMS/key destruction, retention policy, media scanning, snapshot limits, audit anchoring and operational topology. Required security tests must then be implemented and executed with recorded evidence. Passing CI alone is insufficient.

**Final F.5 disposition:** contract consistency corrections are recorded; the approval gate remains open. PR #246 MUST remain draft and unmerged. No implementation is authorized.

---

## 22. NLCI-008F.6 — Final independent architecture and security approval review

**Reviewed revision:** NLCI-008F.5, commit `bfe2a9bd3dab0eadea2ffa6013ad23e49b14d605`.  
**Review method:** Independent static review of the complete design document (sections 1–21), lifecycle contract JSON, threat/control/test matrix, PR file set and available CI evidence. No evidence-service runtime exists in this PR; no penetration test, cryptographic implementation test, deployment ADR or operational control was available for validation.  
**Decision:** **CONDITIONAL REJECTION — DESIGN NOT APPROVED; IMPLEMENTATION NOT AUTHORIZED.**

### 22.1 Positive findings

1. BRAIN-OS remains the sole shared evidence authority; NLCI is a metadata-only consumer by default.
2. Metadata and payload are separated logically, with independent capabilities and lifecycle state.
3. The initial single-transaction metadata/audit-ledger/outbox topology is a materially safer constraint than an unspecified cross-database commit protocol.
4. The design explicitly prohibits provisional plaintext release and requires fresh authorization for payload release.
5. The threat matrix identifies meaningful threat classes and correctly marks all verification work as planned, not passed.
6. The PR remains design-only and does not change BRAIN-OS runtime or milestones.

These are sound architectural directions, but they do not cure the blocking inconsistencies below.

### 22.2 Blocking findings

#### F6-01 — High: The lifecycle specification remains internally contradictory

Section 4 and the new JSON artifact define two distinct state machines: evidence states (`pending`, `active`, `restricted`, `pending_deletion`, `failed`, `deleted_tombstone`) and payload states. However, section 17.4 still defines the older combined lifecycle (`pending_upload`, `payload_verified`, `active`, `metadata_only`, etc.) and its creation protocol.

More critically, section 17.4 step 6 transitions the record to `active`, while step 7 emits audit/outbox completion. That ordering conflicts with the F.5 invariant that activation and mandatory audit acceptance commit atomically and that no active record exists before durable audit acceptance. Section 17.4 also says `payload_verified` is an evidence lifecycle state, while the canonical JSON uses `verified_quarantined` as a payload state and `available` as the payload-ready state.

**Required correction:** rewrite section 17.4 to use only the canonical evidence and payload state machines, replace its creation/recovery sequence with the F.5 transactional ordering, and remove all obsolete state names and post-activation audit ordering. Search the entire document for obsolete lifecycle terminology and reconcile every normative occurrence.

**Acceptance:** a document-wide lifecycle vocabulary check finds no conflicting state model; every activation path proves that mandatory audit is durably committed in the same transaction before active visibility.

#### F6-02 — High: The purported machine-readable lifecycle contract is not a JSON Schema

The JSON file declares `$schema: https://json-schema.org/draft/2020-12/schema`, but its top-level structure is a descriptive contract object with `evidence`, `payload` and `globalInvariants`. It does not define a Draft 2020-12 schema using the standard schema keywords needed to validate a lifecycle record or transition instance (for example, `$defs`, `type`, `properties`, `required`, `$ref`, `enum` and `additionalProperties`). A standards-compliant validator would interpret the current document as a schema with no meaningful constraints, not validate the described contract as intended.

**Required correction:** either rename and document this as a versioned lifecycle manifest (remove the misleading `$schema` claim and define a separate JSON Schema for evidence/payload records and transition commands), or make it a genuine Draft 2020-12 schema. Provide separate machine-checkable schemas for the lifecycle manifest/transition instances and the metadata/payload API objects as appropriate.

**Acceptance:** run a standards-compliant JSON Schema validator against valid and invalid fixtures; demonstrate rejection of unknown states, unlisted transitions, invalid payload-mode combinations, and malformed lifecycle records. Structural JSON parsing alone is insufficient.

#### F6-03 — High: The canonical artifact does not contain the API/error contract it is said to define

Section 5 states that the complete v1.0 error enum is defined in the machine-readable contract. The JSON artifact has no error-code definitions, API result envelope schema, metadata response schema, cursor schema or method-level response definitions. This leaves the API contract partly prose-only and means the claim of one complete machine-readable v1.0 contract is inaccurate.

**Required correction:** add machine-readable definitions for the success/error envelope, canonical error enum, metadata-only response shapes, list-page/cursor shapes and method-specific result constraints, or explicitly split these into separately versioned schemas and correct all references in section 5.

**Acceptance:** schema fixtures cover every public metadata method, all canonical errors, empty-list success, non-disclosing not-found, stale cursor and forbidden payload diagnostics for NLCI.

#### F6-04 — High: Payload lifecycle transitions do not consistently require durable audit acceptance

The JSON includes an `auditEvent` field for each transition, but multiple payload transitions omit a mandatory audit-commit precondition, including ciphertext staging, verification, purge requests, cleanup, crypto-erasure and purge completion. The global invariant only explicitly prohibits active evidence without atomic mandatory audit commit. This does not enforce the wider audit requirements in sections 17.5, 19.7 and 21.4 for security-sensitive lifecycle changes.

**Required correction:** define which transitions are auditable and require durable local audit-ledger acceptance for each such transition. For the initial SQLite topology, specify the atomic transaction boundary for metadata/payload lifecycle state, audit event and chain-head update; for external ciphertext operations, specify the durable intent/outbox/reconciliation protocol and ensure no externally visible state claims success before the required audit transaction commits.

**Acceptance:** machine-readable transition validation and fault-injection tests prove that every auditable transition is rejected or remains non-visible when mandatory audit persistence fails; retries do not duplicate lifecycle events.

#### F6-05 — Medium: F.5 contract closure claims exceed the artifacts currently delivered

Section 21 says the machine-readable artifact defines transition actor/capability, audit event, preconditions, side effects, retry behavior and the single v1.0 authority. The artifact does contain many of these transition fields, but it does not yet encode the full API/error contract, and its audit-commit preconditions are incomplete. Section 21.6 correctly says independent validation is still required, but the overall F.5 closure language should not imply that the complete contract is already machine-validated.

**Required correction:** after resolving F6-01 through F6-04, narrow the F.5 completion statement to distinguish a parsed descriptive manifest from validated JSON Schemas and executable transition conformance.

**Acceptance:** documentation, JSON schemas, examples and test fixtures use the same terminology and clearly state what has been validated versus what remains planned.

### 22.3 Verification and CI evidence

- The lifecycle JSON parses as JSON and contains 10 evidence transitions and 14 payload transitions. This is a structural inspection only, not JSON Schema validation or runtime transition testing.
- The threat/control/test matrix contains 15 threat rows and explicitly labels tests and operational evidence as planned, not run.
- NLCI-008B Shared Contracts, NLCI-008D Observation Contract and NLCI-008E Read-only Knowledge Adapter workflows passed on the reviewed head.
- BRAIN-OS CI shared-core/active-milestone validation job passed. The integrated Key-Lock MVP validation job was still in progress at review time; the overall BRAIN-OS CI workflow was therefore not yet complete.
- No evidence-service security tests, penetration tests, cryptographic implementation tests, deployment ADRs or operational drills were run or represented as passed.

### 22.4 Required next milestone

**NLCI-008F.7 — Lifecycle/API Contract Reconciliation and Machine-Validation Closure**

F.7 must:
1. Resolve F6-01 through F6-05.
2. Reconcile section 17.4 and every normative lifecycle reference with the canonical two-state-machine model.
3. Deliver genuine JSON Schemas or explicitly named versioned manifests plus schemas, with validator-backed positive and negative fixtures.
4. Define machine-readable API/error/cursor contracts and align section 5.
5. Require durable audit acceptance for all auditable lifecycle transitions and define staged-payload reconciliation.
6. Run focused contract/schema/transition tests and report exact results without implying runtime security validation.

F.7 remains design/specification work only. It does not authorize implementation, migration, payload storage, NLCI-007 merge, payload access, or BRAIN-OS changes.

### 22.5 Final disposition and guardrails

- Architecture direction: **acceptable in principle**.
- NLCI-008F design approval: **not granted; conditional rejection**.
- Runtime implementation approval: **not granted**.
- PR #246 must remain draft and unmerged.
- No evidence-service runtime, schema migration, payload storage/data movement, NLCI-007 merge or payload access is authorized.
- No BRAIN-OS milestone or runtime changes are authorized.
- Passing regression CI does not override the contract and security blockers above.

**Final decision: NOT APPROVED. Proceed only with NLCI-008F.7 corrective design work, then repeat independent review.**


---

## 23. NLCI-008F.7 — Lifecycle/API contract reconciliation and machine-validation closure

**Status:** Corrective design and contract-validation package recorded; independent review and CI evidence pending.  
**Reviewed baseline:** F.6 review commit `7c6e2c75a30ef7bb8863f7aa122da84d3c9639f4`.  
**Scope:** Design, schemas, fixtures and CI validation only. No runtime evidence service, database migration, payload storage, data movement, NLCI-007 merge, payload access enablement or BRAIN-OS milestone/runtime change.

### 23.1 F6-01 — One canonical lifecycle model

Rewrote sections 4, 5 and 17.4 to use the evidence and payload state machines exclusively. Removed the obsolete combined lifecycle protocol from the normative section. `payloadMode=metadata_only` is a mode, not a lifecycle state. Required-payload activation now commits evidence `active`, payload `available`, mandatory audit event, chain-head update and outbox row in one transaction. The document treats earlier review text as historical findings, not normative state definitions.

### 23.2 F6-02 — Genuine Draft 2020-12 schemas

The former `evidence-lifecycle-contract-1.0.json` is now explicitly a descriptive manifest and no longer claims to be a JSON Schema. Added genuine Draft 2020-12 schemas:
- `evidence-lifecycle-manifest-1.0.schema.json`;
- `evidence-metadata-1.0.schema.json`;
- `evidence-payload-1.0.schema.json`;
- `evidence-transition-command-1.0.schema.json`;
- `evidence-api-1.0.schema.json`.

### 23.3 F6-03 — Machine-readable API and error contracts

The API schema defines typed success/error envelopes, canonical errors, metadata-only error restrictions, a bounded `listEvidenceForTarget` request with opaque cursor, and method-specific `getEvidence`, `listEvidenceForTarget` and `getEvidenceRevision` response shapes. It encodes successful empty-list behavior and prevents metadata-only responses from carrying payload state or payload diagnostics.

### 23.4 F6-04 — Durable audit for every lifecycle transition

Every evidence and payload transition in the manifest now requires `mandatory_audit_transaction_commits`. Required-payload activation is a coupled state change committed with audit, chain head and outbox in one transaction. External ciphertext staging remains inaccessible until its audited metadata transition commits. Reconciliation is idempotent and never treats external object existence as activation.

### 23.5 F6-05 — Validation claims narrowed

Added `test/evidence-contract-validation.test.mjs`, using Ajv 8.17.1 with the Draft 2020-12 implementation and ajv-formats 3.0.1. Eleven tests cover manifest/schema validation, valid and invalid metadata/payload fixtures, transition-command shape and graph membership, transition audit requirements, atomic activation coupling, typed metadata API responses, bounded list requests and cursors, empty-list success, stale snapshots and forbidden payload diagnostics.

Added `.github/workflows/nlci-008f.yml` to run the contract tests and unchanged NLCI-001..006 regression on Node.js 22, 24 and 26. The workflow installation and test execution are **pending CI results** at the time this specification was committed. No local or CI pass is claimed here.

### 23.6 Remaining limits

- These schemas validate contract shapes; they do not implement authorization, lifecycle execution, transaction atomicity, encryption, malware scanning, retention or deletion.
- Graph membership and cross-resource activation invariants are checked by contract tests and must also be enforced by the future service implementation.
- Deployment ADRs for identity, KMS/key destruction, retention, scanning, snapshot limits, audit anchoring and operational topology remain required before implementation.
- Security, penetration, cryptographic implementation and operational tests remain unrun.

### 23.7 F.7 disposition and guardrails

F6-01 through F6-05 have corrective artifacts recorded. Their acceptance remains subject to successful CI execution and a fresh independent review. PR #246 MUST remain draft and unmerged pending that review. NLCI-008G implementation is not authorized by F.7. NLCI remains a consumer of BRAIN-OS shared services; it does not create a competing knowledge or evidence authority.

**F.7 status: corrective package committed; validation/re-review pending.**


---

## 24. NLCI-008F.8 — Independent re-review of F.7

**Reviewed revision:** F.7 corrective package, commit `f21773f6a1d8d005fe79e677b4de14d0a27b1fad`.  
**Review method:** Independent static inspection of the full design document, all five Draft 2020-12 schemas, descriptive lifecycle manifest, threat/control/test matrix, validation tests, workflow definitions, PR file set and completed workflow jobs. This review does not treat schema tests as runtime security evidence.  
**Decision:** **CONDITIONAL REJECTION — DESIGN APPROVAL NOT GRANTED; IMPLEMENTATION NOT AUTHORIZED.**

### 24.1 Findings resolved

| F.6 finding | F.8 result | Evidence |
|---|---|---|
| F6-01 — Lifecycle prose contradiction | Resolved in the normative sections | Sections 4 and 17.4 now use separate evidence and payload states; required-payload activation is defined as one audited transaction. |
| F6-02 — Manifest misrepresented as JSON Schema | Resolved | The lifecycle file is a descriptive manifest; a separate Draft 2020-12 schema validates its structure. Metadata, payload, transition-command and API schemas are separate artifacts. |
| F6-03 — Missing machine-readable metadata API/error contract | Substantially resolved | Typed metadata success/error envelopes, metadata-only error enum, get/list/revision responses, bounded list request and opaque cursor are defined and validator-tested. |
| F6-04 — Missing audit preconditions | Resolved at specification level | All 24 declared transitions carry an audit event and mandatory audit-commit precondition; required-payload activation couples both resource states with audit, chain head and outbox. |
| F6-05 — Validation claims too broad | Partially resolved | The document narrows runtime/security claims, but it still overstates what the current tests prove about graph and cross-resource invariants (F8-01 and F8-03 below). |

### 24.2 Blocking findings

#### F8-01 — High: Lifecycle graph semantics are not validated as a complete manifest

The Draft 2020-12 manifest schema validates the shape of state-machine and transition objects, but `from` and `to` are unrestricted strings. It does not enforce that transition endpoints belong to the declared state list, that terminal states have no outgoing edges, or that edges are unique.

The test suite checks those properties against the current checked-in manifest. However, it deliberately mutates a copy to an unknown destination and asserts that schema validation still succeeds. There is no negative manifest-graph validator test proving that a corrupted manifest is rejected. The separate transition helper tests one allowed and one disallowed evidence edge, but it is a test-local helper, not a complete manifest validator or runtime contract implementation. Cross-resource state names are not covered by negative cases.

**Required correction:**
- Add a reusable manifest semantic validator (or equivalent machine-checkable contract validator) that checks declared endpoints, initial/terminal membership, unique edges, terminal-state behavior and resource-specific state membership.
- Test corrupted manifest fixtures: unknown source, unknown destination, duplicate edge, undeclared initial/terminal state, outgoing terminal edge and cross-resource transition.
- Make the test fail when any such invalid manifest is supplied; do not assert that the malformed graph is acceptable merely because its JSON shape is valid.

**Acceptance:** valid manifest passes; each malformed graph fixture fails with a specific semantic validation error. Runtime implementation must apply the same transition policy rather than relying on test-only logic.

#### F8-02 — Medium: Legal-hold invariants are not enforced by the schemas

The manifest schema treats `legalHoldOverlay` as a generic object. The evidence metadata schema requires only `legalHold.active`; it accepts `active: true` without `policyRef`, `placedAt` or `placedBy`. This is weaker than the design's stated rule that placing a hold is a governed, attributable and audited policy action. There are no positive/negative fixtures for legal-hold schema behavior.

**Required correction:**
- Define the legal-hold object once as a reusable Draft 2020-12 schema and reference it from the manifest and evidence metadata schema.
- When `active=true`, require the policy reference, placement timestamp and placing principal; define whether inactive records may retain historical placement details.
- Add fixtures for valid active hold, missing each required attribution field, malformed timestamp and inactive hold.
- Keep authorization and audit-event enforcement explicitly as service-level invariants; schema validity must not be presented as proof of either.

**Acceptance:** the validator rejects incomplete active-hold metadata and accepts valid active/inactive examples consistent with the document.

#### F8-03 — High: Cross-resource activation invariants are asserted, not actually exercised

F.7 section 23.6 says cross-resource activation invariants are checked by contract tests. The current test only checks that descriptive precondition strings exist on the evidence and payload activation transitions. It does not evaluate paired evidence/payload fixtures or reject inconsistent combinations such as:
- required-payload evidence in `active` while its payload is `verified_quarantined`, `failed` or `purged`;
- payload `available` while its evidence is `pending`, `restricted`, `pending_deletion` or `deleted_tombstone`;
- mismatched `evidenceId` or `ownerScopeId` between metadata and payload;
- metadata-only evidence associated with an available payload.

The schemas validate each resource independently, so they cannot establish these cross-resource relationships by themselves. The reusable `validateEvidencePayloadPair` contract validator checks payload mode, evidence/payload IDs, owner scope and compatible lifecycle-state pairs. The future service MUST enforce these same invariants inside the transactional boundary; a test helper is not runtime enforcement.

**Required correction:**
- Add an explicit cross-resource invariant validator for paired evidence/payload records and test valid plus invalid pair fixtures.
- Check payload mode, evidence ID, owner scope, evidence lifecycle state and payload lifecycle state together.
- Correct section 23.6 to distinguish schema validation from executable pair-invariant validation until those tests exist.
- State that the same invariants must be enforced inside the future transactional service, not only in a test helper.

**Acceptance:** all listed invalid pair fixtures are rejected; only permitted lifecycle combinations pass. The validator must not infer payload availability from a reference ID alone.

### 24.3 CI and validation evidence

- NLCI-008F Evidence Contract Validation passed on Node.js 22, 24 and 26.
- In each F workflow job, both the Ajv contract-validation test step and the NLCI-001..006 regression step passed.
- NLCI-008E Read-only Knowledge Adapter workflow passed on Node.js 22, 24 and 26, including the complete E004.1P persistence suite, NLCI-008 tests and NLCI-001..006 regression.
- NLCI-008B Shared Contracts and NLCI-008D Observation Contract workflows passed on the reviewed head.
- At review time, BRAIN-OS CI's Integrated Key-Lock MVP validation had passed; its shared-core/active-milestone validation job remained in progress. This is not an evidence-service security test.
- No evidence-service runtime tests, authorization/IDOR tests, fault-injection tests, cryptographic implementation tests, malware-scanning tests, penetration tests, deployment ADRs or operational drills were run.

### 24.4 Positive architecture assessment

The following decisions remain sound:
1. BRAIN-OS remains the sole shared evidence authority; NLCI remains a metadata-only consumer.
2. Evidence metadata and payload remain separately governed resources.
3. The first implementation remains constrained to one transactional SQLite boundary for metadata lifecycle, mandatory audit ledger/head and outbox.
4. Payload ciphertext remains staged and inaccessible until audited activation.
5. The threat matrix is useful and explicitly labels security/operational verification as planned, not passed.
6. NLCI work remains isolated from BRAIN-OS runtime and milestones.

### 24.5 Required next corrective milestone

**NLCI-008F.9 — Lifecycle Graph, Legal-Hold and Cross-Resource Invariant Validation**

F.9 must resolve F8-01 through F8-03, add negative fixtures, update the F.7 validation-coverage statement and rerun the supported Node.js matrix. It remains design/specification and validation work only.

### 24.6 Final disposition and guardrails

- F.6 lifecycle/API contradictions and missing schema artifacts: **resolved at design level**.
- F.7 CI validation: **passed on Node.js 22, 24 and 26** for the focused contract and NLCI-001..006 regression jobs.
- Full lifecycle graph semantic validation: **not yet closed**.
- Legal-hold schema invariants: **not yet closed**.
- Cross-resource activation validation: **not yet closed**.
- Architecture approval: **not granted**.
- Runtime implementation approval: **not granted**.
- PR #246 MUST remain draft and unmerged.
- No evidence-service runtime, migration, payload storage/data movement, NLCI-007 merge, payload access enablement or BRAIN-OS milestone/runtime change is authorized.

**Final F.8 decision: CONDITIONAL REJECTION. Proceed only with NLCI-008F.9 corrective validation.**


---

## 25. NLCI-008F.9 — Lifecycle graph, legal-hold and cross-resource invariant validation

**Status:** Corrective contract-validation package implemented; CI and independent re-review pending.  
**Baseline:** F.8 review commit `d0b1fd67794c427e2ddb817402c09c0da17962a9`.  
**Scope:** Contract schemas, reusable semantic validators, fixtures and CI only. No evidence-service runtime, migration, payload storage, data movement, NLCI-007 merge, payload access enablement or BRAIN-OS milestone/runtime change.

### 25.1 F8-01 — Lifecycle graph semantic validation

Added `lib/evidence-contract-invariants.mjs` with reusable `validateLifecycleManifest`. It validates resource-specific declared state membership for every transition endpoint, non-empty unique state declarations, initial/terminal membership, unique edges, no outgoing edge from a terminal state, audit event presence and mandatory audit preconditions. Negative fixtures cover unknown source, unknown destination, duplicate edge, undeclared initial state, undeclared terminal state, outgoing terminal edge and a payload-state name used as an evidence transition destination.

The manifest JSON Schema continues to validate structural shape; graph semantics are explicitly validated by the reusable semantic validator. Neither mechanism implements authorization or substitutes for runtime enforcement.

### 25.2 F8-02 — Reusable legal-hold schema

Added `schemas/evidence-legal-hold-1.0.schema.json`, referenced from both the evidence metadata schema and lifecycle-manifest schema. An active hold requires `policyRef`, `placedAt` and `placedBy`; inactive holds may retain historical placement attribution. Positive and negative fixtures cover valid active/inactive holds, missing each attribution field and malformed timestamps. Authorization and audit acceptance remain service-level requirements.

### 25.3 F8-03 — Cross-resource evidence/payload validation

Added reusable `validateEvidencePayloadPair`. It checks payload mode, evidence ID, owner scope, payload reference and lifecycle compatibility. It rejects active required-payload evidence without an available payload, an available payload linked to pending/restricted/deleting/tombstoned evidence, metadata-only evidence linked to an available payload, cross-owner/cross-record links and tombstoning before payload purge. The payload graph now has explicit audited `available` ↔ `restricted` transitions, coupled to evidence restriction/reactivation. Valid pending/quarantined, active/available and metadata-only/no-payload combinations are covered.

The validator is a contract conformance aid only. The future service MUST enforce pair invariants in the same transactional boundary as lifecycle and mandatory audit commits.

### 25.4 Validation coverage and limitations

The F.7 Ajv schema tests validate JSON Schema structure and individual record shapes. F.9 adds executable semantic tests for graph integrity, legal-hold attribution and evidence/payload pair consistency. These checks do not prove authorization, database atomicity, cryptographic correctness, payload scanning, deletion, retention, audit anchoring or operational recovery. Those remain unimplemented and untested deployment/service gates.

### 25.5 F.9 disposition and guardrails

F8-01 through F8-03 have corrective code, schemas and positive/negative fixtures recorded. The payload state machine includes an explicit restricted state so a restricted evidence record cannot remain paired with a payload marked available. The focused NLCI-008F contract-validation workflow passed on Node.js 22, 24 and 26, including the NLCI-001..006 regression step on all three versions. This confirms the contract tests execute successfully; it does not constitute runtime security or implementation approval. A fresh independent review is still required before considering these findings closed. PR #246 MUST remain draft and unmerged. NLCI-008G implementation is not authorized. NLCI remains a consumer of BRAIN-OS shared services and does not create a competing knowledge or evidence authority.

**F.9 status: corrective package committed; focused contract CI passed on Node.js 22/24/26; independent re-review pending.**


---

## 26. NLCI-008F.10 — Independent re-review of F.9

**Reviewed revision:** F.9 head `0722ea5795672b9e29c192b562e959a05bc1507f`.  
**Review method:** Independent inspection of the F.9 design changes, lifecycle manifest, Draft 2020-12 schemas, semantic validators, validation fixtures, workflow definition and latest F.9 workflow run.  
**Decision:** **CONDITIONAL REJECTION — DESIGN APPROVAL NOT GRANTED; IMPLEMENTATION NOT AUTHORIZED.**

### 26.1 F.9 CI result

The latest F.9 workflow run `49662729474` completed with failure on Node.js 22, 24 and 26. In all three jobs, the contract suite reported 14 passing tests and one failing test; the NLCI-001..006 regression step was skipped because the preceding contract-test step failed.

The failing fixture is the valid restricted-evidence/restricted-payload pair in `evidence-contract-validation.test.mjs`. The implementation declares `restricted` as a valid evidence state and the payload schema/manifest also declare `restricted`, but `validateEvidencePayloadPair` omits `restricted` from its local `payloadStates` set. It therefore rejects a pair that the canonical contract explicitly permits. This is a validator defect, not an environment or Node-version issue.

### 26.2 Blocking findings

#### F10-01 — High: Pair validator rejects a canonical restricted payload state

The canonical payload schema and lifecycle manifest include `restricted`, and the compatibility map permits restricted evidence with restricted payload. The validator's payload-state allow-list does not include that state, making the corresponding positive fixture fail on every supported Node version.

**Required correction:**
- Derive the validator's state allow-lists from the canonical manifest, or otherwise ensure a single source of truth.
- Include every declared payload state, including `restricted`.
- Add a parity assertion that every manifest state is accepted by the semantic validator's state vocabulary.
- Rerun the complete F workflow and unchanged NLCI-001..006 regression on Node.js 22, 24 and 26.

**Acceptance:** the restricted/restricted pair passes; unknown payload states still fail; all three matrix jobs and regression steps pass.

#### F10-02 — High: Legal-hold enforcement is not closed across all purge transitions

The manifest correctly requires `legal_hold_inactive` for `purge_pending -> crypto_erased`, `purge_pending -> purged` and `restricted -> purge_pending`. However, the `crypto_erased -> purged` transition does not include that precondition. A hold may be active when physical copy removal/expiry is completed, so the final purge transition must not rely on an earlier check alone.

The pair validator also does not evaluate the evidence legal-hold overlay against payload purge/tombstone states. The legal-hold schema validates attribution shape, but it does not enforce lifecycle behavior.

**Required correction:**
- Require a current, transactionally checked inactive legal hold on every transition that completes physical purge or tombstoning, including `crypto_erased -> purged`.
- Define how a hold placed concurrently with deletion/purge is serialized against the final purge transaction.
- Add executable negative fixtures proving that an active hold blocks payload crypto-erasure, physical purge and evidence tombstoning, including the `crypto_erased -> purged` edge.
- Keep the service-level authorization and transaction requirement explicit; a descriptive precondition string alone is not enforcement.

**Acceptance:** no purge-completion or tombstone transition can commit while a legal hold is active, including under concurrent hold placement.

#### F10-03 — Medium: Semantic validator can drift from the canonical manifest

The pair validator duplicates evidence and payload state vocabularies in hard-coded sets rather than consuming the manifest. F10-01 demonstrates the resulting drift. Future state additions can silently produce inconsistent behavior even when the JSON Schema and manifest are correct.

**Required correction:**
- Pass the validated manifest into the pair validator or construct a validated immutable validator from it.
- Validate that all manifest-declared states have explicit compatibility behavior, and reject incomplete compatibility tables.
- Add tests that introduce a new manifest state without a compatibility rule and prove validator construction fails closed.

**Acceptance:** there is one authoritative state vocabulary; missing or inconsistent pair rules are detected before validation is used.

### 26.3 Findings substantially addressed

- F8-01 lifecycle graph validation: reusable semantic validator and negative fixtures are present. It checks declared endpoints, unique edges, initial/terminal membership, terminal outgoing edges and mandatory audit requirements.
- F8-02 legal-hold schema attribution: reusable Draft 2020-12 schema is referenced by metadata and manifest schemas; active-hold attribution fixtures are present.
- F8-03 evidence/payload pair validation: paired-record checks and negative fixtures are present, but the canonical restricted-state regression in F10-01 prevents acceptance.
- The metadata/payload separation, NLCI metadata-only boundary and single SQLite transaction design remain sound at the proposal level.

### 26.4 Validation and security limits

- Latest F.9 focused contract workflow: **failed** on Node.js 22/24/26 (14 passed, 1 failed in each job).
- NLCI-001..006 regression in that latest run: **skipped** after the contract test failure.
- No evidence-service runtime, authorization, concurrency/fault-injection, cryptographic implementation, malware scanning, penetration, backup/restore or operational tests were run.
- Schema/semantic contract tests do not establish transactional or security enforcement.

### 26.5 Required next corrective milestone

**NLCI-008F.11 — Canonical State-Source Alignment and Legal-Hold Purge Enforcement**

F.11 must resolve F10-01 through F10-03, add the missing legal-hold/purge concurrency cases, and produce a clean Node.js 22/24/26 run before another independent review.

### 26.6 Final disposition and guardrails

- F.9 architecture direction: **retained as a viable proposal**.
- F.9 contract validation: **failed on all three supported Node versions**.
- Legal-hold purge enforcement: **not closed**.
- Architecture/security approval: **not granted**.
- Runtime implementation approval: **not granted**.
- PR #246 MUST remain draft and unmerged.
- No evidence-service runtime, schema migration, payload storage/data movement, NLCI-007 merge, payload access enablement or BRAIN-OS milestone/runtime change is authorized.

**Final F.10 decision: CONDITIONAL REJECTION. Proceed only with NLCI-008F.11 corrective validation.**


---

## 27. NLCI-008F.11 — Canonical state-source alignment and legal-hold purge enforcement

**Status:** Corrective contract package committed; focused contract CI passed on Node.js 22, 24 and 26.  
**Baseline:** F.10 review commit `115cc3e379e79169c9079acd9fa35b3c70dff52e`.  
**Scope:** Contract manifest, semantic validators, negative/positive fixtures and documentation only. No runtime service, schema migration, payload storage, data movement, NLCI-007 merge, payload access enablement or BRAIN-OS milestone/runtime change.

### 27.1 F10-01 and F10-03 — Canonical state-source alignment

Replaced the standalone hard-coded state allow-lists in the pair validator with `createEvidencePayloadPairValidator(manifest)`. The factory first validates the lifecycle manifest, then derives evidence and payload state vocabularies from it and checks that every declared state has an explicit v1 compatibility rule. A newly declared evidence or payload state without a corresponding compatibility rule fails closed during validator construction. This prevents a valid schema/manifest state from silently diverging from the executable pair rules.

The explicit v1 compatibility matrix remains a policy table, not a second state vocabulary. The validator uses manifest state declarations for membership and the compatibility matrix only for permitted pairings. The restricted/restricted pair is explicitly accepted; unknown states remain rejected.

### 27.2 F10-02 — Legal-hold purge and tombstone enforcement

Added a mandatory precondition to every payload transition that completes key destruction or physical purge and to evidence tombstoning: `legal_hold_inactive` plus `legal_hold_rechecked_against_expected_evidence_revision_inside_same_sqlite_write_transaction`.

Added `validateEvidenceLifecycleTransition` to validate destructive transitions against a current evidence snapshot, require an explicitly inactive hold, compare the caller's expected evidence revision with the current evidence revision, and require a required payload to be purged before evidence tombstoning. The pair validator rejects active-hold records paired with crypto-erased/purged payloads or tombstoned evidence.

The concurrency rule is explicit: hold placement/clearing and destructive lifecycle commits must serialize through the same evidence-row revision and SQLite write transaction. The destructive operation must compare-and-swap the expected evidence revision and re-read the hold inside that transaction. If a hold is placed first, purge fails; if purge commits first, a later hold request must follow the policy for an already-purged/tombstoned record and cannot retroactively expose or restore payload. A stale revision must fail closed and require a fresh read/retry. This is a contract requirement; no database transaction implementation or concurrency/fault-injection test is claimed.

### 27.3 Added validation fixtures

Added tests for:
- restricted evidence paired with restricted payload;
- parity between manifest-declared states and the validator's state vocabulary;
- unknown future evidence/payload states without compatibility rules;
- active holds blocking crypto-erasure, physical purge and tombstoning;
- stale evidence revision rejection after a hold change;
- successful destructive transition only with a fresh inactive hold and matching evidence revision;
- rejection of manifest purge edges missing the transactional hold-recheck precondition.

### 27.4 Validation limits and guardrails

These checks validate contract behavior only. They do not prove SQLite locking, transaction atomicity, authorization, cryptographic erasure, physical deletion, backup cleanup or race freedom in a running service. The future service must execute hold recheck, expected-revision comparison, lifecycle change and mandatory audit acceptance in the same write transaction. PR #246 remains draft and unmerged pending clean CI and another independent review. No NLCI-008G implementation is authorized.

**F.11 status: corrective artifacts committed; focused contract validation and unchanged NLCI-001..006 regression passed on Node.js 22/24/26; independent review pending.**


## 28. NLCI-008F.12 — Independent re-review of F.11

**Review baseline:** `079ecd16c48fad6d63662d9346c7dd9209ac08cd`.  
**PR:** #246.  
**Disposition:** **Conditional rejection — architecture approval is not granted; implementation remains unauthorized.**

### 28.1 Verification performed

Reviewed the F.11 lifecycle manifest, Draft 2020-12 schemas, semantic validators, test fixtures, threat/control matrix, design sections 4–27, PR changed-file set and latest F.11 workflow run.

- Latest F.11 focused workflow run `49664948214`: Node.js 22, 24 and 26 all passed.
- The focused evidence-contract tests and unchanged NLCI-001..006 regression passed on all three versions.
- PR #246 is open, draft and unmerged.
- No runtime service, database transaction, authorization, cryptographic, backup/deletion, race/fault-injection or penetration tests were run. CI success is contract validation only.

### 28.2 F.10 findings re-review

- **F10-01 — Canonical state membership:** Resolved at contract level. The factory reads state membership from the manifest and rejects missing compatibility rules.
- **F10-02 — Legal-hold purge enforcement:** Partially resolved. Completion transitions check an inactive hold and expected evidence revision, but purge-request/queue semantics are not consistently defined or validated (see F12-02).
- **F10-03 — Duplicated state vocabulary:** Substantially resolved. The compatibility matrix remains explicit policy, while membership is manifest-derived; missing future-state rules fail closed.

### 28.3 New blocking findings

**F12-01 — High: Destructive transition validation does not bind the payload to the evidence snapshot.**

`validateEvidenceLifecycleTransition` checks the payload's source state, but for payload crypto-erasure/purge it does not verify that the supplied payload's `evidenceId`, `ownerScopeId` and `payloadId` match the supplied evidence snapshot's `evidenceId`, `ownerScopeId` and `payloadRef`. The evidence-tombstone path only checks that the supplied payload state is `purged`; it likewise does not verify identity or owner scope. The helper also does not invoke the pair validator.

Consequently, a purged payload belonging to another evidence record or owner scope could satisfy the contract helper's tombstone check if passed alongside the target evidence snapshot. The separate pair validator has identity checks, but the destructive-transition validator does not compose it, and the tests do not cover this path.

**Required correction:** Bind every payload destructive transition to the exact evidence/payload pair and owner scope; reject missing/mismatched IDs and revisions; require the tombstone path to validate the same pair. Add negative tests for wrong evidence ID, owner scope and payload ID on crypto-erasure, purge completion and tombstoning. Ensure the future transactional service enforces the same checks inside the write transaction.

**F12-02 — High: Legal-hold behavior at purge initiation is ambiguous and inconsistently specified.**

The manifest contains multiple transitions into `purge_pending`. Some have no legal-hold precondition; the `restricted -> purge_pending` edge uses `legalHold_inactive` (different spelling from the canonical `legal_hold_inactive`). The semantic validator only enforces hold checks for transitions whose destination is `crypto_erased`, `purged` or `deleted_tombstone`. It therefore does not detect the inconsistent purge-request edges.

The design says an active hold blocks purge, but does not normatively distinguish (a) recording a deletion request/queue item while held from (b) scheduling or beginning purge work. The current edge side effects can be read as starting cleanup before the hold is cleared.

**Required correction:** Define whether a held record may enter a queued deletion state while all destructive work remains blocked, or whether purge-request transitions themselves require an inactive hold. Use one canonical precondition vocabulary. If requests may be queued under hold, specify a non-executable blocked/queued state or equivalent worker gate, prohibit key/ciphertext deletion and cleanup side effects until a fresh transactional hold check passes, and test every transition into `purge_pending` with active and inactive holds. The manifest validator must enforce the selected rule.

### 28.4 Positive findings and remaining limits

- Manifest-derived state membership and explicit compatibility coverage are sound design improvements.
- Restricted/restricted pairing is covered.
- Completion-time legal-hold checks and expected-revision checks are materially improved.
- Existing NLCI regression and contract CI are green on the latest F.11 head.
- The design's single-SQLite transactional boundary remains a reasonable v1.0 constraint, but has not been implemented or operationally verified.

### 28.5 Required next milestone

**NLCI-008F.13 — Destructive Pair Binding and Purge/Hold Semantics Closure.**

F.13 must resolve F12-01 and F12-02, add the specified negative/positive tests, rerun the complete Node.js 22/24/26 contract and NLCI regression matrix, and then undergo another independent review.

### 28.6 Final guardrails

- PR #246 remains draft and unmerged.
- No architecture approval and no NLCI-008G implementation authorization.
- No NLCI-007 merge, evidence service runtime, schema migration, payload storage/data movement, payload access enablement or BRAIN-OS milestone/runtime changes.
- A later design approval will not itself authorize implementation; obtain separate explicit user approval.


## 29. NLCI-008F.13 — Destructive pair binding and purge/hold semantics closure

**Status:** Corrective contract package committed; F.13 focused contract validation and unchanged NLCI-001..006 regression passed on Node.js 22, 24 and 26.  
**Baseline:** F.12 review commit `5dbd582ec56648c2de30b9e794faf46910a43041`.  
**Scope:** Contract manifest, semantic validators, tests and documentation only. No runtime evidence service, schema migration, payload storage/data movement, NLCI-007 merge, payload access enablement or BRAIN-OS milestone/runtime changes.

### 29.1 F12-01 — Bind destructive transitions to the exact evidence/payload pair

The destructive transition validator now composes the canonical manifest-backed pair validator. Payload crypto-erasure and purge completion require:
- an evidence snapshot and payload snapshot;
- exact evidence ID and owner-scope equality;
- payload ID equal to the evidence payload reference;
- a matching expected evidence revision;
- a matching expected payload revision for payload destructive transitions;
- a valid lifecycle pair at the transition boundary.

Required-payload evidence tombstoning requires the same identity/scope/reference checks and a purged payload. Metadata-only tombstoning remains valid without a payload record. The future service must enforce these checks in the same transactional write that rechecks legal hold and commits the lifecycle/audit update.

### 29.2 F12-02 — Queue deletion requests without starting destructive work under a hold

The v1.0 policy explicitly allows a deletion/cleanup request to be recorded while a legal hold is active, but only as a **non-executable queue request**. Entering evidence `pending_deletion` or payload `purge_pending`:
- denies payload release;
- records a durable, audited, non-executable queue request;
- performs no key destruction, ciphertext deletion, staging cleanup, replica/backup reconciliation or other destructive cleanup;
- does not authorize a worker to begin purge.

Every queue transition uses the same canonical precondition:
`deletion_request_is_non_executable_while_legal_hold_active_and_worker_must_recheck_hold_before_destructive_work`.

Every such transition uses the single side-effect marker:
`enqueue_non_executable_purge_request_only_no_key_or_ciphertext_deletion`
(and denies payload release). The semantic manifest validator rejects missing gates or destructive queue side effects. A worker may execute only after it re-reads the evidence record and confirms the hold is explicitly inactive, the expected evidence revision is current, and the check/lifecycle/audit operation are committed in the same SQLite write transaction. Completion transitions retain the existing `legal_hold_inactive` and expected-revision recheck requirements.

### 29.3 Validation added

Added tests for mismatched evidence IDs, owner scopes and payload references on payload crypto-erasure and evidence tombstoning; missing/stale evidence and payload revisions; required-payload versus metadata-only tombstone behavior; all manifest transitions into deletion/purge queue states; active-hold queueing without destructive side effects; and rejection of a malformed queue edge.

### 29.4 Limits and guardrails

These are contract validators and fixtures, not a running evidence service. They do not prove transaction atomicity, authorization, SQLite concurrency, worker isolation, key destruction, physical deletion, backup cleanup or race freedom. The service must recheck the legal hold and both revisions within the same transactional boundary before destructive work. PR #246 remains draft and unmerged pending independent review. No NLCI-008G implementation is authorized.


### 29.5 F.13 CI result

Latest F.13 validation commit before this documentation-only status update: `66267ad4a4f30fb24bee85edcd7b95050ae684c4`. Workflow run `49724622045` completed successfully:
- Node.js 22: passed.
- Node.js 24: passed.
- Node.js 26: passed.
- Focused evidence-contract validation passed on all three versions.
- Unchanged NLCI-001..006 regression passed on all three versions (70/70 each).

This remains contract-level automated validation only. It is not evidence of runtime authorization, SQLite transaction atomicity, race safety, cryptographic deletion or operational security.



## 30. NLCI-008F.14 — Independent re-review of F.13

**Review baseline:** `2a1fb28a87cd952f7e68386aef45f95d134135d2`.  
**PR:** #246.  
**Disposition:** **Conditional rejection — architecture approval is not granted; implementation remains unauthorized.**

### 30.1 Verification performed

Reviewed the F.13 semantic validators, lifecycle manifest, evidence/payload/API schemas, contract tests, threat/control matrix, design sections 1–29, PR changed-file set and latest F.13 workflow run.

- Latest head at review: `2a1fb28a87cd952f7e68386aef45f95d134135d2`.
- Workflow run `49724707478`: evidence-contract validation and unchanged NLCI-001..006 regression passed on Node.js 22, 24 and 26.
- All 13 changed files remain within the NLCI-008 design/contracts/workflow scope.
- PR #246 is open, draft and unmerged.
- No runtime evidence service, transactional SQLite implementation, authorization, cryptographic deletion, concurrency/fault-injection, malware scanning, penetration or operational tests were run.

### 30.2 F.12 findings re-review

- **F12-01 — Destructive pair binding:** Resolved at contract-helper level. Destructive payload transitions now check evidence ID, owner scope, payload reference, evidence revision and payload revision; required-payload tombstoning checks the exact pair and requires a purged payload. The metadata-only tombstone path is separately handled.
- **F12-02 — Purge request and hold semantics:** Partially resolved. The manifest now consistently labels queue requests non-executable under a hold and uses a common queue precondition/side-effect marker. However, the validator does not yet enforce the full queue contract or the resulting cross-resource state pair (see F14-01 and F14-02).

### 30.3 New blocking findings

**F14-01 — High: Queue transitions validate the pre-transition pair, not the resulting evidence/payload pair or atomic coupling.**

`validateEvidenceLifecycleTransition` validates the supplied current pair before accepting a queue transition. It does not construct and validate the post-transition pair, nor require a coordinated transition of both resources.

The current compatibility matrix allows:
- evidence `active` only with payload `available`;
- evidence `pending_deletion` with payload `purge_pending`, `crypto_erased` or `purged`.

But the tests explicitly accept a payload-only `available -> purge_pending` transition while the evidence snapshot remains `active`. The resulting pair (`active`, `purge_pending`) is incompatible. Conversely, an evidence-only `active -> pending_deletion` transition while its payload remains `available` also produces an incompatible pair. The manifest lists these as separate edges, but the transition validator does not require them to commit as one coordinated pair transition.

**Required correction:**
1. Define one atomic queue operation for required-payload evidence that moves evidence `active/restricted/pending/failed` and its payload into the appropriate deletion/purge states together, or explicitly revise the compatibility policy to define safe intermediate pairs.
2. Validate the post-transition pair, not only the current pair.
3. Ensure evidence state, payload state, non-executable queue item, mandatory audit event and outbox are committed in the same transaction where required.
4. Add tests proving both one-sided transitions are rejected and the valid coordinated transition succeeds, including held and unheld cases.

**F14-02 — Medium: Queue safety validator does not enforce payload-release denial or an exact side-effect allow-list.**

The manifest validator checks for the non-executable queue marker and rejects side-effect strings matching a limited destructive-keyword regular expression. It does not require `deny_payload_release`. It can therefore accept a queue edge after that denial marker is removed. It also does not reject every unapproved side effect that could dispatch or activate work without containing one of the checked keywords. The current tests assert the existing manifest's side-effect array, but do not mutate it to prove the semantic validator rejects missing release denial or an unapproved worker-dispatch effect.

**Required correction:**
1. Require `deny_payload_release` on every evidence and payload queue transition.
2. Enforce an explicit allow-list (or exact canonical side-effect set), rather than relying on keyword matching.
3. Make `validateEvidenceLifecycleTransition` enforce those same conditions for the selected edge.
4. Add negative tests that remove `deny_payload_release`, add a worker-dispatch/activation side effect, and add an unrecognized side effect.

### 30.4 Positive findings and remaining limits

- Exact evidence/payload identity, owner-scope and revision binding is materially improved.
- Active-hold deletion requests are now described as non-executable queue requests; destructive completion still requires an explicitly inactive hold and revision recheck.
- The Node.js 22/24/26 contract and unchanged NLCI regression matrix is green at the reviewed head.
- The single-SQLite transaction boundary remains a sensible v1.0 design constraint, but it is not implemented or operationally verified.
- F.13 CI validates schemas and contract helper behavior only; it does not prove service-level transaction atomicity, release denial, worker isolation or race safety.

### 30.5 Required next corrective milestone

**NLCI-008F.15 — Atomic Cross-Resource Queue Transitions and Enforced Queue Safety.**

F.15 must resolve F14-01 and F14-02, add positive/negative tests for resulting state pairs and exact queue side effects, rerun the Node.js 22/24/26 contract and unchanged NLCI regression matrix, and then undergo another independent review.

### 30.6 Final guardrails

- PR #246 remains draft and unmerged.
- Architecture/security approval is not granted.
- No NLCI-008G runtime implementation is authorized.
- No evidence service runtime, schema migration, payload storage/data movement, NLCI-007 merge, payload access enablement or BRAIN-OS milestone/runtime changes are authorized.
- Even a later design approval will not itself authorize implementation; separate explicit user approval is required.

**Final F.14 decision: CONDITIONAL REJECTION. Proceed only with NLCI-008F.15 corrective closure.**


## 31. NLCI-008F.15 — Atomic cross-resource queue transitions and enforced queue safety

**Status:** Corrective contract package committed; validation pending.  
**Baseline:** F.14 review commit `d910a11e634bde83a5dda0f39cd66abf51ea5409`.  
**Scope:** Lifecycle manifest, contract semantic validators, tests and design documentation only.

### 31.1 F14-01 — Require one coordinated required-payload queue operation

Every required-payload deletion request is represented as one operation containing both the evidence transition to `pending_deletion` and the payload transition to `purge_pending`. The caller must provide the counterpart transition. The validator checks both manifest edges, both source states, evidence and payload revisions, exact record/scope/reference binding, and the resulting pair after applying both target states. A one-sided transition is rejected. Metadata-only evidence remains an evidence-only queue operation.

The future service must execute the paired state changes, non-executable queue record, mandatory audit ledger update and transactional outbox in one SQLite write transaction. The contract helper does not implement that transaction.

### 31.2 F14-02 — Enforce the exact queue side-effect allow-list

Every queue edge must contain exactly `deny_payload_release` and `enqueue_non_executable_purge_request_only_no_key_or_ciphertext_deletion`. The semantic manifest and selected-transition validators reject missing release denial, worker dispatch, extra/unrecognised side effects, and missing atomic queue precondition.

### 31.3 Validation added

Added positive cases for held and unheld coordinated queue operations, pending/staged and restricted/restricted pairs, and metadata-only evidence queueing. Added negative cases for payload-only and evidence-only required-payload queueing, invalid resulting pairs, missing release denial, worker dispatch, unrecognised side effects and missing atomic precondition.

### 31.4 Limits

This is contract-level validation only. It does not prove a running SQLite transaction, audit/outbox atomicity, worker non-execution, release denial at runtime, authorization, race safety, key destruction or physical deletion. PR #246 remains draft/unmerged; no NLCI-008G implementation is authorized.


### 31.5 F.15 CI result

The F.15 code, manifest and test commit passed workflow run `49725811072`:
- Evidence contract validation: Node.js 22, 24 and 26 all passed.
- NLCI-001..006 unchanged regression: passed in the same F workflow matrix.

Related compatibility workflows on the same corrective revision also passed:
- NLCI-008E knowledge adapter: Node.js 22, 24 and 26 (run `49725810877`).
- NLCI-008B shared contracts: Node.js 22, 24 and 26 (run `49725810848`).
- NLCI-008D observation contract: Node.js 22, 24 and 26 (run `49725811019`).

BRAIN-OS CI run `49725810928` was still executing at the time this record was written. No BRAIN-OS files were changed by F.15. Passing contract CI does not establish runtime transaction atomicity, authorization, worker isolation, release denial, cryptographic deletion or operational security.


## 32. NLCI-008F.16 — Independent re-review of F.15

**Decision: APPROVED at the architecture/contract-design level.**  
**Runtime implementation: NOT APPROVED by this review.**  
**PR disposition: remain draft and unmerged pending the user's explicit decision.**

### 32.1 Review baseline

Reviewed the F.15 branch artifacts on PR #246:
- `nlci/008/lib/evidence-contract-invariants.mjs`
- `nlci/008/schemas/evidence-lifecycle-contract-1.0.json`
- `nlci/008/test/evidence-contract-validation.test.mjs`
- `nlci/008/NLCI-008F-EVIDENCE-SERVICE-DESIGN.md`
- F.15 CI run `49725918444`, including Node.js 22, 24 and 26 and unchanged NLCI-001..006 regression.
- PR changed-file set and current draft/unmerged state.

### 32.2 F14-01 — Atomic cross-resource queue transition

**Resolved at contract level.**
- Required-payload queue requests require the opposite resource transition as an explicit counterpart.
- Both manifest edges must exist and carry the canonical legal-hold gate, atomic-queue precondition and exact queue side-effect allow-list.
- Both source states are checked against the supplied evidence and payload snapshots.
- Evidence revision and payload revision are both required and compared with the supplied snapshots.
- The resulting evidence/payload pair is validated after applying both target states.
- Required-payload evidence-only and payload-only queue requests are rejected.
- Metadata-only evidence remains an evidence-only path.
- The tested cases cover active/available, pending/staged and restricted/restricted pairs; the manifest semantic validator checks every edge entering either queue target.

### 32.3 F14-02 — Enforced non-executable queue safety

**Resolved at contract level.**
- Queue edges require exactly `deny_payload_release` and `enqueue_non_executable_purge_request_only_no_key_or_ciphertext_deletion`.
- Missing release denial, worker dispatch and any additional side effect are rejected by the semantic manifest validator.
- The selected-transition validator checks the same exact allow-list for both primary and counterpart edges.
- Both queue edges require the canonical active-hold/non-executable gate and atomic queue precondition.
- Active legal holds may be recorded as deletion requests, but the queue contract does not authorize destructive work.

### 32.4 Validation and compatibility

F.15 workflow `49725918444` passed on Node.js 22, 24 and 26. The schema/contract test step and unchanged NLCI-001..006 regression passed in all three jobs. Related NLCI-008B, 008D and 008E workflows also passed on the same corrective revision. BRAIN-OS CI run `49725810928` ended with its two active validation jobs cancelled (the other three checks were skipped); it is not a passing BRAIN-OS CI result. F.15 made no BRAIN-OS source changes.

### 32.5 Residual implementation boundary — not a design blocker

The validator proves that a proposed pair of queue transitions is contract-valid; it does not itself execute a combined transaction. The string precondition and paired-transition argument cannot guarantee runtime atomicity. Before implementation can be approved, the service must:
1. Apply evidence and payload state changes, the non-executable queue record, mandatory audit ledger/head update and transactional outbox in one SQLite write transaction.
2. Roll back all of them together on any failure.
3. Re-check the legal hold and both expected revisions in the same transaction used to accept the queue request.
4. Ensure no worker can observe/execute a partial request and that release denial is enforced at the authorization/data-access boundary.
5. Supply transaction, rollback, concurrent-request, hold-race, audit-failure and worker-isolation tests.

These are explicit runtime acceptance gates, not claims satisfied by F.15 contract CI.

### 32.6 Final disposition

F.15 closes both F.14 findings at the architecture/contract-design level. No additional F.15 corrective milestone is required. The design review is approved, but this is not approval to implement, mark PR #246 ready, merge PR #246, migrate NLCI-006/007 data, enable payload access or change any BRAIN-OS milestone. Any NLCI-008G runtime implementation requires a separate explicit user authorization and its own security/architecture review.
