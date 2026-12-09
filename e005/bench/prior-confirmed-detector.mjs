/** Historical E005.3.4 confirmed detector, pinned to commit 0878c56.
 * Kept isolated here so the paired comparison does not accidentally compare
 * the current implementation against itself. This is a faithful benchmark
 * copy of ConfirmedResidualShiftDetector at that commit.
 */
function finiteUnit(value, label) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new TypeError(label + " must be a finite number in [0, 1]");
  }
  return value;
}
export class PriorConfirmedResidualShiftDetector {
  #baselineWindowSize; #comparisonWindowSize; #minimumEffect; #confidenceMultiplier;
  #confirmationsRequired; #baseline=[]; #baselineEstablished=false; #recent=[];
  #confirmationSamples=[]; #confirmations=0; #observations=0;
  constructor({baselineWindowSize=12,comparisonWindowSize=8,minimumEffect=0.2,
    confidenceMultiplier=2.35,confirmationsRequired=1}={}) {
    if(!Number.isInteger(baselineWindowSize)||baselineWindowSize<8) throw new TypeError("baselineWindowSize must be an integer >= 8");
    if(!Number.isInteger(comparisonWindowSize)||comparisonWindowSize<5) throw new TypeError("comparisonWindowSize must be an integer >= 5");
    this.#minimumEffect=finiteUnit(minimumEffect,"minimumEffect");
    if(this.#minimumEffect===0) throw new TypeError("minimumEffect must be greater than zero");
    if(typeof confidenceMultiplier!=="number"||!Number.isFinite(confidenceMultiplier)||confidenceMultiplier<=0) throw new TypeError("confidenceMultiplier must be a positive finite number");
    if(!Number.isInteger(confirmationsRequired)||confirmationsRequired<1) throw new TypeError("confirmationsRequired must be an integer >= 1");
    this.#baselineWindowSize=baselineWindowSize; this.#comparisonWindowSize=comparisonWindowSize;
    this.#confidenceMultiplier=confidenceMultiplier; this.#confirmationsRequired=confirmationsRequired;
  }
  #mean(values){return values.reduce((sum,value)=>sum+value,0)/values.length;}
  #variance(values){
    if(values.length<2)return 0; const mean=this.#mean(values);
    return values.reduce((sum,value)=>sum+((value-mean)**2),0)/(values.length-1);
  }
  update(residual){
    residual=finiteUnit(residual,"residual"); this.#observations+=1;
    if(!this.#baselineEstablished&&this.#baseline.length<this.#baselineWindowSize){
      this.#baseline.push(residual);
      return Object.freeze({detector:"confirmed-residual-shift",observations:this.#observations,phase:"baseline",
        baselineMean:this.#mean(this.#baseline),recentMean:null,difference:null,threshold:null,
        confirmations:0,direction:null,signal:false});
    }
    this.#recent.push(residual);
    if(this.#recent.length<this.#comparisonWindowSize){
      return Object.freeze({detector:"confirmed-residual-shift",observations:this.#observations,phase:"comparison",
        baselineMean:this.#mean(this.#baseline),recentMean:null,difference:null,threshold:null,
        confirmations:this.#confirmations,direction:null,signal:false});
    }
    const baselineMean=this.#mean(this.#baseline), recentMean=this.#mean(this.#recent);
    const difference=recentMean-baselineMean;
    const standardError=Math.sqrt(this.#variance(this.#baseline)/this.#baseline.length+
      this.#variance(this.#recent)/this.#recent.length);
    const threshold=Math.max(this.#minimumEffect,this.#confidenceMultiplier*standardError);
    const qualifies=Math.abs(difference)>=threshold;
    if(qualifies){this.#confirmations+=1;this.#confirmationSamples.push(...this.#recent);}
    else{this.#confirmations=0;this.#confirmationSamples=[];}
    this.#recent=[];
    const signal=this.#confirmations>=this.#confirmationsRequired;
    const direction=signal?(difference>0?"residual-increase":"residual-decrease"):null;
    if(signal){
      this.#baseline=this.#confirmationSamples.slice(-this.#comparisonWindowSize*this.#confirmationsRequired);
      this.#baselineEstablished=true;this.#confirmations=0;this.#confirmationSamples=[];
    }
    return Object.freeze({detector:"confirmed-residual-shift",observations:this.#observations,phase:"comparison",
      baselineMean,recentMean,difference,threshold,standardError,
      confirmations:signal?this.#confirmationsRequired:this.#confirmations,direction,signal});
  }
  reset(){
    this.#baseline=[];this.#baselineEstablished=false;this.#recent=[];
    this.#confirmationSamples=[];this.#confirmations=0;this.#observations=0;
  }
  snapshot(){
    return Object.freeze({detector:"confirmed-residual-shift",baselineWindowSize:this.#baselineWindowSize,
      comparisonWindowSize:this.#comparisonWindowSize,minimumEffect:this.#minimumEffect,
      confidenceMultiplier:this.#confidenceMultiplier,confirmationsRequired:this.#confirmationsRequired,
      baseline:[...this.#baseline],baselineEstablished:this.#baselineEstablished,recent:[...this.#recent],
      confirmationSamples:[...this.#confirmationSamples],confirmations:this.#confirmations,observations:this.#observations});
  }
}
