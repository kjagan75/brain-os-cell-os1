import { createHash } from "node:crypto";

const digest = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const clone = value => structuredClone(value);

/**
 * Adapter to the existing E004.1P shared SQLite knowledge store and E005
 * append-only revision repository. Both dependencies must point at the same
 * shared database; this adapter never opens or creates a second store.
 *
 * Persisted items remain hypotheses. Independent observation references and
 * the evaluator decision are retained as provenance; this adapter cannot
 * validate truth or promote a hypothesis to validated knowledge.
 */
export class SharedKnowledgeAdapter {
  constructor({ knowledgeStore, revisionRepository, namespace = "e5-open-world" } = {}) {
    if (typeof knowledgeStore?.add !== "function" || typeof knowledgeStore?.get !== "function") {
      throw new TypeError("shared E004.1P knowledgeStore.add/get are required");
    }
    for (const method of ["getCurrent", "bootstrapBelief", "reviseBelief"]) {
      if (typeof revisionRepository?.[method] !== "function") throw new TypeError(`shared revisionRepository.${method} is required`);
    }
    if (typeof namespace !== "string" || !namespace.trim()) throw new TypeError("namespace is required");
    this.knowledgeStore = knowledgeStore;
    this.revisionRepository = revisionRepository;
    this.namespace = namespace;
  }

  async persistSummary(summary) {
    if (!summary || !Array.isArray(summary.families) || !Array.isArray(summary.relationPatterns)) {
      throw new TypeError("learner summary with families and relationPatterns is required");
    }
    const candidates = [
      ...summary.families.filter(item => item.mature).map(item => ({
        kind: "entity-family", key: item.id, support: item.independentObservationSupport ?? item.support,
        observations: item.observationRefs ?? [], payload: item
      })),
      ...summary.relationPatterns.filter(item => item.mature).map((item, index) => ({
        kind: "relation-pattern", key: `${item.sourceFamily}->${item.targetFamily}:${index}`,
        support: item.independentObservationSupport ?? item.support,
        observations: item.observationRefs ?? [], payload: item
      }))
    ];
    const outcomes = [];
    for (const candidate of candidates) {
      if (!Number.isInteger(candidate.support) || candidate.support < 1) throw new TypeError("candidate support must be a positive integer");
      const observationRefs = [...new Set(candidate.observations)];
      if (observationRefs.length !== candidate.support || observationRefs.some(ref => typeof ref !== "string" || !ref.trim())) {
        throw new TypeError("candidate support must match distinct non-empty observation references");
      }
      const beliefKey = `${this.namespace}:${candidate.kind}:${candidate.key}`;
      const content = JSON.stringify({ kind: candidate.kind, hypothesis: candidate.payload });
      const fingerprint = digest({ content, observations: candidate.observations });
      const current = this.revisionRepository.getCurrent(beliefKey);
      const metadata = {
        source: "BRAIN-OS E5 structural learner",
        epistemicStatus: "hypothesis",
        validated: false,
        independentObservationSupport: candidate.support,
        observationRefs: observationRefs.sort(),
        fingerprint
      };
      if (!current) {
        const recordId = `e5-${digest({ beliefKey, fingerprint }).slice(0, 32)}`;
        const existingRecord = await this.knowledgeStore.get(recordId);
        if (!existingRecord) {
          await this.knowledgeStore.add({ id: recordId, content, metadata });
        } else if (existingRecord.content !== content || existingRecord.metadata?.fingerprint !== fingerprint) {
          throw new Error("orphaned shared knowledge record conflicts with deterministic E5 hypothesis");
        }
        this.revisionRepository.bootstrapBelief({
          beliefKey, recordId, reason: "Initial evidence-backed structural hypothesis",
          evidenceRefs: metadata.observationRefs, confidence: null,
          evaluatorDecision: { decision: "retain-as-hypothesis", validated: false, independentObservationSupport: candidate.support }
        });
        outcomes.push({ beliefKey, action: "bootstrapped", recordId });
      } else if (current.record.metadata?.fingerprint === fingerprint) {
        outcomes.push({ beliefKey, action: "unchanged", recordId: current.record.id });
      } else {
        const recordId = `e5-${digest({ beliefKey, fingerprint }).slice(0, 32)}`;
        this.revisionRepository.reviseBelief({
          beliefKey, expectedCurrentRecordId: current.record.id,
          newRecord: { id: recordId, content, metadata },
          reason: "Append-only revision after new independent observations",
          observationRefs: metadata.observationRefs, evidenceRefs: metadata.observationRefs,
          evaluatorDecision: { decision: "revise-hypothesis", validated: false, independentObservationSupport: candidate.support },
          eventType: "revise"
        });
        outcomes.push({ beliefKey, action: "revised", recordId });
      }
    }
    return outcomes;
  }
}
