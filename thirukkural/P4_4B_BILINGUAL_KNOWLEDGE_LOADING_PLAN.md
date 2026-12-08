# P4.4B — Bilingual dictionary, grammar and word-map acquisition plan

## Objective: language knowledge is part of BRAIN-OS

BRAIN-OS must acquire, connect, test, retain, correct and improve English and Tamil knowledge through its existing cognitive architecture. It must not depend on the user manually entering a complete dictionary, and it must not introduce a separate translation engine, language-specific knowledge database, or alternate learning pipeline.

The deliverable is a reusable **bilingual language-knowledge map** stored in the existing E004.1P SQLite knowledge store and acquired through shared P2 ingestion and E004.2B classification. Translation is one capability that queries this knowledge; it is not the owner of the knowledge.

## What must be acquired

1. **Lexical entries:** English and Tamil headwords, lemmas, parts of speech, senses, definitions/glosses, register, domain, dialect and usage labels.
2. **Word forms and morphology:** inflections, stems, suffixes, tense, person, number, case, agreement, derivation, compounds and sandhi/orthographic variants where supported by evidence.
3. **Sense-level bilingual links:** Tamil lexeme → sense → English equivalent(s), and the reverse direction. Preserve one-to-many and many-to-many mappings; never assume one Tamil word equals one English word.
4. **Semantic relations:** synonym, antonym, hypernym, hyponym, meronym, derivation, compound, related concept and explicitly evidenced translation-equivalent relations.
5. **Grammar knowledge:** parts of speech, morphological features, dependency relations, clause patterns, constituent/order patterns, agreement, case marking, auxiliaries, tense/aspect/mood, negation, questions and example sentences.
6. **Usage evidence:** source sentences, aligned examples where licensed, source locators, exact spans, contributor/source attribution and licence metadata.
7. **Cross-language mappings:** contrastive patterns such as Tamil case suffixes versus English prepositions, Tamil SOV versus English SVO tendencies, and differences in tense/aspect/agreement. Store these as evidence-backed relations/patterns, not universal hard-coded rules.

## Candidate source catalogue (verify every release before ingestion)

The source registry must store exact edition/release, source URL, retrieval time, checksum, licence text/URL, attribution requirements, modification notice, share-alike obligations, commercial-use permission and excluded content. A source is not ingestible merely because it is publicly reachable.

| Resource | Intended contribution | Current admission decision |
|---|---|---|
| English Wiktionary dump / structured extraction | English lemmas, senses, definitions, grammatical labels, inflections, examples and Tamil translation sections | Candidate. Wiktionary entries are dual-licensed CC BY-SA 4.0 and GFDL; preserve attribution, source links, licence notices and share-alike obligations. |
| Tamil Wiktionary dump / structured extraction | Tamil lemmas, senses, definitions, grammatical labels, inflections, examples and English translation sections | Candidate. Verify the Tamil edition's current site rights metadata and each dump's terms before ingesting. Apply the same provenance and attribution controls. |
| Universal Dependencies English-EWT | English sentence examples, lemmas, UPOS, morphology and dependency syntax | Candidate; published as CC BY-SA 4.0. Use the exact release and its repository licence. |
| Universal Dependencies Tamil-MWTT | Modern written Tamil examples, lemmas, morphology and dependency syntax | Candidate; published as CC BY-SA 4.0. Its source description records permission for sentences drawn primarily from Thomas Lehmann's A Grammar of Modern Tamil. Verify the release licence and notices. |
| Universal Dependencies Tamil-TTB | Additional Tamil syntax examples | Exclude from the default commercial-compatible corpus: its published licence is CC BY-NC-SA 3.0. It may only be considered in a separately configured non-commercial use after licence review. |
| Tamil Virtual Academy / commercial dictionary aggregators | Potential dictionary and grammar enrichment | Do not ingest until the publisher provides a machine-readable licence or written permission covering the intended use and redistribution. |

Wiktionary's CC BY-SA/GFDL terms and each Universal Dependencies treebank's individual licence must be carried forward. Universal Dependencies is a mixed-licence collection; do not infer one licence for all treebanks. Source licensing is an engineering gate, not a note added after download.

## Knowledge model and word mapping

Do not create a flat Tamil-word-to-English-word lookup table. Use the existing BRAIN-OS knowledge-record and relation model to represent:

- **Lexeme:** language tag, script, canonical lemma, normalized form, transliteration (when available), part of speech and variant labels.
- **Sense:** a distinct meaning of a lexeme, with definition/gloss, domain/register and source evidence.
- **Form:** surface spelling linked to a lexeme, with morphological features and segmentation where evidenced.
- **Grammar pattern:** language-specific construction, feature constraints, dependency/constituent pattern and example evidence.
- **Example:** sentence, token spans, lemma links, morphology and syntax annotations, with source locator/licence.
- **Cross-language equivalent:** a relation between a Tamil sense and an English sense/lexeme, with direction, context/domain, evidence, confidence and review status.
- **Semantic relation:** typed relation between sense/lexeme/construction nodes, retaining the existing E004 relation lifecycle.

A single surface word may map to multiple lemmas or senses. A sense may map to multiple English equivalents depending on context. Keep homonyms, polysemy, dialect, register and uncertainty separate. Never merge entries solely because their spellings or gloss strings match.

## Acquisition and learning flow

1. **Discover and register:** find source releases from an allowlist; capture source metadata and exact licence. Reject unknown, incompatible or missing licences.
2. **Fetch reproducibly:** download a pinned release, verify checksum, preserve raw source snapshot metadata and record retrieval time. Support resumable and idempotent imports.
3. **Parse source formats:** add source adapters for Wiktionary structured dumps and UD CoNLL-U. Parsing adapters only transform source material into candidate observations; they do not decide truth.
4. **Normalize:** Unicode NFC, script/language tags, lemma/form normalization, punctuation and token spans. Preserve original text and offsets.
5. **Extract candidates:** create lexeme, sense, form, grammar, example and relation candidates with exact source locators.
6. **Map across languages:** extract bilingual translation sections and sense context from both Wiktionary editions; reconcile reciprocal links and independent evidence. Keep one-to-many links and unresolved ambiguity.
7. **Acquire through BRAIN-OS:** submit all candidates through the existing shared P2 ingestion pipeline, E004.2B classification and E004.1P SQLite store. Use existing source registry, evidence review, correction, retention and conflict-analysis capabilities.
8. **Review and resolve:** P4.3D evidence review validates/rejects claims only with independent evidence; P4.3F reports competing claims; P4.3E preserves corrections as new versions. No silent overwrite, automatic winner, or blanket approval of an entire source.
9. **Learn grammar from examples:** aggregate reviewed morphology and dependency observations into candidate patterns. A pattern must retain supporting and counter-example evidence and be evaluated on held-out examples before promotion.
10. **Serve the runtime:** P4.4A translation runtime retrieves approved/reviewed lexical and grammar knowledge from the same SQLite store. Unknown words and unsupported constructions remain explicitly unresolved.

## Alignment with existing OS architecture

- **P2:** common ingestion, source registry, batching, idempotency and provenance.
- **E004.2B:** classification and epistemic status of candidate knowledge.
- **E004.1P:** one persistent SQLite knowledge store for lexemes, senses, forms, grammar, examples and relations.
- **P3:** associative retrieval across connected knowledge.
- **P4.3D:** independent evidence review.
- **P4.3E:** retention, relearning and append-only correction.
- **P4.3F:** conflict detection without guessing a winner.
- **P4.4A:** runtime consumes acquired/reviewed knowledge; no private dictionary or translation store.

No new cognitive engine, language-only database, separate learning pipeline, or required LLM is introduced. Source-specific parsers are adapters at the ingestion boundary, not separate intelligence systems.

## Delivery sequence

### P4.4B.1 — Source and licence registry
- Add versioned source manifest and licence gate.
- Register English/Tamil Wiktionary and UD English-EWT/Tamil-MWTT candidates.
- Explicitly exclude Tamil-TTB from the default commercial-compatible profile.
- Test missing/unknown/NC licences, checksum mismatch, attribution metadata and reproducible source snapshots.

### P4.4B.1 — Shared source registry and licence gate

**Implementation in branch; source-registry tests passed, live corpus acquisition CI pending.**
- Extend the existing shared P2 source registry with `BrainOsLicensedSourceRegistry`; no separate knowledge store or language engine.
- Add `thirukkural/language-sources/manifest.v1.json` with English/Tamil Wiktionary and pinned UD English-EWT/Tamil-MWTT candidates.
- Require a pinned Git commit or dated MediaWiki dump, SHA-256 content-snapshot checksum, current licence evidence, attribution and share-alike confirmation before producing a P2-ingestible descriptor.
- Exclude Tamil-TTB from the commercial-compatible profile (CC BY-NC-SA 3.0) and keep Tamil Virtual Academy content excluded until rights are verified.
- Apply an additional item-level rights gate to third-party English-EWT web text; the annotation licence is not treated as blanket permission for underlying text.
- Tests: `brain-os/learning/source-registry.test.mjs`.

Design and implementation notes: [P4.4B.1 source registry](P4_4B_1_SOURCE_REGISTRY.md).

## Current execution status — 8 December 2026

| Step | Scope | Status |
|---|---|---|
| P4.4B.1 | Source registry, pinned revisions, licence and attribution gate | Implemented; base registry and Tamil source checks passed. Latest MediaWiki API snapshot and expanded attribution-provenance changes await regression CI |
| P4.4B.2 | English and Tamil dictionary acquisition and parsing | Conservative bilingual Wiktionary sense parser and resumable MediaWiki API loader implemented on branch; live CI validation pending. Full dictionary crawl is incremental and not yet complete |
| P4.4B.3 | CoNLL-U parser and Tamil MWTT grammar/corpus acquisition | Initial live ingestion passed: 534 sentence blocks, 2,584 tokens, 10,030 persisted evidence-linked records; 0 rejected/unresolved. Latest source-attribution and licence-evidence persistence assertions await regression CI. English EWT and grammar-pattern induction remain outstanding |
| P4.4B.4 | Bidirectional English/Tamil sense mapping | Not started |
| P4.4B.5 | Shared runtime retrieval of acquired bilingual knowledge | Not started |
| P4.4B.6 | Held-out translation evaluation | Not started |

The Wiktionary adapter checks the live MediaWiki rights metadata, retrieves immutable page revisions through paginated `allpages` API calls, parses supported POS/definition/translation templates conservatively, and stores its continuation cursor in the same E004.1P SQLite database. Page revision IDs, page-level checksums, attribution, licence evidence and sense locators are retained. The parser intentionally leaves unsupported templates and senses unresolved rather than guessing; CI currently exercises a small English/Tamil sample, not the full dictionary. The Tamil MWTT adapter downloads the exact pinned CoNLL-U file, reads the pinned LICENSE and README, checks the CC BY-SA 4.0 notice and source-sentence permission acknowledgement, computes a SHA-256 digest over the downloaded content, parses lemma/POS/morphology/dependency observations, and sends them through shared P2 ingestion into the existing E004.1P SQLite store. The initial live CI run verified 534 available sentence blocks and 2,584 tokens; all 2,584 token observations were accepted, producing 10,030 knowledge records with 10,030 evidence references. A close/reopen read verified persistence and hypothesis status, with no rejected records or unresolved spans. The loader has since been extended to persist source-specific acknowledgements, licence ID, evidence URI, verification timestamp and share-alike status; the current branch is awaiting a regression run for those additional assertions. The README describes 536 sentences, while the pinned file contains 534 parsed blocks (sent_id 532 and 533 are absent); the loader reports the actual file count. This corpus is not an independent held-out evaluation set. It supplies Tamil annotation observations only; it does not provide English glosses or prove translation capability.

### P4.4B.2 — Dictionary loaders
- Load English and Tamil structured dictionary dumps.
- Extract lemmas, senses, definitions, POS, inflections, usage labels, examples and bilingual translation sections.
- Preserve exact source page/revision/section locators and attribution.
- Prove repeat import is idempotent and can resume after interruption.

### P4.4B.3 — Grammar and corpus loaders
- Load licensed English-EWT and Tamil-MWTT CoNLL-U releases.
- Extract tokenization, lemma, UPOS, morphological features, dependency relations and sentence examples.
- Derive candidate language-specific grammar patterns with source evidence.
- Keep grammar observations distinct from general rules until independently evaluated.

### P4.4B.4 — Bilingual word/sense mapping
- Link Tamil and English lexemes at the **sense** level.
- Preserve reciprocal source evidence, context, register and domain.
- Detect ambiguous, conflicting and missing mappings without forcing a single translation.
- Add bidirectional retrieval tests.

### P4.4B.5 — Shared runtime integration
- Remove dependence on the tiny in-code prototype lexicon for acquired coverage.
- Retrieve lexemes, forms, senses and grammar from the shared SQLite store.
- Compose outputs only when the necessary claims/patterns meet configured review thresholds.
- Explain unresolved tokens/constructions and show evidence/status.

### P4.4B.6 — Evaluation and acceptance
- Run Kural 1–10 and a separate held-out set of ordinary modern Tamil sentences.
- Include English→Tamil and Tamil→English test cases.
- Measure lexical coverage, sense-link precision, morphology, grammar-pattern coverage, exact unresolved spans and translation adequacy with human review.
- Report source coverage and licence inventory.
- Do not claim general Tamil↔English translation until held-out evaluation demonstrates it.

## Acceptance criteria

- No user-supplied full dictionary is required.
- English and Tamil dictionary sources are fetched and parsed from approved, versioned releases.
- Grammar/corpus data are ingested with individual source and licence provenance.
- Word maps are sense-aware and bidirectional, with one-to-many mappings preserved.
- Every stored claim links to source evidence and retains its epistemic status.
- All knowledge uses shared P2/E004.2B/E004.1P; no parallel database or translation engine.
- Re-import is deterministic/idempotent; corrections are append-only and auditable.
- Runtime reads the shared store rather than silently falling back to hard-coded translation tables.
- Tests include ambiguity, polysemy, inflection, compounds, grammar patterns, conflicting glosses, unknown words and out-of-domain examples.

## Honest status at the start of this revision

The existing PR #33 code is an evidence-admission adapter. It accepts already analysed lexical candidates and verifies their locators through a caller-supplied callback. It does **not** yet discover/download dictionaries, parse full dictionary dumps, acquire a broad grammar corpus, or automatically map English and Tamil senses. The P4.4A runtime still has a small in-repository prototype lexicon and a bounded Tamil grammar composer.

This plan makes those missing capabilities explicit and stages them within the OS architecture. A passing test fixture is not evidence that a complete dictionary or grammar has been loaded.


## Downstream application after P4.4B

Once P4.4B acquisition, runtime integration and held-out evaluation are accepted, the next proposed application is a persistent **BRAIN-OS Coding Chat** for interactive TypeScript and software-engineering learning. The user will be able to teach concepts, ask questions, provide code examples and corrections, test BRAIN-OS with fresh exercises and later request sandboxed code changes.

This is not a separate coding brain or knowledge database. It reuses the same P2 ingestion, E004.2B classification, E004.1P SQLite store, P3 retrieval, evidence review, correction and conflict lifecycle. "Training" means building durable, evidence-backed BRAIN-OS knowledge and procedures, not training a new foundation LLM. A model-independent MVP is feasible for grounded Q&A, structured teaching, exercises and constrained code transformations; optional LLM assistance is a later, separately evaluated adapter.

The application plan and acceptance gates are in [POST_LANGUAGE_CODING_CHAT_PLAN.md](../docs/POST_LANGUAGE_CODING_CHAT_PLAN.md). This is a downstream proposal, not part of P4.4B acceptance and not permission to skip the current language acquisition gates.


### Wiktionary loader invocation

The resumable loader is designed to use the same shared database for both languages:

```bash
node thirukkural/scripts/load-wiktionary.mjs --language en --max-pages 100 --db .brain-os/brain-os.sqlite
node thirukkural/scripts/load-wiktionary.mjs --language ta --max-pages 100 --db .brain-os/brain-os.sqlite
```

Repeat an invocation with the same language and `--from` value (or no `--from`) to continue from the SQLite checkpoint. A result of `progressStatus: completed` means the current page crawl reached the end; a small CI sample is not a full dictionary import.

**Licence constraint:** Wiktionary and the Tamil MWTT source are CC BY-SA 4.0. The importer preserves source attribution, page/revision links, licence evidence and share-alike metadata. Any redistribution of adapted dictionary/corpus-derived material must preserve the applicable attribution and share-alike terms; assess those obligations before a proprietary commercial release.
