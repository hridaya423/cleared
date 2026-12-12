from __future__ import annotations

import hashlib
import json
import os
import sqlite3
from datetime import datetime, timezone
from typing import Any

DB_PATH = os.path.join(os.path.dirname(__file__), "cleared.db")


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with _connect() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS audit_events (
                seq INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp TEXT NOT NULL,
                actor TEXT NOT NULL,
                role TEXT NOT NULL,
                action TEXT NOT NULL,
                case_id TEXT,
                summary TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                prev_hash TEXT NOT NULL,
                entry_hash TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS ingested_cases (
                case_id TEXT PRIMARY KEY,
                created_at TEXT NOT NULL,
                case_json TEXT NOT NULL
            )
            """
        )
        conn.commit()


def _compute_hash(
    seq_hint: int,
    prev_hash: str,
    timestamp: str,
    actor: str,
    role: str,
    action: str,
    case_id: str | None,
    summary: str,
    payload_json: str,
) -> str:
    raw = f"{seq_hint}|{prev_hash}|{timestamp}|{actor}|{role}|{action}|{case_id or ''}|{summary}|{payload_json}"
    return "sha256:" + hashlib.sha256(raw.encode("utf-8")).hexdigest()


def append_audit_event(
    *,
    actor: str,
    role: str,
    action: str,
    summary: str,
    case_id: str | None = None,
    payload: dict[str, Any] | None = None,
) -> dict[str, Any]:
    init_db()
    now_utc = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    payload_json = json.dumps(payload or {}, sort_keys=True, separators=(",", ":"))

    with _connect() as conn:
        row = conn.execute(
            "SELECT seq, entry_hash FROM audit_events ORDER BY seq DESC LIMIT 1"
        ).fetchone()
        prev_hash = row["entry_hash"] if row else "sha256:" + ("0" * 64)
        next_seq = (row["seq"] + 1) if row else 1
        entry_hash = _compute_hash(
            next_seq, prev_hash, now_utc, actor, role, action, case_id, summary, payload_json
        )
        cur = conn.execute(
            """
            INSERT INTO audit_events (
                seq, timestamp, actor, role, action, case_id, summary, payload_json, prev_hash, entry_hash
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                next_seq,
                now_utc,
                actor,
                role,
                action,
                case_id,
                summary,
                payload_json,
                prev_hash,
                entry_hash,
            ),
        )
        conn.commit()
        seq = cur.lastrowid

    return {
        "seq": seq,
        "timestamp": now_utc,
        "actor": actor,
        "role": role,
        "action": action,
        "case_id": case_id,
        "summary": summary,
        "payload": payload or {},
        "prev_hash": prev_hash,
        "entry_hash": entry_hash,
    }


def list_audit_events(limit: int = 80) -> list[dict[str, Any]]:
    init_db()
    with _connect() as conn:
        rows = conn.execute(
            "SELECT * FROM audit_events ORDER BY seq DESC LIMIT ?", (limit,)
        ).fetchall()
    return [
        {
            "seq": r["seq"],
            "timestamp": r["timestamp"],
            "actor": r["actor"],
            "role": r["role"],
            "action": r["action"],
            "case_id": r["case_id"],
            "summary": r["summary"],
            "payload": json.loads(r["payload_json"]),
            "prev_hash": r["prev_hash"],
            "entry_hash": r["entry_hash"],
        }
        for r in rows
    ]


def verify_audit_chain() -> dict[str, Any]:
    init_db()
    with _connect() as conn:
        rows = conn.execute("SELECT * FROM audit_events ORDER BY seq ASC").fetchall()

    expected_prev = "sha256:" + ("0" * 64)
    checked = 0
    for r in rows:
        checked += 1
        if r["prev_hash"] != expected_prev:
            return {
                "valid": False,
                "checked_entries": checked,
                "broken_at_seq": r["seq"],
                "reason": "Previous hash link mismatch",
            }
        recomputed = _compute_hash(
            r["seq"],
            r["prev_hash"],
            r["timestamp"],
            r["actor"],
            r["role"],
            r["action"],
            r["case_id"],
            r["summary"],
            r["payload_json"],
        )
        if recomputed != r["entry_hash"]:
            return {
                "valid": False,
                "checked_entries": checked,
                "broken_at_seq": r["seq"],
                "reason": "Entry digest mismatch",
            }
        expected_prev = r["entry_hash"]

    return {
        "valid": True,
        "checked_entries": checked,
        "head_hash": expected_prev,
        "verified_at": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC"),
    }


def save_ingested_case(case: dict[str, Any]) -> None:
    init_db()
    now_utc = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    with _connect() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO ingested_cases (case_id, created_at, case_json)
            VALUES (?, ?, ?)
            """,
            (case["id"], now_utc, json.dumps(case)),
        )
        conn.commit()


def load_ingested_cases() -> list[dict[str, Any]]:
    init_db()
    with _connect() as conn:
        rows = conn.execute(
            "SELECT case_json FROM ingested_cases ORDER BY created_at DESC"
        ).fetchall()
    return [json.loads(r["case_json"]) for r in rows]


def delete_ingested_case(case_id: str) -> None:
    init_db()
    with _connect() as conn:
        conn.execute("DELETE FROM ingested_cases WHERE case_id = ?", (case_id,))
        conn.commit()


def seed_initial_audit_if_empty() -> None:
    init_db()
    with _connect() as conn:
        count = conn.execute("SELECT COUNT(*) FROM audit_events").fetchone()[0]
    if count > 0:
        return
    append_audit_event(
        actor="System",
        role="SYSTEM",
        action="ENGINE_BOOT",
        summary="Initialized Cleared policy engine (225/228 holdout, 0 unsafe clearances)",
        payload={"auto_clear_limit_gbp": 10000, "max_allowed_graph_hops": 0},
    )
    append_audit_event(
        actor="Auto-Policy",
        role="SYSTEM",
        action="AUTO_CLEARED",
        case_id="CLR-1042",
        summary="Auto-cleared £4,200 to Northbridge Design Studio Ltd (23-year DOB contradiction, 0 hops)",
        payload={"amount_gbp": 4200, "risk_score": 0.04},
    )
    append_audit_event(
        actor="Auto-Policy",
        role="SYSTEM",
        action="AUTO_CLEARED",
        case_id="CLR-1039",
        summary="Auto-cleared £1,850 to Kestrel Coffee Roasters Ltd (31-year DOB gap, 0 hops)",
        payload={"amount_gbp": 1850, "risk_score": 0.04},
    )
    append_audit_event(
        actor="M.K.",
        role="MLRO",
        action="MLRO_FROZEN",
        case_id="CLR-1034",
        summary="Frozen £31,600 to Baltic Clearing BV after 4-hop shell cluster confirmed; NCA SAR filed",
        payload={"amount_gbp": 31600, "decision": "BLOCK"},
    )
    append_audit_event(
        actor="Priya N.",
        role="ANALYST",
        action="ANALYST_ESCALATED",
        case_id="CLR-1048",
        summary="Escalated £18,400 to Apex Build UK Ltd to Senior MLRO (3-hop mule ring + 00:14 call coercion)",
        payload={"amount_gbp": 18400, "risk_score": 0.94},
    )
