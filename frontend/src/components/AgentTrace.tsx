import { CheckCircle2, AlertTriangle, PauseCircle, Loader2 } from 'lucide-react';
import type { TraceStep } from '../types';

interface AgentTraceProps {
  steps: TraceStep[];
  runningIndex: number | null;
  completedCount: number;
  activeEvidenceId: string | null;
  onSelectCitation: (id: string) => void;
}

export function AgentTrace({
  steps,
  runningIndex,
  completedCount,
  activeEvidenceId,
  onSelectCitation,
}: AgentTraceProps) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[17px] font-semibold text-fg leading-tight">Checks</h2>
        <span className="text-xs text-fg-3 tabular-nums">
          {runningIndex !== null
            ? `Running ${runningIndex + 1} of ${steps.length}`
            : `${steps.length} complete`}
        </span>
      </div>

      <div
        aria-live="polite"
        className="border-y border-line divide-y divide-line"
      >
        {steps.map((step, idx) => {
          const isRunning = runningIndex === idx;
          const isPending = runningIndex !== null && idx > completedCount && !isRunning;
          const isActiveCitation = activeEvidenceId === step.citation;

          return (
            <div
              key={step.id}
              role="status"
              className={`py-3 flex items-start justify-between gap-4 transition-opacity ${
                isPending ? 'opacity-35' : 'opacity-100'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="mt-0.5 shrink-0">
                  {isRunning ? (
                    <Loader2 className="w-4 h-4 text-fg animate-spin" />
                  ) : step.outcome === 'clean' ? (
                    <CheckCircle2 className="w-4 h-4 text-success" />
                  ) : step.outcome === 'flag' ? (
                    <AlertTriangle className="w-4 h-4 text-danger" />
                  ) : (
                    <PauseCircle className="w-4 h-4 text-warn" />
                  )}
                </div>

                <div className="min-w-0">
                  <div className="text-sm font-medium text-fg leading-snug">{step.tool}</div>
                  <div className="text-sm text-fg-2 leading-snug mt-0.5">{step.label}</div>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0 pt-0.5">
                <span className="text-xs font-mono-tabular text-fg-3 hidden sm:inline">
                  {step.duration_ms}ms
                </span>
                <button
                  type="button"
                  onClick={() => onSelectCitation(step.citation)}
                  className={`h-7 px-2.5 rounded-control text-xs font-mono-tabular font-medium cursor-pointer transition-colors ${
                    isActiveCitation
                      ? 'bg-accent-wash text-fg ring-1 ring-accent-line'
                      : 'bg-surface hover:bg-surface-2 text-fg-2 hover:text-fg'
                  }`}
                >
                  {step.citation}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
