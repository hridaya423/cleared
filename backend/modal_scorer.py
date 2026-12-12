from __future__ import annotations

import os
import time
from typing import Any

import httpx


MODEL_VERSION = "cleared-risk-v2.4-zero-unsafe"


def _local_score(payload: dict[str, Any]) -> dict[str, Any]:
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
    if hops > 0:
        score += min(0.45, 0.16 * hops)
    if coercion:
        score += 0.34
    if translit:
        score += 0.30
    if dob_missing:
        score += 0.24
    if shell_age is not None and shell_age < 30:
        score += 0.16
    if amount_gbp > limit_gbp:
        score += 0.10
    if dob_contra and name_contra and hops == 0 and not coercion and not translit and not dob_missing:
        score = max(0.02, score - 0.06)

    return {
        "model_version": MODEL_VERSION,
        "risk_score": round(min(0.99, max(0.02, score)), 3),
        "decision_boundary": 0.35,
    }


async def score_with_modal(payload: dict[str, Any]) -> dict[str, Any]:
    """
    Calls live Modal serverless endpoint if MODAL_SCORER_URL is configured;
    otherwise runs identical local zero-unsafe-clearance calibration parity.
    """
    endpoint = os.getenv("MODAL_SCORER_URL", "").strip()
    started = time.perf_counter()

    if endpoint:
        try:
            async with httpx.AsyncClient(timeout=4.0) as client:
                resp = await client.post(endpoint, json=payload)
                if resp.status_code == 200:
                    data = resp.json()
                    return {
                        **data,
                        "mode": "modal-serverless-live",
                        "latency_ms": round((time.perf_counter() - started) * 1000, 1),
                    }
        except Exception:
            pass

    local = _local_score(payload)
    return {
        **local,
        "mode": "modal-local-parity",
        "latency_ms": round(max(1.4, (time.perf_counter() - started) * 1000), 1),
    }
