import {DatabaseSync} from 'node:sqlite';
export class SqliteMemory{
 constructor(path){
  this.db=new DatabaseSync(path);
  this.db.exec(`CREATE TABLE IF NOT EXISTS brain_model(id INTEGER PRIMARY KEY CHECK(id=1),weights_json TEXT NOT NULL,updates INTEGER NOT NULL,rate REAL NOT NULL);
  CREATE TABLE IF NOT EXISTS experiences(id INTEGER PRIMARY KEY AUTOINCREMENT,state REAL NOT NULL,action REAL NOT NULL,predicted REAL NOT NULL,actual REAL NOT NULL,prediction_error REAL NOT NULL);
  CREATE TABLE IF NOT EXISTS knowledge(key TEXT PRIMARY KEY,value TEXT NOT NULL);`);
  this.saveModelStatement=this.db.prepare('INSERT INTO brain_model(id,weights_json,updates,rate) VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET weights_json=excluded.weights_json,updates=excluded.updates,rate=excluded.rate');
  this.loadModelStatement=this.db.prepare('SELECT weights_json,updates,rate FROM brain_model WHERE id=1');
  this.insertExperienceStatement=this.db.prepare('INSERT INTO experiences(state,action,predicted,actual,prediction_error) VALUES(?,?,?,?,?)');
  this.countStatement=this.db.prepare('SELECT COUNT(*) AS count FROM experiences');
  this.saveKnowledgeStatement=this.db.prepare('INSERT INTO knowledge(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
  this.loadKnowledgeStatement=this.db.prepare('SELECT value FROM knowledge WHERE key=?');
 }
 saveModel(model){const d=model.toJSON();this.saveModelStatement.run(JSON.stringify(d.weights),d.updates,d.rate);}
 loadModel(){const r=this.loadModelStatement.get();return r?{weights:JSON.parse(r.weights_json),updates:r.updates,rate:r.rate}:null;}
 recordExperience({state,action,predicted,actual,error}){this.insertExperienceStatement.run(state,action,predicted,actual,error);}
 saveKnowledge(key,value){this.saveKnowledgeStatement.run(key,JSON.stringify(value));}
 loadKnowledge(key){const r=this.loadKnowledgeStatement.get(key);return r?JSON.parse(r.value):null;}
 get experienceCount(){return this.countStatement.get().count;}
 close(){this.db.close();}
}
