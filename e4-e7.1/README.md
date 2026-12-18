# E4–E7.1 — Shared Cognitive Learning Interface and English Level 1 Pilot

## Purpose

Create the first small integration seam for applying BRAIN-OS persistent knowledge to a language-learning task. This is a staged milestone: Level 1 must demonstrate that knowledge is persisted, retrieved after restart, applied to held-out probes, and uncertainty is handled without guessing.

## Implemented in this pilot

- E4 memory: stores the alphabet sequence and vowel set as classified knowledge records in the existing E004.1P SQLite store.
- E4 retrieval: reloads the records through the existing E004.2B SQLite retrieval adapter, including after closing and reopening the database.
- Transfer check: applies the stored vowel/consonant rule to held-out letters q, x and z.
- Evaluation check: reports exact accuracy for the held-out probes and abstains on an unknown symbol.
- Tests: persistence/restart, held-out transfer, unknown-input abstention and invalid teaching-data rejection.

## Run

```sh
npm install --prefix e0041p --no-audit --no-fund
node --test e4-e7.1/test/*.test.mjs
```

## Important boundaries

This is an E4-backed Level 1 interface pilot, not a completed E4–E7 integration. The current main branch does not expose a single reusable E5–E7 language-learning API for this task. The held-out rule check is a bounded adapter test; it must not be reported as proof that the E5 or E6 engines were invoked. Its confidence/abstention check is not E7 independent acceptance. The prior E7 governance decision remains in force: independent review and corrective work only until its gates pass.

The alphabet and vowel teaching fixture is explicit. This pilot does not autonomously discover English from raw text and cannot write a school essay. Levels 2–6 and essay generation remain blocked on completing the shared interface and proving that each capability is supplied by the actual cognitive components rather than a hard-coded language template.

## Required next gates

1. Independently review the E4.3/E4.4 evidence and retrieval foundations; resolve open findings before claiming E4 acceptance.
2. Map and implement actual E5 knowledge-discovery and E6 transfer/reasoning adapters against the same persisted knowledge model.
3. Keep E7 to its authorised independent review/corrective scope; do not broaden it or declare it accepted without independent evidence.
4. Only after these gates, extend to English Levels 2–6 and attempt a school essay with no complete essay, sentences, or propositions supplied to the generator.
5. The final essay must include a provenance trace and a clean-restart reproduction test. If the system cannot support a claim from learned knowledge, it must abstain rather than invent it.

No merge is authorised by this milestone.
