import type {
  AuditEvent,
  AuditVerification,
  BatchCsvResponse,
  BenchmarkResult,
  CaseDetail,
  CasesResponse,
  GraphPayload,
  LiveCheckResult,
  PaymentWebhookResponse,
  PolicyConfig,
  RoleType,
  VoiceTurn,
} from './types';

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  if (!resp.ok) {
    let msg = `Request failed (${resp.status})`;
    try {
      const errBody = await resp.json();
      if (errBody?.detail) msg = String(errBody.detail);
    } catch {
      const txt = await resp.text().catch(() => '');
      if (txt) msg = txt;
    }
    throw new Error(msg);
  }
  return resp.json() as Promise<T>;
}

export function fetchCases(): Promise<CasesResponse> {
  return jsonFetch<CasesResponse>('/api/cases');
}

export function fetchCaseDetail(caseId: string): Promise<CaseDetail> {
  return jsonFetch<CaseDetail>(`/api/cases/${encodeURIComponent(caseId)}`);
}

export function fetchCaseGraph(caseId: string, commitId?: string): Promise<GraphPayload> {
  const q = commitId ? `?commit=${encodeURIComponent(commitId)}` : '';
  return jsonFetch<GraphPayload>(`/api/cases/${encodeURIComponent(caseId)}/graph${q}`);
}

export function escalateCase(
  caseId: string,
  actorName: string,
  role: RoleType,
  note: string
): Promise<{ ok: boolean; case: CaseDetail }> {
  return jsonFetch(`/api/cases/${encodeURIComponent(caseId)}/escalate`, {
    method: 'POST',
    body: JSON.stringify({ actor_name: actorName, role, note }),
  });
}

export function submitSignOff(
  caseId: string,
  decision: 'UNFREEZE' | 'BLOCK',
  initials: string,
  note: string,
  role: RoleType = 'MLRO'
): Promise<{ ok: boolean; case: CaseDetail }> {
  return jsonFetch(`/api/cases/${encodeURIComponent(caseId)}/signoff`, {
    method: 'POST',
    body: JSON.stringify({ decision, initials, note, role }),
  });
}

export function resetCaseDemo(caseId: string): Promise<{ ok: boolean; case: CaseDetail }> {
  return jsonFetch(`/api/cases/${encodeURIComponent(caseId)}/reset`, {
    method: 'POST',
  });
}

export function saveLiveCall(
  caseId: string,
  payload: {
    turns: VoiceTurn[];
    coercion_detected: boolean;
    summary: string;
    duration_sec: number;
  }
): Promise<{ ok: boolean; case: CaseDetail }> {
  return jsonFetch(`/api/cases/${encodeURIComponent(caseId)}/save-live-call`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function ingestLiveCase(payload: {
  customer_name: string;
  customer_dob: string;
  counterparty: string;
  amount_gbp: number;
  actor_name: string;
  role: RoleType;
}): Promise<{ ok: boolean; case: CaseDetail; audit_event: AuditEvent }> {
  return jsonFetch('/api/cases/ingest-live', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function ingestBatchCsv(payload: {
  csv_text: string;
  actor_name: string;
  role: RoleType;
}): Promise<BatchCsvResponse> {
  return jsonFetch('/api/cases/batch-csv', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function firePaymentWebhook(payload: {
  event_id: string;
  rail: string;
  sender_name: string;
  sender_dob: string;
  beneficiary_name: string;
  amount_gbp: number;
  reference: string;
}): Promise<PaymentWebhookResponse> {
  return jsonFetch('/api/v1/webhooks/payment-hold', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function runLiveCheck(query: string, amountGbp = 5000): Promise<LiveCheckResult> {
  return jsonFetch('/api/check-live', {
    method: 'POST',
    body: JSON.stringify({ query, amount_gbp: amountGbp }),
  });
}

export function updatePolicyRules(
  next: Omit<PolicyConfig, 'block_script_transliteration'> & {
    actor_name?: string;
    role?: RoleType;
  }
): Promise<{
  ok: boolean;
  policy: PolicyConfig;
  changed_cases: Array<{ id: string; from: string; to: string }>;
  cases: CasesResponse['cases'];
  summary: CasesResponse['summary'];
}> {
  return jsonFetch('/api/policy', {
    method: 'PUT',
    body: JSON.stringify(next),
  });
}

export function runSafetyBenchmark(): Promise<BenchmarkResult> {
  return jsonFetch('/api/benchmark/verify', { method: 'POST' });
}

export function fetchAuditLog(limit = 80): Promise<{
  events: AuditEvent[];
  verification: AuditVerification;
}> {
  return jsonFetch(`/api/audit-log?limit=${limit}`);
}

export function verifyAuditLog(): Promise<AuditVerification> {
  return jsonFetch('/api/audit-log/verify');
}

export function formatGBP(amount: number): string {
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    maximumFractionDigits: 0,
  }).format(amount);
}
