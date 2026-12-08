const nonEmpty = value => typeof value === "string" && value.trim().length > 0;
const clone = value => structuredClone(value);
const normalizeLiteral = literal => {
  if (!literal || typeof literal !== "object" || Array.isArray(literal)) throw new TypeError("predicate literal must be an object");
  if (!nonEmpty(literal.predicate)) throw new TypeError("predicate name is required");
  if (!Array.isArray(literal.args) || literal.args.some(value => typeof value !== "string" || !value.trim())) throw new TypeError("predicate args must be non-empty strings");
  const polarity = literal.polarity ?? "positive";
  if (!["positive", "negative"].includes(polarity)) throw new TypeError("predicate polarity must be positive or negative");
  return { predicate: literal.predicate.trim(), args: literal.args.map(value => value.trim()), polarity };
};
const isVariable = value => /^\?[A-Za-z][A-Za-z0-9_]*$/.test(value);
function unify(pattern, fact, initial = {}) {
  if (pattern.predicate !== fact.predicate || pattern.polarity !== fact.polarity || pattern.args.length !== fact.args.length) return null;
  const bindings = { ...initial };
  for (let i = 0; i < pattern.args.length; i += 1) {
    const expected = pattern.args[i], actual = fact.args[i];
    if (isVariable(expected)) {
      if (bindings[expected] !== undefined && bindings[expected] !== actual) return null;
      bindings[expected] = actual;
    } else if (expected !== actual) return null;
  }
  return bindings;
}
function instantiate(pattern, bindings) {
  return normalizeLiteral({
    ...pattern,
    args: pattern.args.map(value => isVariable(value) ? bindings[value] : value)
  });
}
function parseRecord(record) {
  let payload = record.content;
  if (typeof payload === "string") {
    try { payload = JSON.parse(payload); } catch { return null; }
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  return payload;
}
function validEvidenceRecord(record) {
  return record.status === "validated" &&
    Array.isArray(record.evidenceRefs) && record.evidenceRefs.length > 0 &&
    Number.isFinite(record.confidence) && record.confidence >= 0 && record.confidence <= 1;
}

/**
 * A small, bounded, explainable forward-chaining capability.
 * It consumes only validated, evidence-backed E004.2B records supplied by
 * the shared P3 retrieval layer. It does not parse natural language or call a model.
 */
export function createBoundedDeductionCapability({ maxDepth = 4, maxSteps = 100 } = {}) {
  if (!Number.isInteger(maxDepth) || maxDepth < 1 || maxDepth > 8) throw new TypeError("maxDepth must be an integer from 1 to 8");
  if (!Number.isInteger(maxSteps) || maxSteps < 1 || maxSteps > 1000) throw new TypeError("maxSteps must be an integer from 1 to 1000");

  return async ({ request, memory } = {}) => {
    const input = request?.task?.input;
    const requestedGoal = normalizeLiteral(input?.goal);\n    const goal = { ...requestedGoal, polarity: "positive" };
    if (!nonEmpty(input?.query)) throw new TypeError("deductive-query requires a natural-language query for retrieval");
    const context = memory?.relevantContext;
    let records = [];
    if (typeof context === "string" && context.trim()) {
      try { records = JSON.parse(context); } catch { records = []; }
    }
    if (!Array.isArray(records)) records = [];

    const facts = [];
    const rules = [];
    const ignored = [];
    for (const record of records) {
      const payload = parseRecord(record);
      if (!payload || !validEvidenceRecord(record)) {
        ignored.push(record?.id ?? "unknown");
        continue;
      }
      if (record.kind === "rule" && payload.type === "rule") {
        try {
          if (!Array.isArray(payload.antecedents) || payload.antecedents.length < 1 || payload.antecedents.length > 4) throw new Error("rule antecedents must contain 1 to 4 literals");
          rules.push({
            id: record.id,
            antecedents: payload.antecedents.map(normalizeLiteral),
            consequent: normalizeLiteral(payload.consequent),
            confidence: record.confidence,
            evidenceRefs: [...record.evidenceRefs]
          });
        } catch { ignored.push(record.id); }
      } else if (record.kind !== "rule" && payload.type === "fact") {
        try {
          facts.push({
            id: record.id,
            ...normalizeLiteral(payload),
            confidence: record.confidence,
            evidenceRefs: [...record.evidenceRefs],
            depth: 0,
            proof: [{ kind: "fact", knowledgeRef: record.id, evidenceRefs: [...record.evidenceRefs] }]
          });
        } catch { ignored.push(record.id); }
      }
    }

    const known = new Map();
    const addFact = fact => {
      const key = JSON.stringify([fact.predicate, fact.args, fact.polarity]);
      const current = known.get(key);
      if (current) {
        const mergedEvidence = [...new Set([...current.evidenceRefs, ...fact.evidenceRefs])].sort();
        current.evidenceRefs = mergedEvidence;
        return false;
      }
      known.set(key, fact);
      return true;
    };
    facts.sort((a, b) => a.id.localeCompare(b.id)).forEach(addFact);

    let steps = 0;
    let changed = true;
    const derivations = [];
    while (changed && steps < maxSteps) {
      changed = false;
      for (const rule of rules.sort((a, b) => a.id.localeCompare(b.id))) {
        let partials = [{ bindings: {}, supports: [] }];
        for (const antecedent of rule.antecedents) {
          const next = [];
          const candidates = [...known.values()].filter(fact => fact.depth < maxDepth).sort((a, b) => a.predicate.localeCompare(b.predicate) || JSON.stringify(a.args).localeCompare(JSON.stringify(b.args)));
          for (const partial of partials) {
            for (const candidate of candidates) {
              const bindings = unify(antecedent, candidate, partial.bindings);
              if (bindings) next.push({ bindings, supports: [...partial.supports, candidate] });
              if (next.length >= maxSteps) break;
            }
            if (next.length >= maxSteps) break;
          }
          partials = next;
          if (!partials.length) break;
        }
        for (const partial of partials) {
          if (steps >= maxSteps) break;
          const conclusion = instantiate(rule.consequent, partial.bindings);
          if (conclusion.args.some(isVariable)) continue;
          const supportRefs = [...new Set(partial.supports.flatMap(item => item.evidenceRefs))].sort();
          const evidenceRefs = [...new Set([...supportRefs, ...rule.evidenceRefs])].sort();
          const depth = Math.max(...partial.supports.map(item => item.depth)) + 1;
          const proof = [
            ...partial.supports.flatMap(item => item.proof),
            { kind: "rule", knowledgeRef: rule.id, evidenceRefs: [...rule.evidenceRefs] }
          ];
          const derived = {
            id: "derived:" + rule.id + ":" + JSON.stringify(conclusion),
            ...conclusion,
            confidence: Math.min(rule.confidence, ...partial.supports.map(item => item.confidence)),
            evidenceRefs,
            depth,
            proof
          };
          steps += 1;
          if (addFact(derived)) {
            changed = true;
            derivations.push({
              ruleRef: rule.id, conclusion,
              from: [...new Set(partial.supports.map(item => item.id))],
              evidenceRefs, depth
            });
          }
        }
      }
    }

    const goalKey = fact => fact.predicate === goal.predicate &&
      fact.polarity === goal.polarity && fact.args.length === goal.args.length &&
      fact.args.every((value, index) => value === goal.args[index]);
    const positiveGoal = [...known.values()].filter(fact => goalKey({ ...fact, polarity: "positive" }));
    const negativeGoal = [...known.values()].filter(fact => goal.predicate === fact.predicate &&
      fact.polarity === "negative" && fact.args.length === goal.args.length &&
      fact.args.every((value, index) => value === goal.args[index]));
    const allProofs = [...positiveGoal, ...negativeGoal].sort((a, b) => a.depth - b.depth || a.id.localeCompare(b.id));
    const evidenceRefs = [...new Set(allProofs.flatMap(fact => fact.evidenceRefs))].sort();
    const proof = allProofs.map(fact => ({ polarity: fact.polarity, depth: fact.depth, steps: fact.proof }));
    const contradictory = positiveGoal.length > 0 && negativeGoal.length > 0;
    const found = positiveGoal.length > 0 || negativeGoal.length > 0;
    const answer = contradictory ? "uncertain" : positiveGoal.length ? "supported" : negativeGoal.length ? "refuted" : "unknown";
    return {
      status: contradictory || !found ? "uncertain" : "completed",
      epistemicStatus: contradictory || !found ? "hypothesis" : "inferred",
      confidence: contradictory || !found ? 0 : Math.max(...allProofs.map(item => item.confidence)),
      output: {
        answer,
        goal,
        proof,
        derivations,
        counterexamples: negativeGoal.map(item => ({ predicate: item.predicate, args: item.args, evidenceRefs: item.evidenceRefs })),
        examinedFacts: facts.length,
        examinedRules: rules.length,
        reasoningSteps: steps,
        ignoredKnowledgeRefs: ignored.sort(),
        stopReason: steps >= maxSteps ? "step-limit" : "closure-reached",
        limitations: ["Bounded symbolic deduction over retrieved structured knowledge only", "No natural-language parsing, induction, abduction or open-world completeness claim"]
      },
      evidenceRefs,
      limitations: contradictory
        ? ["Positive and negative evidence both support and oppose the requested conclusion"]
        : !found
          ? ["No complete evidence-backed proof was found in the retrieved knowledge"]
          : ["Conclusion is a bounded inference, not a claim that the knowledge base is complete"]
    };
  };
}
