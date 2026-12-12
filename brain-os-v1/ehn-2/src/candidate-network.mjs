import { HybridNeuron, HybridNeuronNetwork } from '../../ehn-1/src/engine.mjs';
import { BalancedNeutralPlasticSynapse } from './candidates/balanced-neutral-stdp.mjs';

// EHN-2 network adapter: reuse frozen EHN-1 neuron dynamics and event logging,
// replacing only the synapse rule. Snapshots carry an explicit rule identifier.
export class BalancedNeutralHybridNeuronNetwork extends HybridNeuronNetwork {
  constructor({ dbPath = ':memory:', restore = true } = {}) {
    super({ dbPath, restore: false });
    if (restore) this.restoreCandidateSnapshot();
  }

  connect(preId, postId, options = {}) {
    if (!this.neurons.has(preId) || !this.neurons.has(postId)) {
      throw new Error('both synapse endpoints must exist');
    }
    if (this.synapses.some((s) => s.preId === preId && s.postId === postId)) {
      throw new Error('duplicate synapse');
    }
    const synapse = new BalancedNeutralPlasticSynapse(preId, postId, options);
    this.synapses.push(synapse);
    return synapse;
  }

  save() {
    const snapshot = {
      synapseRule: 'balanced-neutral-stdp-v1',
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

  restoreCandidateSnapshot() {
    const row = this.db.prepare('SELECT snapshot_json FROM model_snapshots WHERE id = 1').get();
    if (!row) return;
    const snapshot = JSON.parse(row.snapshot_json);
    if (snapshot.synapseRule !== 'balanced-neutral-stdp-v1') {
      throw new Error('snapshot does not contain the EHN-2 balanced-neutral synapse rule');
    }
    this.tickCount = snapshot.tickCount;
    this.neurons = new Map(snapshot.neurons.map((n) => [n.id, new HybridNeuron(n.id, n)]));
    this.synapses = snapshot.synapses.map((s) =>
      new BalancedNeutralPlasticSynapse(s.preId, s.postId, s)
    );
    this.lastSpikes = snapshot.lastSpikes;
  }
}
