import type { CaseDetail } from '../types';

function copTone(result: string) {
  const r = result.toLowerCase();
  if (r === 'match') return 'text-success-text';
  if (r.startsWith('no match')) return 'text-danger-text';
  return 'text-warn-text';
}

export function PaymentDetails({ caseData }: { caseData: CaseDetail }) {
  const rows: Array<{ label: string; value: string; mono?: boolean; tone?: string }> = [
    { label: 'From', value: `${caseData.customer_name} ${caseData.sender_account ?? ''}`.trim() },
    { label: 'To', value: caseData.payee_account ?? caseData.sort_code, mono: true },
    { label: 'Reference', value: caseData.payment_reference ?? '—', mono: true },
    {
      label: 'Confirmation of Payee',
      value: caseData.cop_result ?? '—',
      tone: caseData.cop_result ? copTone(caseData.cop_result) : undefined,
    },
    { label: 'Channel', value: `${caseData.payment_rail} · ${caseData.channel ?? 'Online'}` },
    { label: 'Held at', value: caseData.held_at ? `${caseData.held_at} today` : '—', mono: true },
  ];

  return (
    <dl className="grid grid-cols-2 lg:grid-cols-3 rounded-panel border border-line overflow-hidden bg-page">
      {rows.map((r) => (
        <div key={r.label} className="px-4 py-3 border-b border-r border-line -mb-px -mr-px min-w-0">
          <dt className="text-xs text-fg-3">{r.label}</dt>
          <dd
            className={`mt-0.5 text-sm font-medium truncate ${r.mono ? 'font-mono-tabular' : ''} ${r.tone ?? 'text-fg'}`}
            title={r.value}
          >
            {r.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
