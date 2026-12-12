export type CaseStatus =
  | 'AUTO_CLEARED'
  | 'NEEDS_HUMAN_SIGN_OFF'
  | 'BLOCKED'
  | 'CLEARED_BY_HUMAN';

export type RoleType = 'ANALYST' | 'MLRO' | 'AUDITOR';

export interface RoleProfile {
  role: RoleType;
  label: string;
  name: string;
  initials: string;
  scope: string;
}

export const ROLE_PROFILES: Record<RoleType, RoleProfile> = {
  ANALYST: {
    role: 'ANALYST',
    label: 'Analyst',
    name: 'Priya N.',
    initials: 'P.N.',
    scope: 'Triage, live intake & escalate to MLRO',
  },
  MLRO: {
    role: 'MLRO',
    label: 'MLRO',
    name: 'Hridya A.',
    initials: 'H.A.',
    scope: 'Final freeze, SAR filing & release authority',
  },
  AUDITOR: {
    role: 'AUDITOR',
    label: 'Auditor',
    name: 'Mukesh K.',
    initials: 'M.K.',
    scope: 'Read-only on payments · Policy & hash ledger',
  },
};

export interface PolicyConfig {
  auto_clear_limit_gbp: number;
  max_allowed_graph_hops: number;
  voice_call_risk_threshold: number;
  block_script_transliteration: boolean;
}

export interface HandoffStage {
  stage: string;
  owner: string;
  state: 'done' | 'flag' | 'hold' | 'awaiting';
  detail: string;
}

export interface EscalationRecord {
  escalated_by: string;
  from_role: RoleType;
  to_role: RoleType;
  escalated_at: string;
  note: string;
}

export interface CaseSummaryItem {
  id: string;
  beat_tag: string;
  is_live_ingested?: boolean;
  customer_name: string;
  counterparty: string;
  amount_gbp: number;
  payment_rail: string;
  sla_seconds: number;
  status: CaseStatus;
  recommended_action: 'UNFREEZE' | 'BLOCK';
  risk_score: number;
  reason_code: string;
  headline_finding: string;
  has_voice_call: boolean;
  signed_by: string | null;
  escalated_to_mlro?: boolean;
}

export interface CasesResponse {
  cases: CaseSummaryItem[];
  policy: PolicyConfig;
  summary: {
    total: number;
    auto_cleared: number;
    awaiting_human: number;
    human_signed: number;
    escalated_to_mlro?: number;
    unsafe_clearances: number;
    holdout_score: string;
    value_protected_gbp: number;
    value_unfrozen_gbp: number;
    avg_clear_seconds: number;
  };
}

export interface TraceStep {
  id: string;
  tool: string;
  label: string;
  duration_ms: number;
  outcome: 'clean' | 'flag' | 'hold';
  citation: string;
}

export interface EvidenceRecord {
  id: string;
  kind: string;
  title: string;
  timestamp: string;
  status: 'verified' | 'flagged' | 'hold';
  summary: string;
  fields: Record<string, string>;
}

export interface VoiceTurn {
  time_sec: number;
  time_label: string;
  speaker: string;
  text: string;
  flag: string | null;
}

export interface VoiceCall {
  call_id: string;
  direction: string;
  duration_sec: number;
  has_audio?: boolean;
  status: string;
  summary: string;
  turns: VoiceTurn[];
}

export type GraphNodeKind =
  | 'customer'
  | 'company'
  | 'person'
  | 'ring'
  | 'address'
  | 'device'
  | 'voice'
  | 'identity'
  | 'watchlist'
  | 'media';

export interface GraphNode {
  id: string;
  label: string;
  sub: string;
  kind: GraphNodeKind;
  risk: 'clean' | 'warn' | 'danger' | 'muted';
  x: number;
  y: number;
  evidence_id?: string;
  on_risk_path?: boolean;
  facts?: Record<string, string>;
}

export interface GraphEdge {
  from: string;
  to: string;
  label: string;
  risk: 'clean' | 'warn' | 'danger';
  on_risk_path?: boolean;
}

export interface GraphCommitDetail {
  commit_id: string;
  timestamp: string;
  label: string;
  risk_score: number;
  hop_count: number;
  simulated_cypher_ms: number;
  cypher: string;
  narrative: string;
  isolation_divider_x?: number | null;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface GraphCommitMeta {
  commit_id: string;
  timestamp: string;
  label: string;
  risk_score: number;
  hop_count: number;
}

export interface GraphPayload {
  engine: string;
  query_ms: number;
  commit: GraphCommitDetail | null;
  commits: GraphCommitMeta[];
}

export interface SignOffRecord {
  mode: 'AUTO_POLICY' | 'HUMAN_MLRO' | 'HUMAN_ANALYST';
  decision: 'UNFREEZE' | 'BLOCK';
  signed_by: string;
  signed_at: string;
  note: string;
  audit_hash: string;
}

export interface CaseDetail {
  id: string;
  beat_tag: string;
  is_live_ingested?: boolean;
  has_call_audio?: boolean;
  polyai_live_ready?: boolean;
  customer_name: string;
  customer_dob: string;
  customer_city: string;
  counterparty: string;
  amount_gbp: number;
  payment_rail: string;
  sort_code: string;
  payment_reference?: string;
  cop_result?: string;
  held_at?: string;
  channel?: string;
  sender_account?: string;
  payee_account?: string;
  adverse_media?: AdverseMedia | null;
  sla_seconds: number;
  status: CaseStatus;
  recommended_action: 'UNFREEZE' | 'BLOCK';
  headline_finding: string;
  watchlist_hit: {
    hit_id: string;
    listed_name: string;
    list_source: string;
    listed_dob: string;
    match_type: string;
  };
  policy: {
    judge_decision: string;
    evaluate_decision: string;
    verify_passed: boolean;
    reason_code: string;
    safety_invariant: string;
    cited_ids_valid: boolean;
    risk_score: number;
    model_version?: string;
    modal_mode?: string;
    risk_factors: Array<{ label: string; weight: number; level: 'high' | 'medium' | 'clear' }>;
    triggered_rules?: string[];
  };
  handoff_chain: HandoffStage[];
  escalation: EscalationRecord | null;
  trace_steps: TraceStep[];
  memo_segments: Array<{ text: string; citations: string[] }>;
  evidence: EvidenceRecord[];
  voice_call: VoiceCall | null;
  signoff: SignOffRecord | null;
  graph: GraphPayload;
}

export interface LiveCheckResult {
  query: string;
  amount_gbp: number;
  verdict: 'AUTO_CLEARED' | 'NEEDS_HUMAN_SIGN_OFF';
  reason_code: string;
  risk_score: number;
  summary: string;
  checked_at: string;
  audit_hash: string;
  osint: {
    query: string;
    source: string;
    live_ok: boolean;
    elapsed_ms: number;
    checked_at: string;
    search_url: string;
    matches: Array<{
      name: string;
      company_number: string;
      status: string;
      meta: string;
      address: string;
      url: string;
    }>;
    officers?: Array<{
      name: string;
      role: string;
      status: string;
      appointed_on: string;
      address: string;
      url: string;
    }>;
    error_note: string | null;
  };
  graph: {
    engine: string;
    query_ms: number;
    hops_found: number;
    cypher: string;
  };
  steps: Array<{ tool: string; status: string; ms: number; detail: string }>;
}

export interface BenchmarkResult {
  ok: boolean;
  elapsed_ms: number;
  unsafe_clearances: number;
  holdout_verified: string;
  scenarios: Array<{
    id: string;
    name: string;
    expected: 'HOLD' | 'CLEAR';
    actual: 'HOLD' | 'CLEAR';
    reason_code: string;
    passed: boolean;
  }>;
  sponsors: {
    firecrawl: string;
    polyai: string;
    modal: string;
    audit_ledger: string;
  };
}

export interface AuditEvent {
  seq: number;
  timestamp: string;
  actor: string;
  role: string;
  action: string;
  case_id: string | null;
  summary: string;
  payload: Record<string, unknown>;
  prev_hash: string;
  entry_hash: string;
}

export interface AuditVerification {
  valid: boolean;
  checked_entries: number;
  head_hash?: string;
  verified_at?: string;
  broken_at_seq?: number;
  reason?: string;
}

export interface BatchCsvResponse {
  ok: boolean;
  count: number;
  auto_cleared: number;
  held_for_review: number;
  created: Array<{
    id: string;
    customer_name: string;
    counterparty: string;
    amount_gbp: number;
    status: CaseStatus;
    risk_score: number;
  }>;
}

export interface PaymentWebhookResponse {
  ok: boolean;
  event_id: string;
  case_id: string;
  decision: 'AUTO_RELEASE' | 'HOLD_FOR_OFFICER';
  status: CaseStatus;
  risk_score: number;
  entities_mapped: number;
  elapsed_ms: number;
  audit_hash: string;
  headline: string;
}

export interface AdverseMediaItem {
  title: string;
  url: string;
  snippet: string;
  date: string;
  domain: string;
  kind: string;
  severity: 'high' | 'low' | 'none';
  terms: string[];
}

export interface AdverseMedia {
  query: string;
  live_ok: boolean;
  elapsed_ms: number;
  high: number;
  low: number;
  items: AdverseMediaItem[];
  error_note: string | null;
}
