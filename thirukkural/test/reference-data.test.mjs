import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const reference = JSON.parse(await readFile(
  new URL("../references/kural-1-10-reference.json", import.meta.url),
  "utf8"
));

test("Kural 1-10 reference set has complete unique coverage and provenance", () => {
  assert.equal(reference.schemaVersion, 1);
  assert.equal(reference.kurals.length, 10);
  assert.deepEqual(reference.kurals.map(item => item.number), [1,2,3,4,5,6,7,8,9,10]);
  assert.ok(reference.sources.some(source => source.id === "tamil-cict-1982" && source.url));
  assert.ok(reference.sources.some(source => source.id === "english-pope-1886" && source.publicationYear === 1886 && source.url));
  assert.ok(reference.sources.some(source => source.id === "english-drew-lazarus-1885" && source.url));
});

test("each Kural has Tamil input and two separately attributed English references", () => {
  for (const item of reference.kurals) {
    assert.ok(item.tamil.trim(), `Kural ${item.number} Tamil text is required`);
    assert.ok(item.pope.trim(), `Kural ${item.number} Pope reference is required`);
    assert.ok(item.drewLazarus.trim(), `Kural ${item.number} Drew-Lazarus reference is required`);
  }
});

test("reference text is treated as evidence, not automatic model approval", () => {
  assert.match(reference.purpose, /human review/i);
  assert.match(reference.purpose, /not a single exclusive interpretation/i);
});
