from __future__ import annotations

import hashlib
from typing import Any

SEED_META: dict[str, dict[str, str]] = {
    "CLR-1048": {"payment_reference": "DEPOSIT KITCHEN EXT", "cop_result": "No match", "held_at": "14:02", "channel": "Mobile app"},
    "CLR-1042": {"payment_reference": "INV-0419 BRAND REFRESH", "cop_result": "Match", "held_at": "13:41", "channel": "Online banking"},
    "CLR-1051": {"payment_reference": "FREIGHT DEC CONSIGNMENT", "cop_result": "Close match", "held_at": "13:58", "channel": "Online banking"},
    "CLR-1055": {"payment_reference": "COMPLETION 14 ELM RD", "cop_result": "Match", "held_at": "14:07", "channel": "Mobile app"},
    "CLR-1039": {"payment_reference": "WHOLESALE BEANS NOV", "cop_result": "Match", "held_at": "13:22", "channel": "Business API"},
    "CLR-1034": {"payment_reference": "TRADE SETTLEMENT 88A", "cop_result": "Not checked (non-UK)", "held_at": "12:55", "channel": "Business API"},
}


def _digits(seed: str, n: int) -> str:
    h = hashlib.sha256(seed.encode()).hexdigest()
    return "".join(str(int(c, 16) % 10) for c in h[:n])


def ensure_payment_meta(case: dict[str, Any]) -> None:
    """Fill the payment fields a real hold carries: masked accounts, reference, CoP result, hold time."""
    cid = case["id"]
    meta = SEED_META.get(cid, {})
    case.setdefault("payment_reference", meta.get("payment_reference", f"INV-{_digits(cid + 'ref', 4)}"))
    case.setdefault("cop_result", meta.get("cop_result", "Match"))
    case.setdefault("held_at", meta.get("held_at", "—"))
    case.setdefault("channel", meta.get("channel", "Online banking"))
    case.setdefault("sender_account", f"•••• {_digits(cid + case.get('customer_name', ''), 4)}")
    case.setdefault("payee_account", f"{case.get('sort_code', '04-00-04')} · •••• {_digits(cid + case.get('counterparty', ''), 4)}")
