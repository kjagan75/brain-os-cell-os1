import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { createProgressiveBrain } from "./learning/progressive-brain.mjs";

const brain = await createProgressiveBrain();
const input = createInterface({ input: stdin, output: stdout });
try {
  console.log("BRAIN-OS local learning loop (Qwen via Ollama). Type /exit to quit.");
  while (true) {
    const query = await input.question("\nYou: ");
    if (query.trim().toLowerCase() === "/exit") break;
    if (!query.trim()) continue;
    try {
      const result = await brain.ask(query);
      console.log("\nBRAIN-OS: " + result.answer);
      console.log("Memory used: " + result.memoryUsed.length + " | New concepts learned: " + result.learned.length + " | Total concepts: " + result.knowledgeCount);
      if (result.learned.length) console.log("Learned: " + result.learned.map(item => item.term).join(", "));
    } catch (error) {
      console.error("Request failed: " + error.message);
    }
  }
} finally {
  input.close();
  await brain.close();
}
