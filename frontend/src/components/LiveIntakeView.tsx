import { useState, type FormEvent, type ChangeEvent } from 'react';
import {
  Search,
  Upload,
  Loader2,
  ArrowRight,
  CheckCircle2,
  PauseCircle,
  Building2,
  Webhook,
  Copy,
  Check,
  FileSpreadsheet,
} from 'lucide-react';
import type {
  BatchCsvResponse,
  CaseDetail,
  PaymentWebhookResponse,
  RoleProfile,
} from '../types';
import {
  firePaymentWebhook,
  formatGBP,
  ingestBatchCsv,
  ingestLiveCase,
} from '../api';

interface LiveIntakeViewProps {
  roleProfile: RoleProfile;
  onCaseCreated: (created: CaseDetail) => Promise<void>;
  onBatchCompleted: () => Promise<void>;
  onOpenCase: (caseId: string) => void;
}

type IntakeTab = 'single' | 'csv' | 'webhook';

const PRESETS = [
  { label: 'Monzo Bank (£3,400)', customer: 'Oliver Bennett', dob: '1988-05-14', company: 'Monzo Bank', amount: 3400 },
  { label: 'Seamflow (£4,500)', customer: 'Hridya Agrawal', dob: '1999-07-10', company: 'Seamflow', amount: 4500 },
  { label: 'Сбербанк · Cyrillic OFAC (£14,200)', customer: 'Daniel Brooks', dob: '1981-03-11', company: 'Сбербанк', amount: 14200 },
  { label: 'Revolut Ltd (£7,800)', customer: 'Clara Hughes', dob: '1991-09-22', company: 'Revolut', amount: 7800 },
];

const SAMPLE_CSV = `customer_name,counterparty,amount_gbp,customer_dob
Amelia Wright,Monzo Bank,2850,1992-03-19
Marcus Chen,Sberbank of Russia,15400,1983-11-02
Sofia Patel,Revolut Ltd,4100,1990-08-25`;

export function LiveIntakeView({
  roleProfile,
  onCaseCreated,
  onBatchCompleted,
  onOpenCase,
}: LiveIntakeViewProps) {
  const [tab, setTab] = useState<IntakeTab>('single');

  // Single live screen state
  const [customerName, setCustomerName] = useState('Oliver Bennett');
  const [customerDob, setCustomerDob] = useState('1988-05-14');
  const [counterparty, setCounterparty] = useState('Monzo Bank');
  const [amountStr, setAmountStr] = useState('3400');
  const [submitting, setSubmitting] = useState(false);
  const [createdCase, setCreatedCase] = useState<CaseDetail | null>(null);

  // Batch CSV state
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [runningBatch, setRunningBatch] = useState(false);
  const [batchResult, setBatchResult] = useState<BatchCsvResponse | null>(null);

  // Payment rail webhook state
  const [rail, setRail] = useState('UK Faster Payments');
  const [whSender, setWhSender] = useState('Eleanor Vance');
  const [whBeneficiary, setWhBeneficiary] = useState('Monzo Bank');
  const [whAmount, setWhAmount] = useState('4800');
  const [whFiring, setWhFiring] = useState(false);
  const [whResult, setWhResult] = useState<PaymentWebhookResponse | null>(null);
  const [copiedCurl, setCopiedCurl] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const handleSubmitLive = async (e: FormEvent) => {
    e.preventDefault();
    if (!counterparty.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await ingestLiveCase({
        customer_name: customerName.trim() || 'Oliver Bennett',
        customer_dob: customerDob.trim() || '1988-05-14',
        counterparty: counterparty.trim(),
        amount_gbp: Math.max(1, parseInt(amountStr.replace(/[^0-9]/g, ''), 10) || 3400),
        actor_name: roleProfile.name,
        role: roleProfile.role,
      });
      setCreatedCase(res.case);
      await onCaseCreated(res.case);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Live screening failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
  };

  const handleRunBatch = async () => {
    if (!csvText.trim() || runningBatch) return;
    setRunningBatch(true);
    setError(null);
    try {
      const res = await ingestBatchCsv({
        csv_text: csvText,
        actor_name: roleProfile.name,
        role: roleProfile.role,
      });
      setBatchResult(res);
      await onBatchCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV batch failed');
    } finally {
      setRunningBatch(false);
    }
  };

  const webhookPayloadObj = {
    event_id: 'evt_fps_992841',
    rail,
    sender_name: whSender,
    sender_dob: '1987-04-18',
    beneficiary_name: whBeneficiary,
    amount_gbp: Math.max(1, parseInt(whAmount.replace(/[^0-9]/g, ''), 10) || 4800),
    reference: 'INV-2026-441',
  };

  const curlSnippet = `curl -X POST ${window.location.origin}/api/v1/webhooks/payment-hold \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify(webhookPayloadObj)}'`;

  const handleFireWebhook = async () => {
    if (whFiring) return;
    setWhFiring(true);
    setError(null);
    try {
      const res = await firePaymentWebhook(webhookPayloadObj);
      setWhResult(res);
      await onBatchCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Webhook failed');
    } finally {
      setWhFiring(false);
    }
  };

  return (
    <div className="max-w-[960px] mx-auto px-8 py-7 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-[-0.015em] text-fg leading-tight">
            Live payment screening
          </h1>
          <p className="text-sm text-fg-2 mt-1 max-w-[62ch]">
            Runs a live 2-hop UK Companies House crawl (company, live officers, and their other UK directorships),
            screens cross-script OFAC / HMT sanctions, and scores risk through Modal.
          </p>
        </div>

        {/* Clean Segmented Mode Switch */}
        <div className="inline-flex items-center bg-surface p-1 rounded-control border border-line">
          {(
            [
              { key: 'single', label: 'Single payment', icon: Search },
              { key: 'csv', label: 'Batch CSV', icon: FileSpreadsheet },
              { key: 'webhook', label: 'Rail webhook', icon: Webhook },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`h-8 px-3.5 rounded-control text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active ? 'bg-page text-fg shadow-card' : 'text-fg-2 hover:text-fg'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-field bg-danger-tint text-danger-text text-sm">
          {error}
        </div>
      )}

      {/* TAB 1: SINGLE LIVE 2-HOP PAYMENT SCREEN */}
      {tab === 'single' && (
        <section className="rounded-panel border border-line bg-page p-6 space-y-5 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[16px] font-semibold text-fg">Screen live & build 2-hop entity graph</h2>
            <span className="inline-flex items-center gap-1.5 text-xs text-success-text font-medium">
              <Building2 className="w-3.5 h-3.5" />
              <span>UK Companies House 2-hop live</span>
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setCustomerName(p.customer);
                  setCustomerDob(p.dob);
                  setCounterparty(p.company);
                  setAmountStr(String(p.amount));
                }}
                className="h-7 px-3 rounded-control bg-surface hover:bg-surface-2 text-xs text-fg-2 hover:text-fg cursor-pointer transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmitLive} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-fg-2 mb-1.5">Customer name</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-field border border-line-strong bg-field text-sm text-fg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-fg-2 mb-1.5">Customer DOB</label>
                <input
                  type="text"
                  value={customerDob}
                  onChange={(e) => setCustomerDob(e.target.value)}
                  placeholder="YYYY-MM-DD"
                  className="w-full h-10 px-3.5 rounded-field border border-line-strong bg-field font-mono-tabular text-sm text-fg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[1fr_160px] gap-3.5">
              <div>
                <label className="block text-xs font-medium text-fg-2 mb-1.5">
                  UK company or payee (Latin, Arabic, or Cyrillic)
                </label>
                <input
                  type="text"
                  required
                  value={counterparty}
                  onChange={(e) => setCounterparty(e.target.value)}
                  placeholder="e.g. Monzo Bank, Seamflow, Сбербанк"
                  className="w-full h-10 px-3.5 rounded-field border border-line-strong bg-field text-sm text-fg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-fg-2 mb-1.5">Amount (£)</label>
                <input
                  type="number"
                  min={1}
                  max={5000000}
                  value={amountStr}
                  onChange={(e) => setAmountStr(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-field border border-line-strong bg-field font-mono-tabular text-sm text-fg"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || counterparty.trim().length < 2}
              className="h-10 px-6 rounded-control glow glow-accent bg-accent text-on-accent disabled:bg-surface-2 disabled:text-fg-disabled text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>
                {submitting ? 'Crawling 2-hop UK registry & OFAC…' : 'Screen live & create case'}
              </span>
            </button>
          </form>

          {createdCase && (
            <div className="rounded-field bg-surface border border-line p-4 space-y-3 animate-receipt">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-xs text-fg-3">{createdCase.id}</span>
                    <span
                      className={`px-2 py-0.5 rounded-control text-xs font-medium ${
                        createdCase.status === 'AUTO_CLEARED'
                          ? 'bg-success-tint text-success-text'
                          : 'bg-warn-tint text-warn-text'
                      }`}
                    >
                      {createdCase.status === 'AUTO_CLEARED' ? 'Cleared' : 'Needs review'}
                    </span>
                    <span className="font-mono-tabular text-xs text-fg-3">
                      {createdCase.graph.commit?.nodes.length ?? 0} live entities mapped
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-fg mt-1">
                    {createdCase.customer_name} → {createdCase.counterparty} (
                    {formatGBP(createdCase.amount_gbp)})
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenCase(createdCase.id)}
                  className="h-8 px-4 rounded-control bg-ink hover:bg-ink-hover text-fg-inverse text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <span>Open entity graph</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-xs text-fg-2 leading-relaxed">{createdCase.headline_finding}</p>
            </div>
          )}
        </section>
      )}

      {/* TAB 2: PARALLEL BATCH CSV SCREENING */}
      {tab === 'csv' && (
        <section className="rounded-panel border border-line bg-page p-6 space-y-4 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-semibold text-fg">Parallel batch CSV screening</h2>
              <p className="text-xs text-fg-3 mt-0.5">
                Screens up to 8 payments concurrently across 2-hop UK Companies House, OFAC/HMT, and Modal risk scoring.
              </p>
            </div>
            <label className="h-8 px-3.5 rounded-control bg-surface-2 hover:bg-surface-3 text-fg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5" />
              <span>Upload .csv</span>
              <input type="file" accept=".csv,text/csv" onChange={handleFileChange} className="hidden" />
            </label>
          </div>

          <textarea
            rows={6}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            aria-label="CSV payment batch"
            className="w-full p-3.5 rounded-field border border-line-strong bg-field font-mono-tabular text-xs text-fg leading-relaxed resize-y"
          />

          <button
            type="button"
            disabled={runningBatch || !csvText.trim()}
            onClick={handleRunBatch}
            className="h-10 px-6 rounded-control glow glow-accent bg-accent text-on-accent disabled:bg-surface-2 disabled:text-fg-disabled text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {runningBatch ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            <span>{runningBatch ? 'Screening batch in parallel…' : 'Screen CSV batch'}</span>
          </button>

          {batchResult && (
            <div className="rounded-field bg-surface border border-line p-4 space-y-3 animate-receipt">
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="text-fg">{batchResult.count} payments screened</span>
                <span className="tabular-nums text-fg-2">
                  {batchResult.auto_cleared} cleared · {batchResult.held_for_review} held
                </span>
              </div>

              <div className="divide-y divide-line border-t border-line">
                {batchResult.created.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenCase(item.id)}
                    className="w-full py-2.5 flex items-center justify-between gap-2 text-left hover:bg-surface-2/60 rounded-sm cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-fg truncate">
                        {item.customer_name} → {item.counterparty}
                      </div>
                      <div className="font-mono-tabular text-[11px] text-fg-3">
                        {item.id} · {formatGBP(item.amount_gbp)}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-control text-[11px] font-medium shrink-0 ${
                        item.status === 'AUTO_CLEARED'
                          ? 'bg-success-tint text-success-text'
                          : 'bg-warn-tint text-warn-text'
                      }`}
                    >
                      {item.status === 'AUTO_CLEARED' ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <PauseCircle className="w-3 h-3" />
                      )}
                      <span>{item.status === 'AUTO_CLEARED' ? 'Cleared' : 'Held'}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 3: DROP-IN PAYMENT RAIL WEBHOOK TESTER */}
      {tab === 'webhook' && (
        <section className="rounded-panel border border-line bg-page p-6 space-y-5 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-semibold text-fg">Drop-in payment rail interceptor</h2>
              <p className="text-xs text-fg-3 mt-0.5">
                Plug CLEARED directly in front of UK Faster Payments, Stripe, Form3, or SEPA with one webhook call.
              </p>
            </div>
            <span className="font-mono-tabular text-xs px-2.5 py-1 rounded-control bg-surface border border-line text-fg-2">
              POST /api/v1/webhooks/payment-hold
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-fg-2 mb-1">Rail</label>
              <select
                value={rail}
                onChange={(e) => setRail(e.target.value)}
                className="w-full h-9 px-3 rounded-field border border-line-strong bg-field text-xs text-fg"
              >
                <option>UK Faster Payments</option>
                <option>Stripe Treasury</option>
                <option>Form3 FPS</option>
                <option>SEPA Instant</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-fg-2 mb-1">Sender</label>
              <input
                type="text"
                value={whSender}
                onChange={(e) => setWhSender(e.target.value)}
                className="w-full h-9 px-3 rounded-field border border-line-strong bg-field text-xs text-fg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-fg-2 mb-1">Beneficiary</label>
              <input
                type="text"
                value={whBeneficiary}
                onChange={(e) => setWhBeneficiary(e.target.value)}
                className="w-full h-9 px-3 rounded-field border border-line-strong bg-field text-xs text-fg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-fg-2 mb-1">Amount (£)</label>
              <input
                type="number"
                value={whAmount}
                onChange={(e) => setWhAmount(e.target.value)}
                className="w-full h-9 px-3 rounded-field border border-line-strong bg-field font-mono-tabular text-xs text-fg"
              />
            </div>
          </div>

          <div className="rounded-field bg-surface border border-line p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-fg-3">Live webhook request</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(curlSnippet);
                  setCopiedCurl(true);
                  window.setTimeout(() => setCopiedCurl(false), 1600);
                }}
                className="h-7 px-2.5 rounded-control bg-page border border-line hover:bg-surface-2 text-[11px] font-medium text-fg inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedCurl ? <Check className="w-3 h-3 text-success" /> : <Copy className="w-3 h-3" />}
                <span>{copiedCurl ? 'Copied' : 'Copy cURL'}</span>
              </button>
            </div>
            <pre className="font-mono-tabular text-[11.5px] text-fg-2 overflow-x-auto whitespace-pre-wrap m-0 leading-relaxed">
              {curlSnippet}
            </pre>
          </div>

          <button
            type="button"
            disabled={whFiring}
            onClick={handleFireWebhook}
            className="h-10 px-6 rounded-control glow glow-accent bg-accent text-on-accent text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            {whFiring ? <Loader2 className="w-4 h-4 animate-spin" /> : <Webhook className="w-4 h-4" />}
            <span>{whFiring ? 'Executing webhook…' : 'Fire live payment webhook'}</span>
          </button>

          {whResult && (
            <div className="rounded-field bg-surface border border-line p-4 space-y-3 animate-receipt">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-control text-xs font-semibold font-mono-tabular ${
                      whResult.decision === 'AUTO_RELEASE'
                        ? 'bg-success-tint text-success-text'
                        : 'bg-warn-tint text-warn-text'
                    }`}
                  >
                    {whResult.decision}
                  </span>
                  <span className="font-mono-tabular text-xs text-fg-3">
                    {whResult.case_id} · {whResult.elapsed_ms}ms · {whResult.entities_mapped} entities · {whResult.audit_hash}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenCase(whResult.case_id)}
                  className="h-8 px-3.5 rounded-control bg-ink hover:bg-ink-hover text-fg-inverse text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Inspect case</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-xs text-fg-2">{whResult.headline}</p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
