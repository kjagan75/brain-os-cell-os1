# TLI-005 — Bilingual Learning Pipeline and Translation Knowledge Graph

**Status:** Plan recorded; first-step repository audit completed. No language corpus has been ingested by this plan yet.
**Base:** TLI-004 semantic prototype
**Branch:** `tli-005-learning-pipeline-plan`
**Runtime target:** Node.js 20+, CPU-first, SQLite persistence, no mandatory LLM.

## 1. Product objective

Build reusable Tamil and English language capability, then translate in both directions:

- Tamil → English
- English → Tamil

Thirukkural is a later specialist evaluation domain. It is not the scope of the language-learning corpus or the translation engine.

The system must learn reusable lexical, morphological, syntactic and semantic relationships from evidence. It must not pass off a dictionary lookup, memorised sentence pair, or LLM response as independent language learning.

## 2. Repository audit — findings that shape the implementation

1. PR #8 adds the general-Tamil / Thirukkural application foundation. It is open and targets `main`.
2. PR #9 adds conservative Tamil morphology. It is open and targets PR #8's branch.
3. PR #10 adds compositional semantic analysis. It is open and targets PR #9's branch. Its semantic output explicitly does not authorise translation.
4. Existing TLI code is a deterministic lexicon-and-rule prototype, not a trained general translator.
5. The E002 implementation on `main` is a 100-cell reward/allocation simulation. It has no text/knowledge acquisition API such as `learn(record)`. Do not claim that it already learns Tamil or English. First define shared BRAIN-OS learning and classification contracts. Language acquisition must remain a capability within the single BRAIN-OS cognitive architecture; do not create a standalone language learner. E002 participation must be earned by an explicit adapter and tests, not assumed from its cell simulation.
6. E004.1G contains a SQLite graph baseline with nodes, edges, graph membership and nested graphs. It is a useful persistence candidate, but it is not yet proven to contain language knowledge or be wired to TLI.
7. E004.1P is a separate generic SQLite knowledge-record store; it is not the same schema as the E004.1G graph.
8. E004.2B classification currently operates in memory. A persistence bridge is required.
9. PR #8 checks were successful; PR #9's morphology check was successful; PR #10 had no check run at the audit time. Recheck CI before integrating these stacked PRs.

## 3. Target pipeline

```text
Licensed / reviewed Tamil + English data
        |
        v
[1] Source registry and provenance
        |
        v
[2] Ingestion + validation + deduplication
        |
        +-----------------------------+
        |                             |
        v                             v
[3A] Tamil analysis              [3B] English analysis
Unicode/tokenisation             tokenisation
lexicon + morphology             lexicon + morphology
syntax + semantic frames         syntax + semantic frames
        |                             |
        +-------------+---------------+
                      v
[4] Bilingual alignment and concept mapping
word senses | phrase equivalents | sentence pairs
grammar correspondences | ambiguity | context
                      |
                      v
[5] E004 classification / evidence and confidence
                      |
                      v
[6] SQLite knowledge graph persistence
nodes + typed edges + source + version + confidence
                      |
                      v
[7] Retrieval and translation composition
Tamil -> concept/semantic frame -> English
English -> concept/semantic frame -> Tamil
                      |
                      v
[8] Held-out tests, reviewer feedback and re-learning
                      |
                      +------> ingestion / graph update
```

## 4. Pipeline design for faster learning

Use parallel work only where dependencies permit:

- **Parallel source lanes:** Tamil lexicon/grammar, English lexicon/grammar, and bilingual sentence-pair datasets can be ingested independently.
- **Shared normalisation contract:** all lanes emit the same versioned record envelope with source, licence, language, register, timestamps and validation state.
- **Parallel analysis lanes:** Tamil and English morphology/syntax can run independently; alignment starts only after both sides have structured representations.
- **Batch graph writes:** validate records first, then write nodes and edges transactionally in bounded batches. Deduplicate by stable content/source keys.
- **Incremental learning:** process changed/new records only; retain corpus and graph revisions so runs are reproducible.
- **Quality gates:** low-confidence or conflicting evidence is retained as a candidate, not silently promoted to trusted knowledge. Native-speaker review is required for language claims where automated checks cannot establish correctness.

Do not use uncontrolled self-training loops: a generated translation must not become trusted training truth merely because the engine generated it.

## 5. Canonical learning record

Every ingested item should use a versioned envelope:

- `recordId`, `schemaVersion`, `language` (`ta` or `en`), `register` (`modern`, `colloquial`, `classical`, etc.).
- `surface`, `normalised`, optional `lemma`, `partOfSpeech`, `morphology`, `syntax`, `senses[]`.
- `meaning/conceptIds[]`, `context`, `examples[]`.
- `sourceId`, `sourceLocator`, `licence`, `reviewStatus`, `reviewer`, `evidence`.
- `confidence` per claim, not one score for the whole record.
- For aligned items: `alignmentId`, source and target spans, relation type, direction, context and alignment confidence.

Keep original source text, normalised text, analysis, translation candidates and human-approved translations as separate fields/records.

## 6. Knowledge graph contract

Use the E004.1G graph baseline only after an adapter and persistence tests are implemented.

Suggested node kinds:
- `Lexeme`: language-specific word/lemma and morphology.
- `Sense`: context-specific meaning.
- `Concept`: language-neutral meaning identifier.
- `Morpheme` / `GrammarRule`: grammatical units and rules.
- `Phrase` / `Sentence`: structured expressions.
- `SemanticFrame`: predicate, roles, tense, polarity and modifiers.
- `TranslationCandidate`: directional candidate with evidence and review state.
- `Source` / `Evidence`: provenance and licensing.

Suggested typed edges:
- `HAS_FORM`, `HAS_SENSE`, `EXPRESSES_CONCEPT`, `MORPHOLOGICAL_FORM_OF`,
  `GOVERNED_BY`, `SUBJECT_OF`, `OBJECT_OF`, `MODIFIES`,
  `ALIGNS_WITH`, `TRANSLATES_TO`, `SUPPORTED_BY`, `CONTRADICTS`.

A translation edge must include direction, context/register, confidence, provenance and review status. Do not equate every Tamil word with exactly one English word. Model polysemy and one-to-many/many-to-one mappings through concepts and senses.

## 7. Milestones

### TLI-P0 — Repository and interface audit (current first step)
- [x] Locate TLI PR stack and current implementation boundaries.
- [x] Inspect E002, E004.1G, E004.1P and E004.2B integration constraints.
- [ ] Recheck PR #8–#10 CI and integration order before implementation.

### TLI-P1 — Pipeline contracts and data model
- Define source manifest, canonical learning record, alignment record and graph node/edge schemas.
- Define deterministic import, validation, deduplication and replay behaviour.
- Add fixtures for modern Tamil and English, including ambiguous words and unseen sentences.

### TLI-P2 — Ingestion pipeline
- Build source registry and import adapters for reviewed/openly licensed data.
- Support batch processing, checkpoints, resumability, error quarantine and audit reports.
- Keep Tamil and English ingestion lanes independently runnable.

### TLI-P3 — Language analysis integration
- Reuse the TLI Tamil normalisation, lexicon, morphology, syntax and semantic modules.
- Add a corresponding English analysis layer.
- Add an explicit learning interface; do not pretend the current E002 simulator accepts language records.
- Decide through tests whether E002 can participate via a new adapter or remains a separate cell-learning experiment.

### TLI-P4 — Bilingual alignment
- Link Tamil and English lexical senses through language-neutral concepts.
- Ingest reviewed phrase and sentence alignments.
- Preserve ambiguity, register and context; support bidirectional mappings.

### TLI-P5 — SQLite graph persistence
- Implement TLI graph adapter over E004.1G.
- Persist nodes, typed edges, provenance, confidence and graph revisions in transactions.
- Test duplicate imports, conflict handling, rollback, restart/reload and graph traversal.
- Keep E004.1P generic record storage separate unless an explicit architecture decision unifies it.

### TLI-P6 — Translation composition
- Compose target-language output from source analysis, semantic representation and graph retrieval.
- Implement Tamil → English and English → Tamil separately, sharing concepts and evidence.
- Return partial/ambiguous output when required knowledge is missing; never invent fluent certainty.

### TLI-P7 — Evaluation and learning feedback
- Held-out modern Tamil and English sentence sets; no training/test leakage.
- Evaluate lexical coverage, morphology, syntax, semantic-role preservation, translation adequacy, unsupported additions and abstention.
- Native-speaker review and correction workflow.
- Corrections update candidate knowledge with provenance; regression tests prevent forgetting.

### TLI-P8 — Classical Tamil and Thirukkural
- Add classical lexicon and constructions as a distinct register.
- Reuse the same language engine for Thirukkural; do not hardcode each couplet as a whole-sentence lookup.
- Validate Kural 1 first, then held-out Kurals, and later the complete corpus with rights and reviewer controls.

## 8. Acceptance criteria

The pipeline is not accepted until all of these are demonstrated:

1. Import Tamil and English datasets independently and report counts, rejects and provenance.
2. Run repeatably and incrementally without duplicating graph records.
3. Persist both language records and cross-language concept/alignment edges in SQLite.
4. Close and reopen the database; retrieve the same records and graph paths.
5. Translate unseen modern Tamil → English and English → Tamil examples using the engine and stored knowledge.
6. Show evidence paths for each translation and distinguish reviewed from candidate knowledge.
7. Apply a human correction, persist it, and demonstrate the corrected result after restart.
8. Run without a mandatory LLM; any optional model adapter is clearly labelled and separately evaluated.
9. Keep Thirukkural as a later held-out/classical evaluation domain, not the only training material.

## 9. Immediate next implementation task

Start TLI-P1 by adding JSON-schema-like validators and fixtures for:
- bilingual lexical records,
- sense/concept links,
- morphology and grammar evidence,
- aligned sentence spans,
- provenance/licence/review state.

Then implement a dry-run ingestion report before enabling graph writes. This gives a safe, measurable first pipeline run and avoids polluting SQLite with unverified language data.


## 10. Architectural decision — BRAIN-OS-native, multilingual capability (user requirement)

**Non-negotiable:** Do not create a separate Tamil-English translation engine, separate language model, parallel learner, or language-specific cognitive architecture.

BRAIN-OS remains the single system and owns the full lifecycle:
- perception/input handling;
- learning, experimentation, validation and retention;
- classification and cognitive representations;
- memory/knowledge graph persistence and retrieval;
- reasoning, planning and response generation;
- feedback, correction and evolution.

Language is a **capability/domain represented inside the shared BRAIN-OS architecture**, not a separate engine. The TLI code is an implementation module/adapter within BRAIN-OS, not an independent model. It must call shared BRAIN-OS contracts and use shared memory, provenance, confidence, lifecycle and evaluation mechanisms. It must not maintain its own competing learning memory or translation-only intelligence.

### Multilingual design

Design the representation to be language-neutral and extensible from day one:
- Every lexical item is tagged with a BCP-47 language tag (e.g. `ta`, `en`, later `hi`, `fr`, `de`).
- Concepts and semantic frames are shared across languages; language-specific forms, morphology and syntax attach to those concepts.
- Translation is a BRAIN-OS reasoning/retrieval task over shared concepts, language-specific grammar and contextual evidence. It is not a standalone pairwise Tamil-English dictionary.
- Support N languages and language-pair directions through the shared concept layer; adding a language should add data and language-specific analysis capability, not a new engine or duplicate graph.
- Avoid schemas with fixed `sourceLanguage=ta` and `targetLanguage=en` assumptions. Store language tags and direction generically.
- Shared knowledge graph must preserve polysemy, register, dialect, context, evidence, uncertainty and provenance.

### Corrected runtime flow

```text
User / environment input (any supported language)
                  |
                  v
       BRAIN-OS perception and routing
                  |
                  v
       Shared BRAIN-OS learning lifecycle
  acquire -> test -> validate -> retain -> improve
                  |
                  v
       Shared cognitive representations
 concepts | relations | context | semantic frames
                  |
          +-------+--------+
          |                |
          v                v
 Language capability   Language capability
 Tamil analysis        English analysis
          |                |
          +-------+--------+
                  |
                  v
       Shared multilingual knowledge graph
                  |
                  v
       BRAIN-OS reasoning / response planning
                  |
                  v
     Output in requested target language
                  |
                  v
       Shared feedback and evolution loop
```

This diagram describes logical capabilities within one BRAIN-OS system, not separately trained or deployed engines. E002, E004 classification, E004 graph persistence and language processing must be connected through explicit shared contracts. Do not invent a text-learning API for the existing E002 cell simulation: first assess and extend the BRAIN-OS learning lifecycle so language records are native learning inputs, retaining E002's cell principles where technically valid. If E002's current reward/allocation simulation is not an appropriate implementation boundary, document the integration design rather than bypassing BRAIN-OS with a separate learner.

### Revised acceptance criteria

1. A single BRAIN-OS runtime orchestrates ingestion, learning, cognition, graph memory, reasoning and output.
2. Language modules register capabilities with BRAIN-OS and use shared contracts; they cannot create a separate learner or private knowledge graph.
3. Tamil and English knowledge are persisted in the shared graph using language-neutral concepts and language-tagged forms.
4. Adding a third language requires no new translation engine and no duplicated cognitive/memory stack.
5. Tamil ↔ English and later language pairs are resolved through shared concepts, contextual reasoning and language-specific generation capabilities.
6. Restart, retrieval, correction and evaluation all operate through BRAIN-OS lifecycle and memory interfaces.
7. Any module that is only a deterministic rule-based prototype is labelled as such; it must not be described as autonomous language learning until learning and generalisation tests demonstrate it.
