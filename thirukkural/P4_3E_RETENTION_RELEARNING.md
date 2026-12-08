# P4.3E — Retention, relearning and correction

## Purpose

Validate retention and repeat-learning behavior through the existing BRAIN-OS E004 SQLite knowledge store. This step adds no separate learner, translation engine, graph database or memory store.

## Acceptance checks

1. **Restart retention:** knowledge records, reviewed relation state, confidence, evidence and revision survive closing and reopening the same SQLite database.
2. **Repeated learning:** acquiring the same evidence-backed relationship twice produces one persisted relation; the second pass is reported as a duplicate.
3. **Correction history:** a corrected knowledge item is appended as a new version with an explicit `supersedes` reference, reason and evidence references. The previous record remains available for audit.
4. **No silent overwrite:** attempting to reuse an existing record ID with different content fails and leaves the original record and revision unchanged.

## Correction policy

The current E004 record API is append-only and does not expose a reviewed update operation. P4.3E therefore models correction as a new knowledge record linked to the prior record, rather than silently mutating or deleting historical knowledge. This preserves provenance and makes the correction inspectable. A future governed correction workflow can add explicit adjudication without bypassing the shared store.

## Boundaries

These are deterministic persistence and lifecycle tests using a controlled fixture. They do not prove autonomous discovery of correct meanings, a production evidence-verification service, or general Tamil-to-English translation. Those claims require separate end-to-end runtime evidence.
