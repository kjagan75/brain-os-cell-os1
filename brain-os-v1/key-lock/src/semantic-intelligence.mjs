import { createHash } from 'node:crypto';

const stable = value => value && typeof value === 'object'
  ? Array.isArray(value) ? value.map(stable)
    : Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]))
  : value;
const encode = value => JSON.stringify(stable(value));
const scalar = value => ['boolean', 'number', 'string'].includes(typeof value);

function flatten(value, prefix = '', output = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return output;
  for (const [key, child] of Object.entries(value)) {
    if (['seed', 'step', 'episode', 'episodeId', 'taskId', 'timestamp', 'time'].includes(key)) continue;
    const path = prefix ? prefix + '.' + key : key;
    if (child && typeof child === 'object' && !Array.isArray(child)) flatten(child, path, output);
    else if (scalar(child)) output[path] = child;
  }
  return output;
}

/** Learns typed concepts, co-change relations and conservative goal proposals.
 * Outcome labels are supplied by the evaluator; proposals are never verified goals.
 */
export class SemanticIntelligence {
  constructor(kernel, { minimumExamples = 3, minimumConfidence = 0.6, representationDiscovery = null } = {}) {
    if (!kernel?.db) throw new TypeError('An open GeneralCognitiveKernel is required');
    if (!Number.isInteger(minimumExamples) || minimumExamples < 2) throw new RangeError('minimumExamples must be at least 2');
    if (!(minimumConfidence > 0 && minimumConfidence <= 1)) throw new RangeError('minimumConfidence must be in (0, 1]');
    if (representationDiscovery && representationDiscovery.db !== kernel.db) throw new TypeError('M10 and M9 must share the same SQLite database');
    this.db = kernel.db;
    this.minimumExamples = minimumExamples;
    this.minimumConfidence = minimumConfidence;
    this.representationDiscovery = representationDiscovery;
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS m10_semantic_examples (
        id INTEGER PRIMARY KEY AUTOINCREMENT, task_id TEXT NOT NULL,
        episode_id TEXT NOT NULL, outcome TEXT NOT NULL, observation_json TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(task_id, episode_id)
      );
      CREATE INDEX IF NOT EXISTS idx_m10_examples_task ON m10_semantic_examples(task_id, outcome);
      CREATE TABLE IF NOT EXISTS m10_concept_relations (
        task_id TEXT NOT NULL, left_feature TEXT NOT NULL, right_feature TEXT NOT NULL,
        cochange INTEGER NOT NULL DEFAULT 0, same_direction INTEGER NOT NULL DEFAULT 0,
        evidence INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(task_id, left_feature, right_feature)
      );
      CREATE TABLE IF NOT EXISTS m10_feature_profiles (
        task_id TEXT NOT NULL, feature_path TEXT NOT NULL, value_type TEXT NOT NULL,
        evidence INTEGER NOT NULL, min_value REAL, max_value REAL,
        distinct_values_json TEXT NOT NULL, PRIMARY KEY(task_id, feature_path)
      );
    `);
  }

  recordExample(taskId, observation, { episodeId, outcome = 'neutral' } = {}) {
    if (typeof taskId !== 'string' || !taskId.trim()) throw new TypeError('taskId is required');
    if (typeof episodeId !== 'string' || !episodeId.trim()) throw new TypeError('episodeId is required');
    if (!['success', 'failure', 'neutral'].includes(outcome)) throw new TypeError('outcome must be success, failure or neutral');
    const features = flatten(observation);
    if (!Object.keys(features).length) throw new TypeError('observation must contain scalar features');
    const serialized = encode(features);
    const prior = this.db.prepare('SELECT observation_json,outcome FROM m10_semantic_examples WHERE task_id=? AND episode_id=?')
      .get(taskId, episodeId);
    if (prior) {
      if (prior.observation_json !== serialized || prior.outcome !== outcome) throw new Error('episodeId is already bound to different evidence');
      return { inserted: false, taskId, episodeId };
    }
    this.db.prepare('INSERT INTO m10_semantic_examples(task_id,episode_id,outcome,observation_json) VALUES(?,?,?,?)')
      .run(taskId, episodeId, outcome, serialized);
    this.#refreshProfiles(taskId);
    return { inserted: true, taskId, episodeId, featureCount: Object.keys(features).length };
  }

  recordTransition(taskId, beforeObservation, afterObservation) {
    if (typeof taskId !== 'string' || !taskId.trim()) throw new TypeError('taskId is required');
    const before = flatten(beforeObservation), after = flatten(afterObservation);
    const changed = Object.keys(before).filter(key => key in after && before[key] !== after[key]);
    const pairs = [];
    for (let i=0;i<changed.length;i++) for (let j=i+1;j<changed.length;j++) {
      const left = changed[i], right = changed[j], a = before[left], b = after[left], c = before[right], d = after[right];
      const delta = (oldValue,newValue) => typeof oldValue === 'number' && typeof newValue === 'number'
        ? Math.sign(newValue-oldValue) : typeof oldValue === 'boolean' && typeof newValue === 'boolean'
          ? (newValue ? 1 : -1) - (oldValue ? 1 : -1) : 0;
      const sameDirection = delta(a,b) !== 0 && delta(c,d) !== 0 && delta(a,b) === delta(c,d);
      const ordered = [left,right].sort();
      this.db.prepare(`INSERT INTO m10_concept_relations(task_id,left_feature,right_feature,cochange,same_direction,evidence)
        VALUES(?,?,?,1,?,1) ON CONFLICT(task_id,left_feature,right_feature) DO UPDATE SET
        cochange=cochange+1,same_direction=same_direction+excluded.same_direction,evidence=evidence+1`)
        .run(taskId,ordered[0],ordered[1],sameDirection?1:0);
      pairs.push(ordered);
    }
    return { taskId, changedFeatures: changed, relationUpdates: pairs.length };
  }

  #refreshProfiles(taskId) {
    const rows = this.db.prepare('SELECT observation_json FROM m10_semantic_examples WHERE task_id=?').all(taskId);
    const all = new Map();
    for (const row of rows) for (const [path,value] of Object.entries(JSON.parse(row.observation_json))) {
      if (!all.has(path)) all.set(path,[]);
      all.get(path).push(value);
    }
    const upsert = this.db.prepare(`INSERT INTO m10_feature_profiles(task_id,feature_path,value_type,evidence,min_value,max_value,distinct_values_json)
      VALUES(?,?,?,?,?,?,?) ON CONFLICT(task_id,feature_path) DO UPDATE SET value_type=excluded.value_type,
      evidence=excluded.evidence,min_value=excluded.min_value,max_value=excluded.max_value,distinct_values_json=excluded.distinct_values_json`);
    for (const [path,values] of all) {
      const nums=values.filter(v=>typeof v==='number'), types=[...new Set(values.map(v=>typeof v))];
      const distinct=[...new Set(values.map(v=>encode(v)))].slice(0,32);
      upsert.run(taskId,path,types.length===1?types[0]:'mixed',values.length,
        nums.length?Math.min(...nums):null,nums.length?Math.max(...nums):null,encode(distinct));
    }
  }

  concepts(taskId, observation) {
    const features=flatten(observation);
    const profiles=this.db.prepare('SELECT feature_path,value_type,evidence FROM m10_feature_profiles WHERE task_id=?').all(taskId);
    const m9=this.representationDiscovery?.concepts(taskId,observation) ?? {};
    return Object.fromEntries(profiles.filter(row=>row.feature_path in features).map(row=>{
      const value=features[row.feature_path];
      const state=typeof value==='boolean'?(value?'active':'inactive')
        :typeof value==='number'?(value===0?'zero':value>0?'positive':'negative'):'categorical';
      const role=Object.entries(m9).find(([key])=>key===row.feature_path)?.[0] ?? row.feature_path;
      return [role,{value,type:row.value_type,state,evidence:row.evidence}];
    }));
  }

  relations(taskId) {
    return this.db.prepare(`SELECT left_feature AS leftFeature,right_feature AS rightFeature,
      cochange,same_direction,evidence,CASE WHEN evidence=0 THEN 0 ELSE same_direction*1.0/evidence END AS directionalAgreement
      FROM m10_concept_relations WHERE task_id=? ORDER BY evidence DESC,left_feature,right_feature`).all(taskId);
  }

  proposeGoals(taskId) {
    const rows=this.db.prepare('SELECT outcome,observation_json FROM m10_semantic_examples WHERE task_id=?').all(taskId);
    const positive=rows.filter(row=>row.outcome==='success').map(row=>JSON.parse(row.observation_json));
    const comparison=rows.filter(row=>row.outcome!=='success').map(row=>JSON.parse(row.observation_json));
    if(positive.length<this.minimumExamples||comparison.length<this.minimumExamples)
      return {taskId,status:'insufficient-evidence',proposals:[],evidence:{success:positive.length,comparison:comparison.length}};
    const paths=new Set([...positive.flatMap(Object.keys),...comparison.flatMap(Object.keys)]);
    const proposals=[];
    for(const path of paths){
      const p=positive.map(x=>x[path]).filter(scalar), n=comparison.map(x=>x[path]).filter(scalar);
      if(p.length<this.minimumExamples||n.length<this.minimumExamples) continue;
      let description,confidence,effect;
      if(p.every(v=>typeof v==='boolean')&&n.every(v=>typeof v==='boolean')){
        const rateP=p.filter(Boolean).length/p.length,rateN=n.filter(Boolean).length/n.length;
        effect=rateP-rateN; description=effect>=0?'prefer true':'prefer false'; confidence=Math.abs(effect);
      } else if(p.every(v=>typeof v==='number')&&n.every(v=>typeof v==='number')){
        const mean=values=>values.reduce((a,b)=>a+b,0)/values.length;
        const mp=mean(p),mn=mean(n),scale=Math.max(1e-9,Math.abs(mp),Math.abs(mn),Math.max(...p,...n)-Math.min(...p,...n));
        effect=(mp-mn)/scale; description=effect>=0?'increase':'decrease'; confidence=Math.min(1,Math.abs(effect));
      } else continue;
      if(confidence<this.minimumConfidence) continue;
      proposals.push({feature:path,candidate:description,confidence:Number(confidence.toFixed(4)),
        evidence:{success:p.length,comparison:n.length},effect:Number(effect.toFixed(4)),status:'proposed-not-verified'});
    }
    proposals.sort((a,b)=>b.confidence-a.confidence||a.feature.localeCompare(b.feature));
    return {taskId,status:proposals.length?'proposals-available':'no-supported-proposal',proposals,
      evidence:{success:positive.length,comparison:comparison.length}};
  }

  summary(taskId) {
    const profiles=this.db.prepare('SELECT * FROM m10_feature_profiles WHERE task_id=? ORDER BY feature_path').all(taskId);
    const examples=this.db.prepare('SELECT outcome,COUNT(*) AS count FROM m10_semantic_examples WHERE task_id=? GROUP BY outcome').all(taskId);
    return {taskId,featureCount:profiles.length,profiles,outcomeEvidence:Object.fromEntries(examples.map(x=>[x.outcome,x.count])),
      relations:this.relations(taskId),goalProposals:this.proposeGoals(taskId)};
  }
}
