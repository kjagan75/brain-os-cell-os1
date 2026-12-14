import {DatabaseSync} from 'node:sqlite';
export class E2E4Memory{
 constructor(path){
  this.db=new DatabaseSync(path);
  this.db.exec(`CREATE TABLE IF NOT EXISTS e2e4_model(id INTEGER PRIMARY KEY CHECK(id=1),payload TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS e2e4_experiences(id INTEGER PRIMARY KEY AUTOINCREMENT,kind TEXT NOT NULL,x_json TEXT NOT NULL,action_json TEXT NOT NULL,y_json TEXT NOT NULL,prediction_error REAL);`);
  this.saveStatement=this.db.prepare('INSERT INTO e2e4_model(id,payload) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload');
  this.loadStatement=this.db.prepare('SELECT payload FROM e2e4_model WHERE id=1');
  this.insertStatement=this.db.prepare('INSERT INTO e2e4_experiences(kind,x_json,action_json,y_json,prediction_error) VALUES(?,?,?,?,?)');
  this.countStatement=this.db.prepare('SELECT COUNT(*) AS count FROM e2e4_experiences');
 }
 saveModel(model){this.saveStatement.run(JSON.stringify(model));}
 loadModel(){const row=this.loadStatement.get();return row?JSON.parse(row.payload):null;}
 record({kind='observed',x,action,y,predictionError=null}){this.insertStatement.run(kind,JSON.stringify(x),JSON.stringify(action),JSON.stringify(y),predictionError);}
 get experienceCount(){return this.countStatement.get().count;}
 close(){this.db.close();}
}
