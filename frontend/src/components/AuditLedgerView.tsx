import { useEffect, useState } from 'react';
import { ShieldCheck, AlertTriangle, RefreshCw, ArrowUpRight } from 'lucide-react';
import type { AuditEvent, AuditVerification } from '../types';
import { fetchAuditLog, verifyAuditLog } from '../api';

interface AuditLedgerViewProps {
  onOpenCase: (caseId: string) => void;
}

function roleBadgeCls(role: string) {
  switch (role) {
    case 'MLRO':
      return 'bg-accent-wash text-fg ring-1 ring-accent-line';
    case 'ANALYST':
      return 'bg-warn-tint text-warn-text';
    case 'AUDITOR':
      return 'bg-surface-2 text-fg';
    default:
      return 'bg-success-tint text-success-text';
  }
}

export function AuditLedgerView({ onOpenCase }: AuditLedgerViewProps) {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [verification, setVerification] = useState<AuditVerification | null>(null);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetchAuditLog(80);
      setEvents(res.events);
      setVerification(res.verification);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleVerify = async () => {
    setVerifying(true);
    try {
      const res = await verifyAuditLog();
      setVerification(res);
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="max-w-[1040px] mx-auto px-8 py-7 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-[-0.015em] text-fg leading-tight">
            Audit ledger
          </h1>
          <p className="text-sm text-fg-2 mt-1">
            Append-only SQLite event log chained with SHA-256 digests across every screening,
            handoff, policy edit, and officer signature.
          </p>
        </div>

        <button
          type="button"
          onClick={handleVerify}
          disabled={verifying}
          className="h-9 px-4 rounded-control glow glow-accent bg-accent text-on-accent text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${verifying ? 'animate-spin' : ''}`} />
          <span>{verifying ? 'Verifying…' : 'Verify hash chain'}</span>
        </button>
      </div>

      {/* Cryptographic Chain Status Banner */}
      {verification && (
        <div
          className={`rounded-panel px-5 py-4 flex flex-wrap items-center justify-between gap-4 ${
            verification.valid
              ? 'bg-success-tint text-success-text'
              : 'bg-danger-tint text-danger-text'
          }`}
        >
          <div className="flex items-center gap-2.5 text-sm font-medium">
            {verification.valid ? (
              <ShieldCheck className="w-5 h-5 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 shrink-0" />
            )}
            <span>
              {verification.valid
                ? `Hash chain intact · ${verification.checked_entries} entries verified`
                : `Integrity error at #${verification.broken_at_seq}: ${verification.reason}`}
            </span>
          </div>
          {verification.head_hash && (
            <span className="font-mono-tabular text-xs opacity-90">
              Head {verification.head_hash.slice(0, 22)}…
            </span>
          )}
        </div>
      )}

      {/* Clean Enterprise Ledger Table */}
      <div className="rounded-panel border border-line bg-page overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-line text-xs text-fg-3 font-medium">
                <th className="py-3 px-4 w-12">#</th>
                <th className="py-3 px-4 w-44">Time (UTC)</th>
                <th className="py-3 px-4 w-44">Actor & role</th>
                <th className="py-3 px-4">Event</th>
                <th className="py-3 px-4 w-44 text-right">SHA-256 digest</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {loading && events.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-fg-3 text-sm">
                    Loading ledger…
                  </td>
                </tr>
              ) : (
                events.map((ev) => (
                  <tr key={ev.seq} className="hover:bg-surface/60 transition-colors align-top">
                    <td className="py-3 px-4 font-mono-tabular text-xs text-fg-3">{ev.seq}</td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-fg-2 whitespace-nowrap">
                      {ev.timestamp.replace(' UTC', '')}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-medium text-fg">{ev.actor}</span>
                        <span
                          className={`px-2 py-0.5 rounded-control text-[10.5px] font-medium ${roleBadgeCls(
                            ev.role
                          )}`}
                        >
                          {ev.role}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-sm text-fg leading-snug">{ev.summary}</div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="font-mono-tabular text-[11px] text-fg-3">
                          {ev.action}
                        </span>
                        {ev.case_id && (
                          <button
                            type="button"
                            onClick={() => onOpenCase(ev.case_id!)}
                            className="inline-flex items-center gap-0.5 font-mono-tabular text-[11px] font-medium text-fg hover:underline cursor-pointer"
                          >
                            <span>{ev.case_id}</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-[11px] text-fg-3 whitespace-nowrap">
                      <div>{ev.entry_hash.slice(0, 18)}…</div>
                      <div className="text-[10px] opacity-70">
                        prev {ev.prev_hash.slice(7, 15)}…
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
