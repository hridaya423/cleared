import { useEffect } from 'react';
import { X, ShieldCheck, AlertTriangle, PauseCircle } from 'lucide-react';
import type { CaseDetail } from '../types';

interface EvidenceDrawerProps {
  open: boolean;
  caseData: CaseDetail;
  activeEvidenceId: string | null;
  onSelectEvidence: (id: string) => void;
  onClose: () => void;
}

export function EvidenceDrawer({
  open,
  caseData,
  activeEvidenceId,
  onSelectEvidence,
  onClose,
}: EvidenceDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const selected =
    caseData.evidence.find((e) => e.id === activeEvidenceId) ?? caseData.evidence[0] ?? null;
  const riskPct = Math.round(caseData.policy.risk_score * 100);

  return (
    <div
      className="fixed inset-0 z-40 bg-scrim flex justify-end"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Evidence inspector"
        className="w-full max-w-[440px] h-full bg-raised rounded-l-[24px] shadow-overlay flex flex-col overflow-hidden animate-receipt"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 pt-6 pb-4 border-b border-line flex items-start justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-[19px] font-semibold text-fg leading-tight">
              Records
            </h2>
            <p className="text-sm text-fg-3 mt-0.5 tabular-nums">
              {caseData.id} · {caseData.evidence.length} verified records
            </p>
          </div>
          <button
            type="button"
            aria-label="Close evidence drawer"
            onClick={onClose}
            className="w-8 h-8 rounded-control bg-surface-2 hover:bg-surface-3 text-fg flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Record Selector Chips */}
          <div className="flex flex-wrap gap-1.5">
            {caseData.evidence.map((ev) => {
              const active = selected?.id === ev.id;
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onSelectEvidence(ev.id)}
                  className={`h-8 px-3 rounded-control font-mono-tabular text-xs font-medium cursor-pointer transition-colors ${
                    active
                      ? 'bg-accent-wash text-fg ring-1 ring-accent-line'
                      : 'bg-surface text-fg-2 hover:bg-surface-2 hover:text-fg'
                  }`}
                >
                  {ev.id}
                </button>
              );
            })}
          </div>

          {/* Selected Record Detail */}
          {selected && (
            <div className="rounded-panel bg-surface p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-fg-3">{selected.kind}</div>
                  <div className="text-[16px] font-semibold text-fg mt-0.5 leading-snug">
                    {selected.title}
                  </div>
                </div>
                {selected.status === 'verified' ? (
                  <ShieldCheck className="w-5 h-5 text-success shrink-0 mt-0.5" />
                ) : selected.status === 'flagged' ? (
                  <AlertTriangle className="w-5 h-5 text-danger shrink-0 mt-0.5" />
                ) : (
                  <PauseCircle className="w-5 h-5 text-warn shrink-0 mt-0.5" />
                )}
              </div>

              <p className="text-sm text-fg-2 leading-relaxed">{selected.summary}</p>

              <div className="rounded-field bg-page divide-y divide-line">
                {Object.entries(selected.fields).map(([k, v]) => (
                  <div key={k} className="px-3.5 py-2.5 text-xs">
                    <div className="text-fg-3">{k}</div>
                    <div className="text-fg font-mono-tabular break-words mt-0.5">{v}</div>
                  </div>
                ))}
              </div>

              <div className="text-xs font-mono-tabular text-fg-3">
                Recorded {selected.timestamp}
              </div>
            </div>
          )}

          {/* Compact Risk & Gate Context */}
          <div className="rounded-panel bg-surface p-4 space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-semibold text-fg">Modal risk attribution</span>
              <span
                className={`font-mono-tabular text-sm font-semibold ${
                  riskPct >= 70
                    ? 'text-danger-text'
                    : riskPct >= 35
                    ? 'text-warn-text'
                    : 'text-success-text'
                }`}
              >
                {riskPct} / 100
              </span>
            </div>
            <div className="w-full h-2 rounded-control bg-surface-3 overflow-hidden">
              <div
                style={{ width: `${riskPct}%` }}
                className={`h-full rounded-control transition-[width] duration-300 ${
                  riskPct >= 70 ? 'bg-danger' : riskPct >= 35 ? 'bg-warn' : 'bg-success'
                }`}
              />
            </div>
            <div className="space-y-1.5 pt-1">
              {caseData.policy.risk_factors.map((f, i) => (
                <div key={i} className="flex items-start justify-between gap-2 text-xs">
                  <span className="text-fg-2">{f.label}</span>
                  <span
                    className={`font-mono-tabular font-medium shrink-0 ${
                      f.level === 'high'
                        ? 'text-danger-text'
                        : f.level === 'medium'
                        ? 'text-warn-text'
                        : 'text-success-text'
                    }`}
                  >
                    {f.weight > 0
                      ? `+${Math.round(f.weight * 100)}`
                      : `${Math.round(f.weight * 100)}`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
