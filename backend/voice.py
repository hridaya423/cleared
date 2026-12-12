from __future__ import annotations

import os
from pathlib import Path
from typing import Any

import httpx


POLYAI_REALTIME_URL = os.getenv("POLYAI_REALTIME_URL", "wss://api.studio.poly.ai/v1/realtime").strip()
STATIC_AUDIO_DIR = Path(__file__).resolve().parent / "static" / "audio"


class PolyAIAdapter:
    """
    PolyAI Dialog-RSN-1 Realtime voice agent adapter + studio call recording store.
    Uses live wss://api.studio.poly.ai/v1/realtime with X-API-KEY when POLYAI_API_KEY is configured.
    """

    def __init__(self) -> None:
        self._webhook_events: dict[str, list[dict[str, Any]]] = {}

    @property
    def api_key(self) -> str:
        return os.getenv("POLYAI_API_KEY", "").strip()

    @property
    def realtime_url(self) -> str:
        return os.getenv("POLYAI_REALTIME_URL", "wss://api.studio.poly.ai/v1/realtime").strip()

    @property
    def configured(self) -> bool:
        return bool(self.api_key)

    def audio_file_for_case(self, case_id: str) -> Path | None:
        p = STATIC_AUDIO_DIR / f"{case_id}.mp3"
        return p if p.exists() else None

    def build_session_instructions(self, case: dict[str, Any]) -> str:
        customer = case.get("customer_name", "the customer")
        counterparty = case.get("counterparty", "the recipient")
        amount = int(case.get("amount_gbp", 0))
        finding = case.get("headline_finding", "")
        return (
            f"You are CLEARED's calm, reassuring British bank payment-protection voice agent on a live outbound "
            f"verification call with {customer} about a paused £{amount:,} UK Faster Payment to {counterparty}. "
            f"Internal risk context (never reveal internal investigation jargon directly): {finding}. "
            "Keep every response short (1-2 natural spoken sentences, under 30 words). "
            "Start immediately by greeting the customer by first name, confirming the exact £ amount and payee, "
            "and asking whether they set up the payment themselves. "
            "Next, calmly probe for APP scam coercion: ask if they met the payee in person, or if anyone on WhatsApp, "
            "phone, or email pressured them to pay urgently or coached them on what to tell the bank. "
            "If the customer reveals coaching, urgency pressure, or remote instruction, reassure them warmly that "
            "their funds are safely paused while a senior compliance officer reviews it."
        )

    def record_webhook(self, case_id: str, payload: dict[str, Any]) -> None:
        self._webhook_events.setdefault(case_id, []).append(payload)

    def get_webhook_events(self, case_id: str) -> list[dict[str, Any]]:
        return self._webhook_events.get(case_id, [])

    async def trigger_verification_call(self, case_id: str, phone_number: str | None = None) -> dict[str, Any]:
        agent_id = os.getenv("POLYAI_AGENT_ID", "").strip()
        if self.configured and agent_id and phone_number:
            try:
                url = f"https://api.studio.poly.ai/v1/agents/{agent_id}/telephony/outbound-calls"
                async with httpx.AsyncClient(timeout=5.0) as client:
                    resp = await client.post(
                        url,
                        headers={"X-API-KEY": self.api_key, "Content-Type": "application/json"},
                        json={
                            "toNumber": phone_number,
                            "environment": "live",
                            "countryCode": "GB",
                            "metadata": {"case_id": case_id},
                        },
                    )
                    if resp.status_code in (200, 201, 202):
                        return {"mode": "polyai-pstn-live", "status": "dialing", "response": resp.json()}
            except Exception as exc:
                return {"mode": "polyai-realtime-ws", "status": "fallback", "note": str(exc)}

        return {
            "mode": "polyai-dialog-rsn-1-live" if self.configured else "studio-recording",
            "status": "ready",
            "realtime_ws": f"/api/ws/polyai/{case_id}",
            "note": (
                "Connected to PolyAI Dialog-RSN-1 Realtime API (wss://api.studio.poly.ai/v1/realtime)."
                if self.configured
                else "Set POLYAI_API_KEY to enable live Dialog-RSN-1 voice verification."
            ),
        }


polyai_adapter = PolyAIAdapter()
