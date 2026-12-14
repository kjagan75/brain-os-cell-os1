import { createHash } from "node:crypto";
import { copyFile, lstat, readFile, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { SqliteKnowledgeStore } from "./sqlite-knowledge-store.mjs";
const FORMAT="brain-os-knowledge-store",VERSION=1;
const digest=value=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
function validate(envelope){
 if(!envelope||typeof envelope!=="object"||!envelope.payload||typeof envelope.checksum!=="string")throw new Error("invalid knowledge store envelope");
 const p=envelope.payload;if(digest(p)!==envelope.checksum)throw new Error("knowledge store checksum mismatch");
 if(p.format!==FORMAT)throw new Error("invalid knowledge store format");if(p.schemaVersion!==VERSION)throw new Error("unsupported knowledge store schema version");
 if(!Number.isInteger(p.revision)||p.revision<0||!Array.isArray(p.records))throw new Error("invalid knowledge store payload");
 const ids=new Set();for(const r of p.records){if(!r||typeof r.id!=="string"||!r.id.trim()||typeof r.content!=="string"||!r.content.trim()||typeof r.createdAt!=="string"||!r.metadata||typeof r.metadata!=="object"||Array.isArray(r.metadata))throw new Error("invalid knowledge record");if(ids.has(r.id))throw new Error("duplicate knowledge record id");ids.add(r.id);}
 if(p.revision!==p.records.length)throw new Error("legacy revision does not match record count; manual reconciliation required");return p;
}
export async function migrateJsonSnapshot({sourcePath,targetPath,backupPath}={}){
 if(typeof sourcePath!=="string"||!sourcePath.trim()||typeof targetPath!=="string"||!targetPath.trim())throw new Error("sourcePath and targetPath are required");
 if(sourcePath===targetPath)throw new Error("source and target paths must differ");
 const source=await readFile(sourcePath,"utf8");let envelope;try{envelope=JSON.parse(source);}catch{throw new Error("legacy knowledge store is not valid JSON");}
 const payload=validate(envelope);
 try{await lstat(targetPath);throw new Error("target already exists; refusing to overwrite");}catch(e){if(e.code!=="ENOENT")throw e;}
 if(backupPath){try{await lstat(backupPath);throw new Error("backup already exists; refusing to overwrite");}catch(e){if(e.code!=="ENOENT")throw e;}await copyFile(sourcePath,backupPath);}
 const store=await new SqliteKnowledgeStore({filePath:targetPath}).open();
 try{for(let i=0;i<payload.records.length;i+=500){const batch=payload.records.slice(i,i+500);if(batch.length)await store.addMany(batch.map(r=>({id:r.id,content:r.content,createdAt:r.createdAt,metadata:r.metadata})));}if(store.revision!==payload.revision||store.count!==payload.records.length)throw new Error("migration count or revision verification failed");await store.close();
 const verify=await new SqliteKnowledgeStore({filePath:targetPath}).open();try{if(verify.revision!==payload.revision||verify.count!==payload.records.length)throw new Error("post-reopen migration verification failed");for(let i=0;i<payload.records.length;i+=500){const expected=payload.records.slice(i,i+500);const actual=verify.listPage({afterSequence:i,limit:500}).records;if(JSON.stringify(actual)!==JSON.stringify(expected))throw new Error("post-reopen record verification failed");}}finally{await verify.close();}
 return {sourcePath,targetPath,backupPath:backupPath??null,records:payload.records.length,revision:payload.revision,checksumVerified:true,roundTripVerified:true};
 }catch(error){try{await store.close();}catch{}await rm(targetPath,{force:true}).catch(()=>{});await rm(targetPath+"-wal",{force:true}).catch(()=>{});await rm(targetPath+"-shm",{force:true}).catch(()=>{});throw error;}
}