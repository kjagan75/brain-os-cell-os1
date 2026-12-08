# BRAIN-OS / CELL-OS

An incremental research project exploring adaptive collectives, independent learning, persistent knowledge and a future general-purpose, model-independent intelligence architecture. The current repository contains reproducible experiments; it does not claim AGI.

- [General BRAIN-OS architecture](architecture/BRAIN_OS_AGI_ARCHITECTURE.md) — cognitive core, model-independent GenAI, Quick BRAIN, autonomous cluster intelligence and application interfaces.
- [End-to-End Application Playbook](docs/END_TO_END_APPLICATION_PLAYBOOK.md) — small complete applications for training, evaluating and incrementally improving the shared cognitive OS.
- [Experiment roadmap](docs/EXPERIMENT_ROADMAP.md) — forward delivery plan based on end-to-end vertical slices, retaining E001–E008 experiment history.
- [Qwen-first on-demand learning](docs/QWEN_ON_DEMAND_LEARNING.md) — check shared BRAIN-OS knowledge first, acquire missing information through a replaceable model adapter, validate, retain and reuse it.
- [Experiment roadmap](docs/EXPERIMENT_ROADMAP.md) — canonical E002–E008 sequence and provisional long-term workstreams.
- [E004.2B knowledge classification](e0042b/E0042B_PLAN.md) — explicit knowledge types, epistemic status, provenance, evidence and semantic relationships.
- [CIV-001 integrated cognitive validation](civ001/CIV001_PLAN.md) — cross-milestone validation across the E001–E004 foundations.
- [Thirukkural Intelligence](thirukkural/PROJECT_PLAN.md) — Tamil-to-English understanding, layered explanation, interpretation and provenance.
- [Humanoid robotics application architecture](architecture/HUMANOID_BRAIN_OS_ARCHITECTURE.md) — one application of the general core, not the definition of BRAIN-OS.

- **E001 — Baseline:** 100 identical agents, no learning or communication.
- **E002 — Adaptive collective:** initial learning and communication prototype; retained for comparison.
- **E002.1 — Contextual learning:** context-specific learning and reward-weighted neighbour messages.
- **E002.2 — Demand-responsive collective:** public scarcity feedback rewards under-supplied actions.
- **E002.3 — Local adaptive collective:** partial local sensing, private episodic memory, local reinforcement and adaptive reward-weighted peer communication.
- **E002.4 — Emergent specialisation and resilience:** persistent demand, local sensing, communication and energy failures.
- **E002.5 — Resilience and emergent specialization:** controlled workload phases, permanent cell loss, role metrics and four network topologies.
- **E002.6 — Dynamic cell population:** temporary failures and recovery, joining, permanent departures, reproduction and inherited learning under a population cap.
- **E002.7 — Self-organising specialisation:** partial local sensing, peer observation sharing, decentralized niche formation and role reorganisation across changing demand phases.
- **E002.8 — Decentralized capacity negotiation:** cells advertise local capacity and commitments, estimate unmet neighbourhood demand and coordinate without a central allocator.
- **E002.9 — Confidence-weighted local reservations:** expiring commitments, damped local deficits and neighbour acknowledgements, tested against independent and naive coordination baselines.
- **E002.10 — Persistence and hysteresis-based coordination:** persistent shortage signals, minimum commitment duration and switching margins, with acknowledgement ablations.
- **E002.11 — Optional bounded peer influence:** independent local decisions remain primary; neighbour observations can provide a small bounded correction, with confidence and persistence ablations.
- **E002.12 — Receiver-validated knowledge transfer:** cells exchange compact experience packets; receivers test transferred knowledge against their own outcomes before accepting it, compared with unvalidated sharing and no-sharing baselines.
- **E002.13 — Independent knowledge acquisition:** each cell privately acquires experience, forms and tests hypotheses against alternatives, and retains validated context-specific knowledge across recurring contexts; includes local-UCB and forgetting controls.
- **E002.14 — Stale knowledge detection and self-correction:** cells monitor prediction errors, invalidate outdated knowledge and relearn when recurring contexts change; includes stationary, drifting and misleading-evidence environments.
- **E002.15 — Competing hypotheses and selective revalidation:** cells compare competing action hypotheses, calibrate confidence, distinguish sustained reward shifts from transient noise and revise only affected context knowledge.
- **E002.16 — Active information acquisition and curiosity:** cells choose observations using fixed exploration, uncertainty, expected information gain or information gain per acquisition cost.
- **E002.17 — Value-of-information learning:** cells estimate whether another observation could change their best decision, account for acquisition cost and stop exploring when further information is not worth its cost.
- **E002.18 — Selective experiment acquisition:** cells evaluate whether testing an alternative action could change their best decision, subtract immediate opportunity cost, and report which observations actually change the selected action.

These are computational abstractions inspired by biology, not biologically faithful simulations or claims of consciousness. Genetic evolution remains disabled in all experiments.

## Requirements
Node.js 20+. No external dependencies.

## Run in Codespaces
```bash
npm test
npm run e001
npm run e002
npm run e0022
npm run e0023
npm run e0024
npm run e0025
npm run e0026
npm run e0027
npm run e0028
npm run e0029
npm run e00210
npm run e00211
npm run e00212
npm run e00213
npm run e00214
npm run e00215
npm run e00216
npm run e00217
npm run e00218
```

E002.3 through E002.18 have independent test suites and multi-seed benchmarks. E002.4 compares random control, local learning, fixed-neighbour communication and adaptive-trust communication under changing demand and energy failures. Outcomes are hypotheses to measure, not guaranteed improvements.


## One-click BRAIN-OS workspace (GitHub Codespaces)

**[Open BRAIN-OS with local Qwen in GitHub Codespaces](https://codespaces.new/kjagan75/brain-os-cell-os1?ref=qwen-on-demand-learning)**

The Codespaces development container is configured to:
- Install the existing E004.1G and E004.1P dependencies.
- Install Ollama automatically.
- Start the local Ollama service.
- Download `qwen3:4b` into the Codespace (not into Git).
- Set the local Qwen endpoint and the existing shared E004.1P database path.
- Start Ollama again when the Codespace restarts.

Choose a Codespaces machine with at least 4 CPUs and 16 GB RAM. Initial creation takes time because the Qwen model must be downloaded. Once the workspace is ready, open its terminal and run:

```bash
npm run brain-os:chat
```

To verify the local provider setup:

```bash
bash .devcontainer/verify-local-qwen.sh
```

The Codespace is a cloud development machine, not a Git repository feature. You must open the link and create the Codespace once; GitHub then builds and configures it from this repository. The Codespace's `.brain-os/brain-os.sqlite` is its persistent shared BRAIN-OS database. It is not automatically the SQLite file on any separate Windows PC.

## Local Qwen-backed BRAIN-OS chat

BRAIN-OS uses the existing E004.1P shared store through E004.2B classification and P3 associative retrieval first. On a knowledge miss, it calls local Qwen through Ollama by default. No API key, cloud account or Python setup is required.

1. Install [Ollama for Windows](https://ollama.com/download/windows).
2. In PowerShell, download and start the default model:

```powershell
ollama pull qwen3:4b
ollama serve
```

If Ollama is already running as a Windows service, just run `ollama pull qwen3:4b`; do not start a second server.

Then, from the repository folder:

```bash
npm run brain-os:chat
```

Defaults: Ollama at `http://127.0.0.1:11434`, model `qwen3:4b`, shared database `.brain-os/brain-os.sqlite`. Override with `OLLAMA_HOST`, `OLLAMA_MODEL`, and `BRAIN_OS_DB_PATH`. The cloud Qwen adapter remains available as an optional provider implementation, but is not required for the default local workflow. Model-generated knowledge remains a hypothesis unless independently validated. This is a research prototype, not evidence of independent language understanding or AGI.

To run the Kural 1 cold/warm smoke test against that same shared database (without clearing or creating a separate database), ensure Ollama is running with the `qwen3:4b` model available, then run:

```bash
npm run brain-os:test:shared-kural1
```

The command prints the actual first and second responses, their source, provider-call count, retention reference and store record count. If the first request is already answered from memory, it reports that cold acquisition was not exercised.
