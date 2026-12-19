"""E3.6 predictive learning with pre-outcome forecasts and auditable updates."""
from __future__ import annotations
from dataclasses import dataclass
import math
import sqlite3
from pathlib import Path
from typing import Iterable


@dataclass(frozen=True)
class PredictionRequest:
    trial_id: str
    context: str
    horizon: str
    alpha_prior: float = 1.0
    beta_prior: float = 1.0

    def __post_init__(self):
        for name in ("trial_id", "context", "horizon"):
            if not isinstance(getattr(self, name), str) or not getattr(self, name).strip():
                raise ValueError(f"{name} is required")
        for name in ("alpha_prior", "beta_prior"):
            v = getattr(self, name)
            if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) or v <= 0:
                raise ValueError(f"{name} must be finite and positive")


@dataclass(frozen=True)
class Forecast:
    trial_id: str
    context: str
    horizon: str
    probability: float
    successes_before: int
    failures_before: int
    model_version: int
    evidence_count: int


@dataclass(frozen=True)
class PredictionOutcome:
    trial_id: str
    actual: bool
    prediction_error: float
    squared_error: float
    model_version_after: int


@dataclass(frozen=True)
class EvaluationReport:
    training_trials: int
    held_out_trials: int
    scored_trials: int
    brier_score: float | None
    log_loss: float | None
    mean_signed_error: float | None
    mean_absolute_error: float | None
    calibration_gap: float | None
    coverage: float
    baseline_brier_score: float | None
    improvement_over_baseline: float | None
    per_segment_brier: dict[str, float]
    claim_scope: str


class PredictiveMemory:
    """SQLite Beta-Bernoulli forecasts, separated from observed-fact memory."""

    def __init__(self, path: str | Path = "e0_memory.sqlite3"):
        self.path = str(path)
        with self._connect() as db:
            db.execute("""CREATE TABLE IF NOT EXISTS predictive_trials (
                trial_id TEXT PRIMARY KEY, context TEXT NOT NULL, horizon TEXT NOT NULL,
                probability REAL NOT NULL CHECK(probability BETWEEN 0 AND 1),
                successes_before INTEGER NOT NULL, failures_before INTEGER NOT NULL,
                model_version INTEGER NOT NULL, actual INTEGER CHECK(actual IN (0,1)),
                prediction_error REAL, squared_error REAL,
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
                resolved_at TEXT)""")
            db.execute("""CREATE TABLE IF NOT EXISTS predictive_context_state (
                context TEXT NOT NULL, horizon TEXT NOT NULL, successes INTEGER NOT NULL,
                failures INTEGER NOT NULL, version INTEGER NOT NULL,
                PRIMARY KEY(context,horizon))""")

    def _connect(self):
        db = sqlite3.connect(self.path, timeout=30)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        return db

    def forecast(self, request: PredictionRequest) -> Forecast:
        if not isinstance(request, PredictionRequest):
            raise TypeError("request must be PredictionRequest")
        with self._connect() as db:
            row = db.execute("SELECT * FROM predictive_context_state WHERE context=? AND horizon=?",
                             (request.context, request.horizon)).fetchone()
            s, f, version = (int(row[k]) for k in ("successes", "failures", "version")) if row else (0,0,0)
            p = (request.alpha_prior+s)/(request.alpha_prior+request.beta_prior+s+f)
            old = db.execute("SELECT * FROM predictive_trials WHERE trial_id=?", (request.trial_id,)).fetchone()
            if old:
                if (old["context"],old["horizon"],old["probability"],old["successes_before"],
                    old["failures_before"],old["model_version"]) != (request.context,request.horizon,p,s,f,version):
                    raise ValueError("trial_id already exists with different forecast state")
                return Forecast(request.trial_id,request.context,request.horizon,float(old["probability"]),
                                int(old["successes_before"]),int(old["failures_before"]),
                                int(old["model_version"]),s+f)
            db.execute("""INSERT INTO predictive_trials
                (trial_id,context,horizon,probability,successes_before,failures_before,model_version)
                VALUES (?,?,?,?,?,?,?)""",(request.trial_id,request.context,request.horizon,p,s,f,version))
        return Forecast(request.trial_id,request.context,request.horizon,p,s,f,version,s+f)

    def observe(self, trial_id: str, actual: bool) -> PredictionOutcome:
        if not isinstance(trial_id,str) or not trial_id.strip():
            raise ValueError("trial_id is required")
        if not isinstance(actual,bool):
            raise TypeError("actual must be bool")
        with self._connect() as db:
            db.execute("BEGIN IMMEDIATE")
            trial=db.execute("SELECT * FROM predictive_trials WHERE trial_id=?",(trial_id,)).fetchone()
            if trial is None:
                raise KeyError("forecast must exist before outcome")
            if trial["actual"] is not None:
                if int(trial["actual"]) != int(actual):
                    raise ValueError("conflicting outcome for trial")
                current=db.execute(
                    "SELECT version FROM predictive_context_state WHERE context=? AND horizon=?",
                    (trial["context"],trial["horizon"]),
                ).fetchone()
                return PredictionOutcome(trial_id,actual,float(trial["prediction_error"]),
                                         float(trial["squared_error"]),
                                         int(current["version"]) if current else 0)
            p=float(trial["probability"]); error=float(actual)-p; sq=error*error
            c,h=str(trial["context"]),str(trial["horizon"])
            row=db.execute("SELECT * FROM predictive_context_state WHERE context=? AND horizon=?",(c,h)).fetchone()
            s,f,v=(int(row[k]) for k in ("successes","failures","version")) if row else (0,0,0)
            s+=int(actual); f+=int(not actual); v+=1
            db.execute("""INSERT INTO predictive_context_state VALUES (?,?,?,?,?)
                ON CONFLICT(context,horizon) DO UPDATE SET successes=excluded.successes,
                failures=excluded.failures,version=excluded.version""",(c,h,s,f,v))
            db.execute("""UPDATE predictive_trials SET actual=?,prediction_error=?,squared_error=?,
                resolved_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE trial_id=?""",
                (int(actual),error,sq,trial_id))
        return PredictionOutcome(trial_id,actual,error,sq,v)

    def state(self, context: str, horizon: str) -> dict[str,int]:
        with self._connect() as db:
            row=db.execute("SELECT successes,failures,version FROM predictive_context_state WHERE context=? AND horizon=?",
                           (context,horizon)).fetchone()
        return {k:int(row[k]) for k in ("successes","failures","version")} if row else {
            "successes":0,"failures":0,"version":0}

    def summary(self) -> dict[str,int]:
        with self._connect() as db:
            total=int(db.execute("SELECT COUNT(*) FROM predictive_trials").fetchone()[0])
            done=int(db.execute("SELECT COUNT(*) FROM predictive_trials WHERE actual IS NOT NULL").fetchone()[0])
            contexts=int(db.execute("SELECT COUNT(*) FROM predictive_context_state").fetchone()[0])
        return {"trials":total,"resolved":done,"unresolved":total-done,"context_horizons":contexts}


def _scores(rows):
    if not rows:
        return None,None,None,None,None
    n=len(rows); eps=1e-15
    brier=sum((p-float(y))**2 for p,y in rows)/n
    logloss=-sum(math.log(max(eps,p if y else 1-p)) for p,y in rows)/n
    signed=sum(p-float(y) for p,y in rows)/n
    absolute=sum(abs(p-float(y)) for p,y in rows)/n
    bins=[[] for _ in range(10)]
    for p,y in rows: bins[min(9,int(p*10))].append((p,y))
    gap=sum(len(b)/n*abs(sum(p for p,_ in b)/len(b)-sum(float(y) for _,y in b)/len(b))
            for b in bins if b)
    return brier,logloss,signed,absolute,gap


def evaluate_prequential(training: Iterable[tuple[str,str,bool]],
                         held_out: Iterable[tuple[str,str,bool]], *,
                         alpha_prior: float=1.0,beta_prior: float=1.0) -> EvaluationReport:
    """Forecast each held-out outcome before revealing it; earlier outcomes may update later forecasts."""
    train,test=list(training),list(held_out)
    if not train or not test: raise ValueError("training and held-out records must be non-empty")
    for item in train+test:
        if (not isinstance(item,(tuple,list)) or len(item)!=3 or
            not isinstance(item[0],str) or not item[0].strip() or
            not isinstance(item[1],str) or not item[1].strip() or not isinstance(item[2],bool)):
            raise ValueError("records must be (context, horizon, bool)")
    if (isinstance(alpha_prior,bool) or isinstance(beta_prior,bool) or
        not isinstance(alpha_prior,(int,float)) or not isinstance(beta_prior,(int,float)) or
        not math.isfinite(alpha_prior) or not math.isfinite(beta_prior) or alpha_prior<=0 or beta_prior<=0):
        raise ValueError("prior parameters must be finite and positive")
    counts={}
    for c,h,y in train:
        a=counts.setdefault((c,h),[0,0]); a[0 if y else 1]+=1
    forecasts=[]
    for c,h,y in test:
        s,f=counts.get((c,h),[0,0])
        p=(alpha_prior+s)/(alpha_prior+beta_prior+s+f)
        forecasts.append((p,y,c))
        counts.setdefault((c,h),[0,0])[0 if y else 1]+=1
    rows=[(p,y) for p,y,_ in forecasts]
    b,ll,se,ae,gap=_scores(rows)
    successes=sum(y for _,_,y in train)
    pooled=(alpha_prior+successes)/(alpha_prior+beta_prior+len(train))
    baseline=_scores([(pooled,y) for _,_,y in test])[0]
    segments={}
    for p,y,c in forecasts: segments.setdefault(c,[]).append((p,y))
    per={c:_scores(v)[0] for c,v in sorted(segments.items())}
    return EvaluationReport(len(train),len(test),len(rows),b,ll,se,ae,gap,1.0,baseline,
        baseline-b,per,"Binary recorded outcomes only; chronological prequential held-out evaluation. No semantic, causal, or real-world transfer claim.")
