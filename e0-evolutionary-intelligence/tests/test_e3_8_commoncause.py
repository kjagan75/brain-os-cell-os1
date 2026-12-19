from __future__ import annotations
import pytest
from e0_foundation.e3_8_commoncause import BayesianCommonCauseDetector, run_common_cause_inference_experiment

def test_joint_probe_failure_produces_high_common_cause_posterior():
    detector = BayesianCommonCauseDetector()
    both_failed = detector.infer((True, True, True))
    neither_failed = detector.infer((False, False, False))
    one_failed = detector.infer((True, False, False))
    assert both_failed.probability_shock > .9
    assert both_failed.detected
    assert neither_failed.probability_shock < .05
    assert not neither_failed.detected
    assert not one_failed.detected
    assert len(BayesianCommonCauseDetector().normal) == 3

def test_common_cause_detector_rejects_malformed_probe_pair():
    detector = BayesianCommonCauseDetector()
    with pytest.raises(ValueError):
        detector.infer((True,))
    with pytest.raises(ValueError):
        detector.infer((True, False, 1))
    with pytest.raises(ValueError):
        BayesianCommonCauseDetector(threshold=.5)

def test_common_cause_experiment_is_deterministic_and_calibrates_false_alarms():
    a = run_common_cause_inference_experiment(seed_count=500)
    b = run_common_cause_inference_experiment(seed_count=500)
    assert a == b
    normal = a["results"]["normal_only"]
    mixed = a["results"]["mixed_common_mode"]
    assert normal["false_alarm_rate"] < .03
    assert mixed["sensitivity"] > .45
    assert mixed["precision"] > .8

@pytest.mark.parametrize("seed_count", [1, 0, True])
def test_common_cause_experiment_rejects_invalid_seed_count(seed_count):
    with pytest.raises(ValueError):
        run_common_cause_inference_experiment(seed_count=seed_count)
