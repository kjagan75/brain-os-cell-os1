const clamp = value => Math.max(0, Math.min(1, value));
const clone = value => JSON.parse(JSON.stringify(value));
const finiteUnit = (value, label) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(label + " must be a finite number in [0, 1]");
  }
  return value;
};

function normalizeNeurons(neurons) {
  if (!Array.isArray(neurons) || neurons.length === 0) throw new Error("neurons must be a non-empty array");
  const ids = new Set();
  return neurons.map(neuron => {
    if (!neuron || typeof neuron.id !== "string" || !neuron.id.trim()) throw new Error("neuron id is required");
    if (ids.has(neuron.id)) throw new Error("duplicate neuron id: " + neuron.id);
    ids.add(neuron.id);
    return {
      id: neuron.id,
      activation: finiteUnit(neuron.activation ?? 0, "activation"),
      threshold: finiteUnit(neuron.threshold ?? 0.5, "threshold"),
      decayRate: finiteUnit(neuron.decayRate ?? 0, "decayRate")
    };
  }).sort((a, b) => a.id.localeCompare(b.id));
}

function normalizeSynapses(synapses, neuronIds) {
  if (!Array.isArray(synapses)) throw new Error("synapses must be an array");
  const ids = new Set();
  return synapses.map(synapse => {
    if (!synapse || typeof synapse.id !== "string" || !synapse.id.trim()) throw new Error("synapse id is required");
    if (ids.has(synapse.id)) throw new Error("duplicate synapse id: " + synapse.id);
    ids.add(synapse.id);
    if (!neuronIds.has(synapse.from) || !neuronIds.has(synapse.to)) throw new Error("synapse endpoint not found: " + synapse.id);
    if (synapse.kind !== "excitatory" && synapse.kind !== "inhibitory") throw new Error("synapse kind must be excitatory or inhibitory");
    if (typeof synapse.weight !== "number" || !Number.isFinite(synapse.weight) || synapse.weight <= 0 || synapse.weight > 1) {
      throw new Error("synapse weight must be a finite number in (0, 1]");
    }
    return { id: synapse.id, from: synapse.from, to: synapse.to, kind: synapse.kind, weight: synapse.weight };
  }).sort((a, b) => a.id.localeCompare(b.id));
}

export class DeterministicActivationEngine {
  #neurons;
  #synapses;
  #wave = 0;

  constructor({ neurons, synapses = [] } = {}) {
    this.#neurons = normalizeNeurons(neurons);
    this.#synapses = normalizeSynapses(synapses, new Set(this.#neurons.map(n => n.id)));
  }

  getState() {
    return {
      wave: this.#wave,
      neurons: clone(this.#neurons),
      synapses: clone(this.#synapses)
    };
  }

  step({ stimuli = {} } = {}) {
    if (!stimuli || typeof stimuli !== "object" || Array.isArray(stimuli)) throw new Error("stimuli must be an object keyed by neuron id");
    const neuronById = new Map(this.#neurons.map(neuron => [neuron.id, neuron]));
    for (const [id, value] of Object.entries(stimuli)) {
      if (!neuronById.has(id)) throw new Error("stimulus neuron not found: " + id);
      finiteUnit(value, "stimulus for " + id);
    }

    const prior = new Map(this.#neurons.map(neuron => [neuron.id, neuron.activation]));
    const fired = this.#neurons.filter(neuron => prior.get(neuron.id) >= neuron.threshold).map(neuron => neuron.id);
    const incoming = new Map(this.#neurons.map(neuron => [neuron.id, []]));
    for (const synapse of this.#synapses) {
      if (!fired.includes(synapse.from)) continue;
      const signal = prior.get(synapse.from) * synapse.weight * (synapse.kind === "inhibitory" ? -1 : 1);
      incoming.get(synapse.to).push({ synapseId: synapse.id, sourceId: synapse.from, kind: synapse.kind, signal });
    }

    const contributions = [];
    const next = this.#neurons.map(neuron => {
      const decay = prior.get(neuron.id) * (1 - neuron.decayRate);
      const stimulus = stimuli[neuron.id] ?? 0;
      const signals = incoming.get(neuron.id).sort((a, b) => a.synapseId.localeCompare(b.synapseId));
      const netInput = signals.reduce((sum, item) => sum + item.signal, 0);
      const rawActivation = decay + stimulus + netInput;
      const activation = clamp(rawActivation);
      contributions.push({
        neuronId: neuron.id, priorActivation: prior.get(neuron.id), decayedActivation: decay,
        stimulus, incoming: signals, netInput, rawActivation, activation
      });
      return { ...neuron, activation };
    });

    this.#neurons = next;
    this.#wave += 1;
    const nextFired = next.filter(neuron => neuron.activation >= neuron.threshold).map(neuron => neuron.id);
    return {
      wave: this.#wave,
      firedAtStart: fired,
      firedAtEnd: nextFired,
      contributions,
      neurons: clone(next)
    };
  }

  run({ stimuli = {}, maxWaves = 10 } = {}) {
    if (!Number.isInteger(maxWaves) || maxWaves < 1 || maxWaves > 10000) {
      throw new Error("maxWaves must be an integer in [1, 10000]");
    }
    const waves = [];
    let stopReason = "max-waves";
    for (let i = 0; i < maxWaves; i += 1) {
      const result = this.step({ stimuli: i === 0 ? stimuli : {} });
      waves.push(result);
      if (result.firedAtEnd.length === 0) {
        stopReason = "quiescent";
        break;
      }
    }
    return { waves, state: this.getState(), stopReason };
  }
}
