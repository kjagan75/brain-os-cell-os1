# P4.2 — Evidence-grounded language acquisition in BRAIN-OS

## Objective
Acquire candidate language knowledge from caller-supplied, licensed source text through the existing BRAIN-OS ingestion and E004 knowledge architecture. This is a shared cognitive-core capability, not a separate translator, language database or mandatory LLM.

## First implementation slice
- Accept raw Tamil text entries with stable source locators.
- Reuse the existing deterministic Tamil analysis layer; do not duplicate its lexicon or grammar.
- Convert recognised tokens into candidate language records with exact Unicode code-point source spans.
- Preserve unknown tokens and unsupported structures as unresolved; never fabricate glosses.
- Route records through the existing P2 resumable ingestion pipeline and E004.2B knowledge adapter.
- Persist accepted knowledge through the shared E004.1P SQLite repository.
- Keep all acquired claims as hypotheses/candidates until separately reviewed with evidence.
- Make repeated ingestion deterministic and idempotent through existing P2 fingerprints/checkpoints.

## Required tests
- Known and unknown token handling.
- Correct Tamil Unicode code-point spans, including combining marks and punctuation.
- Stable IDs and fingerprints for repeated input.
- Source provenance, licence, register and language allowlist enforcement.
- Restart-safe persistence through the existing SQLite ingestion repository.
- No automatic promotion to validated.
- Root regression and relevant GitHub Actions workflows pass.

## Acceptance boundary
A passing fixture demonstrates evidence-linked candidate acquisition and persistence for the covered lexicon only. It does not establish general Tamil fluency, open-ended language learning, accurate arbitrary translation, or AGI.

## Non-goals
No remote crawling, copyrighted corpus ingestion without permission, autonomous truth approval, separate language-specific database, separate translation engine, or mandatory LLM.
