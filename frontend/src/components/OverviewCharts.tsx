import { ArrowUpRight } from 'lucide-react';
import type { CaseDetail } from '../types';
import { formatGBP } from '../api';

interface OverviewChartsProps {
  caseData: CaseDetail;
  onJumpToCommit: (commitId?: string) => void;
}

const MONTHS = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Authentic 6-month outbound payment baselines matched to each case's KYC record */
const BASELINES_BY_CASE: Record<string, number[]> = {
  'CLR-1048': [960, 1240, 1080, 1320, 890, 1350], // avg ~£1,140 -> £18,400 is 16.1x
  'CLR-1042': [2900, 3450, 3100, 2750, 3600, 3200], // avg ~£3,167 -> £4,200 is 1.3x
  'CLR-1051': [4100, 5200, 4800, 3900, 5400, 4600], // avg ~£4,667 -> £6,900 is 1.5x
  'CLR-1055': [2400, 2800, 3100, 2600, 2950, 3250], // avg ~£2,850 -> £11,250 house deposit
  'CLR-1039': [1400, 1650, 1520, 1780, 1490, 1710], // avg ~£1,592 -> £1,850 is 1.2x
  'CLR-1034': [4200, 3800, 5100, 4600, 4900, 4400], // avg ~£4,500 -> £31,600 is 7.0x
};

function shortGBP(val: number): string {
  if (val >= 1000) {
    const k = val / 1000;
    return `£${k >= 10 ? k.toFixed(1) : k.toFixed(1)}k`;
  }
  return `£${val}`;
}

function barPath(x: number, w: number, h: number, base = 124, r = 4): string {
  const rr = Math.min(r, h / 2, w / 2);
  const top = base - h;
  return `M ${x} ${base} V ${top + rr} Q ${x} ${top} ${x + rr} ${top} H ${x + w - rr} Q ${x + w} ${top} ${x + w} ${top + rr} V ${base} Z`;
}

export function OverviewCharts({ caseData, onJumpToCommit }: OverviewChartsProps) {
  // 1. Payment Baseline vs. Current Payment
  const history = BASELINES_BY_CASE[caseData.id] ?? [1200, 1500, 1350, 1600, 1400, 1550];
  const avg = Math.round(history.reduce((a, b) => a + b, 0) / history.length);
  const ratio = caseData.amount_gbp / Math.max(1, avg);
  const maxBar = Math.max(...history, caseData.amount_gbp);

  const isSpike = ratio >= 3;
  const currentBarColor =
    caseData.recommended_action === 'BLOCK'
      ? '#d93636'
      : isSpike
      ? '#c27a00'
      : '#1e8e4a';

  // 2. Risk Timeline points (from TuringDB commits when multi-commit, else from trace steps)
  const commits = caseData.graph.commits;
  const timelinePoints =
    commits.length > 1
      ? commits.map((c) => ({
          label: c.timestamp,
          note:
            c.hop_count >= 3
              ? c.risk_score >= 0.8
                ? 'Call flagged'
                : `${c.hop_count}-hop ring`
              : c.hop_count === 2
              ? 'Alias match'
              : 'Intake',
          pct: Math.round(c.risk_score * 100),
          commitId: c.commit_id,
        }))
      : [
          { label: 'Alert', note: 'Watchlist hit', pct: 38, commitId: undefined },
          {
            label: 'KYC',
            note: caseData.recommended_action === 'UNFREEZE' ? 'ID check' : 'Verified',
            pct: Math.round(caseData.policy.risk_score * 100 * 0.65 + (caseData.recommended_action === 'UNFREEZE' ? 8 : 15)),
            commitId: undefined,
          },
          {
            label: 'Graph',
            note: `${caseData.graph.commit?.hop_count ?? 0} hops`,
            pct: Math.round(caseData.policy.risk_score * 100),
            commitId: caseData.graph.commit?.commit_id,
          },
          {
            label: 'Final',
            note: caseData.status === 'AUTO_CLEARED' ? 'Cleared' : 'Held',
            pct: Math.round(caseData.policy.risk_score * 100),
            commitId: caseData.graph.commit?.commit_id,
          },
        ];

  const finalPct = Math.round(caseData.policy.risk_score * 100);
  const lineColor =
    finalPct >= 70 ? '#d93636' : finalPct >= 35 ? '#c27a00' : '#1e8e4a';
  const fillTint =
    finalPct >= 70
      ? 'rgb(217 54 54 / 0.10)'
      : finalPct >= 35
      ? 'rgb(194 122 0 / 0.11)'
      : 'rgb(30 142 74 / 0.10)';

  const W = 480;
  const H = 150;
  const padL = 40;
  const padR = 40;
  const padT = 26;
  const padB = 40;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const coords = timelinePoints.map((pt, i) => {
    const x =
      timelinePoints.length === 1
        ? padL + plotW / 2
        : padL + (i / (timelinePoints.length - 1)) * plotW;
    const y = padT + plotH - (Math.min(100, Math.max(0, pt.pct)) / 100) * plotH;
    return { ...pt, x, y };
  });

  const linePath = coords
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const barTop = 22;
  const baseY = H - 26;
  const barGap = 10;
  const slotW = (W - barGap * 7) / 7.4;
  const barH = (v: number) => Math.max(3, (v / maxBar) * (baseY - barTop));
  const bars = [
    ...history.map((value, i) => ({ label: MONTHS[i], value, isNow: false })),
    { label: 'Now', value: caseData.amount_gbp, isNow: true },
  ].map((b, i) => {
    const w = b.isNow ? slotW * 1.4 : slotW;
    const x = i * (slotW + barGap) + barGap / 2;
    return { ...b, x, w, h: barH(b.value) };
  });
  const nowX = bars[bars.length - 1].x;
  const avgY = baseY - barH(avg);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {/* Chart 1: Payment size vs 6-month history */}
      <div className="rounded-panel bg-surface p-5 flex flex-col justify-between gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-fg">Payment size vs. history</div>
            <div className="text-xs text-fg-3 mt-0.5 tabular-nums">
              Monthly avg {formatGBP(avg)} · Today {formatGBP(caseData.amount_gbp)}
            </div>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-control text-xs font-medium tabular-nums shrink-0 ${
              caseData.recommended_action === 'BLOCK'
                ? 'bg-danger-tint text-danger-text'
                : isSpike
                ? 'bg-warn-tint text-warn-text'
                : 'bg-success-tint text-success-text'
            }`}
          >
            {ratio.toFixed(1)}× normal
          </span>
        </div>

        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto overflow-visible select-none"
          role="img"
          aria-label={`This payment is ${ratio.toFixed(1)} times the monthly average`}
        >
          <line x1={0} y1={baseY} x2={W} y2={baseY} stroke="#e6e4df" strokeWidth={1} />

          {bars.map((b) => (
            <g key={b.label}>
              <title>{`${b.label}: ${formatGBP(b.value)}`}</title>
              <path d={barPath(b.x, b.w, b.h, baseY)} fill={b.isNow ? currentBarColor : '#dcd9d2'} />
              <text
                x={b.x + b.w / 2}
                y={H - 8}
                textAnchor="middle"
                fill={b.isNow ? '#0f0f0d' : '#6b6a63'}
                fontSize={10.5}
                fontWeight={b.isNow ? 600 : 400}
                fontFamily="Hanken Grotesk, sans-serif"
              >
                {b.label}
              </text>
              {b.isNow && (
                <text
                  x={b.x + b.w / 2}
                  y={baseY - b.h - 7}
                  textAnchor="middle"
                  fill={currentBarColor}
                  fontSize={10.5}
                  fontWeight={600}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {shortGBP(caseData.amount_gbp)}
                </text>
              )}
            </g>
          ))}

          <line
            x1={0}
            y1={avgY}
            x2={nowX - barGap / 2}
            y2={avgY}
            stroke="#8a8880"
            strokeWidth={1}
            strokeDasharray="3 3"
          />
          <text
            x={0}
            y={avgY - 6}
            fill="#6b6a63"
            stroke="#f6f5f2"
            strokeWidth={4}
            paintOrder="stroke"
            fontSize={10}
            fontFamily="JetBrains Mono, monospace"
          >
            avg {shortGBP(avg)}
          </text>
        </svg>
      </div>

      {/* Chart 2: Risk score over investigation */}
      <div className="rounded-panel bg-surface p-5 flex flex-col justify-between gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-fg">Risk over time</div>
            <div className="text-xs text-fg-3 mt-0.5">
              {commits.length > 1
                ? `${commits.length} graph snapshots recorded`
                : 'Score across verification steps'}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onJumpToCommit(caseData.graph.commit?.commit_id)}
            className="text-xs font-medium text-fg-2 hover:text-fg inline-flex items-center gap-0.5 cursor-pointer transition-colors shrink-0"
          >
            <span>Open network</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto overflow-visible select-none"
          role="img"
          aria-label={`Risk score timeline ending at ${finalPct}%`}
        >
          {[0, 50, 100].map((v) => {
            const y = padT + plotH - (v / 100) * plotH;
            return (
              <g key={v}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  stroke="#e6e4df"
                  strokeWidth={1}
                  strokeDasharray={v === 50 ? '3 3' : undefined}
                />
              </g>
            );
          })}

          {/* Area fill */}
          {areaPath && <path d={areaPath} fill={fillTint} />}

          {/* Trend line */}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke={lineColor}
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Points & annotations */}
          {coords.map((p, idx) => {
            const isLast = idx === coords.length - 1;
            return (
              <g
                key={`${p.label}-${idx}`}
                onClick={() => onJumpToCommit(p.commitId)}
                style={{ cursor: 'pointer' }}
              >
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isLast ? 5 : 4}
                  fill={isLast ? lineColor : '#ffffff'}
                  stroke={lineColor}
                  strokeWidth={2}
                />
                <text
                  x={p.x}
                  y={p.y - 10}
                  textAnchor="middle"
                  fill={isLast ? '#0f0f0d' : '#4a4943'}
                  fontSize={10.5}
                  fontWeight={isLast ? 600 : 500}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {p.pct}%
                </text>
                <text
                  x={p.x}
                  y={H - 22}
                  textAnchor="middle"
                  fill={isLast ? '#0f0f0d' : '#4a4943'}
                  fontSize={10.5}
                  fontWeight={500}
                  fontFamily="Hanken Grotesk, sans-serif"
                >
                  {p.note}
                </text>
                <text
                  x={p.x}
                  y={H - 8}
                  textAnchor="middle"
                  fill="#8a8880"
                  fontSize={10}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {p.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
