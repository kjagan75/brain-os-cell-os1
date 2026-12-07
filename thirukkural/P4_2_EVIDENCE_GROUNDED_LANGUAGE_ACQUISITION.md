# P4.2 — Evidence-grounded language acquisition in BRAIN-OS

## Objective

Move from storing explicitly supplied bilingual records (P4.1) to acquiring candidate language knowledge from approved source material through the existing BRAIN-OS ingestion, cognitive classification, persistence and associative-retrieval capabilities.

This is a capability of the shared BRAIN-OS cognitive core. It must not create a separate translator, private language database, or mandatory LLM dependency.

## Architecture path

1. **Source registration and provenance:** reuse P2 source contracts. Require licence, source identity, locator, language/register metadata and reproducible content fingerprints.
2. **Text acquisition:** accept caller-supplied UTF-8 text or a locally supplied, licensed corpus. No uncontrolled remote crawling.
3. **Language analysis:** reuse TLI normalisation, lexical, morphology, syntax and semantic layers. Preserve partial analyses and unknown spans; do not turn unsupported input into fluent-looking output.
4. **Candidate formation:** create language-unit, claim and bilingual-alignment candidates only where the existing analysis and source evidence support them. Record the exact source span and Unicode code-point offsets.
5. **BRAIN-OS classification:** adapt candidates into E004.2B records and directed relations in the shared E004.1P store. Preserve hypotheses, confidence, provenance and evidence as separate fields.
6. **Learning and review:** compare repeated examples, identify consistent patterns and propose revisions. Candidate discovery must never self-promote a claim or relation to validated. Evidence-backed review remains an explicit operation.
7. **Retrieval and reuse:** retrieve accepted knowledge through the shared associative retriever after process restart. No translation-only retrieval path.

## First bounded implementation slice

- Build a deterministic, resumable pipeline for caller-supplied text batches.
- Use only registered sources and explicit language tags.
- Produce candidate language records and alignments using existing TLI analysis and explicitly supplied reviewed seed knowledge.
- Persist through P4.1 integration into the shared SQLite graph.
- Record source spans, pipeline version, analysis provenance and deterministic fingerprints.
- Make duplicate ingestion idempotent; quarantine conflicting content under an existing source identity.
- Keep all unreviewed output as hypothesis/proposed.
- Add a CLI demonstration using a small, openly licensed or purpose-built Tamil/English fixture.

## Required tests

- Restart/resume and idempotent re-ingestion.
- Stable output for identical input and pipeline version.
- Changed input under the same source identity is detected, not silently overwritten.
- Unknown Tamil words and unsupported grammar remain explicitly unresolved.
- Unicode code-point spans are correct for Tamil combining marks and punctuation.
- Candidate claims and alignments remain hypotheses/proposed until evidence-backed review.
- A reviewed item is retrievable through the shared BRAIN-OS runtime after restart.
- Negative controls: no source evidence, wrong language tag, incompatible alignment, duplicate IDs and malformed spans.
- Root regression suite and dedicated CI workflow pass.

## Acceptance gates

1. All unit, integration and root regression tests pass.
2. Repeated runs produce identical candidate records for the same source and pipeline version.
3. Restart/resume produces no missing or duplicate knowledge records.
4. No unreviewed candidate is returned as validated knowledge.
5. At least one Tamil example is acquired from raw supplied text and retrieved through the shared BRAIN-OS runtime after restart.
6. Report coverage, unknown-token rate, partial-analysis rate and candidate/review counts. Do not claim general Tamil fluency or translation accuracy from a small fixture.

## Explicit non-goals

- No separate translation engine or language-specific knowledge store.
- No mandatory LLM, cloud model, GPU or remote service.
- No automatic truth detection or self-approval of translations.
- No claim of general-purpose translation from a Kural 1 demonstration.
- No ingestion of copyrighted translations/commentaries without permission.
- No expansion to all 1,330 Kurals until general-language and classical-language quality gates are independently met.

## Dependency and sequencing

P4.2 is stacked on P4.1 and the preceding P2/P3 shared ingestion, classification, persistence and relation-governance milestones. Do not merge this branch directly to main. Merge the dependency stack in order, with CI and review at each stage. The first implementation slice begins only after the P4.1 integration contract and its dependency stack are available together.
