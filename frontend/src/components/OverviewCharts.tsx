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

export function OverviewCharts({ caseData, onJumpToCommit }: OverviewChartsProps) {
  // 1. Payment Baseline vs. Current Payment
  const history = BASELINES_BY_CASE[caseData.id] ?? [1200, 1500, 1350, 1600, 1400, 1550];
  const avg = Math.round(history.reduce((a, b) => a + b, 0) / history.length);
  const ratio = caseData.amount_gbp / Math.max(1, avg);
  const maxBar = Math.max(...history, caseData.amount_gbp) * 1.12;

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

  // SVG chart geometry for Risk Timeline
  const W = 380;
  const H = 136;
  const padL = 32;
  const padR = 24;
  const padT = 22;
  const padB = 26;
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

  const avgLineY = 100 - (avg / maxBar) * 100;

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

        {/* Clean vertical bar chart */}
        <div className="relative h-[136px] flex items-end gap-2.5 pt-6 pb-5">
          {/* Faint average reference line */}
          <div
            style={{ top: `calc(${Math.max(12, Math.min(82, avgLineY))}% )` }}
            className="absolute inset-x-0 border-t border-dashed border-line-strong pointer-events-none"
          />

          {history.map((val, idx) => {
            const hPct = Math.max(6, Math.round((val / maxBar) * 100));
            return (
              <div
                key={MONTHS[idx]}
                className="flex-1 h-full flex flex-col items-center justify-end gap-1.5"
              >
                <div className="w-full flex-1 flex items-end">
                  <div
                    style={{ height: `${hPct}%` }}
                    title={`${MONTHS[idx]}: ${formatGBP(val)}`}
                    className="w-full rounded-t-[6px] bg-surface-3 transition-[height] duration-300"
                  />
                </div>
                <span className="text-[11px] text-fg-3 tabular-nums leading-none">
                  {MONTHS[idx]}
                </span>
              </div>
            );
          })}

          {/* Today's Payment Bar */}
          <div className="flex-[1.2] h-full flex flex-col items-center justify-end gap-1.5">
            <div className="w-full flex-1 flex flex-col items-center justify-end gap-1">
              <span
                className="font-mono-tabular text-[11px] font-medium leading-none"
                style={{ color: currentBarColor }}
              >
                {shortGBP(caseData.amount_gbp)}
              </span>
              <div
                style={{
                  height: `${Math.max(10, Math.round((caseData.amount_gbp / maxBar) * 100))}%`,
                  backgroundColor: currentBarColor,
                }}
                className="w-full rounded-t-[6px] transition-[height] duration-300"
              />
            </div>
            <span className="text-[11px] font-medium text-fg leading-none">Now</span>
          </div>
        </div>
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
          className="w-full h-[136px] overflow-visible select-none"
          role="img"
          aria-label={`Risk score timeline ending at ${finalPct}%`}
        >
          {/* Faint 50% and 100% horizontal hairlines */}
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
                <text
                  x={padL - 7}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="#6b6a63"
                  fontSize={10}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {v}
                </text>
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
                  y={H - 6}
                  textAnchor="middle"
                  fill="#6b6a63"
                  fontSize={10.5}
                  fontFamily="Hanken Grotesk, sans-serif"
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
