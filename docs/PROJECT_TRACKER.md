# BRAIN-OS Project Tracker

> **Source of truth:** this file. Update it in the same branch/PR as each project increment.  
> **Last updated:** 2026-12-10  
> **Tracking format:** Git-managed Markdown. The previous Excel tracker is superseded and is no longer authoritative.

## Current status

| Item | Status | Evidence / notes |
|---|---|---|
| Integrated product track | V0.3 in progress | Build a small, safe end-to-end cognitive/task loop first, then deepen capabilities. |
| Current increment | V0.3.11 — read-only plan/observation reconciler | PR [#105](https://github.com/kjagan75/brain-os-cell-os1/pull/105), draft/open/unmerged; exact-head validation pending. |
| Current implementation boundary | Dry-run only | V0.3.9 composes cognition, evidence-readiness evaluation and a dry-run preview. It does not execute external actions. |
| Experiments | E005.3 execution prohibited | No seed allocation, experiment runs or held-out-data access without a separately frozen protocol and explicit user approval. |
| Mainline changes | Approval required | Never approve or merge a PR without the user's explicit instruction. |
| Excel tracker | Superseded | Do not maintain or rely on the old workbook. |

## Immediate next actions

1. **Review PR #104's contract document** for completeness and consistency with existing evaluator, executor and evidence contracts.
2. If the contract is sound, implement **V0.3.11 — read-only plan/observation reconciler** on a branch based on PR #104.
3. Add deterministic synthetic contract tests covering:
   - matching observations to planned actions/steps;
   - evidence provenance and linkage;
   - success-criterion assessment;
   - missing, failed, stale or conflicting observations;
   - verified completion versus held/unverified outcomes.
4. Keep V0.3.11 strictly read-only: no action execution, SQLite writes, knowledge mutation, experiments, seed allocation or held-out-data access.
5. Run relevant CI and record exact commit SHA and workflow run IDs. Do not mark the increment complete until the evidence is checked.
6. Continue the end-to-end path only after the reconciler is independently reviewed. Execution remains separately approval-gated.

## Active V0.3 delivery sequence

| Increment | PR | Branch | Status | Validation / notes |
|---|---:|---|---|---|
| V0.2-9.1 booking approval integration | #94 | `brain-os-v0.2-9-1-booking-approval-integration` | Draft/open/unmerged | Exact-head CI run #48570079543 passed. |
| V0.2-9.2 booking crash recovery | #95 | `brain-os-v0.2-9-2-booking-crash-recovery` | Draft/open/unmerged | Head SHA and CI evidence not recorded in this tracker. |
| V0.3.1 general cognitive engine | #96 | `brain-os-v0.3-general-cognitive-engine` | Draft/open/unmerged | Exact-head push and PR CI passed. |
| V0.3.2 cognitive result contract | #97 | `brain-os-v0.3-2-cognitive-result-contract` | Draft/open/unmerged | CI evidence not recorded here. |
| V0.3.3 connected memory | #98 | `brain-os-v0.3-3-connected-memory` | Draft/open/unmerged | Exact-head push #48580985171 and PR #48580993932 passed. |
| V0.3.4 memory consolidation | #99 | `brain-os-v0.3-4-memory-consolidation` | Draft/open/unmerged | Exact-head push #48595262814 and PR #48595278430 passed. |
| V0.3.5 memory-guided reasoning | #100 | `brain-os-v0.3-5-memory-guided-reasoning` | Draft/open/unmerged | Exact-head push #48598236138 and PR #48598245265 passed. |
| V0.3.6 general reasoning demo | #101 | `brain-os-v0.3-6-general-reasoning-demo` | Draft/open/unmerged | Exact-head push #48604601695 and PR #48604620473 passed. Canonical roadmap/handover docs updated in this PR. |
| V0.3.7 task-engine continuity audit | #102 | `brain-os-v0.3-7-task-engine-continuity-audit` | Draft/open/unmerged | Head `7595f3209b1d7e1cc01e235b2e57d87cb84ccb9e`; exact-head CI run #48627992218 passed. |
| V0.3.9 safe task-loop dry run | #103 | `brain-os-v0.3-9-safe-task-loop-dry-run` | Reviewed; draft/open/unmerged | Head `a0f4d7828ef116d1f714970907a369860d5d171d`; push CI #48632660076 and PR CI #48632672756 passed. Independent review found no blocking defect within dry-run scope. |
| V0.3.10 observation/outcome evidence contracts | #104 | `brain-os-v0.3-10-observation-outcome-contracts` | Draft/open/unmerged; contract amended after review | Contract now defines canonical SHA-256 plan identity, attempt IDs/selection, scoped evidence envelopes, explicit freshness policy and trusted evaluation time. Documentation only; no runtime CI required. Head `cafd61c3ddf43c2828d5e685960456d60676a1f3`. |\n| V0.3.11 read-only plan/observation reconciler | #105 | `brain-os-v0.3-11-read-only-observation-reconciler` | Draft/open/unmerged; exact-head CI and independent code review pending | Head `2c2db9dc2d32d3dc6cf539df76530fb74426f55d`. Adds `observation-reconciler.mjs` and synthetic tests. No workflow run surfaced yet for this exact head. |

**Stacking:** PR #103 is based on PR #102's branch. PR #104 is based on PR #103's branch. Keep this dependency chain explicit; do not retarget or merge branches casually.

## Recent technical findings

### V0.3.9 / PR #103

- The safe task-loop dry run composes `runCognitiveEngine`, `evaluateCognitiveResult` and `runBoundedExecution` in hard-coded dry-run mode.
- It does not invoke registered action adapters or perform external actions.
- It does not obtain execution approval.
- Readiness is not equivalent to verified completion; completion remains unverified.
- Insufficient evidence leaves the task held, even if a dry-run preview is produced.
- Scope is cognition → evidence-readiness → dry-run preview, not a complete autonomous task loop.
- Missing capabilities still include actual approval-gated execution, outcome observation/reconciliation, verified completion, recovery integration and outcome learning.

### V0.3.10 / PR #104

- Defines action observations, evidence linkage, success-criterion assessment, missing/conflicting/failed evidence handling and verified-completion rules.
- Documentation only; no runtime behavior or experiments changed.
- Review and CI status must be recorded when verified.

## Architecture and programme roadmap

BRAIN-OS is the application-neutral cognitive operating system / artificial-brain research programme. CELL-OS is a possible distributed cellular computational substrate to host and scale it. AGI is a research objective, not an achieved capability.

| Workstream | Purpose | Current position |
|---|---|---|
| E001 | Independent baseline and collective foundations | Historical baseline complete. |
| E002 | Adaptive collective / intelligent-cell experiments | E002.1–E002.18 completed as historical evidence. |
| E003 | Independent learning and hypothesis-driven adaptation | E003.1–E003.5 accepted within documented synthetic scope. |
| E004 | Persistent knowledge, graph, activation and classification substrate | Core foundations integrated; continue hardening. |
| E005 | Knowledge improvement, prediction-error detection and evidence-based revision | Active scientific workstream. E005.1 is routine CI regression baseline; E005.3 is tightly governed. |
| E006 | Collective intelligence and evidence-gated knowledge sharing | Planned. |
| E007 | Autonomous Agent OS / complete task engine | Foundations exist; broader candidate generation, selection, executive control, observation and adaptation remain to integrate/evaluate. |
| E008 | Real-world problem solving and transfer | Planned. |

Provisional E009–E014 (causal world model, continual transfer, advanced reasoning, grounded multimodal, embodied and distributed intelligence grid) are later research directions; they must not bypass E008 evidence.

### Design principles and boundaries

- CPU-first, model-independent intelligence core. An LLM may assist language and interpretation, but is not the source of truth, memory, reasoning authority or validation.
- Build a complete small end-to-end system, then deepen each layer.
- Preserve reproducibility, provenance, explicit evidence and held-out-data separation.
- Existing deterministic planner selects explicitly registered capabilities using declared mappings, prerequisites and dependency ordering. Do not describe it as a general solution generator.
- Current memory retrieval is substantially lexical/relationship based; do not claim human-like semantic understanding.
- SQLite is the authoritative embedded reference store. Neo4j Community was evaluated as an alternative, not made mandatory.
- CELL-OS's initial 100-cell research topology (40 compute, 25 memory, 20 communication, 10 control, 5 reserve) is a starting hypothesis, not a proven optimum.

## Governance rules

1. **No unapproved merge:** PRs remain open/draft until the user explicitly authorises approval or merge.
2. **No experiment by implication:** E005.3 experiments, seed allocation and held-out-data access require explicit user authorisation and a frozen protocol with a verified fresh development range.
3. **No weakened gates:** Never weaken evidence or acceptance gates merely to make CI pass.
4. **No unsupported completion:** Mark work complete only after reviewing relevant tests and exact-head CI evidence.
5. **No external side effects without approval:** Dry-run and preview must remain non-executing unless a separately approved execution path is implemented.
6. **Keep workflows consolidated:** Three GitHub Actions workflows only — BRAIN-OS CI, BRAIN-OS Release Validation, and BRAIN-OS Monitor. Historical experiment suites must not run as routine CI.

## How to resume

When the user says **“Next”**:

1. Read this tracker from the current relevant branch / latest project PR.
2. Check the latest GitHub PR and exact-head CI state before assuming anything has passed.
3. Continue the first unchecked immediate next action; do not skip dependencies.
4. Update this file with the new increment, branch, PR, commit SHA, CI run IDs, review findings, status and next action.
5. State clearly if any evidence is unavailable or not yet verified.
6. Do not merge or approve without explicit user authorisation.

When the user asks **“What is the plan?”** or **“Refer to the plan”**, use this file together with the canonical master plan and experiment roadmap. This tracker records execution state; it does not replace the detailed architecture documents.
