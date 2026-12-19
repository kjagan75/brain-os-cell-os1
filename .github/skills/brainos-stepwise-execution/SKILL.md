---
name: brainos-stepwise-execution
description: Execute BRAIN-OS milestones one controlled step at a time, keeping Git state, evidence, and the live plan tracker synchronized.
---

# BRAIN-OS Stepwise Execution Skill

## Purpose

Use this skill whenever continuing an authorised BRAIN-OS milestone or experiment. The plan/tracker is the execution ledger, not a retrospective summary. Every step must have a recorded start, evidence checkpoint, end state, and next action.

## Non-negotiable governance

- Work only on the explicitly authorised working branch.
- Never merge to `main`, close a milestone, activate a later milestone, or widen scope without explicit user approval and all documented gates.
- Preserve existing decisions and exclusions. For E004.1G, SQLite is the selected core backend; Neo4j is optional comparative/research scope, not a mandatory parity gate.
- Distinguish code/test evidence from production integration evidence. E004.1G graph-adapter tests do not prove E004.1P knowledge-store production wiring.
- Never claim a test, workflow, artifact, review, or commit succeeded unless its exact evidence was inspected.
- Never label an automated self-check as an independent review.
- If a hard blocker, missing permission, irreversible action, or governance approval gate is reached, record it and stop that action. Continue other independent, already-authorised work where safe.

## Required cycle for every step

### 1. Start checkpoint — before changing files

Record in the live plan:
- Step ID, objective, acceptance criteria, authorised scope, and exclusions.
- UTC start timestamp.
- Git branch and exact starting commit SHA.
- Working-tree state if available; if not available through the connected GitHub interface, say it is unavailable rather than assuming clean.
- Relevant source paths, test paths, prior evidence, unresolved risks, and dependencies.
- State = `IN PROGRESS`.

### 2. Inspect and plan

- Read the current plan and relevant architecture/decision records before editing.
- Inspect current branch head and recent commits; detect external changes before writing.
- Identify the smallest safe change and a reproducible test for it.
- Identify whether the next action is autonomous, approval-gated, or blocked.
- Do not repeat already-completed work unless new evidence invalidates it.

### 3. Execute within scope

- Make the smallest coherent change.
- Add or update tests that demonstrate the intended behaviour and failure cases.
- Preserve historical evidence; mark unsupported figures unverified rather than silently replacing them.
- Keep optional research dependencies out of required core validation.
- If a test fails, inspect the exact log, classify code failure vs test expectation/environment failure, fix only the demonstrated issue, and rerun.

### 4. Verify and capture evidence

For each relevant validation, record:
- Workflow/run ID and URL, exact tested commit SHA, job ID/name, status and conclusion.
- Test command and exact passed/failed counts.
- Relevant log excerpts or machine-readable artifact names/URLs and their provenance.
- Benchmark repetitions, raw samples, fixture/environment metadata, and workload category where applicable.
- What the evidence proves and, equally importantly, what it does not prove.
- Any skipped, optional, flaky, unavailable, or still-running work.

A green run on an earlier commit is not fresh validation of a later commit. Tie all evidence to the exact commit.

### 5. End checkpoint — before moving on

Update the live plan with:
- UTC end timestamp.
- Result: `PASSED`, `PARTIAL`, `NEEDS CORRECTION`, `BLOCKED`, or `NOT RUN`.
- Exact ending branch and commit SHA.
- Changed paths/commits and validation evidence.
- Acceptance criteria satisfied/unsatisfied.
- Residual risks and explicit limitations.
- Next eligible step and whether it is autonomous or approval-gated.

Commit tracker changes on the working branch. Do not mark the step complete until the tracker records the evidence. Re-read the tracker and verify the resulting commit/branch head before proceeding.

### 6. Select the next step autonomously

Proceed automatically only when:
- The next step is in the approved plan and its prerequisites are met.
- It does not cross an explicit approval or governance gate.
- The action is reversible or safely testable in the working branch.
- Required permissions and evidence are available.

If several steps are eligible, choose the earliest dependency-respecting step. Prefer independent evidence collection in parallel only when it cannot cause conflicting writes or obscure provenance.

## Git and evidence status block

Every user-facing checkpoint and every tracker step must include:

| Field | Required value |
|---|---|
| Branch | Exact branch name |
| HEAD | Full commit SHA |
| Git delta | Changed paths/commit(s); working-tree state only if actually known |
| Step | ID and state |
| Validation | Run/job IDs, conclusion, exact test counts |
| Artifacts | Exact names/links or `not yet available` |
| Evidence boundary | What is and is not proven |
| Next | Next step and autonomy/gate status |

Do not report a clean working tree from GitHub branch metadata alone; the GitHub Contents API does not expose a local working tree.

## E004.1G-specific controls

- SQLite is the chosen core backend for this acceptance work.
- Neo4j adapter/benchmark jobs are optional research evidence and must not block the SQLite core gate unless the plan explicitly changes.
- Keep cold build, warm cache hit, mutation/invalidation, and rebuild measurements separate.
- Preserve raw per-trial benchmark output and environment/fixture metadata.
- State SQLite concurrency claims at the tested level. A same-process, two-connection test does not establish multi-process write guarantees.
- Record E004.1G adapter/cache validation separately from E004.1P knowledge-store integration.
- E004.1G closure requires fresh CI tied to the final commit, required acceptance evidence, and genuine independent review. Do not start E004.2 until its separate gate is passed and authorised.

## User update format

At each step start, report the step, branch/HEAD, objective, and planned evidence. At each step end, report result, exact Git/CI evidence, limitations, tracker commit, and next action. Keep updates concise and evidence-led.
