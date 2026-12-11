import { DatabaseSync } from 'node:sqlite';

function finite(value, name) {
  if (!Number.isFinite(value)) throw new TypeError(`${name} must be finite`);
}

export class HybridNeuron {
  constructor(id, options = {}) {
    if (typeof id !== 'string' || !id.trim()) throw new TypeError('neuron id is required');
    this.id = id;
    this.leak = options.leak ?? 0.8;
    this.threshold = options.threshold ?? 1;
    this.resetPotential = options.resetPotential ?? 0;
    this.adaptationDecay = options.adaptationDecay ?? 0.9;
    this.adaptationIncrement = options.adaptationIncrement ?? 0.05;
    this.refractorySteps = options.refractorySteps ?? 1;
    this.potential = options.potential ?? 0;
    this.adaptation = options.adaptation ?? 0;
    this.refractoryRemaining = options.refractoryRemaining ?? 0;

    if (!(this.leak > 0 && this.leak < 1)) throw new RangeError('leak must be between 0 and 1');
    if (!(this.threshold > 0)) throw new RangeError('threshold must be positive');
    if (!(this.adaptationDecay >= 0 && this.adaptationDecay < 1)) throw new RangeError('adaptationDecay must be in [0, 1)');
    if (!(this.adaptationIncrement >= 0)) throw new RangeError('adaptationIncrement must be non-negative');
    if (!Number.isInteger(this.refractorySteps) || this.refractorySteps < 0) throw new RangeError('refractorySteps must be a non-negative integer');
    for (const key of ['resetPotential', 'potential', 'adaptation']) finite(this[key], key);
  }

  step(inputCurrent = 0) {
    finite(inputCurrent, 'inputCurrent');
    if (this.refractoryRemaining > 0) {
      this.refractoryRemaining -= 1;
      this.adaptation *= this.adaptationDecay;
      this.potential = this.resetPotential;
      return false;
    }

    const integrated = this.leak * this.potential + inputCurrent - this.adaptation;
    if (integrated >= this.threshold) {
      this.potential = this.resetPotential;
      this.adaptation = this.adaptation * this.adaptationDecay + this.adaptationIncrement;
      this.refractoryRemaining = this.refractorySteps;
      return true;
    }

    this.potential = integrated;
    this.adaptation *= this.adaptationDecay;
    return false;
  }

  toJSON() {
    return {
      id: this.id,
      leak: this.leak,
      threshold: this.threshold,
      resetPotential: this.resetPotential,
      adaptationDecay: this.adaptationDecay,
      adaptationIncrement: this.adaptationIncrement,
      refractorySteps: this.refractorySteps,
      potential: this.potential,
      adaptation: this.adaptation,
      refractoryRemaining: this.refractoryRemaining
    };
  }
}

export class PlasticSynapse {
  constructor(preId, postId, options = {}) {
    if (preId === postId) throw new Error('self-connections are not supported in EHN-1');
    this.preId = preId;
    this.postId = postId;
    this.weight = options.weight ?? 0.1;
    this.minWeight = options.minWeight ?? 0;
    this.maxWeight = options.maxWeight ?? 2;
    this.aPlus = options.aPlus ?? 0.12;
    this.aMinus = options.aMinus ?? 0.05;
    this.traceDecay = options.traceDecay ?? 0.8;
    this.preTrace = options.preTrace ?? 0;
    this.postTrace = options.postTrace ?? 0;

    for (const key of ['weight', 'minWeight', 'maxWeight', 'aPlus', 'aMinus', 'traceDecay', 'preTrace', 'postTrace']) finite(this[key], key);
    if (this.minWeight > this.maxWeight || this.weight < this.minWeight || this.weight > this.maxWeight) throw new RangeError('synapse weight must be within its bounds');
    if (this.aPlus < 0 || this.aMinus < 0) throw new RangeError('STDP rates must be non-negative');
    if (!(this.traceDecay >= 0 && this.traceDecay < 1)) throw new RangeError('traceDecay must be in [0, 1)');
  }

  update(preSpike, postSpike) {
    this.preTrace *= this.traceDecay;
    this.postTrace *= this.traceDecay;

    if (preSpike) {
      this.weight -= this.aMinus * this.postTrace;
      this.preTrace += 1;
    }
    if (postSpike) {
      this.weight += this.aPlus * this.preTrace;
      this.postTrace += 1;
    }

    this.weight = Math.min(this.maxWeight, Math.max(this.minWeight, this.weight));
    return this.weight;
  }

  toJSON() {
    return {
      preId: this.preId,
      postId: this.postId,
      weight: this.weight,
      minWeight: this.minWeight,
      maxWeight: this.maxWeight,
      aPlus: this.aPlus,
      aMinus: this.aMinus,
      traceDecay: this.traceDecay,
      preTrace: this.preTrace,
      postTrace: this.postTrace
    };
  }
}

export class HybridNeuronNetwork {
  constructor({ dbPath = ':memory:', restore = true } = {}) {
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    if (dbPath !== ':memory:') this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS experience_events (
        tick INTEGER PRIMARY KEY,
        inputs_json TEXT NOT NULL,
        spikes_json TEXT NOT NULL,
        learning_enabled INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS model_snapshots (
        id INTEGER PRIMARY KEY CHECK(id = 1),
        snapshot_json TEXT NOT NULL
      );
    `);
    this.neurons = new Map();
    this.synapses = [];
    this.tickCount = 0;
    this.lastSpikes = {};
    if (restore) this.#restore();
  }

  addNeuron(id, options = {}) {
    if (this.neurons.has(id)) throw new Error(`neuron already exists: ${id}`);
    const neuron = new HybridNeuron(id, options);
    this.neurons.set(id, neuron);
    this.lastSpikes[id] ??= false;
    return neuron;
  }

  connect(preId, postId, options = {}) {
    if (!this.neurons.has(preId) || !this.neurons.has(postId)) throw new Error('both synapse endpoints must exist');
    if (this.synapses.some((s) => s.preId === preId && s.postId === postId)) throw new Error('duplicate synapse');
    const synapse = new PlasticSynapse(preId, postId, options);
    this.synapses.push(synapse);
    return synapse;
  }

  step(externalInputs = {}, { learn = true } = {}) {
    for (const [id, value] of Object.entries(externalInputs)) {
      if (!this.neurons.has(id)) throw new Error(`unknown input neuron: ${id}`);
      finite(value, `input for ${id}`);
    }

    const spikes = {};
    for (const [id, neuron] of this.neurons) {
      let current = externalInputs[id] ?? 0;
      for (const synapse of this.synapses) {
        if (synapse.postId === id && this.lastSpikes[synapse.preId]) current += synapse.weight;
      }
      spikes[id] = neuron.step(current);
    }

    if (learn) {
      for (const synapse of this.synapses) {
        synapse.update(spikes[synapse.preId], spikes[synapse.postId]);
      }
    }

    this.db.prepare(
      'INSERT INTO experience_events(tick, inputs_json, spikes_json, learning_enabled) VALUES(?, ?, ?, ?)'
    ).run(this.tickCount, JSON.stringify(externalInputs), JSON.stringify(spikes), learn ? 1 : 0);

    const result = { tick: this.tickCount, spikes, potentials: Object.fromEntries([...this.neurons].map(([id, n]) => [id, n.potential])) };
    this.lastSpikes = spikes;
    this.tickCount += 1;
    return result;
  }

  summary() {
    return {
      ticks: this.tickCount,
      neurons: this.neurons.size,
      synapses: this.synapses.length,
      experienceEvents: Number(this.db.prepare('SELECT COUNT(*) AS count FROM experience_events').get().count),
      weights: this.synapses.map((s) => ({ pre: s.preId, post: s.postId, weight: s.weight }))
    };
  }

  save() {
    const snapshot = {
      tickCount: this.tickCount,
      neurons: [...this.neurons.values()].map((n) => n.toJSON()),
      synapses: this.synapses.map((s) => s.toJSON()),
      lastSpikes: this.lastSpikes
    };
    this.db.prepare(
      'INSERT INTO model_snapshots(id, snapshot_json) VALUES(1, ?) ON CONFLICT(id) DO UPDATE SET snapshot_json = excluded.snapshot_json'
    ).run(JSON.stringify(snapshot));
    return snapshot;
  }

  close() {
    this.save();
    this.db.close();
  }

  #restore() {
    const row = this.db.prepare('SELECT snapshot_json FROM model_snapshots WHERE id = 1').get();
    if (!row) return;
    const snapshot = JSON.parse(row.snapshot_json);
    this.tickCount = snapshot.tickCount;
    this.neurons = new Map(snapshot.neurons.map((n) => [n.id, new HybridNeuron(n.id, n)]));
    this.synapses = snapshot.synapses.map((s) => new PlasticSynapse(s.preId, s.postId, s));
    this.lastSpikes = snapshot.lastSpikes;
  }
}
