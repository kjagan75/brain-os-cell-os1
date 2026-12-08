import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { createQwenBrainOsRuntime } from "./learning/qwen-brain-runtime.mjs";

const filePath = process.env.BRAIN_OS_DB_PATH ?? ".brain-os/brain-os.sqlite";
let runtime;
try {
  runtime = createQwenBrainOsRuntime({ filePath });
} catch (error) {
  process.stderr.write(`BRAIN-OS chat cannot start: ${error.message}\n`);
  process.stderr.write("Check the local BRAIN-OS database configuration. Ollama is contacted only when BRAIN-OS has a knowledge miss.\n");
  process.exitCode = 1;
}

if (runtime) {
  const terminal = createInterface({ input: stdin, output: stdout });
  stdout.write("BRAIN-OS chat — checks shared memory first, then consults local Qwen through Ollama on a miss.\n");
  stdout.write("Type /exit to quit. Start Ollama and pull qwen3:4b first. Model-generated knowledge is retained as a hypothesis unless independently validated.\n");

  try {
    while (true) {
      const query = (await terminal.question("\nYou: ")).trim();
      if (!query) continue;
      if (query === "/exit") break;
      const result = await runtime.answer({ query });
      if (result.status !== "answered") {
        stdout.write(`BRAIN-OS: No answer available (${result.status}). ${result.error ?? ""}\n`);
        continue;
      }
      const origin = result.source === "brain_os" ? "BRAIN-OS memory" : `${result.provider} (${result.model})`;
      stdout.write(`\n[${origin}; status: ${result.epistemicStatus}]\n${result.answer}\n`);
      if (result.source === "external_model") {
        stdout.write(result.retention?.stored
          ? `[Retained in shared BRAIN-OS knowledge store: ${result.retention.knowledgeRef}]\n`
          : `[Not retained: ${result.retention?.error ?? "retention unavailable"}]\n`);
      }
    }
  } finally {
    terminal.close();
  }
}
