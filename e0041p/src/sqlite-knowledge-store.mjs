import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
const VERSION = 1;
const clone = value => JSON.parse(JSON.stringify(value));
function normalise({id=randomUUID(),content,metadata={},createdAt=new Date().toISOString()}={}) {
 if(typeof id!=="string"||!id.trim()) throw new Error("id must be a non-empty string");
 if(typeof content!=="string"||!content.trim()) throw new Error("content must be a non-empty string");
 if(typeof createdAt!=="string"||!createdAt.trim()) throw new Error("createdAt must be a non-empty string");
 if(!metadata||typeof metadata!=="object"||Array.isArray(metadata)) throw new Error("metadata must be a plain JSON object");
 const p=Object.getPrototypeOf(metadata); if(p!==Object.prototype&&p!==null) throw new Error("metadata must be a plain JSON object");
 let metadataJson; try { metadataJson=JSON.stringify(metadata); } catch { throw new Error("metadata must be JSON serializable"); }
 if(metadataJson===undefined) throw new Error("metadata must be JSON serializable");
 return {id,content,createdAt,metadataJson};
}
const decode = row => row ? {id:row.id,content:row.content,createdAt:row.created_at,metadata:JSON.parse(row.metadata_json)} : null;
export class SqliteKnowledgeStore {
 #filePath; #busyTimeoutMs; #db=null; #closed=true; #writeQueue=Promise.resolve();
 constructor({filePath,busyTimeoutMs=5000}={}) { if(typeof filePath!=="string"||!filePath.trim()) throw new Error("filePath is required"); if(!Number.isInteger(busyTimeoutMs)||busyTimeoutMs<0) throw new Error("invalid busyTimeoutMs"); this.#filePath=filePath; this.#busyTimeoutMs=busyTimeoutMs; }
 get revision(){this.#assertOpen();return Number(this.#db.prepare("SELECT value FROM store_meta WHERE key='revision'").pluck().get());}
 get count(){this.#assertOpen();return Number(this.#db.prepare("SELECT COUNT(*) FROM knowledge_records").pluck().get());}
 async open(){if(!this.#closed&&this.#db)return this;await mkdir(dirname(this.#filePath),{recursive:true});const db=new Database(this.#filePath);try{db.pragma("busy_timeout = "+this.#busyTimeoutMs);db.pragma("journal_mode = WAL");db.pragma("synchronous = FULL");db.pragma("foreign_keys = ON");db.exec("CREATE TABLE IF NOT EXISTS store_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL); CREATE TABLE IF NOT EXISTS knowledge_records(sequence INTEGER PRIMARY KEY AUTOINCREMENT,id TEXT NOT NULL UNIQUE,content TEXT NOT NULL,created_at TEXT NOT NULL,metadata_json TEXT NOT NULL);");db.transaction(()=>{db.prepare("INSERT OR IGNORE INTO store_meta(key,value) VALUES('schema_version',?)").run(String(VERSION));db.prepare("INSERT OR IGNORE INTO store_meta(key,value) VALUES('revision','0')").run();})();const version=db.prepare("SELECT value FROM store_meta WHERE key='schema_version'").pluck().get();if(Number(version)!==VERSION)throw new Error("unsupported SQLite knowledge store schema version");const check=db.pragma("quick_check");if(check[0]?.quick_check!=="ok")throw new Error("SQLite knowledge store integrity check failed");this.#db=db;this.#closed=false;return this;}catch(e){db.close();throw e;}}
 add(options={}){return this.addMany([options]).then(rows=>rows[0]);}
 addMany(optionsList=[]){const op=this.#writeQueue.then(()=>this.#addMany(optionsList));this.#writeQueue=op.catch(()=>{});return op;}
 async #addMany(optionsList){this.#assertOpen();if(!Array.isArray(optionsList)||!optionsList.length)throw new Error("addMany requires at least one record");const records=optionsList.map(normalise);const ids=new Set();for(const r of records){if(ids.has(r.id))throw new Error("duplicate knowledge record id in batch");ids.add(r.id);}const insert=this.#db.prepare("INSERT INTO knowledge_records(id,content,created_at,metadata_json) VALUES(?,?,?,?)");const tx=this.#db.transaction(()=>{for(const r of records)insert.run(r.id,r.content,r.createdAt,r.metadataJson);this.#db.prepare("UPDATE store_meta SET value=CAST(value AS INTEGER)+? WHERE key='revision'").run(records.length);});tx();return records.map(r=>({id:r.id,content:r.content,createdAt:r.createdAt,metadata:JSON.parse(r.metadataJson)}));}
 get(id){this.#assertOpen();return decode(this.#db.prepare("SELECT id,content,created_at,metadata_json FROM knowledge_records WHERE id=?").get(id));}
 listPage({afterSequence=0,limit=100}={}){this.#assertOpen();if(!Number.isInteger(afterSequence)||afterSequence<0)throw new Error("afterSequence must be non-negative");if(!Number.isInteger(limit)||limit<1||limit>10000)throw new Error("limit must be between 1 and 10000");const rows=this.#db.prepare("SELECT sequence,id,content,created_at,metadata_json FROM knowledge_records WHERE sequence>? ORDER BY sequence LIMIT ?").all(afterSequence,limit);return {records:rows.map(decode),nextCursor:rows.length===limit?Number(rows[rows.length-1].sequence):null};}
 list({limit,afterSequence=0}={}){this.#assertOpen();if(!Number.isInteger(afterSequence)||afterSequence<0)throw new Error("afterSequence must be non-negative");let rows;if(limit===undefined)rows=this.#db.prepare("SELECT id,content,created_at,metadata_json FROM knowledge_records WHERE sequence>? ORDER BY sequence").all(afterSequence);else{if(!Number.isInteger(limit)||limit<1||limit>10000)throw new Error("limit must be between 1 and 10000");rows=this.#db.prepare("SELECT id,content,created_at,metadata_json FROM knowledge_records WHERE sequence>? ORDER BY sequence LIMIT ?").all(afterSequence,limit);}return rows.map(decode);}
 async close(){await this.#writeQueue;this.#assertOpen();this.#db.close();this.#db=null;this.#closed=true;}
 #assertOpen(){if(this.#closed||!this.#db)throw new Error("knowledge store is not open");}
}