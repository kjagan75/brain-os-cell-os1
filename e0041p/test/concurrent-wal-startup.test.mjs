import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteKnowledgeStore } from "../src/sqlite-knowledge-store.mjs";

async function freshDatabase(t, trial) {
  const directory = await mkdtemp(join(tmpdir(), `brain-os-e0041p-wal-${trial}-`));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return join(directory, "knowledge.sqlite");
}

function runWriter(filePath, prefix) {
  const moduleUrl = new URL("../src/sqlite-knowledge-store.mjs", import.meta.url).href;
  const source = `
    const { SqliteKnowledgeStore } = await import(${JSON.stringify(moduleUrl)});
    const store = await new SqliteKnowledgeStore({ filePath: process.env.BRAIN_OS_DB }).open();
    await store.addMany(Array.from({ length: 60 }, (_, i) => ({
      id: process.env.BRAIN_OS_PREFIX + i,
      content: "concurrent startup record " + i,
      metadata: { writer: process.env.BRAIN_OS_PREFIX, sequence: i }
    })));
    console.log(JSON.stringify({ count: store.count, revision: store.revision }));
    await store.close();
  `;
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(process.execPath, ["--input-type=module", "-e", source], {
      env: { ...process.env, BRAIN_OS_DB: filePath, BRAIN_OS_PREFIX: prefix },
      stdio: ["ignore", "pipe", "pipe"]
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", chunk => { stdout += chunk; });
    child.stderr.setEncoding("utf8").on("data", chunk => { stderr += chunk; });
    child.once("error", rejectPromise);
    child.once("close", code => {
      if (code !== 0) {
        rejectPromise(new Error(`writer ${prefix} exited ${code}: ${stderr || stdout}`));
        return;
      }
      try {
        resolvePromise(JSON.parse(stdout.trim().split("\\n").at(-1)));
      } catch (error) {
        rejectPromise(new Error(`writer ${prefix} returned invalid output: ${stdout}; ${error.message}`));
      }
    });
  });
}

test("E004.1P retries concurrent WAL first-open across two processes on five fresh databases", { timeout: 60000 }, async t => {
  for (let trial = 1; trial <= 5; trial += 1) {
    const filePath = await freshDatabase(t, trial);
    const results = await Promise.all([
      runWriter(filePath, `trial${trial}-left-`),
      runWriter(filePath, `trial${trial}-right-`)
    ]);
    assert.equal(results.length, 2);
    for (const result of results) {
      // A process may finish before its peer commits; the final reopened
      // database below is the authoritative combined-write assertion.
      assert.ok(result.count >= 60 && result.count <= 120);
      assert.ok(result.revision >= 60 && result.revision <= 120);
    }

    const reopened = await new SqliteKnowledgeStore({ filePath }).open();
    const records = reopened.list();
    assert.equal(reopened.count, 120);
    assert.equal(reopened.revision, 120);
    assert.equal(new Set(records.map(record => record.id)).size, 120);
    assert.equal(records.length, 120);
    await reopened.close();
  }
});
