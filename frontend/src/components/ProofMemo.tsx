import type { CaseDetail } from '../types';

interface ProofMemoProps {
  caseData: CaseDetail;
  activeEvidenceId: string | null;
  onSelectCitation: (id: string) => void;
}

export function ProofMemo({ caseData, activeEvidenceId, onSelectCitation }: ProofMemoProps) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[17px] font-semibold text-fg leading-tight">Case notes</h2>
        <span className="text-xs text-fg-3 tabular-nums">
          {caseData.evidence.length} verified records
        </span>
      </div>

      <div className="rounded-panel bg-surface p-5 space-y-3">
        {caseData.memo_segments.map((seg, idx) => (
          <p key={idx} className="text-sm text-fg leading-relaxed max-w-[66ch]">
            {seg.text}{' '}
            <span className="inline-flex flex-wrap gap-1.5 align-baseline ml-1">
              {seg.citations.map((cid) => {
                const active = activeEvidenceId === cid;
                return (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => onSelectCitation(cid)}
                    className={`px-2 py-0.5 rounded-control font-mono-tabular text-xs font-medium cursor-pointer transition-colors ${
                      active
                        ? 'bg-accent-wash text-fg ring-1 ring-accent-line'
                        : 'bg-page text-fg-2 hover:bg-surface-2 hover:text-fg'
                    }`}
                  >
                    {cid}
                  </button>
                );
              })}
            </span>
          </p>
        ))}
      </div>
    </section>
  );
}
