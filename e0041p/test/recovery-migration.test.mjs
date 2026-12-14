import test from "node:test";import assert from "node:assert/strict";
import {createHash} from "node:crypto";import {mkdtemp,readFile,writeFile,rm} from "node:fs/promises";import {tmpdir} from "node:os";import {join} from "node:path";
import {spawn} from "node:child_process";import {pathToFileURL} from "node:url";
import {migrateJsonSnapshot} from "../src/migrate-json-snapshot.mjs";import {SqliteKnowledgeStore} from "../src/sqlite-knowledge-store.mjs";
async function fixture(t){const dir=await mkdtemp(join(tmpdir(),"brain-os-recovery-"));t.after(()=>rm(dir,{recursive:true,force:true}));return dir;}
function legacy(records){const payload={format:"brain-os-knowledge-store",schemaVersion:1,revision:records.length,records};return JSON.stringify({payload,checksum:createHash("sha256").update(JSON.stringify(payload)).digest("hex")},null,2)+"\n";}
test("JSON migration preserves records, timestamps, metadata, checksum and source",async t=>{const dir=await fixture(t),source=join(dir,"legacy.json"),target=join(dir,"target.sqlite"),backup=join(dir,"legacy.backup.json");const records=Array.from({length:37},(_,i)=>({id:"id-"+i,content:"knowledge "+i,createdAt:"2026-01-01T00:00:00.000Z",metadata:{kind:i%2?"inference":"observation",n:i}}));const raw=legacy(records);await writeFile(source,raw);const result=await migrateJsonSnapshot({sourcePath:source,targetPath:target,backupPath:backup});assert.equal(result.records,37);assert.equal(result.revision,37);assert.equal(await readFile(source,"utf8"),raw);assert.equal(await readFile(backup,"utf8"),raw);const s=await new SqliteKnowledgeStore({filePath:target}).open();assert.deepEqual(s.list(),records);assert.equal(s.revision,37);await s.close();});
test("corrupt JSON checksum and existing target fail without changing source",async t=>{const dir=await fixture(t),source=join(dir,"bad.json"),target=join(dir,"target.sqlite");const raw=legacy([{id:"a",content:"valid",createdAt:"2026-01-01T00:00:00.000Z",metadata:{}}]);await writeFile(source,raw.replace("valid","tampered"));await assert.rejects(migrateJsonSnapshot({sourcePath:source,targetPath:target}),/checksum mismatch/);assert.equal(await readFile(source,"utf8"),raw.replace("valid","tampered"));await writeFile(source,raw);await writeFile(target,"keep");await assert.rejects(migrateJsonSnapshot({sourcePath:source,targetPath:target}),/already exists/);assert.equal(await readFile(target,"utf8"),"keep");});
test("abrupt process exit after committed transactions recovers all rows",async t=>{const dir=await fixture(t),db=join(dir,"crash.sqlite"),moduleUrl=pathToFileURL(new URL("../src/sqlite-knowledge-store.mjs",import.meta.url).pathname).href;const code=`import {SqliteKnowledgeStore} from ${JSON.stringify(moduleUrl)};const s=await new SqliteKnowledgeStore({filePath:${JSON.stringify(db)}}).open();await s.addMany(Array.from({length:200},(_,i)=>({id:"crash-"+i,content:"committed "+i,metadata:{i}})));process.exit(0);`;await new Promise((resolve,reject)=>{const child=spawn(process.execPath,["--input-type=module","-e",code],{stdio:"inherit"});child.on("error",reject);child.on("exit",code=>code===0?resolve():reject(new Error("crash worker failed: "+code)));});const recovered=await new SqliteKnowledgeStore({filePath:db}).open();assert.equal(recovered.count,200);assert.equal(recovered.revision,200);assert.equal(recovered.get("crash-199").metadata.i,199);await recovered.close();});
// This exercises concurrent first-open/WAL initialization as well as independent writers.
test("two independent Node processes initialize WAL concurrently and commit without losing records", async t => {
  const dir = await fixture(t);
  const moduleUrl = pathToFileURL(new URL("../src/sqlite-knowledge-store.mjs", import.meta.url).pathname).href;

  // Fresh databases make each iteration exercise the first transition into WAL mode.
  for (let iteration = 0; iteration < 5; iteration += 1) {
    const db = join(dir, "multi-" + iteration + ".sqlite");
    const code = `import {SqliteKnowledgeStore} from ${JSON.stringify(moduleUrl)};
const store = await new SqliteKnowledgeStore({filePath:${JSON.stringify(db)},busyTimeoutMs:10000}).open();
await store.addMany(Array.from({length:60},(_,i)=>({id:process.argv[1]+"-"+i,content:"writer "+process.argv[1]})));
await store.close();`;

    const run = tag => new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ["--input-type=module", "-e", code, tag], {stdio:"inherit"});
      child.on("error", reject);
      child.on("exit", code => code === 0 ? resolve() : reject(new Error("writer " + tag + " failed: " + code)));
    });

    await Promise.all([run("A"), run("B")]);
    const store = await new SqliteKnowledgeStore({filePath:db}).open();
    assert.equal(store.count, 120, "iteration " + iteration + " record count");
    assert.equal(store.revision, 120, "iteration " + iteration + " revision");
    assert.equal(new Set(store.list().map(record => record.id)).size, 120, "iteration " + iteration + " unique IDs");
    await store.close();
  }
});
