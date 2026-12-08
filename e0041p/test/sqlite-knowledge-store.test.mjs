import test from "node:test"; import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises"; import {tmpdir} from "node:os"; import {join} from "node:path";
import {SqliteKnowledgeStore} from "../src/sqlite-knowledge-store.mjs";
async function fixture(t){const dir=await mkdtemp(join(tmpdir(),"brain-os-e0041p-"));t.after(()=>rm(dir,{recursive:true,force:true}));return join(dir,"knowledge.sqlite");}
test("batch round trip and revision",async t=>{const filePath=await fixture(t);const s=await new SqliteKnowledgeStore({filePath}).open();const expected=await s.addMany(Array.from({length:250},(_,i)=>({id:"r"+i,content:"knowledge "+i,metadata:{sequence:i}})));assert.equal(s.revision,250);await s.close();const r=await new SqliteKnowledgeStore({filePath}).open();assert.deepEqual(r.list(),expected);assert.deepEqual(r.get("r42"),expected[42]);assert.equal(r.count,250);await r.close();});
test("duplicate and invalid batch writes are atomic",async t=>{const s=await new SqliteKnowledgeStore({filePath:await fixture(t)}).open();await assert.rejects(s.addMany([{id:"a",content:"ok"},{id:"b",content:" "} ]));assert.equal(s.count,0);assert.equal(s.revision,0);await s.add({id:"a",content:"ok"});await assert.rejects(s.add({id:"a",content:"duplicate"}));assert.equal(s.count,1);await s.close();});
test("indexed lookup and keyset pagination",async t=>{const s=await new SqliteKnowledgeStore({filePath:await fixture(t)}).open();await s.addMany(Array.from({length:10},(_,i)=>({id:String(i),content:String(i)})));assert.deepEqual(s.list({limit:3}).map(r=>r.id),["0","1","2"]);assert.deepEqual(s.list({limit:3,afterSequence:3}).map(r=>r.id),["3","4","5"]);const page=s.listPage({limit:4});assert.deepEqual(page.records.map(r=>r.id),["0","1","2","3"]);assert.equal(page.nextCursor,4);assert.deepEqual(s.listPage({limit:4,afterSequence:page.nextCursor}).records.map(r=>r.id),["4","5","6","7"]);assert.equal(s.get("9").content,"9");await s.close();});
test("two connections preserve all committed writes",async t=>{const filePath=await fixture(t);const a=await new SqliteKnowledgeStore({filePath}).open();const b=await new SqliteKnowledgeStore({filePath}).open();await Promise.all([a.addMany(Array.from({length:25},(_,i)=>({id:"a"+i,content:"A"}))),b.addMany(Array.from({length:25},(_,i)=>({id:"b"+i,content:"B"})))]);assert.equal(a.count,50);assert.equal(a.revision,50);assert.equal(new Set(a.list().map(r=>r.id)).size,50);await a.close();await b.close();});

test("concurrent first-open initialization is safe across independent connections",async t=>{
  const filePath=await fixture(t);
  const stores=await Promise.all(Array.from({length:6},()=>new SqliteKnowledgeStore({filePath,busyTimeoutMs:10000}).open()));
  await Promise.all(stores.map((store,index)=>store.add({id:"concurrent-"+index,content:"opened"})));
  assert.equal(stores[0].count,6);
  assert.equal(stores[0].revision,6);
  for(const store of stores) await store.close();
});
