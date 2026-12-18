const scalar = value => value === null || typeof value === "string" || typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value));
const stable = value => JSON.stringify(value);
const ordered = values => [...values].sort((a, b) => a.localeCompare(b));

function validateRecord(record) {
  if (!record || typeof record !== "object") throw new TypeError("evidence record must be an object");
  for (const key of ["observationId", "subjectRef", "factKey"]) {
    if (typeof record[key] !== "string" || !record[key].trim()) throw new TypeError(`${key} must be a non-empty string`);
  }
  if (!["unknown", "absent", "present"].includes(record.status)) {
    throw new TypeError("status must be unknown, absent or present");
  }
  if (record.status === "present" && (!Object.hasOwn(record, "value") || !scalar(record.value))) {
    throw new TypeError("present evidence requires a scalar value");
  }
  if (record.status !== "present" && Object.hasOwn(record, "value")) {
    throw new TypeError("only present evidence may carry a value");
  }
}

export class EvidenceLedger {
  #subjects = new Map();
  #seen = new Map();

  observe(record) {
    validateRecord(record);
    if (record.status === "unknown") {
      return { recorded: false, duplicate: false, belief: this.belief(record.subjectRef, record.factKey) };
    }

    const fingerprint = JSON.stringify([record.subjectRef, record.factKey]);
    const evidenceValue = JSON.stringify([record.status, record.status === "present" ? record.value : null]);
    const observationRecords = this.#seen.get(record.observationId) ?? new Map();
    if (observationRecords.has(fingerprint)) {
      if (observationRecords.get(fingerprint) !== evidenceValue) {
        throw new Error("one observation cannot provide contradictory values for the same subject fact");
      }
      return { recorded: false, duplicate: true, belief: this.belief(record.subjectRef, record.factKey) };
    }

    let facts = this.#subjects.get(record.subjectRef);
    if (!facts) {
      facts = new Map();
      this.#subjects.set(record.subjectRef, facts);
    }
    let bucket = facts.get(record.factKey);
    if (!bucket) {
      bucket = { absentObservationIds: new Set(), presentValues: new Map() };
      facts.set(record.factKey, bucket);
    }

    if (record.status === "absent") {
      bucket.absentObservationIds.add(record.observationId);
    } else {
      const key = stable(record.value);
      const hypothesis = bucket.presentValues.get(key) ?? { value: record.value, observationIds: new Set() };
      hypothesis.observationIds.add(record.observationId);
      bucket.presentValues.set(key, hypothesis);
    }
    observationRecords.set(fingerprint, evidenceValue);
    this.#seen.set(record.observationId, observationRecords);
    return { recorded: true, duplicate: false, belief: this.belief(record.subjectRef, record.factKey) };
  }

  belief(subjectRef, factKey) {
    if (typeof subjectRef !== "string" || typeof factKey !== "string") {
      throw new TypeError("subjectRef and factKey must be strings");
    }
    const bucket = this.#subjects.get(subjectRef)?.get(factKey);
    if (!bucket) {
      return {
        subjectRef, factKey, state: "unknown", evidenceCount: 0,
        confidence: 0, hypotheses: [], observationRefs: []
      };
    }

    const hypotheses = [];
    if (bucket.absentObservationIds.size) {
      hypotheses.push({
        status: "absent",
        support: bucket.absentObservationIds.size,
        observationRefs: ordered(bucket.absentObservationIds)
      });
    }
    for (const item of bucket.presentValues.values()) {
      hypotheses.push({
        status: "present", value: item.value, support: item.observationIds.size,
        observationRefs: ordered(item.observationIds)
      });
    }
    hypotheses.sort((a, b) => stable([a.status, a.value ?? null]).localeCompare(stable([b.status, b.value ?? null])));
    const evidenceRefs = new Set(hypotheses.flatMap(item => item.observationRefs));
    const evidenceCount = evidenceRefs.size;
    const maximumSupport = Math.max(...hypotheses.map(item => item.support));
    const state = hypotheses.length > 1 ? "contested" : hypotheses[0].status;
    return {
      subjectRef, factKey, state, evidenceCount,
      // Conservative support score, not a calibrated probability.
      confidence: maximumSupport / (evidenceCount + 1),
      hypotheses,
      observationRefs: ordered(evidenceRefs)
    };
  }

  summary() {
    const beliefs = [];
    for (const [subjectRef, facts] of this.#subjects) {
      for (const factKey of facts.keys()) beliefs.push(this.belief(subjectRef, factKey));
    }
    return beliefs.sort((a, b) =>
      a.subjectRef.localeCompare(b.subjectRef) || a.factKey.localeCompare(b.factKey)
    );
  }
}
