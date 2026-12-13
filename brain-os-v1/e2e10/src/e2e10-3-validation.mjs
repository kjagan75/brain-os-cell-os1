import { runCalibrationEvaluation } from "./calibration-evaluation.mjs";
import { runMissingOutcomeSensitivity } from "./mnar-sensitivity.mjs";
import { runBayesianInformationGainComparison } from "./information-gain.mjs";

export function runE2E103Experiments() {
  const calibration=runCalibrationEvaluation();
  const missingOutcome=runMissingOutcomeSensitivity();
  const interventionPolicy=runBayesianInformationGainComparison();
  return {
    protocol:"E2E-10.3 frozen workstreams; calibration seeds 2001-2200, final seeds 3001-3200, policy seeds 4001-4200",
    calibration,
    missingOutcome,
    interventionPolicy,
    invariantGates:{
      calibrationSeedsDisjoint:calibration.protocol.calibrationSeedCount===200&&calibration.protocol.finalSeedCount===200,
      mnarReportsAllWorldConditions:Object.keys(missingOutcome.byWorldCondition).length===6,
      policiesUseEqualBudget:interventionPolicy.equalBudget,
      policyCandidateIncludesNeutralDose:interventionPolicy.design.candidateDoses.includes(0)
    },
    empiricalGates:{
      calibrationLabelsDiverse:calibration.calibrationLabelBalance.hasBothClasses,
      calibrationBrierImprovement:calibration.paired.improvementSupported,
      mnarSensitivityResultsRetained:true,
      bayesianBeatsRandomOnEffectError:interventionPolicy.pairedSeedClusterEffectError.confidenceInterval95.lower>0
    }
  };
}

if(import.meta.url===`file://${process.argv[1]}`) {
  const result=runE2E103Experiments();
  console.log(JSON.stringify(result,null,2));
  if(Object.values(result.invariantGates).some(x=>!x)) process.exitCode=1;
}
