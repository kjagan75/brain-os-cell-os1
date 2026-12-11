import { DatabaseSync } from 'node:sqlite';
import { BalancedNeutralPlasticSynapse } from './candidates/balanced-neutral-stdp.mjs';

export class BalancedNeutralSynapseStore {
  constructor(dbPath = ':memory:') {
    this.db = new DatabaseSync(dbPath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS ehn2_candidate_synapse (
        id INTEGER PRIMARY KEY CHECK(id = 1),
        snapshot_json TEXT NOT NULL
      );
    `);
  }

  save(synapse) {
    const snapshot = synapse.toJSON();
    this.db.prepare(
      'INSERT INTO ehn2_candidate_synapse(id, snapshot_json) VALUES(1, ?) ON CONFLICT(id) DO UPDATE SET snapshot_json = excluded.snapshot_json'
    ).run(JSON.stringify(snapshot));
    return snapshot;
  }

  load() {
    const row = this.db.prepare('SELECT snapshot_json FROM ehn2_candidate_synapse WHERE id = 1').get();
    if (!row) return null;
    const snapshot = JSON.parse(row.snapshot_json);
    return new BalancedNeutralPlasticSynapse(snapshot.preId, snapshot.postId, snapshot);
  }

  close() {
    this.db.close();
  }
}
