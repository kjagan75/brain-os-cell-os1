import pytest

from e0_foundation.agent import EvolutionaryAgent, ToyKnowledgeEnvironment
from e0_foundation.core import DriveModel, InternalState
from e0_foundation.cli import run_demo
from e0_foundation.memory import ExperienceMemory
from e0_foundation.metacognition import MetacognitiveMonitor
from e0_foundation.tasks import ControlledTaskEnvironment, TaskFamily


def test_drive_model_prioritises_learning_when_knowledge_is_missing():
    drives = DriveModel().evaluate(InternalState())
    assert drives[0].name.value in {"learning", "curiosity"}
    assert all(0.0 <= drive.intensity <= 1.0 for drive in drives)


def test_integrity_guard_blocks_goal_generation():
    state = InternalState(integrity=0.2)
    assert DriveModel().choose_goal(state, "unknown") is None


def test_empty_gap_does_not_create_goal():
    assert DriveModel().choose_goal(InternalState(), "  ") is None


def test_agent_learns_and_persists_experience(tmp_path):
    memory = ExperienceMemory(tmp_path / "memory.sqlite3")
    agent = EvolutionaryAgent(memory)
    result = agent.learn_one_gap(ToyKnowledgeEnvironment(), "water_freezes_at")

    assert result.outcome == "learned:0_C"
    assert result.knowledge_coverage_after == 1 / 3
    assert result.predicted_success_probability == 0.5
    assert result.observed_success is True
    assert result.prediction_trial_id == 1
    assert memory.count() == 1
    record = memory.recent()[0]
    assert record["evidence_source"] == "synthetic_environment"
    assert record["confidence"] == 1.0
    assert memory.learned_fact("water_freezes_at")["value"] == "0_C"


def test_failed_lookup_is_remembered_without_fabricating_knowledge(tmp_path):
    memory = ExperienceMemory(tmp_path / "memory.sqlite3")
    agent = EvolutionaryAgent(memory)
    result = agent.learn_one_gap(ToyKnowledgeEnvironment(), "unknown_fact")

    assert result.outcome == "unresolved"
    assert result.knowledge_coverage_after == 0.0
    assert result.observed_success is False
    assert result.predicted_success_probability == 0.5
    assert memory.count() == 1
    assert memory.recent()[0]["confidence"] == 0.0
    assert memory.learned_fact("unknown_fact") is None


def test_agent_discovers_and_learns_multiple_gaps_without_supplied_goal_list(tmp_path):
    memory = ExperienceMemory(tmp_path / "memory.sqlite3")
    agent = EvolutionaryAgent(memory)
    environment = ToyKnowledgeEnvironment()

    results = agent.run_autonomous_cycle(environment)

    assert len(results) == 3
    assert all(result.outcome.startswith("learned:") for result in results)
    assert agent.status()["internal_state"]["knowledge_coverage"] == 1.0
    assert len(agent.status()["learned_concepts"]) == 3


def test_learning_and_internal_state_survive_agent_restart(tmp_path):
    database = tmp_path / "persistent.sqlite3"
    first_memory = ExperienceMemory(database)
    first_agent = EvolutionaryAgent(first_memory)
    first_agent.run_autonomous_cycle(ToyKnowledgeEnvironment(), max_steps=1)
    first_state = first_agent.status()["internal_state"]

    second_agent = EvolutionaryAgent(ExperienceMemory(database))
    assert second_agent.status()["internal_state"] == first_state
    remaining = second_agent.run_autonomous_cycle(ToyKnowledgeEnvironment())
    assert len(remaining) == 2
    assert second_agent.status()["internal_state"]["knowledge_coverage"] == 1.0


def test_completed_environment_does_not_repeat_learning(tmp_path):
    database = tmp_path / "memory.sqlite3"
    memory = ExperienceMemory(database)
    agent = EvolutionaryAgent(memory)
    environment = ToyKnowledgeEnvironment()
    agent.run_autonomous_cycle(environment)

    restarted = EvolutionaryAgent(ExperienceMemory(database))
    assert restarted.run_autonomous_cycle(environment) == []


def test_inventory_coverage_is_not_hard_coded_to_one_environment_size(tmp_path):
    class TwoFactEnvironment:
        def available_questions(self):
            return ("first", "second")

        def answer(self, question):
            return {"first": "a", "second": "b"}.get(question)

    agent = EvolutionaryAgent(ExperienceMemory(tmp_path / "two.sqlite3"))
    result = agent.learn_one_gap(TwoFactEnvironment(), "first")
    assert result.knowledge_coverage_after == 0.5


def test_invalid_fact_confidence_is_rejected(tmp_path):
    memory = ExperienceMemory(tmp_path / "memory.sqlite3")
    try:
        memory.remember_fact(
            concept="x", value="y", evidence_source="test", confidence=1.5
        )
    except ValueError:
        pass
    else:
        raise AssertionError("invalid confidence should be rejected")


def test_metacognitive_monitor_scores_prediction_calibration(tmp_path):
    monitor = MetacognitiveMonitor(ExperienceMemory(tmp_path / "monitor.sqlite3"))
    for probability, success in ((0.9, True), (0.8, True), (0.7, False), (0.6, False)):
        monitor.predict_and_record(
            context="basic-recall",
            predicted_success_probability=probability,
            success=success,
        )

    result = monitor.evaluate()
    assert result.trials == 4
    assert result.successes == 2
    assert result.mean_predicted_success == pytest.approx(0.75)
    assert result.observed_success_rate == pytest.approx(0.5)
    assert result.brier_score == pytest.approx(0.225)
    assert result.absolute_calibration_gap == pytest.approx(0.25)
    assert result.beta_posterior_mean == pytest.approx(0.5)
    assert 0.0 <= result.wilson_95_lower < 0.5 < result.wilson_95_upper <= 1.0


def test_metacognitive_monitor_empty_state_is_explicit(tmp_path):
    result = MetacognitiveMonitor(
        ExperienceMemory(tmp_path / "empty-monitor.sqlite3")
    ).evaluate()
    assert result.trials == 0
    assert result.brier_score is None
    assert result.wilson_95_lower is None


def test_prediction_trials_persist_across_memory_restart(tmp_path):
    database = tmp_path / "predictions.sqlite3"
    first = MetacognitiveMonitor(ExperienceMemory(database))
    first.predict_and_record(
        context="novel-task",
        predicted_success_probability=0.4,
        success=False,
    )

    restarted = MetacognitiveMonitor(ExperienceMemory(database))
    result = restarted.evaluate()
    assert result.trials == 1
    assert result.observed_success_rate == 0.0
    assert result.mean_predicted_success == pytest.approx(0.4)


def test_invalid_prediction_probability_is_rejected(tmp_path):
    monitor = MetacognitiveMonitor(ExperienceMemory(tmp_path / "invalid.sqlite3"))
    try:
        monitor.predict_and_record(
            context="bad", predicted_success_probability=1.2, success=True
        )
    except ValueError:
        pass
    else:
        raise AssertionError("out-of-range prediction should be rejected")


def test_agent_forecasts_before_action_and_updates_task_conditioned_estimate(tmp_path):
    agent = EvolutionaryAgent(ExperienceMemory(tmp_path / "agent-forecast.sqlite3"))
    results = agent.run_autonomous_cycle(ToyKnowledgeEnvironment())

    assert [r.predicted_success_probability for r in results] == pytest.approx(
        [0.5, 2 / 3, 3 / 4]
    )
    assert all(r.observed_success for r in results)
    competence = agent.status()["task_competence"]
    assert competence["trials"] == 3
    assert competence["successes"] == 3
    assert competence["beta_posterior_mean"] == pytest.approx(0.8)
    # The generic state competence is not inflated by an arbitrary fixed increment.
    assert agent.status()["internal_state"]["competence"] == 0.0


def test_failed_attempt_changes_next_pre_action_forecast(tmp_path):
    agent = EvolutionaryAgent(ExperienceMemory(tmp_path / "failure-forecast.sqlite3"))
    failed = agent.learn_one_gap(ToyKnowledgeEnvironment(), "not_in_environment")
    recovered = agent.learn_one_gap(ToyKnowledgeEnvironment(), "water_freezes_at")

    assert failed.predicted_success_probability == 0.5
    assert failed.observed_success is False
    assert recovered.predicted_success_probability == pytest.approx(1 / 3)
    assert recovered.observed_success is True


def test_task_conditioned_forecast_survives_agent_restart(tmp_path):
    database = tmp_path / "forecast-restart.sqlite3"
    first = EvolutionaryAgent(ExperienceMemory(database))
    first.learn_one_gap(ToyKnowledgeEnvironment(), "water_freezes_at")

    restarted = EvolutionaryAgent(ExperienceMemory(database))
    next_result = restarted.learn_one_gap(
        ToyKnowledgeEnvironment(), "water_boils_at_standard_pressure"
    )
    assert next_result.predicted_success_probability == pytest.approx(2 / 3)


def test_prediction_forecasts_are_isolated_by_task_context(tmp_path):
    monitor = MetacognitiveMonitor(ExperienceMemory(tmp_path / "contexts.sqlite3"))
    monitor.predict_and_record(
        context="task-a", predicted_success_probability=0.9, success=True
    )
    assert monitor.predict_success_probability("task-a") == pytest.approx(2 / 3)
    assert monitor.predict_success_probability("task-b") == pytest.approx(0.5)



def test_task_conditioned_estimator_beats_pooled_baseline_on_distinct_task_families(tmp_path):
    monitor = MetacognitiveMonitor(ExperienceMemory(tmp_path / "task-families.sqlite3"))
    # Two deliberately distinct synthetic task families: easy always succeeds,
    # hard always fails. Outcomes are interleaved to make the pooled baseline
    # misleading while keeping the chronological held-out comparison deterministic.
    for _ in range(12):
        monitor.predict_and_record(
            context="easy-recall",
            predicted_success_probability=0.5,
            success=True,
        )
        monitor.predict_and_record(
            context="hard-recall",
            predicted_success_probability=0.5,
            success=False,
        )

    comparison = monitor.compare_task_conditioned_with_pooled(minimum_prior_trials=2)

    assert comparison["held_out_trials"] == 22
    assert comparison["task_conditioned_brier_score"] < comparison["pooled_brier_score"]
    assert comparison["task_conditioned_brier_improvement"] > 0.0
    assert set(comparison["per_context"]) == {"easy-recall", "hard-recall"}
    assert all(
        item["held_out_trials"] > 0
        for item in comparison["per_context"].values()
    )


def test_task_conditioned_comparison_requires_warmup_and_handles_empty_holdout(tmp_path):
    monitor = MetacognitiveMonitor(ExperienceMemory(tmp_path / "short-history.sqlite3"))
    monitor.predict_and_record(
        context="one-task", predicted_success_probability=0.5, success=True
    )

    comparison = monitor.compare_task_conditioned_with_pooled(minimum_prior_trials=2)

    assert comparison["held_out_trials"] == 0
    assert comparison["task_conditioned_brier_score"] is None
    assert comparison["pooled_brier_score"] is None
    with pytest.raises(ValueError):
        monitor.compare_task_conditioned_with_pooled(minimum_prior_trials=0)


def test_controlled_task_environment_separates_training_and_heldout_families():
    environment = ControlledTaskEnvironment()
    training = environment.training_data()
    held_out = environment.held_out_data()

    assert set(training) == set(held_out)
    assert set(environment.difficulty_by_family()) == set(training)
    assert len(training) == 3
    assert all(training[name] and held_out[name] for name in training)
    assert environment.difficulty_by_family()["compositional_planning"] > (
        environment.difficulty_by_family()["symbol_recall"]
    )


def test_separated_holdout_uses_training_only_and_beats_pooled_baseline(tmp_path):
    environment = ControlledTaskEnvironment()
    monitor = MetacognitiveMonitor(ExperienceMemory(tmp_path / "separated-holdout.sqlite3"))

    result = monitor.evaluate_separated_holdout(
        training_by_context=environment.training_data(),
        held_out_by_context=environment.held_out_data(),
        difficulty_by_context=environment.difficulty_by_family(),
    )

    assert result["training_trials"] == 24
    assert result["held_out_trials"] == 12
    assert result["task_conditioned_brier_score"] < result["pooled_brier_score"]
    assert result["task_conditioned_brier_improvement"] > 0
    assert result["evaluation"].startswith("fixed_forecasts_from_training_only")
    assert result["per_context"]["symbol_recall"]["difficulty"] == 0.2
    assert result["per_context"]["relational_inference"]["training_trials"] == 8

    # Changing held-out labels cannot change the forecasts: no test-label leakage.
    changed_holdout = {
        name: tuple(not value for value in outcomes)
        for name, outcomes in environment.held_out_data().items()
    }
    changed = monitor.evaluate_separated_holdout(
        training_by_context=environment.training_data(),
        held_out_by_context=changed_holdout,
        difficulty_by_context=environment.difficulty_by_family(),
    )
    for name in result["per_context"]:
        assert changed["per_context"][name]["task_conditioned_forecast"] == (
            result["per_context"][name]["task_conditioned_forecast"]
        )
        assert changed["per_context"][name]["pooled_forecast"] == (
            result["per_context"][name]["pooled_forecast"]
        )


def test_task_family_and_holdout_validation_fail_closed(tmp_path):
    with pytest.raises(ValueError):
        TaskFamily(
            name="",
            difficulty=0.2,
            training_outcomes=(True,),
            held_out_outcomes=(False,),
        )
    with pytest.raises(ValueError):
        TaskFamily(
            name="bad",
            difficulty=1.1,
            training_outcomes=(True,),
            held_out_outcomes=(False,),
        )
    monitor = MetacognitiveMonitor(ExperienceMemory(tmp_path / "holdout-invalid.sqlite3"))
    with pytest.raises(ValueError):
        monitor.evaluate_separated_holdout(
            training_by_context={"seen": (True,)},
            held_out_by_context={"unseen": (False,)},
        )
    with pytest.raises(ValueError):
        monitor.evaluate_separated_holdout(
            training_by_context={"seen": (True,)},
            held_out_by_context={"seen": (False,)},
            difficulty_by_context={"seen": 1.5},
        )


def test_cli_demo_includes_multi_family_heldout_evidence(tmp_path):
    result = run_demo(tmp_path / "demo.sqlite3", max_steps=10)

    benchmark = result["task_family_benchmark"]
    assert benchmark["training_trials"] == 24
    assert benchmark["held_out_trials"] == 12
    assert benchmark["task_conditioned_brier_score"] < benchmark["pooled_brier_score"]
    assert len(benchmark["per_context"]) == 3
    assert "shrunk_brier_score" in benchmark
    assert result["repeated_seed_benchmark"]["nominal"]["independent_seeds"] == 12
    assert result["repeated_seed_benchmark"]["shifted"]["independent_seeds"] == 12
    assert set(result["task_selection_benchmark"]["policies"]) == {
        "random", "round_robin", "learning_progress"
    }
    assert result["task_selection_benchmark"]["promotion_decision"] == (
        "not_evaluated; synthetic task-selection experiment only"
    )
    developmental = result["developmental_learning"]
    assert developmental["new_episodes"] == 3
    assert developmental["total_episodes"] == 3
    assert developmental["observations"] == 6
    assert len(developmental["associations"]) == 2
    assert "not causal learning" in developmental["claim_scope"]
    temporal = result["temporal_learning"]
    assert temporal["new_training_episodes"] == 6
    assert temporal["total_persisted_training_episodes"] == 6
    assert temporal["training_only_evaluation"]["scored_transitions"] == 6
    assert temporal["training_only_evaluation"]["accuracy_when_covered"] == 1.0
    assert "not causal understanding" in temporal["training_only_evaluation"]["claim_scope"]
    patterns = temporal["held_out_pattern_evaluation"]
    assert patterns["true_positive_patterns"] == patterns["held_out_frequent_pattern_count"]
    assert patterns["false_positive_patterns"] == 0
    assert patterns["missed_patterns"] == 0
    assert patterns["precision"] == 1.0
    assert patterns["recall"] == 1.0
    causal = result["controlled_cause_effect_learning"]
    assert causal["design"] == "synthetic randomized matched pairs"
    assert causal["estimated_effect"]["paired_trials"] == 100
    assert "no passive causal discovery" in causal["claim_scope"]
    world = result["world_model"]
    assert world["new_episodes"] == 3
    assert world["summary"]["version"] == 3
    assert world["summary"]["observed_facts"] == 6
    assert world["water_state_without_context"]["status"] == "ambiguous"
    assert world["water_state_below_freezing"]["values"] == ("ice",)
    assert "no causal or inferred facts" in world["claim_scope"]



def test_seeded_environment_is_reproducible_and_regime_specific():
    first = ControlledTaskEnvironment.from_seed(17, regime="nominal")
    again = ControlledTaskEnvironment.from_seed(17, regime="nominal")
    shifted = ControlledTaskEnvironment.from_seed(17, regime="shifted")
    assert first.training_data() == again.training_data()
    assert first.held_out_data() == again.held_out_data()
    assert first.training_data() != shifted.training_data()
    with pytest.raises(ValueError):
        ControlledTaskEnvironment.from_seed(-1)
    with pytest.raises(ValueError):
        ControlledTaskEnvironment.from_seed(2, regime="other")


def test_shrunk_estimator_uses_training_only_and_rejects_bad_strength(tmp_path):
    env = ControlledTaskEnvironment.from_seed(23)
    monitor = MetacognitiveMonitor(ExperienceMemory(tmp_path / "shrink.sqlite3"))
    result = monitor.evaluate_estimator_suite(
        training_by_context=env.training_data(), held_out_by_context=env.held_out_data(),
        difficulty_by_context=env.difficulty_by_family(), shrinkage_strength=4.0,
    )
    assert 0.0 <= result["shrunk_brier_score"] <= 1.0
    flipped = {name: tuple(not v for v in values)
               for name, values in env.held_out_data().items()}
    changed = monitor.evaluate_estimator_suite(
        training_by_context=env.training_data(), held_out_by_context=flipped,
        difficulty_by_context=env.difficulty_by_family(), shrinkage_strength=4.0,
    )
    for name in result["per_context"]:
        assert result["per_context"][name]["shrunk_forecast"] == (
            changed["per_context"][name]["shrunk_forecast"]
        )
    with pytest.raises(ValueError):
        monitor.evaluate_estimator_suite(
            training_by_context=env.training_data(), held_out_by_context=env.held_out_data(),
            shrinkage_strength=0.0,
        )


def test_repeated_seed_benchmark_reports_nominal_and_shifted_without_promotion(tmp_path):
    from e0_foundation.cli import run_repeated_seed_benchmark
    agent = EvolutionaryAgent(ExperienceMemory(tmp_path / "seed-study.sqlite3"))
    result = run_repeated_seed_benchmark(agent, seed_count=3)
    assert set(result) == {"nominal", "shifted"}
    for regime in result.values():
        assert regime["independent_seeds"] == 3
        assert regime["training_trials_per_seed"] == 96
        assert regime["held_out_trials_per_seed"] == 96
        assert "shrunk_brier_score" in regime["mean_brier_scores"]
        assert regime["promotion_decision"] == "not_evaluated; synthetic benchmark only"



def test_paired_seed_bootstrap_is_deterministic_and_reports_interval():
    from e0_foundation.cli import _paired_seed_bootstrap

    differences = [-0.04, -0.02, -0.01, 0.0, 0.01, -0.03]
    first = _paired_seed_bootstrap(differences, seed=91, resamples=2000)
    second = _paired_seed_bootstrap(differences, seed=91, resamples=2000)
    assert first == second
    assert first["paired_seed_count"] == 6
    assert first["mean_difference"] == pytest.approx(sum(differences) / len(differences))
    lower, upper = first["bootstrap_95_percentile_interval"]
    assert lower <= first["mean_difference"] <= upper
    assert first["resamples"] == 2000
    assert "paired_seed_percentile_bootstrap" in first["method"]
    with pytest.raises(ValueError):
        _paired_seed_bootstrap([0.1], seed=1)
    with pytest.raises(ValueError):
        _paired_seed_bootstrap([0.1, 0.2], seed=1, resamples=10)


def test_repeated_seed_benchmark_reports_paired_uncertainty_without_promotion(tmp_path):
    from e0_foundation.cli import run_repeated_seed_benchmark

    agent = EvolutionaryAgent(ExperienceMemory(tmp_path / "paired-study.sqlite3"))
    result = run_repeated_seed_benchmark(agent, seed_count=4)
    for regime in result.values():
        comparisons = regime["paired_seed_uncertainty"]
        assert set(comparisons) == {
            "task_conditioned_minus_pooled",
            "shrunk_minus_pooled",
            "task_conditioned_minus_shrunk",
        }
        for item in comparisons.values():
            assert item["paired_seed_count"] == 4
            assert len(item["bootstrap_95_percentile_interval"]) == 2
        assert regime["promotion_decision"] == "not_evaluated; synthetic benchmark only"
