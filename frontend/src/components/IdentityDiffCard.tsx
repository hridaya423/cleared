import { CheckCircle2, AlertTriangle, PauseCircle } from 'lucide-react';
import type { CaseDetail } from '../types';

interface IdentityDiffCardProps {
  caseData: CaseDetail;
}

function getDobComparison(customerDob: string, listedDob: string) {
  const missing =
    !listedDob ||
    listedDob.toLowerCase().includes('not listed') ||
    listedDob.toLowerCase().includes('unknown');
  if (missing) {
    return {
      status: 'warn' as const,
      summary: 'Watchlist entry has no date of birth, so the system held this payment for a human check.',
    };
  }
  const cy = parseInt(customerDob.slice(0, 4), 10);
  const ly = parseInt(listedDob.slice(0, 4), 10);
  if (!Number.isNaN(cy) && !Number.isNaN(ly)) {
    const gap = Math.abs(cy - ly);
    if (gap >= 10) {
      return {
        status: 'clean' as const,
        summary: `${gap}-year age difference rules out the watchlist person.`,
      };
    }
    if (customerDob === listedDob) {
      return {
        status: 'danger' as const,
        summary: 'Same date of birth as the watchlist entry.',
      };
    }
  }
  return {
    status: 'warn' as const,
    summary: 'Birth year overlaps the watchlist entry and needs an officer check.',
  };
}

export function IdentityDiffCard({ caseData }: IdentityDiffCardProps) {
  const hit = caseData.watchlist_hit;
  const dobCheck = getDobComparison(caseData.customer_dob, hit.listed_dob);
  const isScriptTrap =
    caseData.policy.reason_code.includes('TRANSLITERATION') ||
    hit.match_type.toLowerCase().includes('transliteration') ||
    hit.match_type.toLowerCase().includes('cyrillic');
  const isPayeeClusterHit =
    caseData.recommended_action === 'BLOCK' &&
    !isScriptTrap &&
    (hit.match_type.toLowerCase().includes('beneficial') ||
      hit.match_type.toLowerCase().includes('address') ||
      hit.match_type.toLowerCase().includes('entity') ||
      hit.match_type.toLowerCase().includes('mule'));

  const verdictText = isScriptTrap
    ? 'Cross-script name match (Arabic or Cyrillic). Always held for human review.'
    : isPayeeClusterHit
    ? `${caseData.customer_name} is verified clean, but payee ${caseData.counterparty} links to a blocked mule cluster.`
    : dobCheck.summary;

  const isDanger = isScriptTrap || caseData.recommended_action === 'BLOCK';
  const isClean = !isDanger && dobCheck.status === 'clean';

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[17px] font-semibold text-fg leading-tight">
          Identity comparison
        </h2>
        <span className="font-mono-tabular text-xs text-fg-3">{hit.hit_id}</span>
      </div>

      <div className="rounded-panel bg-surface overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-line">
          {/* Customer Column */}
          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-fg-3">Customer (verified ID)</span>
              <span className="inline-flex items-center gap-1 font-medium text-success-text">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Passport</span>
              </span>
            </div>

            <div className="text-[16px] font-semibold text-fg">{caseData.customer_name}</div>

            <dl className="divide-y divide-line text-xs">
              <div className="py-2 flex justify-between gap-3">
                <dt className="text-fg-3">Date of birth</dt>
                <dd className="font-mono-tabular font-medium text-fg">{caseData.customer_dob}</dd>
              </div>
              <div className="py-2 flex justify-between gap-3">
                <dt className="text-fg-3">Location</dt>
                <dd className="font-medium text-fg">{caseData.customer_city}</dd>
              </div>
              <div className="py-2 flex justify-between gap-3">
                <dt className="text-fg-3">Paying</dt>
                <dd className="font-medium text-fg text-right">{caseData.counterparty}</dd>
              </div>
            </dl>
          </div>

          {/* Watchlist Column */}
          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-fg-3">Watchlist match</span>
              <span className="text-fg-2 truncate">{hit.list_source}</span>
            </div>

            <div className="text-[16px] font-semibold text-fg">{hit.listed_name}</div>

            <dl className="divide-y divide-line text-xs">
              <div className="py-2 flex justify-between gap-3">
                <dt className="text-fg-3">Listed DOB</dt>
                <dd
                  className={`font-mono-tabular font-medium ${
                    dobCheck.status === 'warn'
                      ? 'text-warn-text'
                      : dobCheck.status === 'danger'
                      ? 'text-danger-text'
                      : 'text-success-text'
                  }`}
                >
                  {hit.listed_dob}
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-3">
                <dt className="text-fg-3">Matched on</dt>
                <dd className="font-medium text-fg text-right">{hit.match_type}</dd>
              </div>
              <div className="py-2 flex justify-between gap-3">
                <dt className="text-fg-3">Result</dt>
                <dd className="font-medium text-fg">
                  {isDanger ? 'Escalated' : isClean ? 'Ruled out' : 'Needs review'}
                </dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Single crisp takeaway footer */}
        <div
          className={`px-5 py-3 border-t border-line flex items-center gap-2.5 text-sm ${
            isDanger
              ? 'bg-danger-tint text-danger-text'
              : isClean
              ? 'bg-success-tint text-success-text'
              : 'bg-warn-tint text-warn-text'
          }`}
        >
          {isDanger ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : isClean ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <PauseCircle className="w-4 h-4 shrink-0" />
          )}
          <span className="font-medium">{verdictText}</span>
        </div>
      </div>
    </section>
  );
}
