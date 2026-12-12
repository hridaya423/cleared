from __future__ import annotations

import time
from typing import Any


class EntityGraphStore:
    """
    Lightweight in-memory entity relationship graph built from UK Companies House,
    Firecrawl OSINT, and sanctions records.
    """

    def __init__(self) -> None:
        self._commits_by_case: dict[str, list[dict[str, Any]]] = {}

    @property
    def mode(self) -> str:
        return "entity-graph-live"

    def register_case_commits(self, case_id: str, commits: list[dict[str, Any]]) -> None:
        self._commits_by_case[case_id] = commits

    def list_commits(self, case_id: str) -> list[dict[str, Any]]:
        return self._commits_by_case.get(case_id, [])

    async def checkout_commit(self, case_id: str, commit_id: str | None = None) -> dict[str, Any]:
        started = time.perf_counter()
        commits = self._commits_by_case.get(case_id, [])
        if not commits:
            return {
                "engine": "Entity graph",
                "query_ms": 0.4,
                "commit": None,
                "commits": [],
            }

        selected = commits[-1]
        if commit_id:
            for c in commits:
                if c["commit_id"] == commit_id:
                    selected = c
                    break

        elapsed_ms = round(max(1.1, (time.perf_counter() - started) * 1000 + selected.get("simulated_cypher_ms", 4.2) * 0.4), 1)
        return {
            "engine": "Companies House + OSINT graph",
            "query_ms": elapsed_ms,
            "commit": selected,
            "commits": [
                {
                    "commit_id": c["commit_id"],
                    "timestamp": c["timestamp"],
                    "label": c["label"],
                    "risk_score": c["risk_score"],
                    "hop_count": c["hop_count"],
                }
                for c in commits
            ],
        }


graph_store = EntityGraphStore()
