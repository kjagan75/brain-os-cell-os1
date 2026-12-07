import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runKuralOneThroughBrainOs } from "./src/brain-os-kural1-runtime.mjs";

const directory = await mkdtemp(join(tmpdir(), "brain-os-kural1-"));
try {
  const result = await runKuralOneThroughBrainOs({
    filePath: join(directory, "knowledge.sqlite")
  });
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
} finally {
  await rm(directory, { recursive: true, force: true });
}
