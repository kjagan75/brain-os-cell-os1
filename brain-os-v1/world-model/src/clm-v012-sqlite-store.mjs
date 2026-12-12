import { DatabaseSync } from 'node:sqlite';
import { restoreClmV012Model } from './clm-v012-selectors.mjs';

export class ClmV012SqliteStore {
  constructor(path) {
    this.db = new DatabaseSync(path);
    this.db.exec('CREATE TABLE IF NOT EXISTS clm_v012_model(id INTEGER PRIMARY KEY CHECK(id=1), state_json TEXT NOT NULL)');
    this.saveStmt = this.db.prepare('INSERT INTO clm_v012_model(id,state_json) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET state_json=excluded.state_json');
    this.loadStmt = this.db.prepare('SELECT state_json FROM clm_v012_model WHERE id=1');
  }
  save(model) {
    if (typeof model?.toJSON !== 'function') throw new Error('expected a serializable CLM v0.1.2 model');
    this.saveStmt.run(JSON.stringify(model.toJSON()));
  }
  load() {
    const row = this.loadStmt.get();
    return row ? restoreClmV012Model(JSON.parse(row.state_json)) : null;
  }
  close() { this.db.close(); }
}
