import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const page = resolve("experiments/non-llm-fuzzy-reasoner/index.html");
const host = "0.0.0.0";
const port = 8000;

createServer(async (req, res) => {
  const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
  if (pathname !== "/" && pathname !== "/index.html") {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }
  try {
    const html = await readFile(page);
    res.writeHead(200, {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    });
    res.end(html);
  } catch {
    res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
    res.end("Prototype page could not be loaded. Check the Codespaces logs.");
  }
}).listen(port, host, () => {
  console.log(`Non-LLM Fuzzy Reasoner available on http://${host}:${port}`);
});
