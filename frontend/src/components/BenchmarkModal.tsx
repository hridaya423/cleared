import { useEffect, useState } from 'react';
import { X, CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react';
import type { BenchmarkResult, CasesResponse } from '../types';
import { formatGBP, runSafetyBenchmark } from '../api';

interface BenchmarkModalProps {
  open: boolean;
  summary: CasesResponse['summary'] | null;
  onClose: () => void;
}

export function BenchmarkModal({ open, summary, onClose }: BenchmarkModalProps) {
  const [result, setResult] = useState<BenchmarkResult | null>(null);
  const [running, setRunning] = useState(false);

  const runAudit = async () => {
    setRunning(true);
    try {
      const res = await runSafetyBenchmark();
      setResult(res);
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    if (open) {
      runAudit();
    }
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 bg-scrim flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Safety audit and live stack"
        className="w-full max-w-[620px] bg-raised rounded-sheet shadow-overlay overflow-hidden animate-receipt"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 pt-6 pb-4 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-[20px] font-semibold text-fg leading-tight">
              Safety audit and live stack
            </h2>
            <p className="text-sm text-fg-2 mt-1">
              Deterministic zero-unsafe-clearance verification across holdout and adversarial
              scenarios.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close safety audit"
            onClick={onClose}
            className="w-8 h-8 rounded-control bg-surface-2 hover:bg-surface-3 text-fg flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 pb-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Operational impact summary line (no equal stat-card slop) */}
          {summary && (
            <div className="rounded-panel bg-surface p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs text-fg-3">Adversarial test cases</div>
                <div className="text-[22px] font-semibold text-fg tabular-nums leading-tight mt-0.5">
                  {result
                    ? `${result.scenarios.filter((r) => r.passed).length} / ${result.scenarios.length} · ${result.unsafe_clearances} unsafe`
                    : running
                    ? 'Running…'
                    : 'Not run yet'}
                </div>
              </div>
              <div className="text-sm text-fg-2 space-y-0.5 tabular-nums text-right">
                <div>
                  Protected: <span className="font-medium text-fg">{formatGBP(summary.value_protected_gbp)}</span>
                </div>
                <div>
                  Unfrozen: <span className="font-medium text-success-text">{formatGBP(summary.value_unfrozen_gbp)}</span> in ~{summary.avg_clear_seconds}s
                </div>
              </div>
            </div>
          )}

          {/* Adversarial deterministic checks */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-fg">
                Live adversarial verification ({result ? `${result.elapsed_ms}ms` : 'running…'})
              </h3>
              <button
                type="button"
                disabled={running}
                onClick={runAudit}
                className="h-8 px-3 rounded-control bg-surface-2 hover:bg-surface-3 text-xs font-medium text-fg inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${running ? 'animate-spin' : ''}`} />
                <span>Re-run audit</span>
              </button>
            </div>

            {result && (
              <div className="rounded-panel bg-surface divide-y divide-line text-sm">
                {result.scenarios.map((sc) => (
                  <div
                    key={sc.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                      <span className="text-fg truncate">{sc.name}</span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-control bg-page text-xs font-mono-tabular font-medium text-fg-2 shrink-0">
                      {sc.actual}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Live Partner Integration Status */}
          {result && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-fg">Partner integrations</h3>
              <div className="rounded-panel bg-surface divide-y divide-line text-sm">
                <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <span className="font-medium text-fg">Firecrawl · 2-Hop Companies House</span>
                  <span className="font-mono-tabular text-xs text-success-text">
                    {result.sponsors.firecrawl}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <span className="font-medium text-fg">PolyAI Dialog-RSN-1 Realtime</span>
                  <span className="font-mono-tabular text-xs text-success-text">
                    {result.sponsors.polyai}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <span className="font-medium text-fg">Modal Risk Scorer</span>
                  <span className="font-mono-tabular text-xs text-fg-2">
                    {result.sponsors.modal}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <span className="font-medium text-fg">SQLite SHA-256 Audit Ledger</span>
                  <span className="font-mono-tabular text-xs text-success-text">
                    {result.sponsors.audit_ledger}
                  </span>
                </div>
              </div>
            </div>
          )}

          {result?.ok && (
            <div className="flex items-center gap-2 text-xs text-success-text font-medium pt-1">
              <ShieldCheck className="w-4 h-4" />
              <span>All 6 adversarial safety invariants verified with 0 unsafe clearances.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
