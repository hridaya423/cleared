import { useEffect, useRef, useState } from 'react';
import {
  Play,
  RotateCcw,
  Clock,
  FileText,
  ArrowRight,
  ArrowLeft,
  PhoneCall,
} from 'lucide-react';
import {
  ROLE_PROFILES,
  type CaseDetail,
  type CasesResponse,
  type CaseStatus,
  type PolicyConfig,
  type RoleType,
} from './types';
import {
  escalateCase,
  fetchCaseDetail,
  fetchCaseGraph,
  fetchCases,
  formatGBP,
  resetCaseDemo,
  submitSignOff,
  updatePolicyRules,
} from './api';
import { TopBar, type WorkspaceTab } from './components/TopBar';
import { QueueRail, type QueueFilter } from './components/QueueRail';
import { OverviewCharts } from './components/OverviewCharts';
import { AgentTrace } from './components/AgentTrace';
import { KnowledgeGraphStage } from './components/KnowledgeGraphStage';
import { IdentityDiffCard } from './components/IdentityDiffCard';
import { PolyAICallCard } from './components/PolyAICallCard';
import { ProofMemo } from './components/ProofMemo';
import { SignOffBar } from './components/SignOffBar';
import { EvidenceDrawer } from './components/EvidenceDrawer';
import { LiveIntakeView } from './components/LiveIntakeView';
import { AuditLedgerView } from './components/AuditLedgerView';
import { PolicyRulesSheet } from './components/PolicyRulesSheet';
import { BenchmarkModal } from './components/BenchmarkModal';

type StageKey = 'overview' | 'graph' | 'verification' | 'signoff';

const STAGES: Array<{ key: StageKey; num: number; label: string }> = [
  { key: 'overview', num: 1, label: 'Overview' },
  { key: 'graph', num: 2, label: 'Network' },
  { key: 'verification', num: 3, label: 'Proof & call' },
  { key: 'signoff', num: 4, label: 'Sign-off' },
];

function statusBadgeStyle(status: CaseStatus) {
  switch (status) {
    case 'AUTO_CLEARED':
      return { label: 'Cleared', cls: 'bg-success-tint text-success-text' };
    case 'CLEARED_BY_HUMAN':
      return { label: 'Released', cls: 'bg-success-tint text-success-text' };
    case 'NEEDS_HUMAN_SIGN_OFF':
      return { label: 'Needs review', cls: 'bg-warn-tint text-warn-text' };
    case 'BLOCKED':
      return { label: 'Frozen', cls: 'bg-danger-tint text-danger-text' };
  }
}

const DEFAULT_POLICY: PolicyConfig = {
  auto_clear_limit_gbp: 10000,
  max_allowed_graph_hops: 0,
  voice_call_risk_threshold: 65,
  block_script_transliteration: true,
};

export function App() {
  const [activeView, setActiveView] = useState<WorkspaceTab>('queue');
  const [activeRole, setActiveRole] = useState<RoleType>('MLRO');
  const roleProfile = ROLE_PROFILES[activeRole];

  const [casesResp, setCasesResp] = useState<CasesResponse | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [caseDetail, setCaseDetail] = useState<CaseDetail | null>(null);
  const [filter, setFilter] = useState<QueueFilter>('ALL');
  const [activeStage, setActiveStage] = useState<StageKey>('overview');

  const [activeEvidenceId, setActiveEvidenceId] = useState<string | null>(null);
  const [showEvidence, setShowEvidence] = useState(false);
  const [focusedCallTime, setFocusedCallTime] = useState<number | null>(null);

  const [loadingList, setLoadingList] = useState(true);
  const [loadingCase, setLoadingCase] = useState(false);
  const [loadingCommit, setLoadingCommit] = useState(false);
  const [submittingAction, setSubmittingAction] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [runningStepIdx, setRunningStepIdx] = useState<number | null>(null);
  const [completedStepCount, setCompletedStepCount] = useState<number>(99);
  const sseRef = useRef<EventSource | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);

  const [showPolicy, setShowPolicy] = useState(false);
  const [showBenchmark, setShowBenchmark] = useState(false);

  const loadQueue = async (keepSelectionId?: string | null) => {
    try {
      const data = await fetchCases();
      setCasesResp(data);
      setErrorMsg(null);
      if (keepSelectionId) {
        setSelectedId(keepSelectionId);
      } else if (!selectedId && data.cases.length > 0) {
        const defaultCase = data.cases.find((c) => c.id === 'CLR-1048') ?? data.cases[0];
        setSelectedId(defaultCase.id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach server');
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    loadQueue();
    return () => {
      sseRef.current?.close();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeView !== 'queue' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (showPolicy || showBenchmark || showEvidence) return;
      if (e.key === '1') setActiveStage('overview');
      else if (e.key === '2') setActiveStage('graph');
      else if (e.key === '3') setActiveStage('verification');
      else if (e.key === '4') setActiveStage('signoff');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeView, showPolicy, showBenchmark, showEvidence]);

  useEffect(() => {
    mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeStage, selectedId, activeView]);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    sseRef.current?.close();
    setRunningStepIdx(null);
    setCompletedStepCount(99);
    setFocusedCallTime(null);
    setShowEvidence(false);

    const loadDetail = async () => {
      setLoadingCase(true);
      try {
        const detail = await fetchCaseDetail(selectedId);
        if (cancelled) return;
        setCaseDetail(detail);
        setActiveEvidenceId(detail.evidence[0]?.id ?? null);
        setErrorMsg(null);
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to load payment');
        }
      } finally {
        if (!cancelled) setLoadingCase(false);
      }
    };

    loadDetail();
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const handleSelectCommit = async (commitId: string) => {
    if (!caseDetail) return;
    setLoadingCommit(true);
    try {
      const nextGraph = await fetchCaseGraph(caseDetail.id, commitId);
      setCaseDetail((prev) => (prev ? { ...prev, graph: nextGraph } : prev));
    } finally {
      setLoadingCommit(false);
    }
  };

  const handleJumpToCommit = async (commitId?: string) => {
    setActiveStage('graph');
    if (commitId && caseDetail?.graph.commit?.commit_id !== commitId) {
      await handleSelectCommit(commitId);
    }
  };

  const handleRunLiveAgents = () => {
    if (!caseDetail) return;
    sseRef.current?.close();
    setActiveStage('overview');
    setRunningStepIdx(0);
    setCompletedStepCount(-1);

    const es = new EventSource(`/api/cases/${encodeURIComponent(caseDetail.id)}/investigate`);
    sseRef.current = es;

    es.onmessage = async (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'step_running') {
          setRunningStepIdx(msg.index);
        } else if (msg.type === 'step_done') {
          setCompletedStepCount(msg.index);
          if (msg.step?.citation) setActiveEvidenceId(msg.step.citation);
          if (msg.commit_id) {
            const nextGraph = await fetchCaseGraph(caseDetail.id, msg.commit_id);
            setCaseDetail((prev) => (prev ? { ...prev, graph: nextGraph } : prev));
          }
        } else if (msg.type === 'complete') {
          setRunningStepIdx(null);
          setCompletedStepCount(99);
          es.close();
          sseRef.current = null;
        }
      } catch {
        // ignore malformed chunk
      }
    };

    es.onerror = () => {
      setRunningStepIdx(null);
      setCompletedStepCount(99);
      es.close();
      sseRef.current = null;
    };
  };

  const handleOpenEvidence = (id: string) => {
    setActiveEvidenceId(id);
    setShowEvidence(true);
    if (id.startsWith('CALL-')) {
      const m = id.match(/(\d+):(\d+)/);
      setFocusedCallTime(m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : 6);
    }
  };

  const handleSignOff = async (decision: 'UNFREEZE' | 'BLOCK', initials: string, note: string) => {
    if (!caseDetail) return;
    setSubmittingAction(true);
    setErrorMsg(null);
    try {
      const res = await submitSignOff(caseDetail.id, decision, initials, note, activeRole);
      setCaseDetail(res.case);
      await loadQueue(caseDetail.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign-off failed');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleEscalate = async (note: string) => {
    if (!caseDetail) return;
    setSubmittingAction(true);
    setErrorMsg(null);
    try {
      const res = await escalateCase(caseDetail.id, roleProfile.name, activeRole, note);
      setCaseDetail(res.case);
      await loadQueue(caseDetail.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Escalation failed');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleReset = async () => {
    if (!caseDetail) return;
    const res = await resetCaseDemo(caseDetail.id);
    setCaseDetail(res.case);
    await loadQueue(caseDetail.id);
  };

  const handleUpdatePolicy = async (
    next: Omit<PolicyConfig, 'block_script_transliteration'>
  ) => {
    const res = await updatePolicyRules({
      ...next,
      actor_name: roleProfile.name,
      role: activeRole,
    });
    setCasesResp({
      cases: res.cases,
      summary: res.summary,
      policy: res.policy,
    });
    if (selectedId) {
      const refreshed = await fetchCaseDetail(selectedId);
      setCaseDetail(refreshed);
    }
    return res.changed_cases;
  };

  const openCaseInQueue = (caseId: string, stage: StageKey = 'overview') => {
    setSelectedId(caseId);
    setActiveStage(stage);
    setActiveView('queue');
  };

  const badge = caseDetail ? statusBadgeStyle(caseDetail.status) : null;
  const isPendingHuman = caseDetail?.status === 'NEEDS_HUMAN_SIGN_OFF';
  const stageIdx = STAGES.findIndex((s) => s.key === activeStage);
  const prevStage = stageIdx > 0 ? STAGES[stageIdx - 1] : null;
  const nextStage = stageIdx < STAGES.length - 1 ? STAGES[stageIdx + 1] : null;

  const riskPct = caseDetail ? Math.round(caseDetail.policy.risk_score * 100) : 0;
  const latestHops = caseDetail?.graph.commit?.hop_count ?? 0;
  const policy = casesResp?.policy ?? DEFAULT_POLICY;

  return (
    <div className="lime h-screen flex flex-col bg-page text-fg overflow-hidden">
      <TopBar
        activeView={activeView}
        onChangeView={setActiveView}
        activeRole={activeRole}
        onChangeRole={setActiveRole}
        summary={casesResp?.summary ?? null}
        onOpenPolicy={() => setShowPolicy(true)}
        onOpenBenchmark={() => setShowBenchmark(true)}
      />

      {errorMsg && (
        <div className="px-5 py-2.5 bg-danger-tint text-danger-text text-sm flex items-center justify-between shrink-0">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="font-medium underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* WORKSPACE 1: PAYMENT QUEUE + 4-STAGE CASE DESK */}
      {activeView === 'queue' && (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <QueueRail
            cases={casesResp?.cases ?? []}
            selectedId={selectedId}
            filter={filter}
            roleProfile={roleProfile}
            onFilterChange={setFilter}
            onSelect={(id) => {
              setSelectedId(id);
              setActiveStage('overview');
            }}
            onOpenIntake={() => setActiveView('intake')}
          />

          <main ref={mainScrollRef} className="flex-1 min-w-0 overflow-y-auto bg-page">
            {loadingList || (loadingCase && !caseDetail) ? (
              <div className="max-w-[980px] mx-auto px-8 py-8 space-y-6">
                <div className="h-8 w-80 bg-surface rounded-panel" />
                <div className="h-11 w-full bg-surface rounded-control" />
                <div className="h-64 w-full bg-surface rounded-panel" />
              </div>
            ) : caseDetail ? (
              <div className="max-w-[980px] mx-auto px-8 py-7 space-y-6">
                {/* Calm Case Header */}
                <div className="flex flex-wrap items-start justify-between gap-6">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <span className="font-mono-tabular text-xs font-medium text-fg-3">
                        {caseDetail.id}
                      </span>
                      {caseDetail.is_live_ingested && (
                        <span className="px-2 py-0.5 rounded-control bg-accent-wash text-fg text-xs font-medium ring-1 ring-accent-line/50">
                          Live UK registry
                        </span>
                      )}
                      {badge && (
                        <span
                          className={`px-2.5 py-0.5 rounded-control text-xs font-medium ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      )}
                      {caseDetail.escalation && isPendingHuman && (
                        <span className="px-2.5 py-0.5 rounded-control bg-surface-2 text-fg text-xs font-medium">
                          Escalated by {caseDetail.escalation.escalated_by}
                        </span>
                      )}
                      {caseDetail.sla_seconds > 0 && isPendingHuman && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-control bg-danger-tint text-danger-text text-xs font-medium tabular-nums">
                          <Clock className="w-3 h-3" />
                          <span>
                            {Math.floor(caseDetail.sla_seconds / 60)}:
                            {String(caseDetail.sla_seconds % 60).padStart(2, '0')} SLA
                          </span>
                        </span>
                      )}
                    </div>

                    <h1 className="text-[25px] font-semibold tracking-[-0.015em] text-fg leading-tight">
                      {caseDetail.customer_name}{' '}
                      <span className="font-normal text-fg-3">→</span> {caseDetail.counterparty}
                    </h1>

                    <p className="text-sm text-fg-2 mt-1.5 leading-relaxed max-w-[66ch]">
                      {caseDetail.headline_finding}
                    </p>
                  </div>

                  {/* Amount + Utility Controls */}
                  <div className="flex flex-col items-end gap-2.5 shrink-0">
                    <div className="text-[28px] font-semibold tabular-nums tracking-[-0.015em] text-fg leading-none">
                      {formatGBP(caseDetail.amount_gbp)}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowEvidence(true)}
                        className="h-8 px-3 rounded-control bg-surface-2 hover:bg-surface-3 text-fg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <FileText className="w-3.5 h-3.5 text-fg-2" />
                        <span>Records ({caseDetail.evidence.length})</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleRunLiveAgents}
                        disabled={runningStepIdx !== null}
                        aria-busy={runningStepIdx !== null}
                        className="h-8 px-3 rounded-control bg-surface-2 hover:bg-surface-3 disabled:text-fg-disabled text-fg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Play className="w-3 h-3" />
                        <span>{runningStepIdx !== null ? 'Running…' : 'Re-run'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleReset}
                        aria-label="Reset payment"
                        title="Reset payment"
                        className="w-8 h-8 rounded-control bg-surface-2 hover:bg-surface-3 text-fg-2 hover:text-fg inline-flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Modular 4-Stage Segmented Bar */}
                <nav
                  aria-label="Investigation stages"
                  className="bg-surface p-1 rounded-control grid grid-cols-2 sm:grid-cols-4 gap-1"
                >
                  {STAGES.map((stage) => {
                    const active = activeStage === stage.key;
                    const showCallIndicator =
                      stage.key === 'verification' && Boolean(caseDetail.voice_call);
                    const showActionDot = stage.key === 'signoff' && isPendingHuman;

                    return (
                      <button
                        key={stage.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveStage(stage.key)}
                        className={`h-9 px-3 rounded-control text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
                          active ? 'bg-page text-fg shadow-card' : 'text-fg-2 hover:text-fg'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-full text-[11px] font-mono-tabular inline-flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-accent text-on-accent font-semibold'
                              : 'bg-surface-2 text-fg-3'
                          }`}
                        >
                          {stage.num}
                        </span>
                        <span className="truncate">{stage.label}</span>
                        {showCallIndicator && (
                          <PhoneCall className="w-3.5 h-3.5 text-danger shrink-0" />
                        )}
                        {showActionDot && (
                          <span className="w-2 h-2 rounded-full bg-warn shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </nav>

                {/* STAGE 1 · OVERVIEW */}
                {activeStage === 'overview' && (
                  <div className="space-y-6 animate-receipt">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3.5 border-y border-line">
                      <div>
                        <div className="text-xs text-fg-3">Risk score</div>
                        <div
                          className={`text-[22px] font-semibold tabular-nums mt-0.5 leading-tight ${
                            riskPct >= 70
                              ? 'text-danger-text'
                              : riskPct >= 35
                              ? 'text-warn-text'
                              : 'text-success-text'
                          }`}
                        >
                          {riskPct}%
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setActiveStage('graph')}
                        className="text-left group cursor-pointer"
                      >
                        <div className="text-xs text-fg-3">Network links</div>
                        <div className="text-[22px] font-semibold tabular-nums text-fg mt-0.5 leading-tight group-hover:underline">
                          {latestHops} hop{latestHops === 1 ? '' : 's'}
                        </div>
                      </button>

                      <div>
                        <div className="text-xs text-fg-3">Watchlist match</div>
                        <div className="text-sm font-medium text-fg mt-1.5 truncate">
                          {caseDetail.watchlist_hit.listed_name}
                        </div>
                      </div>

                      <div>
                        <div className="text-xs text-fg-3">Payment rail</div>
                        <div className="text-sm font-medium text-fg mt-1.5 truncate">
                          {caseDetail.payment_rail}{' '}
                          <span className="font-mono-tabular text-xs text-fg-3">
                            {caseDetail.sort_code}
                          </span>
                        </div>
                      </div>
                    </div>

                    <OverviewCharts
                      caseData={caseDetail}
                      onJumpToCommit={handleJumpToCommit}
                    />

                    <AgentTrace
                      steps={caseDetail.trace_steps}
                      runningIndex={runningStepIdx}
                      completedCount={completedStepCount}
                      activeEvidenceId={activeEvidenceId}
                      onSelectCitation={handleOpenEvidence}
                    />
                  </div>
                )}

                {/* STAGE 2 · REACT FLOW KNOWLEDGE GRAPH */}
                {activeStage === 'graph' && (
                  <div className="animate-receipt">
                    <KnowledgeGraphStage
                      graph={caseDetail.graph}
                      onSelectCommit={handleSelectCommit}
                      loadingCommit={loadingCommit}
                      onOpenEvidence={handleOpenEvidence}
                    />
                  </div>
                )}

                {/* STAGE 3 · PROOF & CALL */}
                {activeStage === 'verification' && (
                  <div className="space-y-7 animate-receipt">
                    <IdentityDiffCard caseData={caseDetail} />

                    <PolyAICallCard
                      caseData={caseDetail}
                      call={caseDetail.voice_call}
                      focusedTimeSec={focusedCallTime}
                      onSelectCallCitation={() => {
                        const callEv = caseDetail.evidence.find((e) => e.id.startsWith('CALL-'));
                        if (callEv) handleOpenEvidence(callEv.id);
                      }}
                      onCallSaved={async (updated) => {
                        setCaseDetail(updated);
                        await loadQueue(updated.id);
                      }}
                    />

                    <ProofMemo
                      caseData={caseDetail}
                      activeEvidenceId={activeEvidenceId}
                      onSelectCitation={handleOpenEvidence}
                    />
                  </div>
                )}

                {/* STAGE 4 · MULTI-ROLE SIGN-OFF & SCORE BREAKDOWN */}
                {activeStage === 'signoff' && (
                  <div className="space-y-6 animate-receipt">
                    <SignOffBar
                      caseData={caseDetail}
                      policy={policy}
                      roleProfile={roleProfile}
                      onSignOff={handleSignOff}
                      onEscalate={handleEscalate}
                      onReset={handleReset}
                      onOpenAuditLedger={() => setActiveView('audit')}
                      submitting={submittingAction}
                    />

                    <div className="grid grid-cols-1 md:grid-cols-[1.45fr_1fr] gap-4">
                      <div className="rounded-panel border border-line bg-surface p-5 space-y-4">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div>
                            <h3 className="text-[15px] font-semibold text-fg leading-tight">
                              Modal risk attribution
                            </h3>
                            <div className="font-mono-tabular text-[11px] text-fg-3 mt-0.5">
                              {caseDetail.policy.model_version ?? 'cleared-risk-v2.4-zero-unsafe'} · boundary 0.35
                            </div>
                          </div>
                          <span
                            className={`font-mono-tabular text-sm font-semibold ${
                              riskPct >= 70
                                ? 'text-danger-text'
                                : riskPct >= 35
                                ? 'text-warn-text'
                                : 'text-success-text'
                            }`}
                          >
                            {riskPct} / 100
                          </span>
                        </div>

                        <div className="space-y-3">
                          {caseDetail.policy.risk_factors.map((f, i) => {
                            const pts = Math.round(f.weight * 100);
                            const barW = Math.min(100, Math.max(8, Math.abs(pts) * 1.9));
                            const barColor =
                              f.level === 'high'
                                ? 'bg-danger'
                                : f.level === 'medium'
                                ? 'bg-warn'
                                : 'bg-success';

                            return (
                              <div key={i} className="space-y-1">
                                <div className="flex items-baseline justify-between gap-3 text-xs">
                                  <span className="text-fg-2 truncate">{f.label}</span>
                                  <span
                                    className={`font-mono-tabular font-medium shrink-0 ${
                                      f.level === 'high'
                                        ? 'text-danger-text'
                                        : f.level === 'medium'
                                        ? 'text-warn-text'
                                        : 'text-success-text'
                                    }`}
                                  >
                                    {pts > 0 ? `+${pts}` : `${pts}`}
                                  </span>
                                </div>
                                <div className="w-full h-1.5 rounded-control bg-surface-3 overflow-hidden">
                                  <div
                                    style={{ width: `${barW}%` }}
                                    className={`h-full rounded-control ${barColor}`}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="rounded-panel border border-line bg-surface p-5 space-y-3.5">
                        <h3 className="text-[15px] font-semibold text-fg leading-tight">
                          Safety checks
                        </h3>

                        <div className="rounded-field bg-page border border-line divide-y divide-line text-xs">
                          <div className="px-3.5 py-2.5 flex items-center justify-between">
                            <span className="text-fg-2">Policy rules</span>
                            <span className="font-mono-tabular font-medium text-fg">
                              {caseDetail.policy.judge_decision === 'AUTO_CLEARED' ? 'Clear' : 'Hold'}
                            </span>
                          </div>
                          <div className="px-3.5 py-2.5 flex items-center justify-between">
                            <span className="text-fg-2">Second check</span>
                            <span className="font-mono-tabular font-medium text-fg">
                              {caseDetail.policy.evaluate_decision === 'AUTO_CLEARED'
                                ? 'Clear'
                                : 'Hold'}
                            </span>
                          </div>
                          <div className="px-3.5 py-2.5 flex items-center justify-between">
                            <span className="text-fg-2">Source records</span>
                            <span className="font-mono-tabular font-medium text-success-text">
                              {caseDetail.policy.verify_passed ? 'Verified' : 'Flagged'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Stage Stepper Footer */}
                <div className="pt-4 border-t border-line flex items-center justify-between gap-4">
                  <div>
                    {prevStage && (
                      <button
                        type="button"
                        onClick={() => setActiveStage(prevStage.key)}
                        className="h-9 px-4 rounded-control bg-surface-2 hover:bg-surface-3 text-fg text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        <span>{prevStage.label}</span>
                      </button>
                    )}
                  </div>

                  {nextStage && (
                    <button
                      type="button"
                      onClick={() => setActiveStage(nextStage.key)}
                      className="h-9 px-5 rounded-control glow glow-accent bg-accent text-on-accent text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>Next: {nextStage.label}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ) : null}
          </main>
        </div>
      )}

      {/* WORKSPACE 2: REAL LIVE UK COMPANIES HOUSE & CSV BATCH SCREENING */}
      {activeView === 'intake' && (
        <main className="flex-1 min-h-0 overflow-y-auto bg-page">
          <LiveIntakeView
            roleProfile={roleProfile}
            onCaseCreated={async (created) => {
              await loadQueue(created.id);
              setCaseDetail(created);
            }}
            onBatchCompleted={async () => {
              await loadQueue();
            }}
            onOpenCase={(id) => openCaseInQueue(id, 'graph')}
          />
        </main>
      )}

      {/* WORKSPACE 3: CRYPTOGRAPHIC SHA-256 SQLITE AUDIT LEDGER */}
      {activeView === 'audit' && (
        <main className="flex-1 min-h-0 overflow-y-auto bg-page">
          <AuditLedgerView onOpenCase={(id) => openCaseInQueue(id, 'signoff')} />
        </main>
      )}

      {caseDetail && (
        <EvidenceDrawer
          open={showEvidence}
          caseData={caseDetail}
          activeEvidenceId={activeEvidenceId}
          onSelectEvidence={(id) => setActiveEvidenceId(id)}
          onClose={() => setShowEvidence(false)}
        />
      )}

      <PolicyRulesSheet
        open={showPolicy}
        policy={policy}
        onClose={() => setShowPolicy(false)}
        onUpdatePolicy={handleUpdatePolicy}
      />

      <BenchmarkModal
        open={showBenchmark}
        summary={casesResp?.summary ?? null}
        onClose={() => setShowBenchmark(false)}
      />
    </div>
  );
}

export default App;
