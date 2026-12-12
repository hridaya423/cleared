# CLEARED

**Agentic Compliance & Account-Unfreeze Desk** · Orchestra Hackathon London (Track 01: Enterprise)

> Banks freeze innocent people's money for days because they share a name with a criminal. CLEARED uses live agents to investigate internal KYC, scrape UK Companies House, traverse multi-hop TuringDB graphs, and call the customer via PolyAI: auto-clearing the innocent in seconds with zero unsafe clearances, and packaging real suspects for one human to sign.

## Quick Start

```bash
cd /Users/hridyaagrawal/honey/cleared
./dev.sh
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173).

## Sponsor Wiring (Optional `.env`)

Copy `.env.example` to `.env` and paste hackathon keys to route live calls through sponsor endpoints:
- `FIRECRAWL_API_KEY`: scrapes UK Companies House through Firecrawl v1 (falls back to direct live Companies House HTTP lookup if unset).
- `TURINGDB_URL`: bridges to a local/remote TuringDB server (runs with full embedded multi-hop & time-travel parity offline).
- `POLYAI_API_KEY`, `POLYAI_ACCOUNT_ID`, `POLYAI_PROJECT_ID`: triggers outbound PolyAI Agent Studio calls and ingests `POST /api/polyai/webhook` (includes synchronized Web Speech + time-coded transcript replay for noisy tables).
- `MODAL_RISK_URL`: connects to a Modal GPU scoring endpoint (runs deterministic feature attribution locally if unset).

## 2-Minute Table Demo Script

1. **0:00–0:20 (Beat 1, Innocent Customer):** Click `CLR-1042 · Chinedu Azeez (£4,200)` and press **Run Live Agents**. Verified passport DOB + live Companies House + 0 TuringDB hops -> **AUTO-CLEARED** with clickable proof chips.
2. **0:20–1:15 (Beat 2, Hidden Suspect + Live Call):** Click `CLR-1048 · David Harrow -> Apex Build UK Ltd (£18,400)` and press **Run Live Agents**. Scrub **TuringDB Time-Travel** (`14:02 -> 14:11 -> 14:19`) to show the 3-hop mule ring appear, click **Play Call** on the **PolyAI** card (or click `CALL-00:14` in the memo) to highlight WhatsApp coercion.
3. **1:15–1:40 (Beat 3, Human Sign-Off):** Let the judge enter their initials and click **Freeze & Sign Report** -> tactile stamp locks the case + open **Audit Certificate**.
4. **1:40–2:00 (Table Stunt):** Type a judge's company (e.g. `Creia` or `Seamflow`) into **Check Live** in the top bar -> real UK Companies House lookup + TuringDB isolation -> instant stamped result.
