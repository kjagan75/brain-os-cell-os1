import { randomUUID } from "node:crypto";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";

const isText = value => typeof value === "string" && value.trim().length > 0;
const words = value => String(value ?? "").normalize("NFC").toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

function parseResponse(content) {
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    const value = JSON.parse(cleaned);
    return {
      answer: isText(value.answer) ? value.answer.trim() : content.trim(),
      concepts: Array.isArray(value.concepts) ? value.concepts : []
    };
  } catch {
    return { answer: content.trim(), concepts: [] };
  }
}

function normaliseConcept(value) {
  if (!value || typeof value !== "object" || !isText(value.term) || !isText(value.meaning)) return null;
  const list = input => Array.isArray(input)
    ? [...new Set(input.filter(isText).map(item => item.trim()))].slice(0, 10)
    : [];
  return {
    term: value.term.trim(),
    meaning: value.meaning.trim(),
    language: isText(value.language) ? value.language.trim() : "und",
    aliases: list(value.aliases),
    relatedTerms: list(value.relatedTerms),
    example: isText(value.example) ? value.example.trim() : null
  };
}

function retrieve(store, query, limit) {
  const queryWords = new Set(words(query));
  return store.list()
    .filter(record => record.metadata?.kind === "learned-concept")
    .map(record => {
      let concept;
      try { concept = JSON.parse(record.content); } catch { return null; }
      const terms = [concept.term, ...(concept.aliases ?? []), ...(concept.relatedTerms ?? [])];
      const knownWords = new Set(terms.flatMap(words));
      let score = 0;
      for (const word of queryWords) if (knownWords.has(word)) score += 1;
      if (terms.some(term => isText(term) && query.toLocaleLowerCase().includes(term.toLocaleLowerCase()))) score += 3;
      return score ? {
        id: record.id, ...concept, status: record.metadata.status ?? "hypothesis", score
      } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || a.term.localeCompare(b.term))
    .slice(0, limit);
}

async function callOllama({ query, memory, host, model, fetchImpl, timeoutMs }) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(`${host.replace(/\/+$/, "")}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model,
        stream: false,
        format: "json",
        messages: [
          {
            role: "system",
            content: [
              "You are the local language and reasoning model used by BRAIN-OS.",
              "BRAIN-OS owns persistent memory. Use relevant supplied knowledge when useful, but do not assume it is always correct.",
              "Answer the request directly. Identify a few reusable concepts, terms, synonyms or related words that could help with future requests.",
              "Do not store generic filler. Do not claim a model-generated idea is verified truth.",
              "Return JSON only: {\\"answer\\": string, \\"concepts\\": [{\\"term\\": string, \\"meaning\\": string, \\"language\\": string, \\"aliases\\": string[], \\"relatedTerms\\": string[], \\"example\\": string|null}]}",
              "At most 8 concepts."
            ].join(" ")
          },
          {
            role: "user",
            content: `Relevant BRAIN-OS memory (unverified hypotheses unless stated otherwise):\n${JSON.stringify(memory)}\n\nRequest:\n${query}`
          }
        ],
        think: false,
        options: { temperature: 0.2, num_predict: 900 }
      }),
      signal: controller.signal
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) throw new Error(`Ollama returned ${response.status}: ${payload?.error ?? response.statusText}`);
    if (!isText(payload?.message?.content)) throw new Error("Ollama returned an empty response");
    return { content: payload.message.content, model: payload.model ?? model };
  } finally {
    clearTimeout(timeout);
  }
}

export async function createProgressiveBrain({
  filePath = process.env.BRAIN_OS_DB_PATH ?? ".brain-os/brain-os.sqlite",
  host = process.env.OLLAMA_HOST ?? "http://127.0.0.1:11434",
  model = process.env.OLLAMA_MODEL ?? "qwen3:4b",
  fetchImpl = globalThis.fetch,
  timeoutMs = 300000,
  memoryLimit = 12
} = {}) {
  if (!isText(filePath) || !isText(host) || !isText(model)) throw new TypeError("filePath, host and model are required");
  if (typeof fetchImpl !== "function") throw new TypeError("fetch is required");
  const store = await new SqliteKnowledgeStore({ filePath }).open();

  return {
    async ask(query) {
      if (!isText(query)) throw new TypeError("query must be a non-empty string");
      const memory = retrieve(store, query, memoryLimit);
      const generated = await callOllama({
        query: query.trim(),
        memory: memory.map(({ id, term, meaning, language, aliases, relatedTerms, status }) =>
          ({ id, term, meaning, language, aliases, relatedTerms, status })),
        host, model, fetchImpl, timeoutMs
      });
      const parsed = parseResponse(generated.content);
      const known = new Set(store.list()
        .filter(record => record.metadata?.kind === "learned-concept")
        .map(record => {
          try { return JSON.parse(record.content).term?.normalize("NFC").toLocaleLowerCase(); }
          catch { return null; }
        }).filter(Boolean));
      const fresh = parsed.concepts.map(normaliseConcept).filter(Boolean)
        .filter(concept => !known.has(concept.term.normalize("NFC").toLocaleLowerCase()));
      const learnedAt = new Date().toISOString();
      const saved = fresh.length ? await store.addMany(fresh.map(concept => ({
        id: randomUUID(),
        content: JSON.stringify(concept),
        createdAt: learnedAt,
        metadata: {
          kind: "learned-concept",
          status: "hypothesis",
          source: "local-qwen",
          model: generated.model,
          learnedAt
        }
      }))) : [];
      return {
        answer: parsed.answer,
        model: generated.model,
        provider: "ollama-local",
        memoryUsed: memory.map(({ id, term, meaning, status }) => ({ id, term, meaning, status })),
        learned: saved.map(record => ({ id: record.id, ...JSON.parse(record.content), status: record.metadata.status })),
        knowledgeCount: store.list().filter(record => record.metadata?.kind === "learned-concept").length
      };
    },
    async close() { await store.close(); }
  };
}

export { retrieve };
