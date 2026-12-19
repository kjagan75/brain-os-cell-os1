# E004.3 — Evidence and Provenance

## Objective
Provide durable, integrity-checkable evidence objects and explicit links from evidence to knowledge records and semantic relations. Keep source provenance distinct from epistemic status and confidence.

## Implemented first slice
- SQLite evidence ledger shares the existing E004.1P database and requires its knowledge_records and knowledge_relations tables.
- Each evidence object stores a stable ID, source type/reference, capture and record timestamps, media type, bounded UTF-8 text payload, metadata and computed SHA-256 digest.
- Evidence payloads and evidence links are append-only, enforced by SQLite triggers rather than API convention alone.
- Explicit many-to-many links attach evidence to knowledge records and semantic relations, with a caller-supplied role.
- Verification recomputes SHA-256 from the stored or caller-supplied content; mismatches are reported, not silently repaired.
- Foreign keys prevent dangling links. WAL and synchronous FULL match the existing local persistence durability settings.

## Validation
Dedicated tests cover hashing, successful and failed verification, persistence across close/reopen, knowledge/relation attachment, legacy-reference adoption and strict preflight, idempotency, invalid source/timestamp, 1 MiB payload limit, duplicate IDs/links, dangling targets, defensive copies, database-enforced immutability and missing prerequisite schema.

Run `npm --prefix e0041p test` or root `npm run test:e0041p`.

## Explicit limitations
- This is an append-only evidence registry, not a source-authenticity oracle. A digest proves byte consistency against the stored digest, not that the source claim is true or trustworthy.
- The initial payload contract is UTF-8 text up to 1 MiB. Binary/large artifacts remain external; the ledger stores their reference and metadata, not their bytes.
- Source references are identifiers/locators; this stage does not fetch URLs, authenticate publishers, validate signatures or independently retrieve GitHub artifacts.
- Added a safe adoption adapter for legacy E004.2 evidenceRefs. It links only references resolving to registered evidence, reports unresolved references, supports strict preflight without partial writes, and is idempotent. The CIV-001 seeded refs remain unresolved until actual source payloads are registered.
- The ledger records evidence and links but does not itself promote knowledge to validated status or decide whether evidence supports a claim.
- Multi-process contention, backup/restore and tamper-evident audit chaining beyond per-object SHA-256 require further validation.

## Acceptance status
Implementation slice is ready for exact-head CI and independent review. E004.3 is not closed until the complete E004.3 acceptance suite, migration/adoption checks and independent review pass.

## Standing merge delegation and end-to-end execution protocol — 2026-12-19

**State: ACTIVE — standing project-owner delegation.**

The user has delegated routine pull-request merge execution to the BRAIN-OS assistant. Do not request separate user approval for each merge. This delegation applies to PRs within the already-authorised BRAIN-OS roadmap and scope; it is not permission to bypass engineering, security, CI, branch-protection or milestone gates, or to expand scope into a later milestone.

### Mandatory end-to-end steps for every change
1. **Select the next authorised work item.** Read the canonical roadmap and tracker; confirm prerequisites, dependencies, exclusions and current milestone. Do not restart completed work or cross a milestone boundary without its gate.
2. **Inspect before editing.** Read current main, relevant implementation, tests, schemas/migrations, prior evidence and open PRs. Record a start checkpoint with branch, starting HEAD, objective, scope and acceptance criteria.
3. **Isolate the change.** Create/use a milestone-specific branch based on current main; keep the diff limited to the approved scope. Preserve unrelated work. Never commit directly to main as a shortcut.
4. **Implement and test iteratively.** Add/adjust tests for each demonstrated defect or acceptance gap. Run focused tests, the relevant package suite, and required integration/regression tests. Fix failures before proceeding; do not weaken assertions merely to obtain a pass.
5. **Update solution and tracking.** Maintain the milestone plan and canonical tracker with implementation decisions, changed paths, test commands/counts, exact commit SHA, workflow/run/job IDs, artifact identifiers/hashes, limitations, unresolved risks and next action. Clearly distinguish verified facts, skipped jobs, unverified claims and assumptions.
6. **Open a reviewable PR.** Target main unless the roadmap explicitly requires another base. Keep it draft while implementation or validation is incomplete. State scope, exclusions, evidence, known limitations and merge conditions in the PR description.
7. **Validate the exact PR head.** Require all applicable mandatory CI and acceptance jobs to complete successfully on the exact head SHA. Re-run affected tests after every code or test change. Skipped/conditional jobs are not passes; unrelated optional jobs must be labelled accurately. Verify the branch is mergeable and resolve conflicts without discarding mainline changes.
8. **Obtain genuine independent review.** Require review by a person/reviewer independent of the implementation where the milestone requires it. Never self-review, impersonate another reviewer, or treat CI or the user's general delegation as independent review. Resolve blocking findings and rerun affected checks. If an independent reviewer is unavailable, keep the PR open and report the blocker; do not waive this gate.
9. **Merge autonomously once every gate passes.** Under this standing delegation, perform the repository's permitted merge method without asking for per-PR approval. Respect branch protection and required reviews/status checks. Do not force-push, bypass protection, merge failing/incomplete checks, or merge a draft/incomplete PR. If GitHub permissions or policy prevent a compliant merge, stop and report the exact blocker rather than bypassing it.
10. **Verify after merge.** Confirm PR is merged, record merge commit and method, run/check required post-merge CI on that merge commit, and verify integration/regression results. A successful PR workflow alone is not post-merge evidence.
11. **Close the milestone only on its own acceptance criteria.** Update plan/tracker with exact post-merge evidence, remaining limitations and closure decision. Then assess eligibility for the next authorised milestone; do not automatically start a milestone whose prerequisites or authorisation are absent.
12. **Report clearly.** Provide a concise end-to-end text record: objective; branch and SHAs; changed files; test results; workflow links; independent-review outcome; merge commit; post-merge CI; remaining risks; next eligible step.

### Non-negotiable boundaries
- This is delegated execution authority, not a waiver of quality or governance controls.
- No fabricated tests, artifacts, provenance, review identities or approvals.
- No automatic knowledge-status promotion; evidence digest integrity is not source authenticity.
- Preserve SQLite as the selected persistence backend unless a separately authorised decision changes it.
- For the current sequence, complete E004.3 acceptance and independent review before beginning E004.4. E004.5 remains separate. A CI job named for E004.4 is integration evidence only, not authorisation to implement E004.4.
- Historical entries saying a particular PR was not authorised to merge remain accurate for that historical decision. This standing delegation governs future merge decisions from its recorded date onward.
