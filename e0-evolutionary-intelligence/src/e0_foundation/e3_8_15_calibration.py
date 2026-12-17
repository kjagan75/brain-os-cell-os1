"""E3.8.15: leakage-free threshold calibration and held-out detector validation."""
from __future__ import annotations

import random
from .e3_8_commoncause import BayesianCommonCauseDetector, _metrics

REGIMES = ("stable", "gradual_drift", "common_mode")
THRESHOLDS = tuple(round(x / 100, 2) for x in range(51, 100))
FALSE_ALARM_COST = 1.0
MISSED_SHOCK_COST = 4.0


def _probe_record(rng: random.Random, regime: str):
    shock = regime == "common_mode" and rng.random() < 0.20
    # Deliberate diagnostic shift under drift tests robustness to ordinary
    # correlated degradation that is not a latent common-cause shock.
    normal = {
        "stable": (0.08, 0.10, 0.07),
        "gradual_drift": (0.18, 0.20, 0.16),
        "common_mode": (0.08, 0.10, 0.07),
    }[regime]
    shock_rates = (0.72, 0.78, 0.75)
    failures = tuple(
        rng.random() < (shock_rates[i] if shock else normal[i])
        for i in range(3)
    )
    return shock, failures


def _records(*, seeds: int, episodes_per_seed: int, seed_offset: int):
    rows = []
    for ri, regime in enumerate(REGIMES):
        for seed_index in range(seeds):
            rng = random.Random(seed_offset + ri * 1_000_000 + seed_index)
            for _ in range(episodes_per_seed):
                truth, probes = _probe_record(rng, regime)
                posterior = BayesianCommonCauseDetector().infer(probes).probability_shock
                rows.append((regime, truth, posterior))
    return rows


def _score(rows, threshold: float):
    outcomes = [(truth, posterior >= threshold, posterior)
                for _, truth, posterior in rows]
    metrics = _metrics(outcomes)
    cost = (metrics["false_positive"] * FALSE_ALARM_COST
            + metrics["false_negative"] * MISSED_SHOCK_COST) / len(rows)
    metrics["weighted_error_cost_per_episode"] = cost
    return metrics


def _reliability(rows, bins: int = 10):
    buckets = [[] for _ in range(bins)]
    for _, truth, posterior in rows:
        index = min(bins - 1, int(posterior * bins))
        buckets[index].append((truth, posterior))
    ece = 0.0
    details = []
    total = len(rows)
    for index, bucket in enumerate(buckets):
        if not bucket:
            continue
        mean_p = sum(p for _, p in bucket) / len(bucket)
        observed = sum(int(t) for t, _ in bucket) / len(bucket)
        ece += len(bucket) / total * abs(mean_p - observed)
        details.append({
            "bin": index, "count": len(bucket),
            "mean_predicted_probability": mean_p,
            "observed_shock_rate": observed,
        })
    return {"expected_calibration_error": ece, "bins": details}


def run_e3_8_15_calibration(
    *, seeds_per_regime: int = 400, episodes_per_seed: int = 10,
) -> dict:
    """Choose threshold on calibration seeds; assess it once on disjoint seeds."""
    for name, value in (("seeds_per_regime", seeds_per_regime),
                        ("episodes_per_seed", episodes_per_seed)):
        if isinstance(value, bool) or not isinstance(value, int) or value < 10:
            raise ValueError(f"{name} must be an integer >= 10")
    calibration = _records(
        seeds=seeds_per_regime, episodes_per_seed=episodes_per_seed,
        seed_offset=815_000_000,
    )
    validation = _records(
        seeds=seeds_per_regime, episodes_per_seed=episodes_per_seed,
        seed_offset=915_000_000,
    )
    sweep = {str(t): _score(calibration, t) for t in THRESHOLDS}
    # Deterministic tie-break: prefer the higher threshold (fewer false alarms).
    selected = min(THRESHOLDS, key=lambda t: (
        sweep[str(t)]["weighted_error_cost_per_episode"], -t
    ))
    validation_overall = _score(validation, selected)
    default_validation = _score(validation, 0.65)
    by_regime = {
        regime: _score([r for r in validation if r[0] == regime], selected)
        for regime in REGIMES
    }
    stable = by_regime["stable"]
    drift = by_regime["gradual_drift"]
    common = by_regime["common_mode"]
    gates = {
        "stable_false_alarm_rate": stable["false_alarm_rate"] <= 0.05,
        "gradual_drift_false_alarm_rate": drift["false_alarm_rate"] <= 0.10,
        "common_mode_sensitivity": common["sensitivity"] is not None and common["sensitivity"] >= 0.50,
        "common_mode_false_alarm_rate": common["false_alarm_rate"] <= 0.10,
        "improves_weighted_cost_over_default": validation_overall["weighted_error_cost_per_episode"] < default_validation["weighted_error_cost_per_episode"],
    }
    return {
        "milestone": "E3.8.15",
        "protocol": "disjoint-seed threshold calibration and untouched holdout validation",
        "seeds_per_regime": seeds_per_regime,
        "episodes_per_seed": episodes_per_seed,
        "calibration_seed_range": [815_000_000, 815_000_000 + 2_000_000],
        "validation_seed_range": [915_000_000, 915_000_000 + 2_000_000],
        "calibration_regimes": list(REGIMES),
        "false_alarm_cost": FALSE_ALARM_COST,
        "missed_shock_cost": MISSED_SHOCK_COST,
        "selection_rule": "minimum calibration weighted error cost; ties choose higher threshold",
        "threshold_sweep": sweep,
        "selected_threshold": selected,
        "held_out_validation": {
            "overall": validation_overall,
            "default_threshold_0_65_baseline": default_validation,
            "by_regime": by_regime,
            "posterior_reliability": _reliability(validation),
        },
        "acceptance_gates": {
            "results": gates,
            "all_passed": all(gates.values()),
            "stable_false_alarm_rate_max": 0.05,
            "drift_false_alarm_rate_max": 0.10,
            "common_mode_sensitivity_min": 0.50,
            "common_mode_false_alarm_rate_max": 0.10,
            "held_out_weighted_cost_must_improve_over_default": True,
        },
        "claim_scope": (
            "Synthetic model-misspecification calibration only. Probe likelihoods "
            "remain stipulated; no real telemetry, causal diagnosis, safety claim "
            "or policy promotion."
        ),
    }
