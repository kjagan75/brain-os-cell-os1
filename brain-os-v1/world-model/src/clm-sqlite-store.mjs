import {DatabaseSync} from 'node:sqlite';
import {OnlineFeatureDiscovery} from './representation-discovery.mjs';
export class ClmSqliteStore {
 constructor(path){this.db=new DatabaseSync(path);this.db.exec('CREATE TABLE IF NOT EXISTS clm_model(id INTEGER PRIMARY KEY CHECK(id=1), state_json TEXT NOT NULL)');this.saveStmt=this.db.prepare('INSERT INTO clm_model(id,state_json) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET state_json=excluded.state_json');this.loadStmt=this.db.prepare('SELECT state_json FROM clm_model WHERE id=1');}
 save(model){this.saveStmt.run(JSON.stringify(model.toJSON()));}
 load(){const row=this.loadStmt.get();return row?OnlineFeatureDiscovery.fromJSON(JSON.parse(row.state_json)):null;}
 close(){this.db.close();}
}
