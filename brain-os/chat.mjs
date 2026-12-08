import { createInterface } from "node:readline/promises";
import process, { stdin, stdout, stderr, env } from "node:process";
import { createBrainOsChatApplication } from "./learning/chat-application.mjs";

const cleanTerminalText = value => String(value)
  .replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, "")
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");

const production = env.NODE_ENV === "production";
if (production) {
  stderr.write("BRAIN-OS chat cannot start in production: connect an authenticated host identity resolver first.\n");
  process.exitCode = 1;
} else {
  let app;
  try {
    const allowQwen = env.BRAIN_OS_ALLOW_QWEN === "1";
    app = createBrainOsChatApplication({
      filePath: env.BRAIN_OS_DB_PATH ?? ".brain-os/brain-os.sqlite",
      ...(allowQwen ? { providerOptions: { model: env.OLLAMA_MODEL ?? "qwen3:4b" } } : {}),
      principalId: env.BRAIN_OS_LOCAL_PRINCIPAL_ID ?? "local-development-user",
      partitionId: env.BRAIN_OS_LOCAL_PARTITION_ID ?? "local-development-private"
    });
  } catch (error) {
    stderr.write("BRAIN-OS chat cannot start: " + cleanTerminalText(error.message) + "\n");
    process.exitCode = 1;
  }

  if (app) {
    const terminal = createInterface({ input: stdin, output: stdout });
    let lastExecution = null;
    let lastFeedbackRef = null;
    stdout.write("BRAIN-OS chat — shared cognitive runtime, shared E004.1P memory.\n");
    stdout.write("Provider: " + (env.BRAIN_OS_ALLOW_QWEN === "1" ? "optional local Qwen enabled" : "disabled") + ".\n");
    stdout.write("Commands: /feedback useful|incorrect|incomplete [comment], /learn <proposed answer>, /help, /exit.\n");
    stdout.write("Local CLI identity is for development only; production requires an authenticated host identity resolver.\n");

    try {
      while (true) {
        const input = (await terminal.question("\nYou: ")).trim();
        if (!input) continue;
        if (input === "/exit") break;
        if (input === "/help") {
          stdout.write("Ask a question, use /feedback useful|incorrect|incomplete [comment], then /learn <proposed answer> to submit a candidate revision, or /exit.\n");
          continue;
        }
        if (input.startsWith("/feedback")) {
          const match = input.match(/^\/feedback\s+(useful|incorrect|incomplete)(?:\s+([\s\S]*))?$/);
          if (!match || !lastExecution) {
            stdout.write("BRAIN-OS: feedback syntax is /feedback useful|incorrect|incomplete [comment], after a response.\n");
            continue;
          }
          try {
            const saved = await app.recordFeedback({
              request: lastExecution.request,
              result: lastExecution.result,
              rating: match[1],
              comment: match[2] ?? ""
            });
            lastFeedbackRef = saved.knowledgeRef;
            stdout.write("BRAIN-OS: feedback recorded as an observation (" + saved.knowledgeRef + "). It is not automatically promoted to validated knowledge.\n");
          } catch (error) {
            stdout.write("BRAIN-OS: feedback was not recorded: " + cleanTerminalText(error.message) + "\n");
          }
          continue;
        }
        if (input.startsWith("/learn")) {
          const candidateText = input.replace(/^\/learn\s*/, "").trim();
          if (!lastFeedbackRef || !candidateText) {
            stdout.write("BRAIN-OS: use /learn <proposed answer> after recording feedback for a response.\n");
            continue;
          }
          try {
            const learned = await app.learnFromFeedback({ feedbackRef: lastFeedbackRef, candidateText });
            stdout.write("[BRAIN-OS learning | " + learned.status + " | " + learned.epistemicStatus + "]\n");
            stdout.write("Knowledge: " + learned.knowledgeRef + "\n");
            if (learned.evidenceRefs.length) stdout.write("Independent evidence: " + learned.evidenceRefs.map(cleanTerminalText).join(", ") + "\n");
            if (learned.limitations.length) stdout.write("Limitations: " + learned.limitations.map(cleanTerminalText).join("; ") + "\n");
          } catch (error) {
            stdout.write("BRAIN-OS: learning was not completed: " + cleanTerminalText(error.message) + "\n");
          }
          continue;
        }
        if (input.startsWith("/")) {
          stdout.write("BRAIN-OS: unknown command. Use /help.\n");
          continue;
        }

        try {
          lastExecution = await app.answer(input);
          const { result, trace } = lastExecution;
          stdout.write("\n[BRAIN-OS | " + result.status + " | " + result.epistemicStatus + " | " + result.source + "]\n");
          const answer = result.output?.answer;
          if (typeof answer === "string") stdout.write(cleanTerminalText(answer) + "\n");
          else stdout.write("No answer was produced.\n");
          if (result.evidenceRefs.length) stdout.write("Evidence: " + result.evidenceRefs.map(cleanTerminalText).join(", ") + "\n");
          if (result.limitations.length) stdout.write("Limitations: " + result.limitations.map(cleanTerminalText).join("; ") + "\n");
          stdout.write("Trace: " + trace.traceId + "\n");
        } catch (error) {
          stdout.write("BRAIN-OS: request failed safely: " + cleanTerminalText(error.message) + "\n");
        }
      }
    } finally {
      terminal.close();
    }
  }
}
