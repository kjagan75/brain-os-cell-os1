# A0.8 — End-to-end cognitive runtime regression

## Purpose
Validate the complete chat application lifecycle across the shared BRAIN-OS runtime. This is a regression increment, not a new reasoning engine or application-specific memory implementation.

## Coverage added
- Two principals use the same E004.1P SQLite database and ask the same question. Their validated answers remain isolated.
- Both principals restart/reopen the application and retrieve only their own exact validated answer without a second provider call.
- Unvalidated provider hypotheses remain hypotheses and are never reused as direct answers; a repeated query requires another provider acquisition.
- A pre-cancelled request is rejected before memory or provider access.
- An oversized query is rejected before memory or provider access.
- Provider outage returns a failed result with no fabricated output.

## Existing lifecycle coverage retained
A0.7 already verifies provider-disabled behaviour, optional provider hypotheses, feedback observation retention, trusted identity scope, and SQLite persistence/reuse after reopen. A0.8 adds multi-principal isolation and failure/cancellation regression over the same shared runtime.

## Run
```bash
npm run test:brain-os-ingestion
```

The A0.8 test file is included by the existing `brain-os/learning/*.test.mjs` test command.

## Security and interpretation
These tests verify application-level scope isolation, fail-closed cancellation/size handling, and epistemic-state handling under the tested local SQLite/runtime configuration. They do not prove production authentication, encryption at rest, database filesystem isolation, multi-process concurrency safety, prompt-injection immunity, source authenticity, GDPR compliance or general reasoning quality.

The SQLite fixture uses injected provider and evidence-validator test doubles. Their passing results verify the orchestration and persistence path, not the truth of arbitrary external answers. Live Qwen smoke tests are separate from these deterministic regression tests.
