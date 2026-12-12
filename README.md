<div align="center">

# Cleared

**Agents investigate frozen payments. An officer makes the call.**

Orchestra Hackathon London · Enterprise track · Firecrawl · Modal · PolyAI

</div>

Banks freeze payments when a customer's name matches someone on a sanctions list. Most of these alerts are false alarms, but a compliance officer still has to investigate each one by hand. Cleared runs that investigation with agents and hands the officer a finished case file, so they only have to decide.

<p align="center">
  <img src="docs/architecture.png" alt="Cleared system architecture: trigger, evidence agents, case representation, scoring and verification, policy gate, audit ledger" width="100%">
</p>

## How it works

| Stage | What happens | Built with |
|---|---|---|
| **Profile** | Finds the person or company, their directors, and the other companies those directors run (two hops) | Firecrawl, UK Companies House |
| **Screen** | Checks every name against sanctions lists, including names written in Cyrillic or Arabic | UK HMT, US OFAC, NCA, PEP lists |
| **Score** | Turns the evidence into features and scores the case from 0 to 1, with a reason for each point | Risk model served on Modal |
| **Verify** | Talks to the customer to confirm who they are and listens for signs someone is coaching them | PolyAI realtime voice agent |
| **Decide** | Clears a payment only when three independent checks agree. Everything else goes to an officer, who sees every claim linked to its source | Policy gate, role-based sign-off |
| **Record** | Every screening, escalation, sign-off and policy change is chained with SHA-256, so any edit breaks the chain | SQLite audit ledger |

Roles are separated: an **analyst** escalates, the **MLRO** freezes or releases and can export a SAR report, and an **auditor** has read-only access.

## Run it

```bash
cp .env.example .env    # add the keys you have
./dev.sh                # FastAPI on :8000, React on :5173
```

Open http://127.0.0.1:5173.

To host the scorer: `modal deploy backend/modal_app.py`, then set `MODAL_SCORER_URL` to the printed `score` URL.

| Key | Used for | Without it |
|---|---|---|
| `FIRECRAWL_API_KEY` | Fetching Companies House pages, adverse-media search | Direct requests to Companies House |
| `MODAL_SCORER_URL` | Hosted risk scoring | Same scoring logic, run locally |
| `POLYAI_API_KEY` | Live voice verification in the browser | Recorded call playback |
| `POLYAI_AGENT_ID` | Outbound phone calls (PolyAI must enable outbound) | Browser call only |

## Try it

1. Type **Monzo Bank** in the search bar. Live Companies House data, 0 sanctions matches, auto-cleared.
2. Type **Sberbank**. Matches the OFAC list, held for an officer.
3. Open case **CLR-1048** to see a full investigation: entity graph, voice call, and officer sign-off.

The six cases in the queue are scripted scenarios. Anything typed into the search bar or the Live screen tab runs against live data and the deployed model.

## Stack

FastAPI · React · Vite · React Flow · SQLite · Firecrawl · Modal · PolyAI
