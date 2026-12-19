# BRAIN-OS — End-to-end solution and delivery plan

**Status: in development; not yet a finished general-purpose learning model.**

## Product objective

Deliver a locally runnable, SQLite-backed cognitive learning system that can be trained and evaluated in at least two separate domains (English and mathematics) through a shared, domain-neutral learning lifecycle. The target is a reproducible experimental model, not an AGI claim.

## Architecture

1. **Shared cognitive core** — observe examples, represent entities/relations, infer bounded abstractions, predict/apply, evaluate outcomes, accept corrections, persist experiences and expose confidence/abstention.
2. **Durable memory and evidence** — E004.1P SQLite knowledge store, E004.2B retrieval/classification and E004.3 evidence/provenance ledger. Evidence authenticity and truth are not inferred from hashes.
3. **Domain adapters** — English and mathematics provide their own input parsing, concepts, training curriculum and evaluation tasks. They must not fork the cognitive core.
4. **Learning/evaluation harness** — separates training, validation and held-out examples; tracks provenance, revisions, errors, calibration, abstention and restart persistence.
5. **User interface** — initially a documented CLI and JSON reports, then a simple interactive test interface after the underlying contracts stabilise.

## Delivery sequence

### Gate A — Persistence foundation
Close E004.3 only after schema/migration lifecycle, strict timestamp validation, atomic evidence adoption, immutable retention, backup/restore, process boundaries, CIV-001 provenance and independent review are resolved. Run E004.1P/E004.2B/E004.3 regression on exact head.

### Gate B — Shared learning contract
Specify and test domain-neutral APIs for training, observation, memory retrieval, abstraction/rule induction, prediction, evaluation, correction, confidence and abstention. Ensure restart reconstruction and deterministic experiment replay.

### Gate C — English pilot
Port useful concepts from PR #301 only after code review and reconciliation with current main. Replace fixture-only/template claims with explicit training/evaluation boundaries. Expand progressively from morphology and vocabulary to syntax, grammar, semantics and composition. Use held-out combinations and user corrections.

### Gate D — Mathematics pilot
Implement number representation, arithmetic operations, equality/order, patterns, place value, fractions, ratios and multi-step reasoning as a separate domain adapter. Require unseen-number and unseen-combination tests, worked traces, error detection and correction retention.

### Gate E — Shared transfer and robustness
Compare independent training against cross-domain transfer. Test noisy, incomplete, contradictory and unfamiliar inputs. Report where the system abstains rather than inventing answers. Do not claim generalisation from fixture repetition.

### Gate F — Mainline release
Use branches created from current main and small PRs. Preserve only the three governed workflows: BRAIN-OS CI, BRAIN-OS Release Validation and BRAIN-OS Monitor. Require exact-head CI and genuine independent review. Merge autonomously only after all gates pass, then verify post-merge CI and tracker state.

### Gate G — User test package
Provide a clean-checkout setup, Node/runtime requirements, dependency installation, initial database creation, English and maths training datasets, held-out test sets, interactive commands, reset/retrain instructions and JSON evidence reports. Validate the instructions from a fresh environment.

## Integration rules

- Current main is the only integration base; no stale branch merge or force-push.
- PR #301 and #304 are references, not automatically mergeable units.
- Port source selectively; do not bring the extra PR #301 workflow into the repository.
- Keep E004.4/E004.5 implementation blocked until E004.3 closes.
- A green workflow on a historical commit does not validate a newer commit.
- No merge bypass, self-review substitution, fabricated test results or unsupported AGI claims.

## Definition of done

A working test model must run from a clean checkout, train on new examples in both domains, retain learned state across restart, answer held-out tasks with inspectable reasoning/evidence, accept correction, and report errors/abstentions honestly. The full acceptance and release gates must pass on the exact code merged to main.
