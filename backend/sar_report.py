from __future__ import annotations

import html
from datetime import datetime, timezone
from typing import Any


def render_nca_sar_html(case: dict[str, Any]) -> str:
    """
    Renders a clean, print-ready UK NCA Suspicious Activity Report (DAML / POCA 2002)
    filing packet for instant MLRO export or browser Save-as-PDF.
    """
    e = html.escape
    now_utc = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    signoff = case.get("signoff") or {}
    escalation = case.get("escalation") or {}
    policy = case.get("policy") or {}
    wl = case.get("watchlist_hit") or {}
    risk_pct = int(round(float(policy.get("risk_score", 0)) * 100))

    evidence_rows = "".join(
        f"""
        <tr>
          <td class="mono">{e(str(ev.get('id', '')))}</td>
          <td>{e(str(ev.get('kind', '')))}</td>
          <td><strong>{e(str(ev.get('title', '')))}</strong><div class="sub">{e(str(ev.get('summary', '')))}</div></td>
          <td class="mono">{e(str(ev.get('timestamp', '')))}</td>
        </tr>
        """
        for ev in case.get("evidence", [])
    )

    memo_html = " ".join(
        f"{e(str(seg.get('text', '')))} <span class='cite'>[{e(', '.join(seg.get('citations', [])))}]</span>"
        for seg in case.get("memo_segments", [])
    )

    voice = case.get("voice_call")
    voice_block = ""
    if voice and voice.get("turns"):
        turns_html = "".join(
            f"""
            <div class="turn {'flag' if t.get('flag') == 'COERCION_COACHING' else ''}">
              <span class="mono time">{e(str(t.get('time_label', '')))}</span>
              <div><strong>{e(str(t.get('speaker', '')))}</strong>: {e(str(t.get('text', '')))}</div>
            </div>
            """
            for t in voice["turns"]
        )
        voice_block = f"""
        <section>
          <h2>4. Verification Call Transcript (PolyAI)</h2>
          <p class="sub">{e(str(voice.get('summary', '')))}</p>
          <div class="turns">{turns_html}</div>
        </section>
        """

    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>UK NCA SAR / DAML Filing · {e(str(case.get('id', '')))}</title>
  <style>
    * {{ box-sizing: border-box; }}
    body {{
      font-family: -apple-system, BlinkMacSystemFont, "Hanken Grotesk", "Segoe UI", sans-serif;
      color: #0f0f0d;
      background: #f6f5f2;
      margin: 0;
      padding: 32px 20px;
      line-height: 1.5;
      font-size: 13px;
    }}
    .sheet {{
      max-width: 820px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #e6e4df;
      border-radius: 16px;
      padding: 36px 40px;
      box-shadow: 0 8px 30px rgba(40,36,20,0.08);
    }}
    .topbar {{
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0f0f0d;
      padding-bottom: 16px;
      margin-bottom: 24px;
    }}
    .kicker {{ font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #6b6a63; font-weight: 600; }}
    h1 {{ font-size: 22px; margin: 4px 0 2px; letter-spacing: -0.02em; }}
    h2 {{ font-size: 13px; text-transform: uppercase; letter-spacing: 0.06em; color: #4a4943; margin: 24px 0 10px; border-bottom: 1px solid #e6e4df; padding-bottom: 6px; }}
    .badge {{
      display: inline-block;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      background: {'#fdebeb' if case.get('recommended_action') == 'BLOCK' else '#e5f5ea'};
      color: {'#b42323' if case.get('recommended_action') == 'BLOCK' else '#17703a'};
    }}
    .grid {{ display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px 24px; background: #f6f5f2; padding: 14px 16px; border-radius: 10px; }}
    .kv .k {{ font-size: 11px; color: #6b6a63; }}
    .kv .v {{ font-weight: 600; color: #0f0f0d; margin-top: 2px; }}
    .mono {{ font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; }}
    .sub {{ color: #4a4943; font-size: 12px; margin-top: 2px; }}
    .cite {{ font-family: ui-monospace, monospace; font-size: 11px; background: #f5f9c4; padding: 1px 5px; border-radius: 4px; color: #0f0f0d; }}
    table {{ width: 100%; border-collapse: collapse; margin-top: 8px; }}
    th, td {{ text-align: left; padding: 9px 10px; border-bottom: 1px solid #e6e4df; vertical-align: top; }}
    th {{ font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #6b6a63; background: #f6f5f2; }}
    .turns {{ border: 1px solid #e6e4df; border-radius: 10px; overflow: hidden; margin-top: 8px; }}
    .turn {{ display: flex; gap: 12px; padding: 9px 12px; border-bottom: 1px solid #e6e4df; }}
    .turn:last-child {{ border-bottom: none; }}
    .turn.flag {{ background: #fdebeb; }}
    .time {{ color: #6b6a63; min-width: 44px; }}
    .actions {{ display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 16px; max-width: 820px; margin-left: auto; margin-right: auto; }}
    .btn {{ border: 1px solid #cfcdc6; background: #ffffff; color: #0f0f0d; padding: 8px 16px; border-radius: 999px; font-weight: 600; font-size: 12.5px; cursor: pointer; }}
    .btn-primary {{ background: #0f0f0d; color: #ffffff; border-color: #0f0f0d; }}
    @media print {{
      body {{ background: #ffffff; padding: 0; }}
      .actions {{ display: none; }}
      .sheet {{ box-shadow: none; border: none; padding: 0; }}
    }}
  </style>
</head>
<body>
  <div class="actions">
    <button class="btn btn-primary" onclick="window.print()">Print / Save as PDF</button>
  </div>
  <div class="sheet">
    <div class="topbar">
      <div>
        <div class="kicker">United Kingdom Financial Intelligence Unit (UKFIU) · POCA 2002 s.338</div>
        <h1>Suspicious Activity Report (DAML)</h1>
        <div class="mono">Case Ref: {e(str(case.get('id', '')))} · Generated {e(now_utc)}</div>
      </div>
      <div style="text-align:right">
        <span class="badge">{e(str(case.get('status', '')))} · Risk {risk_pct}%</span>
        <div class="mono" style="margin-top:6px">{e(str(signoff.get('audit_hash', 'Pending signature')))}</div>
      </div>
    </div>

    <h2>1. Subject & Disputed Transaction</h2>
    <div class="grid">
      <div class="kv"><div class="k">Originating Customer</div><div class="v">{e(str(case.get('customer_name', '')))} (DOB {e(str(case.get('customer_dob', '')))})</div></div>
      <div class="kv"><div class="k">Beneficiary / Counterparty</div><div class="v">{e(str(case.get('counterparty', '')))}</div></div>
      <div class="kv"><div class="k">Amount & Payment Rail</div><div class="v">£{int(case.get('amount_gbp', 0)):,} · {e(str(case.get('payment_rail', '')))} ({e(str(case.get('sort_code', '')))})</div></div>
      <div class="kv"><div class="k">Primary Watchlist / Trigger</div><div class="v">{e(str(wl.get('listed_name', 'None')))} ({e(str(wl.get('list_source', '')))})</div></div>
    </div>

    <h2>2. Grounded Grounds for Knowledge / Suspicion</h2>
    <p>{memo_html}</p>

    <h2>3. Verifiable Evidence & Registry Citations</h2>
    <table>
      <thead><tr><th>Citation</th><th>Source</th><th>Finding</th><th>Timestamp</th></tr></thead>
      <tbody>{evidence_rows}</tbody>
    </table>

    {voice_block}

    <h2>{'5' if voice_block else '4'}. Separation of Duties & Cryptographic Sign-Off</h2>
    <div class="grid">
      <div class="kv"><div class="k">Analyst Escalation</div><div class="v">{e(str(escalation.get('escalated_by', 'Direct MLRO queue')))}</div><div class="sub">{e(str(escalation.get('note', 'No prior analyst note.')))}</div></div>
      <div class="kv"><div class="k">MLRO Determination</div><div class="v">{e(str(signoff.get('signed_by', 'Awaiting MLRO signature')))}</div><div class="sub">{e(str(signoff.get('signed_at', '')))} · {e(str(signoff.get('note', '')))}</div></div>
    </div>
  </div>
</body>
</html>"""
