const dot = (a,b) => a.reduce((sum,value,i) => sum + value*b[i], 0);

export class OnlineLinearDynamics {
  constructor({stateSize, actionSize=0, rate=0.25}={}) {
    if (!Number.isInteger(stateSize) || stateSize < 1) throw new Error('stateSize must be positive');
    if (!Number.isInteger(actionSize) || actionSize < 0) throw new Error('actionSize must be non-negative');
    this.stateSize = stateSize;
    this.actionSize = actionSize;
    this.rate = rate;
    this.weights = Array.from({length:stateSize}, () => Array(stateSize + actionSize + 1).fill(0));
    this.updates = 0;
    this.retainedObservationCount = 0;
  }
  features(x,u=[]) {
    const actions = this.actionSize ? u.slice(0,this.actionSize) : [];
    if (x.length !== this.stateSize || actions.length !== this.actionSize) throw new Error('input dimension mismatch');
    return [...x,...actions,1];
  }
  predict(x,u=[]) {
    const features = this.features(x,u);
    return this.weights.map(weights => dot(weights,features));
  }
  learn(row) {
    const features = this.features(row.x,row.u), norm = 1 + dot(features,features);
    const prediction = this.predict(row.x,row.u);
    for (let output=0; output<this.stateSize; output++) {
      const scale = this.rate * (row.y[output] - prediction[output]) / norm;
      for (let j=0; j<features.length; j++) this.weights[output][j] += scale * features[j];
    }
    this.updates++;
    return prediction;
  }
  get actionEffects() {
    return this.weights.map(weights => weights.slice(this.stateSize,this.stateSize+this.actionSize));
  }
  get parameterCount() { return this.weights.reduce((sum,row) => sum + row.length, 0); }
}
