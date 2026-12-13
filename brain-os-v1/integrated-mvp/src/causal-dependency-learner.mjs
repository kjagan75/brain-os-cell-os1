const clone = value => JSON.parse(JSON.stringify(value));
const stable = value => JSON.stringify(value, Object.keys(value ?? {}).sort());
const valueKey = value => JSON.stringify(value ?? null);

function objectMap(observation) {
  return new Map((observation?.objects ?? []).map(object => [object.entityId, object]));
}

function featureRows(record) {
  const grouped = new Map();
  for (const object of record.context ?? []) {
    if (object.entityId === record.entityId) continue;
    for (const [property, value] of Object.entries(object.state ?? {})) {
      const key = object.type + '.' + property;
      if (!grouped.has(key)) grouped.set(key, { key, objectType: object.type, property, values: [] });
      grouped.get(key).values.push(value);
    }
  }
  return [...grouped.values()].map(row => ({ ...row, value: row.values.sort((a,b) => valueKey(a).localeCompare(valueKey(b))) }));
}

function targetStateKey(record) {
  return valueKey(record.targetState ?? {});
}

function baseSignature(record, excluded) {
  const rows = featureRows(record)
    .filter(row => !excluded.has(row.key))
    .map(row => [row.key, row.value])
    .sort((a,b) => a[0].localeCompare(b[0]));
  return JSON.stringify({ targetType: record.objectType, verb: record.verb, targetState: record.targetState, rows });
}

function combinations(items, maxSize) {
  const out = [];
  function visit(start, chosen) {
    if (chosen.length) out.push([...chosen]);
    if (chosen.length === maxSize) return;
    for (let i=start;i<items.length;i++) visit(i+1,[...chosen,items[i]]);
  }
  visit(0,[]);
  return out;
}

function effectKey(record) {
  return JSON.stringify(record.changes.map(change => ({
    objectType: change.objectType, property: change.property, from: change.from, to: change.to
  })).sort((a,b) => JSON.stringify(a).localeCompare(JSON.stringify(b))));
}

export class CausalDependencyLearner {
  constructor({ minEpisodesPerCell = 2, maxConjunctionSize = 3, maxFeatures = 12 } = {}) {
    if (!Number.isInteger(minEpisodesPerCell) || minEpisodesPerCell < 1) throw new RangeError('minEpisodesPerCell must be positive');
    if (!Number.isInteger(maxConjunctionSize) || maxConjunctionSize < 1 || maxConjunctionSize > 3) throw new RangeError('maxConjunctionSize must be 1..3');
    this.options = { minEpisodesPerCell, maxConjunctionSize, maxFeatures };
    this.records = [];
    this.frozen = false;
  }

  ingest(records) {
    if (this.frozen) throw new Error('Learner is frozen');
    if (!Array.isArray(records)) throw new TypeError('Evidence records must be an array');
    for (const record of records) {
      if (!record || typeof record.objectType !== 'string' || typeof record.verb !== 'string' || !Array.isArray(record.changes) || !Array.isArray(record.context)) {
        throw new TypeError('Evidence record lacks the required visible context and intervention fields');
      }
      this.records.push(clone(record));
    }
    return this;
  }

  infer() {
    const effects = new Map();
    const groups = new Map();
    for (const record of this.records) {
      const key = record.objectType + '|' + record.verb + '|' + targetStateKey(record);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(record);
      for (const change of record.changes) {
        const signature = JSON.stringify({ objectType: change.objectType, property: change.property, from: change.from, to: change.to });
        if (!effects.has(signature)) effects.set(signature, { ...change, support: new Set(), actionTypes: new Set() });
        const effect = effects.get(signature);
        if (record.episodeId != null) effect.support.add(record.episodeId);
        effect.actionTypes.add(record.objectType + '|' + record.verb);
      }
    }

    const dependencies = [];
    for (const records of groups.values()) {
      const featureKeys = [...new Set(records.flatMap(featureRows).map(row => row.key))].sort().slice(0, this.options.maxFeatures);
      for (const selected of combinations(featureKeys, this.options.maxConjunctionSize)) {
        const excluded = new Set(selected);
        const strata = new Map();
        for (const record of records) {
          const rows = featureRows(record);
          const values = selected.map(key => rows.find(row => row.key === key)?.value ?? []);
          const base = baseSignature(record, excluded);
          const stratumKey = base + '|' + JSON.stringify(values);
          if (!strata.has(stratumKey)) strata.set(stratumKey, { base, values, rows, records: [] });
          strata.get(stratumKey).records.push(record);
        }
        const byBase = new Map();
        for (const cell of strata.values()) {
          if (!byBase.has(cell.base)) byBase.set(cell.base, []);
          byBase.get(cell.base).push(cell);
        }
        let commonPattern = null;
        const validStrata = [];
        let inconsistent = false;
        for (const cells of byBase.values()) {
          const allValues = selected.map((key, index) => [...new Map(cells.map(cell => [valueKey(cell.values[index]), cell.values[index]])).values()]);
          if (allValues.some(values => values.length < 2)) continue;
          const expectedCells = allValues.reduce((n, values) => n * values.length, 1);
          if (cells.length !== expectedCells) continue;
          const positive = cells.filter(cell => cell.records.some(record => record.changed));
          const negative = cells.filter(cell => cell.records.some(record => !record.changed));
          if (positive.length !== 1 || negative.length !== cells.length - 1) { inconsistent = true; break; }
          const positiveCell = positive[0];
          const adequatelySupported = cells.every(cell => {
            const episodeIds = new Set(cell.records.map(record => record.episodeId).filter(id => id != null));
            return episodeIds.size >= this.options.minEpisodesPerCell &&
              cell.records.every(record => record.changed === (cell === positiveCell));
          });
          if (!adequatelySupported) { inconsistent = true; break; }
          const pattern = JSON.stringify({ values: positiveCell.values, effects: effectKey(positiveCell.records[0]) });
          if (commonPattern !== null && commonPattern !== pattern) { inconsistent = true; break; }
          commonPattern = pattern;
          validStrata.push({ cells, positiveCell });
        }
        if (inconsistent || validStrata.length === 0) continue;
        const { cells, positiveCell } = validStrata[0];
        const targetValues = positiveCell.values;
        const sample = positiveCell.records[0];
        const changes = sample.changes.map(change => ({ objectType: change.objectType, property: change.property, from: change.from, to: change.to }));
        const enablingActions = [];
        for (let i=0;i<selected.length;i++) {
          const feature = selected[i], target = targetValues[i];
          const sources = [...effects.values()].filter(effect =>
            effect.objectType + '.' + effect.property === feature &&
            (Array.isArray(target) ? target.some(value => valueKey(value) === valueKey(effect.to)) : valueKey(effect.to) === valueKey(target))
          );
          for (const source of sources) {
            for (const actionType of source.actionTypes) enablingActions.push({ feature, value: target, action: actionType });
          }
        }
        const allCells = validStrata.flatMap(item => item.cells);
        dependencies.push({
          action: { objectType: sample.objectType, verb: sample.verb },
          targetState: clone(sample.targetState ?? {}),
          conditions: selected.map((feature, i) => ({ feature, value: targetValues[i] })),
          effects: changes,
          supportEpisodes: [...new Set(allCells.flatMap(cell => cell.records.map(record => record.episodeId)).filter(id => id != null))].length,
          matchedCells: allCells.length,
          enablingActions: [...new Map(enablingActions.map(item => [JSON.stringify(item), item])).values()]
        });
      }
    }

    return {
      effects: [...effects.values()].map(effect => ({
        objectType: effect.objectType, property: effect.property, from: effect.from, to: effect.to,
        supportEpisodes: effect.support.size, actionTypes: [...effect.actionTypes]
      })),
      dependencies: [...new Map(dependencies.map(item => [JSON.stringify(item), item])).values()],
      evidenceRecords: this.records.length
    };
  }

  freeze() {
    this.frozen = true;
    return Object.freeze({ schemaVersion: 1, options: clone(this.options), records: clone(this.records), model: this.infer() });
  }

  static restore(snapshot) {
    if (snapshot?.schemaVersion !== 1 || !Array.isArray(snapshot.records)) throw new TypeError('Invalid causal learner snapshot');
    const learner = new CausalDependencyLearner(snapshot.options);
    learner.records = clone(snapshot.records);
    learner.frozen = true;
    return learner;
  }

  snapshot() {
    return { schemaVersion: 1, options: clone(this.options), records: clone(this.records), frozen: this.frozen };
  }
}
