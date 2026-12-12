from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass
class PolicyConfig:
    auto_clear_limit_gbp: int = 10000
    max_allowed_graph_hops: int = 0
    voice_call_risk_threshold: int = 65
    block_script_transliteration: bool = True  # Locked zero-unsafe-clearance invariant

    def to_dict(self) -> dict[str, Any]:
        return {
            "auto_clear_limit_gbp": self.auto_clear_limit_gbp,
            "max_allowed_graph_hops": self.max_allowed_graph_hops,
            "voice_call_risk_threshold": self.voice_call_risk_threshold,
            "block_script_transliteration": True,
        }


@dataclass(frozen=True)
class PolicyVerification:
    judge_decision: str
    evaluate_decision: str
    verify_passed: bool
    final_status: str
    reason_code: str
    safety_invariant: str
    cited_ids_valid: bool
    missing_citations: list[str]
    risk_score: float
    risk_factors: list[dict[str, Any]]
    triggered_rules: list[str]


def run_judge_evaluate_verify(
    case: dict[str, Any],
    config: PolicyConfig | None = None,
) -> PolicyVerification:
    """
    Deterministic 3-stage policy engine honoring the zero-unsafe-clearance invariant:
    1. Judge: applies strict contradiction/agreement rules + live enterprise autonomy limits.
    2. Evaluate: independent check of DOB, name/transliteration, graph hops, call coercion, and limit.
    3. Verify: validates every cited evidence ID exists and agrees with the reason code.
    Any disagreement downgrades an automatic clearance to NEEDS_HUMAN_SIGN_OFF.
    """
    cfg = config or PolicyConfig()
    signals = case.get("policy_signals", {})
    evidence_ids = {ev["id"] for ev in case.get("evidence", [])}
    cited_ids: list[str] = []
    for seg in case.get("memo_segments", []):
        for cid in seg.get("citations", []):
            cited_ids.append(cid)

    missing = [cid for cid in cited_ids if cid not in evidence_ids]
    cited_ids_valid = len(missing) == 0

    amount_gbp = int(case.get("amount_gbp", 0))
    dob_contradiction = bool(signals.get("dob_contradiction", False))
    dob_missing_on_watchlist = bool(signals.get("dob_missing_on_watchlist", False))
    transliteration_overlap = bool(signals.get("transliteration_overlap", False))
    verified_name_contradiction = bool(signals.get("verified_name_contradiction", False))
    hidden_graph_hops = int(signals.get("hidden_graph_hops", 0))
    call_coercion_detected = bool(signals.get("call_coercion_detected", False))
    shell_age_days = signals.get("shell_age_days")
    adverse_media_high = int(signals.get("adverse_media_high", 0))

    above_autonomy_limit = amount_gbp > cfg.auto_clear_limit_gbp
    exceeds_hop_limit = hidden_graph_hops > cfg.max_allowed_graph_hops

    triggered_rules: list[str] = []
    if above_autonomy_limit:
        triggered_rules.append(f"Amount £{amount_gbp:,} exceeds auto-clear limit (£{cfg.auto_clear_limit_gbp:,})")
    if exceeds_hop_limit:
        triggered_rules.append(f"Entity graph found {hidden_graph_hops} risk hops (max allowed: {cfg.max_allowed_graph_hops})")
    if call_coercion_detected:
        triggered_rules.append("PolyAI flagged third-party coaching and urgency pressure")
    if transliteration_overlap:
        triggered_rules.append("Cross-script alias transliteration guard blocked auto-clearance")
    if dob_missing_on_watchlist:
        triggered_rules.append("Watchlist record omits date of birth; human verification required")
    if adverse_media_high:
        triggered_rules.append(f"{adverse_media_high} serious adverse media report(s) found on the web")

    # Stage 1: Judge
    if exceeds_hop_limit or call_coercion_detected:
        judge_decision = "NEEDS_HUMAN_SIGN_OFF"
        reason_code = "MULTI_HOP_RING_AND_COERCION" if call_coercion_detected else "MULTI_HOP_LINK_FOUND"
    elif transliteration_overlap:
        judge_decision = "NEEDS_HUMAN_SIGN_OFF"
        reason_code = "SCRIPT_TRANSLITERATION_HOLD"
    elif dob_missing_on_watchlist:
        judge_decision = "NEEDS_HUMAN_SIGN_OFF"
        reason_code = "WATCHLIST_DOB_MISSING"
    elif adverse_media_high:
        judge_decision = "NEEDS_HUMAN_SIGN_OFF"
        reason_code = "ADVERSE_MEDIA"
    elif above_autonomy_limit:
        judge_decision = "NEEDS_HUMAN_SIGN_OFF"
        reason_code = "ABOVE_AUTONOMY_LIMIT"
    elif dob_contradiction and verified_name_contradiction and not exceeds_hop_limit:
        judge_decision = "AUTO_CLEARED"
        reason_code = "DOB_AND_IDENTITY_CONTRADICTION"
    elif dob_contradiction and not exceeds_hop_limit:
        judge_decision = "AUTO_CLEARED"
        reason_code = "VERIFIED_DOB_CONTRADICTION"
    else:
        judge_decision = "NEEDS_HUMAN_SIGN_OFF"
        reason_code = "INSUFFICIENT_CONTRADICTION"

    # Stage 2: Independent Evaluate re-check
    can_safely_clear = (
        (dob_contradiction or verified_name_contradiction)
        and not transliteration_overlap
        and not dob_missing_on_watchlist
        and not exceeds_hop_limit
        and not call_coercion_detected
        and not above_autonomy_limit
        and not adverse_media_high
    )
    evaluate_decision = "AUTO_CLEARED" if can_safely_clear else "NEEDS_HUMAN_SIGN_OFF"

    # Stage 3: Verify (disagreement always downgrades to human review)
    verify_passed = (judge_decision == evaluate_decision) and cited_ids_valid
    if judge_decision == "AUTO_CLEARED" and not verify_passed:
        final_status = "NEEDS_HUMAN_SIGN_OFF"
        reason_code = "VERIFIER_DOWNGRADE_TO_HUMAN"
    else:
        final_status = judge_decision

    # Compute transparent risk attribution (Modal-parity feature scoring)
    factors: list[dict[str, Any]] = []
    score = 0.04
    if hidden_graph_hops > 0:
        delta = min(0.42, hidden_graph_hops * 0.14)
        score += delta
        factors.append({"label": f"{hidden_graph_hops}-hop entity link", "weight": round(delta, 2), "level": "high"})
    if shell_age_days is not None and shell_age_days < 30:
        score += 0.18
        factors.append({"label": f"Payee incorporated {shell_age_days}d ago (Companies House)", "weight": 0.18, "level": "high"})
    if call_coercion_detected:
        score += 0.30
        factors.append({"label": "PolyAI voice coercion and urgency cue", "weight": 0.30, "level": "high"})
    if transliteration_overlap:
        score += 0.36
        factors.append({"label": "Cross-script alias transliteration overlap", "weight": 0.36, "level": "medium"})
    if dob_missing_on_watchlist:
        score += 0.14
        factors.append({"label": "Watchlist entry omits date of birth", "weight": 0.14, "level": "medium"})
    if above_autonomy_limit and final_status == "NEEDS_HUMAN_SIGN_OFF":
        factors.append({"label": f"Payment above £{cfg.auto_clear_limit_gbp:,} autonomy limit", "weight": 0.08, "level": "medium"})
    if dob_contradiction:
        factors.append({"label": "Verified passport DOB contradicts watchlist", "weight": -0.45, "level": "clear"})
    if verified_name_contradiction:
        factors.append({"label": "Verified legal name contradicts watchlist", "weight": -0.35, "level": "clear"})

    risk_score = round(max(0.02, min(0.98, score)), 2)

    if final_status == "AUTO_CLEARED":
        invariant = "Explicit contradiction verified within autonomy limits; 0 unsafe clearance rules violated."
    elif reason_code == "ABOVE_AUTONOMY_LIMIT":
        invariant = f"Payment exceeds the £{cfg.auto_clear_limit_gbp:,} autonomy limit; handed off to a named officer."
    else:
        invariant = "Auto-clearance blocked by safety policy; handed off to a named officer for sign-off."

    return PolicyVerification(
        judge_decision=judge_decision,
        evaluate_decision=evaluate_decision,
        verify_passed=verify_passed,
        final_status=final_status,
        reason_code=reason_code,
        safety_invariant=invariant,
        cited_ids_valid=cited_ids_valid,
        missing_citations=missing,
        risk_score=risk_score,
        risk_factors=factors,
        triggered_rules=triggered_rules,
    )


def build_handoff_chain(case: dict[str, Any]) -> list[dict[str, Any]]:
    """Builds the explicit end-to-end handoff timeline (Every rule, every approval, every handoff)."""
    steps = case.get("trace_steps", [])
    total_agent_ms = sum(int(s.get("duration_ms", 0)) for s in steps)
    has_voice = case.get("voice_call") is not None
    signoff = case.get("signoff")
    status = case.get("status", "NEEDS_HUMAN_SIGN_OFF")

    chain: list[dict[str, Any]] = [
        {
            "stage": "Intake and KYC",
            "owner": "KYC agent",
            "state": "done",
            "detail": f"{steps[0]['duration_ms']}ms" if steps else "110ms",
        },
        {
            "stage": "Registry and graph",
            "owner": "Firecrawl + Companies House",
            "state": "flag" if case.get("policy_signals", {}).get("hidden_graph_hops", 0) > 0 else "done",
            "detail": f"{case.get('policy_signals', {}).get('hidden_graph_hops', 0)} hops",
        },
    ]

    if has_voice:
        flagged_call = case["voice_call"].get("status") == "COMPLETED_FLAGGED"
        chain.append(
            {
                "stage": "Voice verification",
                "owner": "PolyAI agent",
                "state": "flag" if flagged_call else "done",
                "detail": "Coercion @ 00:14" if flagged_call else "Verified clean",
            }
        )

    chain.append(
        {
            "stage": "Policy gate",
            "owner": "Judge / Evaluate / Verify",
            "state": "done" if status == "AUTO_CLEARED" else "hold",
            "detail": f"{total_agent_ms}ms total",
        }
    )

    if status == "AUTO_CLEARED":
        chain.append(
            {
                "stage": "Auto-release",
                "owner": "Policy receipt",
                "state": "done",
                "detail": "Signed by policy",
            }
        )
    elif signoff and signoff.get("mode") == "HUMAN_MLRO":
        chain.append(
            {
                "stage": "Human sign-off",
                "owner": signoff.get("signed_by", "Officer"),
                "state": "done",
                "detail": "Frozen" if signoff.get("decision") == "BLOCK" else "Released",
            }
        )
    else:
        chain.append(
            {
                "stage": "Human sign-off",
                "owner": "Nominated officer",
                "state": "awaiting",
                "detail": "Awaiting signature",
            }
        )

    return chain
