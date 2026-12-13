const ACTION_DELTA = Object.freeze({up:[0,-1],right:[1,0],down:[0,1],left:[-1,0]});
const DIRECTIONS = Object.keys(ACTION_DELTA);
const tileCode = type => type ?? "unknown";

/**
 * Encode only agent-relative, currently observed information.
 * Absolute coordinates, seed and worldId are deliberately excluded.
 */
export function encodeRelationalState(observation) {
  if (!observation || !Array.isArray(observation.position) || !Array.isArray(observation.goal))
    throw new TypeError("observation requires position and goal coordinates");
  const [x,y] = observation.position;
  const [gx,gy] = observation.goal;
  const visible = new Map((observation.visible ?? []).map(cell => [
    (cell.x-x)+","+(cell.y-y), tileCode(cell.type)
  ]));
  const local = Object.fromEntries(DIRECTIONS.map(action => {
    const [dx,dy] = ACTION_DELTA[action];
    return [action, visible.get(dx+","+dy) ?? "unknown"];
  }));
  return Object.freeze({
    hasKey: Boolean(observation.hasKey),
    goalRelative: [gx-x, gy-y],
    local
  });
}

const stateKey = state => JSON.stringify(state);
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);

export class SharedTransitionModel {
  constructor(snapshot = null) {
    this.transitions = new Map(snapshot?.transitions ?? []);
    this.frozen = Boolean(snapshot?.frozen);
  }
  predict(observation, action) {
    if (!ACTION_DELTA[action]) throw new RangeError("unknown action");
    const state = encodeRelationalState(observation);
    const row = this.transitions.get(stateKey(state)+"|"+action);
    if (!row) return {supported:false, count:0, uncertainty:1, outcome:null};
    return {supported:true, count:row.count, uncertainty:1/(1+row.count),
      outcome:{...row.outcome, delta:[...row.outcome.delta]}};
  }
  learn(before, action, after) {
    if (this.frozen) throw new Error("shared transition model is frozen");
    if (!ACTION_DELTA[action]) throw new RangeError("unknown action");
    const state = encodeRelationalState(before);
    const key = stateKey(state)+"|"+action;
    const outcome = {
      delta:[after.position[0]-before.position[0], after.position[1]-before.position[1]],
      hasKey:Boolean(after.hasKey),
      done:Boolean(after.done ?? false)
    };
    const previous = this.transitions.get(key);
    if (previous && !same(previous.outcome,outcome))
      throw new Error("conflicting transition for identical relational state/action");
    this.transitions.set(key,{outcome,count:(previous?.count ?? 0)+1});
    return this.predict(before,action);
  }
  freeze() { this.frozen = true; return this; }
  snapshot() {
    return {schemaVersion:1, frozen:this.frozen,
      transitions:[...this.transitions.entries()].sort(([a],[b])=>a.localeCompare(b))};
  }
  get size() { return this.transitions.size; }
}

export function restoreSharedTransitionModel(snapshot) {
  if (!snapshot || snapshot.schemaVersion !== 1 || !Array.isArray(snapshot.transitions))
    throw new TypeError("invalid shared transition model snapshot");
  return new SharedTransitionModel(snapshot);
}
