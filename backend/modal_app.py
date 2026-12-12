"""
CLEARED · Deployable Modal Serverless Risk & Parallel Batch Scorer
Deploy with: modal deploy backend/modal_app.py
Then set MODAL_SCORER_URL=<printed endpoint>/score in .env.
"""
from __future__ import annotations

from typing import Any
import modal

app = modal.App("cleared-compliance-scorer")
image = modal.Image.debian_slim(python_version="3.11").pip_install("fastapi[standard]", "pydantic")


def _score_features(payload: dict[str, Any]) -> dict[str, Any]:
    signals = payload.get("policy_signals") or {}
    amount_gbp = int(payload.get("amount_gbp", 0))
    limit_gbp = int(payload.get("auto_clear_limit_gbp", 10000))
    hops = int(signals.get("hidden_graph_hops", 0))
    coercion = bool(signals.get("call_coercion_detected", False))
    translit = bool(signals.get("transliteration_overlap", False))
    dob_missing = bool(signals.get("dob_missing_on_watchlist", False))
    dob_contra = bool(signals.get("dob_contradiction", False))
    name_contra = bool(signals.get("verified_name_contradiction", False))
    shell_age = signals.get("shell_age_days")

    score = 0.08
    attributions: list[dict[str, Any]] = []

    if hops > 0:
        w = min(0.45, 0.16 * hops)
        score += w
        attributions.append({"feature": f"{hops}-hop entity link", "weight": round(w, 3), "direction": "risk"})
    if coercion:
        score += 0.34
        attributions.append({"feature": "PolyAI coercion signal", "weight": 0.34, "direction": "risk"})
    if translit:
        score += 0.30
        attributions.append({"feature": "Cross-script alias overlap", "weight": 0.30, "direction": "risk"})
    if dob_missing:
        score += 0.24
        attributions.append({"feature": "Watchlist missing DOB", "weight": 0.24, "direction": "risk"})
    if shell_age is not None and shell_age < 30:
        score += 0.16
        attributions.append({"feature": f"Newly incorporated payee ({shell_age}d)", "weight": 0.16, "direction": "risk"})
    if amount_gbp > limit_gbp:
        score += 0.10
        attributions.append({"feature": f"Above £{limit_gbp:,} cap", "weight": 0.10, "direction": "risk"})
    if dob_contra and name_contra and hops == 0 and not coercion and not translit and not dob_missing:
        score = max(0.02, score - 0.06)
        attributions.append({"feature": "Verified DOB & legal name contradiction", "weight": -0.06, "direction": "clear"})

    risk_score = round(min(0.99, max(0.02, score)), 3)
    can_auto_clear = (
        hops == 0
        and not coercion
        and not translit
        and not dob_missing
        and dob_contra
        and name_contra
        and amount_gbp <= limit_gbp
    )
    return {
        "model_version": "cleared-risk-v2.4-zero-unsafe",
        "risk_score": risk_score,
        "recommended_gate": "AUTO_CLEARED" if can_auto_clear else "NEEDS_HUMAN_SIGN_OFF",
        "decision_boundary": 0.35,
        "attributions": attributions,
    }


@app.function(image=image, cpu=1.0, min_containers=0)
def score_one(payload: dict[str, Any]) -> dict[str, Any]:
    return _score_features(payload)


@app.function(image=image, cpu=1.0, min_containers=1)
@modal.fastapi_endpoint(method="POST")
def score(payload: dict[str, Any]) -> dict[str, Any]:
    return _score_features(payload)


@app.function(image=image, cpu=2.0)
@modal.fastapi_endpoint(method="POST")
def score_batch(payload: dict[str, Any]) -> dict[str, Any]:
    items = payload.get("items") or []
    results = list(score_one.map(items))
    return {"count": len(results), "model_version": "cleared-risk-v2.4-zero-unsafe", "results": results}
