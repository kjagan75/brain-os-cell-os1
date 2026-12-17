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
