import { CANDIDATE_CENTRES, INTERVENTIONS, makeRng, noisyResponse } from "./world.mjs";
import { MechanismIdentifier } from "./identifier.mjs";
import { runRetentionTrial } from "./retention.mjs";

function runIdentification(seed, hiddenCentre, policy, budget = 12) {
  const random = makeRng(seed * 7919 + 17);
  const learner = new MechanismIdentifier();
  const actions = [];
  for (let i = 0; i < budget; i++) {
    const action = policy === "information-gain"
      ? learner.selectIntervention()
      : INTERVENTIONS[Math.floor(random() * INTERVENTIONS.length)];
    learner.update(action, noisyResponse(hiddenCentre, action, random));
    actions.push(action);
  }
  return {
    seed, hiddenCentre, policy,
    identified: learner.prediction() === hiddenCentre,
    confidence: learner.confidence(),
    actions
  };
}

export function runBenchmark(trialsPerMechanism = 20) {
  const informationGain = [];
  const random = [];
  for (let mechanismIndex = 0; mechanismIndex < CANDIDATE_CENTRES.length; mechanismIndex++) {
    const hidden = CANDIDATE_CENTRES[mechanismIndex];
    for (let i = 0; i < trialsPerMechanism; i++) {
      const seed = mechanismIndex * trialsPerMechanism + i + 1;
      informationGain.push(runIdentification(seed, hidden, "information-gain", 1));
      random.push(runIdentification(seed, hidden, "random", 1));
    }
  }

  const retention = Array.from({ length: 20 }, (_, i) => ({
    seed: i + 1,
    ...runRetentionTrial(i + 1001)
  }));
  const accuracy = rows => rows.filter(row => row.identified).length / rows.length;
  const mean = (rows, key) => rows.reduce((sum, row) => sum + row[key], 0) / rows.length;
  const infoAccuracy = accuracy(informationGain);
  const randomAccuracy = accuracy(random);
  const selectiveStableMae = mean(retention, "selectiveStableMae");
  const globalStableMae = mean(retention, "globalStableMae");
  const selectiveChangedMae = mean(retention, "selectiveChangedMae");
  const globalChangedMae = mean(retention, "globalChangedMae");
  const summary = {
    identificationTrials: informationGain.length,
    informationGainAccuracy: infoAccuracy,
    randomAccuracy,
    informationGainLift: infoAccuracy - randomAccuracy,
    informationGainMeanConfidence: mean(informationGain, "confidence"),
    retentionTrials: retention.length,
    selectiveStableMae,
    globalStableMae,
    stableMaeReduction: 1 - selectiveStableMae / globalStableMae,
    selectiveChangedMae,
    globalChangedMae
  };
  const acceptance = {
    informationGainLiftAtLeast15Points: summary.informationGainLift >= 0.15,
    informationGainAccuracyAtLeast80Percent: infoAccuracy >= 0.80,
    selectiveStableMaeAtLeast50PercentLower: summary.stableMaeReduction >= 0.50,
    bothChangedMechanismsAdapt: selectiveChangedMae < 0.03 && globalChangedMae < 0.03
  };
  return { summary, acceptance, perTrial: { informationGain, random, retention } };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = runBenchmark(Number(process.env.TRIALS_PER_MECHANISM || 20));
  process.stdout.write(JSON.stringify(result, null, 2));
}
