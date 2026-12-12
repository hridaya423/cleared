import { PhoneCall, ArrowUpRight, Sparkles } from 'lucide-react';
import type { CaseStatus, CaseSummaryItem, RoleProfile } from '../types';
import { formatGBP } from '../api';

export type QueueFilter = 'ALL' | 'NEEDS_SIGN_OFF' | 'RESOLVED';

interface QueueRailProps {
  cases: CaseSummaryItem[];
  selectedId: string | null;
  filter: QueueFilter;
  roleProfile: RoleProfile;
  onFilterChange: (f: QueueFilter) => void;
  onSelect: (id: string) => void;
  onOpenIntake: () => void;
}

function statusDot(status: CaseStatus) {
  switch (status) {
    case 'AUTO_CLEARED':
    case 'CLEARED_BY_HUMAN':
      return 'bg-success';
    case 'NEEDS_HUMAN_SIGN_OFF':
      return 'bg-warn';
    case 'BLOCKED':
      return 'bg-danger';
  }
}

function statusShortLabel(c: CaseSummaryItem) {
  if (c.status === 'NEEDS_HUMAN_SIGN_OFF' && c.escalated_to_mlro) {
    return 'Escalated · MLRO';
  }
  switch (c.status) {
    case 'AUTO_CLEARED':
      return 'Cleared';
    case 'CLEARED_BY_HUMAN':
      return 'Released';
    case 'NEEDS_HUMAN_SIGN_OFF':
      return 'Needs review';
    case 'BLOCKED':
      return 'Frozen';
  }
}

export function QueueRail({
  cases,
  selectedId,
  filter,
  roleProfile,
  onFilterChange,
  onSelect,
  onOpenIntake,
}: QueueRailProps) {
  const filtered = cases.filter((c) => {
    if (filter === 'NEEDS_SIGN_OFF') return c.status === 'NEEDS_HUMAN_SIGN_OFF';
    if (filter === 'RESOLVED') return c.status !== 'NEEDS_HUMAN_SIGN_OFF';
    return true;
  });

  const tabs: Array<{ key: QueueFilter; label: string; count: number }> = [
    { key: 'ALL', label: 'All', count: cases.length },
    {
      key: 'NEEDS_SIGN_OFF',
      label: 'Review',
      count: cases.filter((c) => c.status === 'NEEDS_HUMAN_SIGN_OFF').length,
    },
    {
      key: 'RESOLVED',
      label: 'Done',
      count: cases.filter((c) => c.status !== 'NEEDS_HUMAN_SIGN_OFF').length,
    },
  ];

  return (
    <aside className="w-[292px] shrink-0 border-r border-line bg-surface flex flex-col min-h-0">
      <div className="px-3.5 pt-3.5 pb-2.5 space-y-2.5">
        <div className="grid grid-cols-3 gap-1 bg-surface-2 p-1 rounded-control">
          {tabs.map((t) => {
            const active = filter === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => onFilterChange(t.key)}
                className={`h-7 text-xs font-medium rounded-control cursor-pointer transition-colors flex items-center justify-center gap-1 ${
                  active ? 'bg-page text-fg shadow-card' : 'text-fg-2 hover:text-fg'
                }`}
              >
                <span>{t.label}</span>
                <span className="tabular-nums text-fg-3">{t.count}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 pb-3 space-y-1">
        {filtered.map((c) => {
          const isSelected = c.id === selectedId;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelect(c.id)}
              className={`w-full text-left px-3 py-2.5 rounded-[12px] cursor-pointer transition-colors block border ${
                isSelected
                  ? 'bg-accent-wash border-accent-line/60 text-fg'
                  : 'border-transparent hover:bg-surface-2 text-fg'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-0.5">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <span className="text-[11px] font-mono-tabular text-fg-3 truncate">{c.id}</span>
                  {c.is_live_ingested && (
                    <span className="px-1.5 py-0.2 rounded-control bg-page border border-line text-[10px] font-medium text-fg-2 shrink-0">
                      Live
                    </span>
                  )}
                </span>
                <span className="text-sm font-semibold tabular-nums text-fg shrink-0">
                  {formatGBP(c.amount_gbp)}
                </span>
              </div>

              <div className="text-sm font-semibold text-fg truncate leading-snug">
                {c.customer_name}
              </div>
              <div className="text-xs text-fg-2 truncate mt-0.5">{c.counterparty}</div>

              <div className="flex items-center justify-between gap-2 mt-2">
                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-fg-2">
                  <span className={`w-2 h-2 rounded-full ${statusDot(c.status)}`} />
                  {statusShortLabel(c)}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11.5px] tabular-nums text-fg-3">
                  {c.has_voice_call ? <PhoneCall className="w-3 h-3 text-fg-2" /> : null}
                  <span>{(c.risk_score * 100).toFixed(0)}%</span>
                </span>
              </div>
            </button>
          );
        })}

        {filtered.length === 0 && (
          <div className="p-6 text-center text-sm text-fg-3">No payments in this view.</div>
        )}
      </div>

      {/* Bottom Live Intake CTA + Active Role Scope */}
      <div className="p-3 border-t border-line space-y-2 bg-page/50">
        <button
          type="button"
          onClick={onOpenIntake}
          className="w-full h-8 px-3 rounded-control bg-page hover:bg-surface-2 border border-line text-xs font-medium text-fg inline-flex items-center justify-between cursor-pointer transition-colors"
        >
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-fg-2" />
            <span>Screen live UK company</span>
          </span>
          <ArrowUpRight className="w-3.5 h-3.5 text-fg-3" />
        </button>

        <div className="px-1 flex items-center justify-between text-[11px] text-fg-3">
          <span className="font-medium text-fg-2">
            {roleProfile.name} · {roleProfile.label}
          </span>
          <span className="truncate max-w-[130px] text-right">
            {roleProfile.role === 'AUDITOR'
              ? 'Read-only'
              : roleProfile.role === 'ANALYST'
              ? 'Up to £10k'
              : 'Full sign-off'}
          </span>
        </div>
      </div>
    </aside>
  );
}
