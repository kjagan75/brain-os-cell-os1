# EHN-1 — Experience-driven Hybrid Neuron

A small CPU-first, experience-driven spiking-neuron prototype. It is isolated from the existing BRAIN-OS V1 prototype and all legacy experiments.

## Run

Requires Node.js 22.13+ (Node 24 is used in CI).

```bash
npm test
npm run demo
```

The demo uses a temporary SQLite database by default. Pass a path to retain it:

```bash
node src/demo.mjs ./data/ehn-1.sqlite
```

## Demonstrated behaviour

1. A source neuron fires in response to an input pulse.
2. Before training, its weak synapse does not activate the target neuron.
3. Repeated causal experience (source fires, then target fires) strengthens the synapse through STDP-inspired timing updates.
4. A source-only probe then activates the target: the network has learned an association from experience.
5. The learned network is saved to SQLite, reloaded in a fresh process-level object, and probed again.

This is a minimal learning experiment, not evidence of semantic understanding or general intelligence. The target's firing during training is an externally supplied teaching event; the prototype demonstrates temporal association learning, not fully autonomous concept discovery.

## Design

See [SPEC.md](docs/SPEC.md) and [PLAN.md](docs/PLAN.md).