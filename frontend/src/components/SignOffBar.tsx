import { useEffect, useState } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  FileText,
  X,
  Printer,
  Check,
  Download,
  RotateCcw,
  ArrowRight,
  PauseCircle,
  AlertTriangle,
  Send,
  Lock,
} from 'lucide-react';
import type { CaseDetail, PolicyConfig, RoleProfile } from '../types';
import { formatGBP } from '../api';

interface SignOffBarProps {
  caseData: CaseDetail;
  policy: PolicyConfig;
  roleProfile: RoleProfile;
  onSignOff: (decision: 'UNFREEZE' | 'BLOCK', initials: string, note: string) => Promise<void>;
  onEscalate: (note: string) => Promise<void>;
  onReset: () => Promise<void>;
  onOpenAuditLedger: () => void;
  submitting: boolean;
}

export function SignOffBar({
  caseData,
  policy,
  roleProfile,
  onSignOff,
  onEscalate,
  onReset,
  onOpenAuditLedger,
  submitting,
}: SignOffBarProps) {
  const [initials, setInitials] = useState(roleProfile.initials);
  const [note, setNote] = useState('');
  const [escalationNote, setEscalationNote] = useState('');
  const [showCert, setShowCert] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setInitials(roleProfile.initials);
  }, [roleProfile.initials]);

  const isPendingHuman = caseData.status === 'NEEDS_HUMAN_SIGN_OFF';
  const signoff = caseData.signoff;
  const recommendBlock = caseData.recommended_action === 'BLOCK';

  const requiresMlro =
    caseData.amount_gbp > policy.auto_clear_limit_gbp ||
    caseData.policy.risk_score >= 0.5 ||
    recommendBlock;

  const isAuditor = roleProfile.role === 'AUDITOR';
  const isAnalystRestricted = roleProfile.role === 'ANALYST' && requiresMlro;

  const buildAuditPayload = () => ({
    case_id: caseData.id,
    customer: caseData.customer_name,
    counterparty: caseData.counterparty,
    amount_gbp: caseData.amount_gbp,
    payment_rail: caseData.payment_rail,
    status: caseData.status,
    escalation: caseData.escalation,
    signoff: caseData.signoff,
    citations: caseData.evidence.map((e) => e.id),
  });

  const copyAuditJson = () => {
    navigator.clipboard?.writeText(JSON.stringify(buildAuditPayload(), null, 2));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const downloadAuditJson = () => {
    const blob = new Blob([JSON.stringify(buildAuditPayload(), null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${caseData.id}-audit-packet.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 className="text-[17px] font-semibold text-fg leading-tight">
              {isPendingHuman ? 'Decision & handoff' : 'Signed receipt'}
            </h2>
            <span className="px-2.5 py-0.5 rounded-control bg-surface-2 text-xs font-medium text-fg-2">
              Acting as {roleProfile.name} ({roleProfile.label})
            </span>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={`/api/cases/${encodeURIComponent(caseData.id)}/sar-report`}
              target="_blank"
              rel="noreferrer"
              className="h-7 px-3 rounded-control bg-surface-2 hover:bg-surface-3 text-fg text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <Printer className="w-3.5 h-3.5 text-fg-2" />
              <span>UK NCA SAR PDF</span>
            </a>
            {signoff && (
              <span className="font-mono-tabular text-xs text-fg-3">{signoff.audit_hash}</span>
            )}
          </div>
        </div>

        <div className="rounded-panel border border-line bg-surface p-5 space-y-5">
          {/* Compact handoff strip */}
          {caseData.handoff_chain && caseData.handoff_chain.length > 0 && (
            <div className="pb-4 border-b border-line flex flex-wrap items-center gap-1.5">
              {caseData.handoff_chain.map((stage, i) => (
                <div key={`${stage.stage}-${i}`} className="inline-flex items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-control text-xs font-medium ${
                      stage.state === 'flag'
                        ? 'bg-danger-tint text-danger-text'
                        : stage.state === 'hold'
                        ? 'bg-warn-tint text-warn-text'
                        : stage.state === 'awaiting'
                        ? 'bg-accent-wash text-fg ring-1 ring-accent-line'
                        : 'bg-page text-fg'
                    }`}
                  >
                    {stage.state === 'flag' ? (
                      <AlertTriangle className="w-3 h-3" />
                    ) : stage.state === 'hold' || stage.state === 'awaiting' ? (
                      <PauseCircle className="w-3 h-3" />
                    ) : (
                      <CheckCircle2 className="w-3 h-3 text-success" />
                    )}
                    <span>{stage.stage}</span>
                  </span>
                  {i < caseData.handoff_chain.length - 1 && (
                    <ArrowRight className="w-3.5 h-3.5 text-fg-3 shrink-0" />
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Dual-control Analyst -> MLRO Handoff Note (when escalated) */}
          {caseData.escalation && (
            <div className="rounded-field bg-page border border-line px-4 py-3 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-fg">
                  Escalated by {caseData.escalation.escalated_by} ({caseData.escalation.from_role})
                  {' → '}
                  {caseData.escalation.to_role}
                </span>
                <span className="font-mono-tabular text-fg-3">
                  {caseData.escalation.escalated_at}
                </span>
              </div>
              <p className="text-sm text-fg-2 leading-relaxed">{caseData.escalation.note}</p>
            </div>
          )}

          {/* Decision title */}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="text-[18px] font-semibold text-fg leading-snug">
                {isPendingHuman
                  ? recommendBlock
                    ? `Freeze ${formatGBP(caseData.amount_gbp)} to ${caseData.counterparty}`
                    : `Release ${formatGBP(caseData.amount_gbp)} to ${caseData.counterparty}`
                  : signoff?.decision === 'BLOCK'
                  ? `Frozen ${formatGBP(caseData.amount_gbp)} to ${caseData.counterparty}`
                  : `Released ${formatGBP(caseData.amount_gbp)} to ${caseData.counterparty}`}
              </div>
              <p className="text-sm text-fg-2">
                {isPendingHuman
                  ? isAuditor
                    ? 'Separation of duties active. Auditors verify records and policy rules, not payment approvals.'
                    : isAnalystRestricted
                    ? `Exceeds Tier 1 Analyst authority (${formatGBP(policy.auto_clear_limit_gbp)} cap or flagged risk). Add handoff findings and escalate to Senior MLRO.`
                    : recommendBlock
                    ? 'Funds remain paused and a UK NCA SAR packet is logged to the SHA-256 audit chain.'
                    : 'Funds release immediately and the decision is chained into the SHA-256 audit log.'
                  : signoff
                  ? `Signed by ${signoff.signed_by} · ${signoff.signed_at}`
                  : null}
              </p>
            </div>

            {signoff && (
              <span
                className={`animate-receipt px-3 py-1 rounded-control text-xs font-medium shrink-0 ${
                  signoff.decision === 'BLOCK'
                    ? 'bg-danger-tint text-danger-text'
                    : 'bg-success-tint text-success-text'
                }`}
              >
                {signoff.decision === 'BLOCK' ? 'Frozen' : 'Released'}
              </span>
            )}
          </div>

          {/* Role-enforced Action Area */}
          {isPendingHuman ? (
            isAuditor ? (
              <div className="rounded-field bg-page border border-line px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-fg-2">
                  <Lock className="w-4 h-4 text-fg-3" />
                  <span>Read-only mode · Switch role to Analyst or MLRO in the top bar to act</span>
                </span>
                <button
                  type="button"
                  onClick={onOpenAuditLedger}
                  className="h-8 px-3.5 rounded-control bg-surface-2 hover:bg-surface-3 text-fg text-xs font-medium cursor-pointer transition-colors"
                >
                  Open audit ledger
                </button>
              </div>
            ) : isAnalystRestricted ? (
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="escalation-note"
                    className="block text-xs font-medium text-fg-2 mb-1.5"
                  >
                    Analyst handoff note for Senior MLRO
                  </label>
                  <input
                    id="escalation-note"
                    type="text"
                    value={escalationNote}
                    onChange={(e) => setEscalationNote(e.target.value)}
                    placeholder="Summarize key findings for MLRO dual-control review"
                    className="w-full h-10 px-3.5 rounded-field border border-line-strong bg-page text-sm text-fg placeholder:text-fg-3"
                  />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-fg-3">
                    Logged to SHA-256 audit ledger under {roleProfile.name}
                  </span>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={async () => {
                      const msg =
                        escalationNote.trim() ||
                        `Reviewed ${caseData.id} (${formatGBP(caseData.amount_gbp)}) and escalated for Senior MLRO sign-off.`;
                      await onEscalate(msg);
                      setEscalationNote('');
                    }}
                    className="glow glow-accent h-10 px-5 rounded-control bg-accent text-on-accent disabled:bg-surface-2 disabled:text-fg-disabled text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>{caseData.escalation ? 'Update MLRO handoff' : 'Escalate to MLRO'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-[130px_1fr] gap-3">
                  <div>
                    <label
                      htmlFor="officer-initials"
                      className="block text-xs font-medium text-fg-2 mb-1.5"
                    >
                      Initials
                    </label>
                    <input
                      id="officer-initials"
                      type="text"
                      value={initials}
                      onChange={(e) => setInitials(e.target.value)}
                      maxLength={12}
                      className="w-full h-10 px-3 rounded-field border border-line-strong bg-page font-mono-tabular text-sm font-medium text-fg"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="signoff-note"
                      className="block text-xs font-medium text-fg-2 mb-1.5"
                    >
                      Audit note (optional)
                    </label>
                    <input
                      id="signoff-note"
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Recorded in the immutable SHA-256 ledger"
                      className="w-full h-10 px-3.5 rounded-field border border-line-strong bg-page text-sm text-fg placeholder:text-fg-3"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  {recommendBlock ? (
                    <>
                      <button
                        type="button"
                        disabled={submitting || !initials.trim()}
                        onClick={() => onSignOff('UNFREEZE', initials, note)}
                        className="h-10 px-4 rounded-control bg-surface-2 hover:bg-surface-3 disabled:text-fg-disabled text-fg text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <CheckCircle2 className="w-4 h-4 text-success" />
                        <span>Release payment</span>
                      </button>

                      <button
                        type="button"
                        disabled={submitting || !initials.trim()}
                        onClick={() => onSignOff('BLOCK', initials, note)}
                        className="glow glow-accent h-10 px-5 rounded-control bg-accent text-on-accent disabled:bg-surface-2 disabled:text-fg-disabled text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ShieldAlert className="w-4 h-4" />
                        <span>Freeze payment</span>
                      </button>
                    </>
                  ) : (
                    <>
                      {roleProfile.role === 'MLRO' && (
                        <button
                          type="button"
                          disabled={submitting || !initials.trim()}
                          onClick={() => onSignOff('BLOCK', initials, note)}
                          className="h-10 px-4 rounded-control bg-surface-2 hover:bg-surface-3 disabled:text-fg-disabled text-fg text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <ShieldAlert className="w-4 h-4 text-danger" />
                          <span>Freeze payment</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={submitting || !initials.trim()}
                        onClick={() => onSignOff('UNFREEZE', initials, note)}
                        className="glow glow-accent h-10 px-5 rounded-control bg-accent text-on-accent disabled:bg-surface-2 disabled:text-fg-disabled text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Release payment</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            )
          ) : signoff ? (
            <div className="space-y-4">
              {signoff.note && (
                <p className="text-sm text-fg-2 bg-page border border-line px-4 py-3 rounded-field">
                  {signoff.note}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCert(true)}
                    className="h-9 px-4 rounded-control bg-ink hover:bg-ink-hover text-fg-inverse text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>View certificate</span>
                  </button>

                  <a
                    href={`/api/cases/${encodeURIComponent(caseData.id)}/sar-report`}
                    target="_blank"
                    rel="noreferrer"
                    className="h-9 px-3.5 rounded-control bg-page hover:bg-surface-2 border border-line text-fg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>UK NCA SAR PDF</span>
                  </a>

                  <button
                    type="button"
                    onClick={downloadAuditJson}
                    className="h-9 px-3.5 rounded-control bg-page hover:bg-surface-2 border border-line text-fg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export JSON</span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenAuditLedger}
                    className="h-9 px-3.5 rounded-control bg-page hover:bg-surface-2 border border-line text-fg text-xs font-medium cursor-pointer transition-colors"
                  >
                    Verify in ledger
                  </button>
                </div>

                {signoff.mode !== 'AUTO_POLICY' && !isAuditor && (
                  <button
                    type="button"
                    onClick={onReset}
                    className="h-9 px-3.5 rounded-control bg-surface-2 hover:bg-surface-3 text-fg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Undo</span>
                  </button>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* Audit Certificate Dialog */}
      {showCert && signoff && (
        <div
          className="fixed inset-0 z-40 bg-scrim flex items-center justify-center p-4"
          onClick={() => setShowCert(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Audit certificate"
            className="w-full max-w-[520px] bg-raised rounded-sheet shadow-overlay overflow-hidden animate-receipt"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 pt-6 pb-4 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-[20px] font-semibold text-fg leading-tight">
                  Audit certificate
                </h2>
                <p className="text-xs text-fg-3 mt-1 font-mono-tabular">
                  {caseData.id} · {formatGBP(caseData.amount_gbp)} · {caseData.payment_rail}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close certificate"
                onClick={() => setShowCert(false)}
                className="w-8 h-8 rounded-control bg-surface-2 hover:bg-surface-3 text-fg flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 pb-6 space-y-4">
              <div className="flex items-center justify-between gap-4 p-4 rounded-panel bg-surface">
                <div className="text-sm font-semibold text-fg">
                  {caseData.customer_name} → {caseData.counterparty}
                </div>
                <span
                  className={`px-3 py-1 rounded-control text-xs font-medium shrink-0 ${
                    signoff.decision === 'BLOCK'
                      ? 'bg-danger-tint text-danger-text'
                      : 'bg-success-tint text-success-text'
                  }`}
                >
                  {signoff.decision === 'BLOCK' ? 'Frozen' : 'Released'}
                </span>
              </div>

              <div className="rounded-panel bg-surface divide-y divide-line text-sm">
                <div className="px-4 py-2.5 flex justify-between gap-4">
                  <span className="text-fg-3">Signed by</span>
                  <span className="font-medium text-fg">{signoff.signed_by}</span>
                </div>
                {caseData.escalation && (
                  <div className="px-4 py-2.5 flex justify-between gap-4">
                    <span className="text-fg-3">Escalated by</span>
                    <span className="font-medium text-fg">
                      {caseData.escalation.escalated_by} ({caseData.escalation.from_role})
                    </span>
                  </div>
                )}
                <div className="px-4 py-2.5 flex justify-between gap-4">
                  <span className="text-fg-3">Timestamp</span>
                  <span className="font-mono-tabular text-xs text-fg">{signoff.signed_at}</span>
                </div>
                <div className="px-4 py-2.5 flex justify-between gap-4">
                  <span className="text-fg-3">Records</span>
                  <span className="font-mono-tabular text-xs text-fg text-right">
                    {caseData.evidence.map((e) => e.id).join(', ')}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex justify-between gap-4">
                  <span className="text-fg-3">SHA-256 chain</span>
                  <span className="font-mono-tabular text-xs text-fg">{signoff.audit_hash}</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={copyAuditJson}
                  className="h-9 px-4 rounded-control bg-surface-2 hover:bg-surface-3 text-fg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-success" /> : null}
                  <span>{copied ? 'Copied' : 'Copy JSON'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-9 px-4 rounded-control bg-ink hover:bg-ink-hover text-fg-inverse text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print PDF</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
