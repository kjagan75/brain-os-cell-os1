from __future__ import annotations
import pytest
from e0_foundation.predictive import PredictiveMemory, PredictionRequest, evaluate_prequential


def test_pre_outcome_forecast_then_error_update(tmp_path):
    m=PredictiveMemory(tmp_path/"p.db")
    f=m.forecast(PredictionRequest("1","a","short"))
    assert f.probability==0.5 and m.state("a","short")["version"]==0
    o=m.observe("1",True)
    assert o.prediction_error==pytest.approx(.5)
    assert m.forecast(PredictionRequest("2","a","short")).probability==pytest.approx(2/3)


def test_context_and_horizon_isolation(tmp_path):
    m=PredictiveMemory(tmp_path/"p.db")
    m.forecast(PredictionRequest("1","a","short")); m.observe("1",True)
    assert m.forecast(PredictionRequest("2","b","short")).probability==.5
    assert m.forecast(PredictionRequest("3","a","long")).probability==.5


def test_replay_conflict_and_unresolved_are_distinct(tmp_path):
    m=PredictiveMemory(tmp_path/"p.db")
    f=m.forecast(PredictionRequest("1","a","short"))
    assert m.forecast(PredictionRequest("1","a","short"))==f
    assert m.summary()["unresolved"]==1
    m.observe("1",False); m.observe("1",False)
    with pytest.raises(ValueError): m.observe("1",True)
    assert m.summary()["resolved"]==1


def test_unknown_outcome_and_restart(tmp_path):
    p=tmp_path/"p.db"; m=PredictiveMemory(p)
    with pytest.raises(KeyError): m.observe("missing",True)
    m.forecast(PredictionRequest("1","a","short")); m.observe("1",True)
    assert PredictiveMemory(p).state("a","short")=={"successes":1,"failures":0,"version":1}


def test_error_sign_and_validation(tmp_path):
    m=PredictiveMemory(tmp_path/"p.db")
    f=m.forecast(PredictionRequest("1","a","short")); o=m.observe("1",False)
    assert o.prediction_error==pytest.approx(-f.probability)
    assert o.squared_error==pytest.approx(f.probability**2)
    with pytest.raises(ValueError): PredictionRequest("","a","short")
    with pytest.raises(TypeError): m.observe("1",1)


def test_prequential_heldout_evaluation_and_baseline():
    train=[("yes","short",True)]*30+[("no","short",False)]*30
    test=[("yes","short",True)]*10+[("no","short",False)]*10
    r=evaluate_prequential(train,test)
    assert r.scored_trials==20 and r.coverage==1
    assert r.brier_score<r.baseline_brier_score
    assert r.improvement_over_baseline>0
    assert set(r.per_segment_brier)=={"no","yes"}


def test_current_heldout_outcome_cannot_change_its_forecast():
    train=[("a","short",True)]*3
    r1=evaluate_prequential(train,[("a","short",True),("a","short",False)])
    r2=evaluate_prequential(train,[("a","short",False),("a","short",False)])
    # First forecast probability is implied by same training state; first outcome
    # only affects the forecast for the second trial.
    assert r1.brier_score != r2.brier_score


def test_invalid_evaluation_inputs():
    with pytest.raises(ValueError): evaluate_prequential([], [("a","s",True)])
    with pytest.raises(ValueError): evaluate_prequential([("a","s",1)], [("a","s",True)])



def test_signed_error_both_directions_and_replay_reports_current_version(tmp_path):
    m = PredictiveMemory(tmp_path / "p.db")
    first = m.forecast(PredictionRequest("first", "a", "short"))
    under = m.observe("first", True)
    assert under.prediction_error == pytest.approx(1.0 - first.probability)
    second = m.forecast(PredictionRequest("second", "a", "short"))
    over = m.observe("second", False)
    assert over.prediction_error == pytest.approx(0.0 - second.probability)
    third = m.forecast(PredictionRequest("third", "a", "short"))
    replay = m.observe("first", True)
    assert replay.model_version_after == m.state("a", "short")["version"] == 2
    assert third.model_version == 2


def test_evaluator_rejects_non_numeric_prior_parameters():
    with pytest.raises(ValueError):
        evaluate_prequential([("a", "s", True)], [("a", "s", False)], alpha_prior="1")
    with pytest.raises(ValueError):
        evaluate_prequential([("a", "s", True)], [("a", "s", False)], beta_prior=True)



def test_repeated_seed_shift_experiment_is_reproducible_and_reports_both_regimes():
    from e0_foundation.predictive_experiments import run_predictive_robustness

    first = run_predictive_robustness(
        seed_count=4, training_per_context=30, held_out_per_context=20, base_seed=91
    )
    second = run_predictive_robustness(
        seed_count=4, training_per_context=30, held_out_per_context=20, base_seed=91
    )
    assert first == second
    assert set(first["regimes"]) == {"nominal", "shifted"}
    for report in first["regimes"].values():
        assert report["independent_seeds"] == 4
        assert report["held_out_trials"] == 160
        assert len(report["paired_seed_improvement_95_percentile_interval"]) == 2
        assert report["promotion_decision"].startswith("not promoted")


def test_repeated_seed_experiment_rejects_invalid_counts():
    from e0_foundation.predictive_experiments import run_predictive_robustness

    with pytest.raises(ValueError):
        run_predictive_robustness(seed_count=1)
    with pytest.raises(ValueError):
        run_predictive_robustness(training_per_context=True)
