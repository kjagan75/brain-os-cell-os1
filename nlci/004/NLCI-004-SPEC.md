# NLCI-004 — Knowledge Grounding Candidates

**Status:** Initial implementation
**Workstream:** Natural Language Cognitive Interface (NLCI)
**Dependencies:** NLCI-001 input envelope, NLCI-002 utterance structure, NLCI-003 semantic candidates, E004.2B knowledge classification interface
**Runtime:** Node.js 22+
**Isolation:** `nlci/004/**` and `.github/workflows/nlci-004.yml` only.

## Objective

Compare source-aligned NLCI-003 entity/referent mention candidates against explicitly stored E004.2B knowledge records and emit auditable *grounding candidates*. This milestone provides a deterministic bridge from language-derived mention surfaces to existing knowledge records. It does not resolve identity or establish that a mention and record refer to the same real-world entity.

## Architecture

`groundEnglishSemantics(semanticRepresentation, knowledgeSource, options)`

- Input is an NLCI-003 semantic representation.
- `knowledgeSource` is a read-only structural interface exposing `listRecords()`, compatible with E004.2B `KnowledgeClassification`.
- NLCI-004 snapshots the returned records for the duration of the analysis.
- It performs Unicode-aware normalized phrase/token matching over record content and tags.
- It returns candidate links with match signals, source spans, knowledge status, provenance and evidence references.
- It never calls `addRecord`, `addRelation`, review, persistence or mutation methods.

No dependency on a particular database or graph backend is introduced.

## Matching policy

1. Normalize only the matching view using Unicode NFKC, locale-stable English lowercasing and whitespace collapse. Original NLCI-003 mention text and offsets remain unchanged in output.
2. Tokenize Unicode letters, combining marks and numbers.
3. An exact contiguous token phrase in knowledge content or a tag receives heuristic score 1.0.
4. Otherwise, score is mention-token coverage: matched distinct mention tokens divided by the number of distinct mention tokens.
5. The score is a lexical retrieval signal, not a probability, confidence estimate or identity score.
6. Default minimum score is 0.5; return at most five candidates per mention, ordered by score then stable knowledge ID.
7. Equal top scores are reported as `ambiguous_match`; no arbitrary winner is selected.
8. Records with status `refuted` or `superseded` are excluded from candidate matching. Other recognized E004.2B statuses may be surfaced, with their status and evidence retained.
9. NLCI-003 pronoun mentions whose resolution is `unresolved` are not matched. They remain explicitly unresolved.

## Output contract

- `schemaVersion: 1`, `capability: "NLCI-004"`
- source NLCI-003 record ID and source text hash
- matching method and policy metadata
- sentence and clause references
- one grounding result per NLCI-003 mention, including exact mention text and source offsets
- zero or more knowledge-record candidates with kind, epistemic status, heuristic score, matched tokens, provenance and evidence references
- result status: `candidate_match`, `ambiguous_match`, `unmatched`, or `not_attempted_unresolved_pronoun`
- deterministic, deeply immutable output

Candidate IDs are local to the result and are not persistent identity keys. A candidate is not a validated entity link and must not be written to the knowledge graph as fact.

## Safety and epistemic boundaries

- Never upgrade a knowledge record's status or confidence.
- Never infer that two records are identical.
- Never create knowledge records or semantic relations.
- Never convert an NLCI-003 predicate into a causal, supporting, contradictory or other E004.2B relation.
- Never treat lexical overlap as semantic equivalence, truth, provenance verification or calibrated probability.
- Preserve the original mention and the knowledge record's provenance/evidence as separate sources.
- Ambiguous ties remain ambiguous; unsupported/no-overlap cases abstain.

## Explicit non-goals

No entity resolution, alias learning, coreference resolution, ontology alignment, synonym/paraphrase understanding, embedding/vector search, semantic inference, relation generation, contradiction resolution, evidence assessment, fact checking, confidence calibration, knowledge writes, memory updates, persistence, LLM, external network or database dependency.

## Acceptance criteria

1. Accept valid NLCI-003 output and a read-only E004.2B-compatible knowledge source.
2. Reject malformed semantic representations, invalid options and malformed knowledge records.
3. Match exact phrases and partial token overlap deterministically with transparent signals.
4. Preserve source mention IDs, exact text and UTF-16 offsets.
5. Mark equal top matches ambiguous and do not select a winner.
6. Never attempt to ground unresolved pronouns.
7. Exclude refuted and superseded records.
8. Preserve each candidate record's epistemic status, provenance and evidence references without upgrading them.
9. Prove the knowledge source snapshot is unchanged after grounding.
10. Return defensive, deeply immutable results.
11. Run the combined NLCI-001 → NLCI-004 regression on Node.js 22, 24 and 26.
12. Modify only the NLCI-004 directory and its dedicated workflow.

## Example

Given the mention `Alice` and two eligible knowledge records whose contents both contain `Alice` with equal lexical scores, NLCI-004 returns `ambiguous_match` with both record IDs. It does not choose an identity, create a link, or change either record.
