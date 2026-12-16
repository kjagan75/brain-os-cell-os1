# NLCI-008F Threat / Control / Test Traceability Matrix

**Status:** Planned verification only. Every test and operational artifact below is **planned—not run**. No control is represented as implemented or passed.

| ID | Threat / protected asset | Required control | Responsible component / accountable owner role | Planned verification evidence | Residual-risk disposition |
|---|---|---|---|---|---|
| T01 | Unauthorized metadata discovery / confidentiality | Server-derived identity, target authorization, non-disclosing lookup | API gateway + evidence service / Security owner | Get/list authorization matrix; enumeration/error tests | Security owner must accept residual timing leakage |
| T02 | IDOR / cross-owner association / integrity | Immutable owner scope; registered targets; scope check on every operation | Evidence service / BRAIN-OS data owner | Forged owner, cross-owner target and cursor tests | No cross-owner sharing in v1.0 |
| T03 | Compromised NLCI workload / payload confidentiality | Metadata-only capability; no storage or KMS credentials | NLCI adapter + evidence gateway / NLCI security owner | Integration test proving payload APIs and storage paths inaccessible | No payload capability for NLCI in this milestone |
| T04 | AEAD, AAD, nonce or ciphertext tampering / payload integrity | Unique DEK per payload revision; nonce uniqueness; AAD binding; fail closed | Payload service + KMS / Cryptography owner | Ciphertext, tag, nonce, AAD and wrapped-key tamper tests | Cryptographic design review required before release |
| T05 | Provisional plaintext release / confidentiality | Isolated quarantine; release only after final tag, digest, length and scan checks | Decryption worker / Security engineering owner | Tampered-final-tag test proving zero bytes reach caller, scanner or parser | No streaming plaintext release |
| T06 | Audit loss, fork, tampering or anchor outage / accountability | Atomic metadata+audit transaction; serialized chain head; immutable external anchors; bounded outage | Audit writer + operations / Audit control owner | Crash-point fault injection, fork/tamper detection, anchor outage/recovery drill | Deployment must set backlog and fail-closed thresholds |
| T07 | Idempotency race or digest oracle / integrity and privacy | Caller/scope/request-bound keyed fingerprint; unique transactional claim; no fingerprint disclosure | Evidence service / Application security owner | Same/different request, concurrent retry, key rotation and expiry tests | Exactly-once guarantee ends at published expiry |
| T08 | Cursor tampering, replay or authorization revocation / confidentiality | Authenticated opaque cursor; server-side manifest; fresh authorization; expiry | Query service / Data access owner | Cursor tamper, cross-owner replay, revocation, restart and expiry tests | Snapshot limits are deployment ADR values |
| T09 | Retention/legal-hold bypass / privacy and deletion correctness | Versioned retention class; hold overlay; dual control; deletion state machine | Governance + deletion worker / Data governance owner | Hold placement/clear, purge block, policy update and tombstone tests | Jurisdiction-specific retention requires legal approval |
| T10 | Backup restore resurrects deleted payload / confidentiality | Per-payload key destruction across backup/DR copies; restore verification | KMS + backup operations / Key custodian | Restore drill proving deleted DEK cannot be recovered | Depends on selected KMS and backup retention |
| T11 | Malicious media, parser exploit or malware / service integrity | Type/signature validation; isolated no-egress scanner; authenticated quarantine input | Ingest/scanning worker / Platform security owner | Malformed media corpus, malware test fixtures, sandbox escape controls | Scanner coverage/false negatives explicitly accepted by security |
| T12 | Oversize payload, listing abuse or resource exhaustion / availability | Pre-buffer size limits, bounded pages/snapshots, quotas, backpressure and rate limits | API + storage service / SRE owner | Oversize, concurrency, quota, load and cleanup tests | Limits and SLOs require deployment ADR |
| T13 | Key compromise or KMS outage / confidentiality and availability | Separate key admin; rotation/revocation; fail closed; no plaintext fallback | KMS integration / Key custodian | KMS unavailable, revoked key, rotation and recovery rehearsal | Provider-specific controls require KMS review |
| T14 | Audit/log/temp-file leakage / confidentiality | No payload or secrets in logs; encrypted quarantine; restricted audit fields | All service components / Privacy and security owners | Log/trace scan, temp-file permission and crash-cleanup tests | Operational monitoring must be continuously reviewed |
| T15 | Separate-store inconsistency / lifecycle correctness | Initial v1.0 requires one transactional SQLite boundary for metadata, audit ledger/head and outbox; payload remains staged until activation transaction | Metadata service + audit writer / Architecture owner | Transaction rollback/crash/retry tests; prove no active record without durable audit | Cross-database audit transaction prohibited in v1.0 |

## Required ownership rule

Each owner role must be assigned to a named accountable team or approved role in the deployment ADR before implementation. If a control cannot be verified, the residual risk must be explicitly accepted by the designated security/architecture authority or the affected capability remains disabled.

## Evidence status

- Threat/control mappings: specified.
- Automated security tests: planned, not run.
- Penetration testing: not run.
- KMS/identity/backup operational drills: not run.
- Production control owners and residual-risk acceptances: pending deployment ADR and formal review.
