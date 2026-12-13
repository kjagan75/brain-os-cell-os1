function validateItems(items) {
  if (!Array.isArray(items) || items.length === 0) throw new RangeError("Calibration requires at least one item");
  for (const item of items) {
    if (!(Number.isFinite(item.confidence) && item.confidence >= 0 && item.confidence <= 1) ||
        typeof item.correct !== "boolean") {
      throw new TypeError("Each item requires confidence in [0,1] and boolean correctness");
    }
  }
}

export function fitIsotonicCalibrator(items) {
  validateItems(items);
  const sorted = [...items].sort((a,b) => a.confidence - b.confidence);
  const tied = [];
  for (const item of sorted) {
    const previous = tied[tied.length - 1];
    if (previous && previous.upper === item.confidence) {
      previous.count += 1;
      previous.positives += item.correct ? 1 : 0;
    } else {
      tied.push({upper:item.confidence,count:1,positives:item.correct ? 1 : 0});
    }
  }
  const blocks = [];
  for (const item of tied) {
    blocks.push({...item});
    while (blocks.length > 1) {
      const right = blocks[blocks.length - 1];
      const left = blocks[blocks.length - 2];
      if (left.positives / left.count <= right.positives / right.count) break;
      blocks.splice(-2, 2, {
        upper: right.upper,
        count: left.count + right.count,
        positives: left.positives + right.positives
      });
    }
  }
  return Object.freeze({
    method: "isotonic-regression-pava",
    sampleCount: items.length,
    blocks: Object.freeze(blocks.map(block => Object.freeze({
      upper: block.upper,
      probability: block.positives / block.count,
      count: block.count
    })))
  });
}

export function applyIsotonicCalibrator(calibrator, confidence) {
  if (!calibrator || !Array.isArray(calibrator.blocks) || calibrator.blocks.length === 0)
    throw new TypeError("A fitted isotonic calibrator is required");
  if (!(Number.isFinite(confidence) && confidence >= 0 && confidence <= 1))
    throw new RangeError("confidence must be in [0,1]");
  const block = calibrator.blocks.find(item => confidence <= item.upper) ?? calibrator.blocks.at(-1);
  return block.probability;
}

export function calibrationMetrics(items, bins = 10) {
  validateItems(items);
  if (!Number.isInteger(bins) || bins < 1) throw new RangeError("bins must be a positive integer");
  const groups = Array.from({length: bins}, () => []);
  let brier = 0, logLoss = 0;
  const epsilon = 1e-12;
  for (const item of items) {
    const y = item.correct ? 1 : 0;
    const raw = item.confidence;
    const clipped = Math.min(1-epsilon, Math.max(epsilon, raw));
    brier += (raw-y) ** 2;
    logLoss += -(y*Math.log(clipped) + (1-y)*Math.log(1-clipped));
    groups[Math.min(bins-1, Math.floor(raw*bins))].push({p:raw,y});
  }
  let ece = 0;
  const reliability = groups.map((group,index) => {
    if (!group.length) return {bin:index,count:0,meanConfidence:null,accuracy:null};
    const meanConfidence = group.reduce((s,x)=>s+x.p,0)/group.length;
    const accuracy = group.reduce((s,x)=>s+x.y,0)/group.length;
    ece += group.length/items.length*Math.abs(meanConfidence-accuracy);
    return {bin:index,count:group.length,meanConfidence,accuracy};
  });
  return {count:items.length,ece,brierScore:brier/items.length,logLoss:logLoss/items.length,reliability};
}

export function calibrateItems(calibrator, items) {
  validateItems(items);
  return items.map(item => ({
    ...item,
    rawConfidence: item.confidence,
    confidence: applyIsotonicCalibrator(calibrator, item.confidence)
  }));
}
