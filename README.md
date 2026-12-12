# Cleared

Agents investigate frozen payments so a compliance officer only has to decide. Built at Orchestra Hackathon London, Enterprise track.

Banks freeze payments when a customer's name matches someone on a sanctions list. Most of these alerts are false alarms, but an officer still investigates each one by hand. Cleared does the investigation and hands the officer a finished case file.

## How it works

1. **Profile.** Firecrawl and UK Companies House find the person or company, their directors, and the other companies those directors run.
2. **Screen.** Names are checked against sanctions lists (UK HMT, US OFAC), including names written in other scripts such as Cyrillic.
3. **Score.** A risk model on Modal scores the case. Anything above the threshold, or any sanctions match, goes to a person. Nothing risky is cleared automatically.
4. **Verify.** A PolyAI voice agent talks to the customer to confirm who they are and whether anyone is pressuring them to pay.
5. **Decide.** The officer gets one case file where every claim links to its source, then freezes or releases. Analysts escalate, the MLRO signs, and auditors get read-only access. Every action goes into a hash-chained audit log.

## Run it

```bash
cp .env.example .env   # add keys you have
./dev.sh
```

Open http://127.0.0.1:5173. The backend (FastAPI) runs on port 8000; the frontend (React, Vite) proxies `/api` to it.

Deploy the scorer with `modal deploy backend/modal_app.py` and put the printed `score` URL in `MODAL_SCORER_URL`.

## Keys

| Key | Used for | Without it |
|---|---|---|
| `FIRECRAWL_API_KEY` | Fetching Companies House pages | Direct HTTP to Companies House |
| `POLYAI_API_KEY` | Live voice verification in the browser | Recorded call playback |
| `POLYAI_AGENT_ID` | Outbound phone calls (needs PolyAI to enable outbound) | Browser call only |
| `MODAL_SCORER_URL` | Hosted risk scoring | Same scoring logic, run locally |

## What is demo data

The six cases in the queue are scripted scenarios. Anything typed into the search bar or the Live screen tab runs against live Companies House data, the sanctions lists, and the deployed Modal model.
