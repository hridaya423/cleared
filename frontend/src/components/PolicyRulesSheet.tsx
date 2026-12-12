import { useEffect, useState } from 'react';
import { X, Lock, CheckCircle2 } from 'lucide-react';
import type { PolicyConfig } from '../types';

interface PolicyRulesSheetProps {
  open: boolean;
  policy: PolicyConfig;
  onClose: () => void;
  onUpdatePolicy: (
    next: Omit<PolicyConfig, 'block_script_transliteration'>
  ) => Promise<Array<{ id: string; from: string; to: string }>>;
}

export function PolicyRulesSheet({
  open,
  policy,
  onClose,
  onUpdatePolicy,
}: PolicyRulesSheetProps) {
  const [limitStr, setLimitStr] = useState(String(policy.auto_clear_limit_gbp));
  const [hopsStr, setHopsStr] = useState(String(policy.max_allowed_graph_hops));
  const [voiceStr, setVoiceStr] = useState(String(policy.voice_call_risk_threshold));
  const [saving, setSaving] = useState(false);
  const [lastChanges, setLastChanges] = useState<Array<{ id: string; from: string; to: string }>>(
    []
  );
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setLimitStr(String(policy.auto_clear_limit_gbp));
    setHopsStr(String(policy.max_allowed_graph_hops));
    setVoiceStr(String(policy.voice_call_risk_threshold));
  }, [policy, open]);

  if (!open) return null;

  const commitPolicy = async (limitVal: number, hopsVal: number, voiceVal: number) => {
    const safeLimit = Math.max(500, Math.min(250000, Math.round(limitVal || 10000)));
    const safeHops = Math.max(0, Math.min(2, Math.round(isNaN(hopsVal) ? 0 : hopsVal)));
    const safeVoice = Math.max(20, Math.min(95, Math.round(voiceVal || 65)));
    setLimitStr(String(safeLimit));
    setHopsStr(String(safeHops));
    setVoiceStr(String(safeVoice));
    setSaving(true);
    try {
      const changed = await onUpdatePolicy({
        auto_clear_limit_gbp: safeLimit,
        max_allowed_graph_hops: safeHops,
        voice_call_risk_threshold: safeVoice,
      });
      setLastChanges(changed);
      setSavedNotice(
        changed.length > 0
          ? `Policy saved. Re-evaluated queue: ${changed.length} ${
              changed.length === 1 ? 'case' : 'cases'
            } updated live.`
          : 'Policy saved and verified across all open cases.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 bg-scrim flex items-center justify-end p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Enterprise policy rules"
        className="w-full max-w-[440px] h-full max-h-[680px] bg-raised rounded-sheet shadow-overlay flex flex-col overflow-hidden animate-receipt"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 pt-6 pb-4 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-[20px] font-semibold text-fg leading-tight">Policy rules</h2>
            <p className="text-sm text-fg-2 mt-1">
              Set how far agents may go on their own. Changes re-evaluate the live queue
              immediately.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close policy rules"
            onClick={onClose}
            className="w-8 h-8 rounded-control bg-surface-2 hover:bg-surface-3 text-fg flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 pb-6 space-y-5">
          {/* Quick demo presets */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => commitPolicy(10000, 0, 65)}
              className={`h-8 px-3.5 rounded-control text-xs font-medium cursor-pointer transition-colors ${
                policy.auto_clear_limit_gbp === 10000
                  ? 'bg-accent-wash text-fg ring-1 ring-accent-line'
                  : 'bg-surface-2 hover:bg-surface-3 text-fg'
              }`}
            >
              Standard (£10,000 limit)
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => commitPolicy(3000, 0, 50)}
              className={`h-8 px-3.5 rounded-control text-xs font-medium cursor-pointer transition-colors ${
                policy.auto_clear_limit_gbp === 3000
                  ? 'bg-accent-wash text-fg ring-1 ring-accent-line'
                  : 'bg-surface-2 hover:bg-surface-3 text-fg'
              }`}
            >
              Strict (£3,000 limit)
            </button>
          </div>

          {/* Lime AutonomyRule sentence list */}
          <div className="rounded-panel bg-surface divide-y divide-line">
            <div className="p-4 space-y-2">
              <label htmlFor="rule-limit" className="block text-sm font-medium text-fg">
                Payment autonomy cap
              </label>
              <div className="flex flex-wrap items-center gap-2 text-sm text-fg-2">
                <span>Ask an officer before releasing over</span>
                <span className="inline-flex items-center h-8 px-2.5 rounded-field bg-page border border-line-strong">
                  <span className="text-fg-3 mr-1">£</span>
                  <input
                    id="rule-limit"
                    type="text"
                    inputMode="numeric"
                    value={limitStr}
                    onChange={(e) => setLimitStr(e.target.value.replace(/[^0-9]/g, ''))}
                    onBlur={() =>
                      commitPolicy(Number(limitStr), Number(hopsStr), Number(voiceStr))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        commitPolicy(Number(limitStr), Number(hopsStr), Number(voiceStr));
                      }
                    }}
                    className="w-20 font-mono-tabular text-sm font-medium text-fg bg-transparent focus:outline-none"
                  />
                </span>
              </div>
            </div>

            <div className="p-4 space-y-2">
              <label htmlFor="rule-hops" className="block text-sm font-medium text-fg">
                Entity network isolation
              </label>
              <div className="flex flex-wrap items-center gap-2 text-sm text-fg-2">
                <span>Hold if graph finds more than</span>
                <input
                  id="rule-hops"
                  type="text"
                  inputMode="numeric"
                  value={hopsStr}
                  onChange={(e) => setHopsStr(e.target.value.replace(/[^0-9]/g, ''))}
                  onBlur={() =>
                    commitPolicy(Number(limitStr), Number(hopsStr), Number(voiceStr))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      commitPolicy(Number(limitStr), Number(hopsStr), Number(voiceStr));
                    }
                  }}
                  className="w-12 h-8 px-2.5 rounded-field bg-page border border-line-strong font-mono-tabular text-sm font-medium text-fg text-center"
                />
                <span>flagged hops</span>
              </div>
            </div>

            <div className="p-4 space-y-2">
              <label htmlFor="rule-voice" className="block text-sm font-medium text-fg">
                PolyAI voice escalation
              </label>
              <div className="flex flex-wrap items-center gap-2 text-sm text-fg-2">
                <span>Place verification call above</span>
                <span className="inline-flex items-center h-8 px-2.5 rounded-field bg-page border border-line-strong">
                  <input
                    id="rule-voice"
                    type="text"
                    inputMode="numeric"
                    value={voiceStr}
                    onChange={(e) => setVoiceStr(e.target.value.replace(/[^0-9]/g, ''))}
                    onBlur={() =>
                      commitPolicy(Number(limitStr), Number(hopsStr), Number(voiceStr))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        commitPolicy(Number(limitStr), Number(hopsStr), Number(voiceStr));
                      }
                    }}
                    className="w-10 font-mono-tabular text-sm font-medium text-fg bg-transparent focus:outline-none text-right"
                  />
                  <span className="text-fg-3 ml-1">%</span>
                </span>
                <span>risk</span>
              </div>
            </div>

            {/* Locked Lime Switch */}
            <div className="p-4 flex items-start justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-fg inline-flex items-center gap-1.5">
                  <span>Zero unsafe clearance guard</span>
                  <Lock className="w-3.5 h-3.5 text-fg-3" />
                </div>
                <p className="text-xs text-fg-2 mt-0.5 leading-relaxed">
                  Always hold cross-script alias transliteration, missing watchlist DOB, or
                  Judge/Evaluate disagreement. Locked by compliance policy.
                </p>
              </div>
              <div
                role="switch"
                aria-checked="true"
                aria-disabled="true"
                aria-label="Zero unsafe clearance guard locked on"
                className="w-11 h-6 rounded-control bg-accent p-0.5 flex items-center justify-end shrink-0 mt-0.5 border border-accent-line/30"
              >
                <span
                  className="w-5 h-5 rounded-full bg-page block"
                  style={{ boxShadow: 'var(--shadow-thumb)' }}
                />
              </div>
            </div>
          </div>

          {savedNotice && (
            <div className="rounded-panel bg-success-tint px-4 py-3 text-sm text-success-text space-y-1">
              <div className="inline-flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{savedNotice}</span>
              </div>
              {lastChanges.length > 0 && (
                <div className="text-xs font-mono-tabular pt-1">
                  {lastChanges.map((ch) => (
                    <div key={ch.id}>
                      {ch.id}: {ch.from} → {ch.to}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
