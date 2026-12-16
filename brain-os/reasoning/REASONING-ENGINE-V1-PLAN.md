# BRAIN-OS Reasoning Engine v1

**Status:** Active implementation branch; experimental capability, not a claim of general reasoning or AGI.  
**Branch:** `brain-os-reasoning-engine-v1`  
**Baseline:** `main` at `4774ebf3b317b0e71235ce1e03699de03457fb7a`  
**Scope:** A small, deterministic, inspectable reasoning kernel that composes with the existing BRAIN-OS runtime.

## Objective

Demonstrate a bounded reasoning cycle over explicit, provenance-bearing facts:

1. Validate a problem, facts and inference rules.
2. Separate observed/validated facts from provisional hypotheses.
3. Derive new facts using bounded forward chaining.
4. Detect contradictory conclusions instead of silently choosing one.
5. Produce a trace showing which premises and rules support each conclusion.
6. Return unresolved questions and uncertainty; never invent missing premises.
7. Evaluate the result against a held-out expected conclusion in tests.

This increment is symbolic and model-independent. It does not claim natural-language understanding, open-domain knowledge, causal discovery, or AGI.

## Reuse before adding

The engine is designed to sit above, not replace:
- `brain-os/runtime/cognitive-cycle.mjs` for task validation and evidence-aware retrieval;
- `brain-os/runtime/sqlite-knowledge-retriever.mjs` for current lexical retrieval;
- `brain-os/runtime/deterministic-planner.mjs` for registered, bounded action planning;
- `brain-os/runtime/task-evaluator.mjs` for outcome reconciliation;
- E004.2B knowledge classification and E004.1P SQLite persistence;
- NLCI-001–006 for input/semantic/evidence structures when those contracts are integrated.

No second knowledge authority or database is introduced.

## Architecture

`Problem + facts + rules` → `validation` → `bounded inference` → `conflict analysis` → `proof trace` → `reasoning result`.

The initial inference model is positive, monotonic, function-free Horn-style rules with exact predicate/arity matching. Rules may require multiple premises. A rule derives a conclusion only when every premise is present. The engine is bounded by maximum facts, rules, derivation steps and wall-independent deterministic iteration limits.

Each fact has:
- predicate and ordered arguments;
- epistemic status (`observed`, `inferred`, `hypothesis`, `validated`, `refuted`);
- provenance/source reference;
- optional confidence in [0,1].

Only `observed` and `validated` facts are eligible as trusted premises in v1. Derived conclusions are `inferred`; they do not become validated truth. Hypotheses remain separate and cannot silently support trusted conclusions.

## v1 delivery sequence

### RE-001 — Bounded symbolic inference kernel
- Typed/validated fact and rule contracts.
- Multi-premise forward chaining with deterministic ordering.
- Cycle/duplicate protection and hard resource limits.
- Proof trace with premise IDs and rule IDs.
- Unit tests for valid inference, multi-hop inference, malformed input, cycles and limits.

### RE-002 — Conflict and uncertainty handling
- Detect opposite-polarity conclusions for the same proposition.
- Surface unsupported queries as unknown.
- Keep provisional hypotheses separate from trusted conclusions.
- Never resolve conflict by confidence score alone.
- Tests for contradiction, missing evidence and provisional-only support.

### RE-003 — BRAIN-OS runtime integration
- Adapter from cognitive-cycle evidence records into reasoning facts.
- Domain-neutral result contract.
- No direct database writes from the reasoning kernel.
- Tests proving provenance/status preservation and no mutation.

### RE-004 — Held-out reasoning demonstration
- Synthetic relational tasks with train/test separation.
- At least two-hop and three-hop inference, reordered facts/rules, irrelevant facts, contradictory evidence and paraphrase-independent structured inputs.
- Compare against no-inference baseline and direct lookup.
- Report accuracy, contradiction detection, unknown handling, trace validity, latency and resource bounds.
- No promotion based solely on training examples.

### RE-005 — Planning handoff
- Convert only supported conclusions into candidate preconditions for the existing deterministic planner.
- Preserve authorization and execution gates.
- No autonomous external side effects.

## Acceptance gates

A milestone is complete only when:
- all deterministic unit tests pass on supported Node versions;
- every derived conclusion has a replayable proof trace;
- no hypothesis/refuted/superseded fact is promoted to trusted evidence;
- contradictions are explicitly reported;
- missing premises yield `unknown`, not fabricated answers;
- inference terminates within declared limits;
- held-out results are reported separately from development tests;
- existing BRAIN-OS runtime and NLCI suites remain unchanged and pass in CI.

## Explicit non-goals for v1

- LLM-based chain-of-thought or hidden reasoning.
- Free-form natural-language parsing or generation.
- Probabilistic/Bayesian belief revision.
- Causal inference, counterfactual simulation or analogical transfer.
- Self-modifying rules, autonomous tool use or unrestricted planning.
- Any AGI, consciousness or human-level reasoning claim.

These may be considered only after v1 exposes reliable contracts and measurable limitations.

## Governance

This work is isolated on `brain-os-reasoning-engine-v1`. It must not merge, alter NLCI or M15.3.6G branches, access reserved/blind experiment data, change workflow policy, or execute external actions. CI is the validation authority; merging remains a separate explicit decision.
