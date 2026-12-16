const TRUSTED_STATUSES = new Set(["observed", "validated", "inferred"]);
const ALL_STATUSES = new Set(["observed", "validated", "inferred", "hypothesis", "refuted", "superseded"]);
const POLARITIES = new Set(["positive", "negative"]);
const DEFAULT_LIMITS = Object.freeze({ maxFacts: 500, maxRules: 100, maxDerivations: 1000 });

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function nonEmpty(value, label) {
  if (typeof value !== "string" || !value.trim()) throw new TypeError(label + " must be a non-empty string");
  return value.trim();
}
function validTerm(value, label) {
  if (typeof value === "string") {
    if (!value.length) throw new TypeError(label + " must not be empty");
    return value;
  }
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "boolean") return value;
  throw new TypeError(label + " must be a string, finite number or boolean");
}
function normalizeLiteral(input, label) {
  if (!isRecord(input)) throw new TypeError(label + " must be an object");
  const predicate = nonEmpty(input.predicate, label + ".predicate");
  if (!Array.isArray(input.args)) throw new TypeError(label + ".args must be an array");
  return Object.freeze({
    predicate,
    args: Object.freeze(input.args.map((term, index) => validTerm(term, label + ".args[" + index + "]"))),
    polarity: input.polarity ?? "positive"
  });
}
function validatePolarity(polarity, label) {
  if (!POLARITIES.has(polarity)) throw new TypeError(label + " polarity must be positive or negative");
  return polarity;
}
function factKey(fact) {
  return JSON.stringify([fact.predicate, fact.args, fact.polarity]);
}
function isVariable(term) {
  return typeof term === "string" && /^\$[A-Za-z][A-Za-z0-9_]*$/.test(term);
}
function unify(literal, fact, substitution) {
  if (literal.predicate !== fact.predicate || literal.args.length !== fact.args.length ||
      literal.polarity !== fact.polarity) return null;
  const next = new Map(substitution);
  for (let i = 0; i < literal.args.length; i += 1) {
    const expected = literal.args[i];
    const actual = fact.args[i];
    if (isVariable(expected)) {
      if (next.has(expected) && next.get(expected) !== actual) return null;
      next.set(expected, actual);
    } else if (expected !== actual) return null;
  }
  return next;
}
function instantiate(literal, substitution) {
  return {
    predicate: literal.predicate,
    args: literal.args.map(term => isVariable(term) ? substitution.get(term) : term),
    polarity: literal.polarity
  };
}
function compareText(a, b) { return a < b ? -1 : a > b ? 1 : 0; }

/**
 * Deterministic, bounded, function-free Horn-style inference.
 * This kernel is intentionally symbolic: it does not parse natural language,
 * estimate truth probabilities, or treat hypotheses as established evidence.
 */
export function runReasoning({ facts = [], rules = [], limits = {} } = {}) {
  if (!Array.isArray(facts) || !Array.isArray(rules)) throw new TypeError("facts and rules must be arrays");
  const bounds = { ...DEFAULT_LIMITS, ...limits };
  for (const [name, maximum] of Object.entries(DEFAULT_LIMITS)) {
    if (!Number.isInteger(bounds[name]) || bounds[name] < 1 || bounds[name] > maximum) {
      throw new RangeError(name + " must be an integer from 1 to " + maximum);
    }
  }
  if (facts.length > bounds.maxFacts) throw new RangeError("input facts exceed maxFacts");
  if (rules.length > bounds.maxRules) throw new RangeError("rules exceed maxRules");

  const factMap = new Map();
  for (const input of facts) {
    if (!isRecord(input)) throw new TypeError("each fact must be an object");
    const id = nonEmpty(input.id, "fact.id");
    const literal = normalizeLiteral(input, "fact");
    validatePolarity(literal.polarity, "fact " + id);
    const status = input.status ?? "observed";
    if (!ALL_STATUSES.has(status)) throw new TypeError("unsupported fact status: " + status);
    const confidence = input.confidence ?? 1;
    if (typeof confidence !== "number" || !Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
      throw new RangeError("fact confidence must be between 0 and 1");
    }
    const sourceRef = input.sourceRef ?? null;
    if (sourceRef !== null && (typeof sourceRef !== "string" || !sourceRef.trim())) {
      throw new TypeError("fact.sourceRef must be null or a non-empty string");
    }
    const key = factKey(literal);
    if (factMap.has(key)) {
      const existing = factMap.get(key);
      if (existing.status !== status || existing.id !== id) {
        throw new Error("duplicate proposition supplied with conflicting identity/status: " + id);
      }
      continue;
    }
    factMap.set(key, Object.freeze({ id, ...literal, status, confidence, sourceRef, derivedBy: null, premises: Object.freeze([]) }));
  }

  const ruleIds = new Set();
  const normalizedRules = rules.map(input => {
    if (!isRecord(input)) throw new TypeError("each rule must be an object");
    const id = nonEmpty(input.id, "rule.id");
    if (ruleIds.has(id)) throw new Error("duplicate rule id: " + id);
    ruleIds.add(id);
    if (!Array.isArray(input.premises) || input.premises.length === 0) {
      throw new TypeError("rule " + id + " must have at least one premise");
    }
    const premises = input.premises.map((item, index) => normalizeLiteral(item, "rule " + id + " premise " + index));
    const conclusion = normalizeLiteral(input.conclusion, "rule " + id + " conclusion");
    for (const literal of [...premises, conclusion]) validatePolarity(literal.polarity, "rule " + id);
    const boundVariables = new Set(premises.flatMap(literal => literal.args.filter(isVariable)));
    for (const term of conclusion.args) {
      if (isVariable(term) && !boundVariables.has(term)) {
        throw new Error("rule " + id + " has an unbound conclusion variable: " + term);
      }
    }
    return Object.freeze({ id, premises: Object.freeze(premises), conclusion });
  }).sort((a, b) => compareText(a.id, b.id));

  const inputFacts = [...factMap.values()];
  const excludedFacts = inputFacts.filter(fact => !TRUSTED_STATUSES.has(fact.status));
  let derivations = 0;
  let changed = true;

  while (changed) {
    changed = false;
    const available = [...factMap.values()].filter(fact => TRUSTED_STATUSES.has(fact.status))
      .sort((a, b) => compareText(a.id, b.id));
    for (const rule of normalizedRules) {
      let matches = [{ substitution: new Map(), premiseIds: [] }];
      for (const premise of rule.premises) {
        const nextMatches = [];
        for (const match of matches) {
          for (const fact of available) {
            const substitution = unify(premise, fact, match.substitution);
            if (substitution) nextMatches.push({
              substitution,
              premiseIds: [...match.premiseIds, fact.id]
            });
          }
        }
        matches = nextMatches;
        if (matches.length === 0) break;
      }
      for (const match of matches) {
        const conclusion = instantiate(rule.conclusion, match.substitution);
        const key = factKey(conclusion);
        if (factMap.has(key)) continue;
        if (derivations >= bounds.maxDerivations) {
          throw new RangeError("inference stopped at maxDerivations; result is incomplete");
        }
        const id = "derived:" + rule.id + ":" + (derivations + 1);
        factMap.set(key, Object.freeze({
          id, ...conclusion, status: "inferred", confidence: null, sourceRef: null,
          derivedBy: rule.id, premises: Object.freeze([...match.premiseIds].sort(compareText))
        }));
        derivations += 1;
        changed = true;
        if (factMap.size > bounds.maxFacts) throw new RangeError("inference exceeded maxFacts");
      }
    }
  }

  const allFacts = [...factMap.values()].sort((a, b) =>
    compareText(a.predicate, b.predicate) || compareText(JSON.stringify(a.args), JSON.stringify(b.args)) ||
    compareText(a.polarity, b.polarity) || compareText(a.id, b.id)
  );
  const byProposition = new Map();
  for (const fact of allFacts.filter(item => TRUSTED_STATUSES.has(item.status))) {
    const key = JSON.stringify([fact.predicate, fact.args]);
    if (!byProposition.has(key)) byProposition.set(key, []);
    byProposition.get(key).push(fact);
  }
  const contradictions = [];
  for (const [key, items] of byProposition) {
    if (items.some(item => item.polarity === "positive") && items.some(item => item.polarity === "negative")) {
      contradictions.push(Object.freeze({
        proposition: JSON.parse(key),
        positiveFactIds: Object.freeze(items.filter(item => item.polarity === "positive").map(item => item.id).sort(compareText)),
        negativeFactIds: Object.freeze(items.filter(item => item.polarity === "negative").map(item => item.id).sort(compareText))
      }));
    }
  }

  return Object.freeze({
    schemaVersion: 1,
    status: contradictions.length ? "conflicted" : "completed",
    facts: Object.freeze(allFacts),
    derivedFacts: Object.freeze(allFacts.filter(item => item.status === "inferred")),
    excludedFacts: Object.freeze(excludedFacts),
    contradictions: Object.freeze(contradictions),
    proofTrace: Object.freeze(allFacts.filter(item => item.derivedBy).map(item => Object.freeze({
      conclusionId: item.id, ruleId: item.derivedBy, premiseIds: item.premises
    }))),
    metrics: Object.freeze({
      inputFactCount: inputFacts.length,
      ruleCount: normalizedRules.length,
      derivedFactCount: derivations,
      excludedFactCount: excludedFacts.length,
      contradictionCount: contradictions.length
    }),
    limitations: Object.freeze([
      "Only explicit symbolic facts and rules are processed.",
      "Hypothesis, refuted and superseded facts are excluded from inference.",
      "Inferred facts are logical consequences of supplied premises, not independently verified truth.",
      "No natural-language parsing, probabilistic belief revision or causal inference is performed."
    ])
  });
}
