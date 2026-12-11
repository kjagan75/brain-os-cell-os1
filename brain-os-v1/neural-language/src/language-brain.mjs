import { HybridNeuronNetwork } from '../../ehn-1/src/engine.mjs';

const encode = (kind, token) => `${kind}:${encodeURIComponent(token)}`;
const decode = (id) => decodeURIComponent(id.slice(id.indexOf(':') + 1));

export function tokenize(text) {
  return String(text).normalize('NFC')
    .split(/[\\s\\p{P}\\p{S}]+/u)
    .map((part) => part.trim())
    .filter(Boolean);
}

export class NeuralLanguageBrain {
  constructor({ dbPath = ':memory:', restore = true, learningRate = 0.25, threshold = 1 } = {}) {
    this.network = new HybridNeuronNetwork({ dbPath, restore });
    this.learningRate = learningRate;
    this.threshold = threshold;
    this.sources = new Map();
    this.targets = new Map();
    this.connected = new Set();

    for (const id of this.network.neurons.keys()) {
      if (id.startsWith('ta:')) this.sources.set(decode(id), id);
      if (id.startsWith('en:')) this.targets.set(decode(id), id);
    }
    for (const synapse of this.network.synapses) this.connected.add(`${synapse.preId}->${synapse.postId}`);
  }

  #ensureNeuron(kind, token) {
    const id = encode(kind, token);
    if (!this.network.neurons.has(id)) {
      this.network.addNeuron(id, { threshold: this.threshold, leak: 0.8, adaptationIncrement: 0, refractorySteps: 0 });
    }
    (kind === 'ta' ? this.sources : this.targets).set(token, id);
    return id;
  }

  #ensureConnection(sourceId, targetId) {
    const key = `${sourceId}->${targetId}`;
    if (!this.connected.has(key)) {
      this.network.connect(sourceId, targetId, {
        weight: 0.02, minWeight: 0, maxWeight: 4,
        aPlus: this.learningRate, aMinus: 0, traceDecay: 0.8
      });
      this.connected.add(key);
    }
  }

  #resetTransientState() {
    for (const neuron of this.network.neurons.values()) {
      neuron.potential = 0;
      neuron.adaptation = 0;
      neuron.refractoryRemaining = 0;
    }
    this.network.lastSpikes = Object.fromEntries([...this.network.neurons.keys()].map((id) => [id, false]));
  }

  trainAlignedPair(tamilToken, englishToken, { repetitions = 8 } = {}) {
    if (!tamilToken || !englishToken) throw new TypeError('both aligned tokens are required');
    if (!Number.isInteger(repetitions) || repetitions < 1) throw new RangeError('repetitions must be a positive integer');
    const sourceId = this.#ensureNeuron('ta', tamilToken.normalize('NFC'));
    const targetId = this.#ensureNeuron('en', englishToken.normalize('NFC'));
    this.#ensureConnection(sourceId, targetId);

    for (let i = 0; i < repetitions; i += 1) {
      this.#resetTransientState();
      this.network.step({ [sourceId]: 2 });
      this.network.step({ [targetId]: 2 });
    }
    this.#resetTransientState();
    return { tamilToken, englishToken, repetitions, weight: this.network.synapses.find((s) => s.preId === sourceId && s.postId === targetId).weight };
  }

  trainAlignedSentence(tamilText, englishText, { repetitions = 8 } = {}) {
    const ta = tokenize(tamilText);
    const en = tokenize(englishText);
    if (ta.length !== en.length) {
      throw new Error(`aligned training requires equal token counts; got Tamil=${ta.length}, English=${en.length}`);
    }
    return ta.map((token, i) => this.trainAlignedPair(token, en[i], { repetitions }));
  }

  predictToken(tamilToken) {
    const token = tamilToken.normalize('NFC');
    const sourceId = this.sources.get(token);
    if (!sourceId) return { input: token, known: false, outputs: [] };

    this.#resetTransientState();
    this.network.step({ [sourceId]: 2 }, { learn: false });
    const result = this.network.step({}, { learn: false });
    const outputs = Object.entries(result.spikes)
      .filter(([id, fired]) => fired && id.startsWith('en:'))
      .map(([id]) => ({ token: decode(id), weight: this.network.synapses.find((s) => s.preId === sourceId && s.postId === id)?.weight ?? 0 }))
      .sort((a, b) => b.weight - a.weight);
    this.#resetTransientState();
    return { input: token, known: true, outputs };
  }

  probeSentence(text) {
    return tokenize(text).map((token) => this.predictToken(token));
  }

  summary() {
    return {
      neurons: this.network.neurons.size,
      synapses: this.network.synapses.length,
      sourceTokens: this.sources.size,
      targetTokens: this.targets.size,
      experienceEvents: this.network.summary().experienceEvents,
      learnedPairs: this.network.synapses.filter((s) => s.weight > 0.02).length
    };
  }

  close() {
    this.network.close();
  }
}
