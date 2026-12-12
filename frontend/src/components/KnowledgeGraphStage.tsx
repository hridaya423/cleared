import { useEffect, useMemo, useState } from 'react';
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Handle,
  Position,
  MarkerType,
  useNodesState,
  useEdgesState,
  useReactFlow,
  ReactFlowProvider,
  type Node,
  type Edge,
  type NodeProps,
} from '@xyflow/react';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  Focus,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  Building2,
  User,
  Users,
  MapPin,
  Smartphone,
  PhoneCall,
  IdCard,
  ShieldAlert,
  ArrowUpRight,
  Newspaper,
} from 'lucide-react';
import type { GraphNode, GraphNodeKind, GraphPayload } from '../types';

interface KnowledgeGraphStageProps {
  graph: GraphPayload;
  onSelectCommit: (commitId: string) => Promise<void>;
  loadingCommit: boolean;
  onOpenEvidence: (evidenceId: string) => void;
}

interface EntityNodeData extends Record<string, unknown> {
  node: GraphNode;
  selected: boolean;
  dimmed: boolean;
}

function kindLabel(kind: GraphNodeKind): string {
  switch (kind) {
    case 'customer':
      return 'Customer';
    case 'company':
      return 'Company';
    case 'person':
      return 'Officer';
    case 'ring':
      return 'Flagged ring';
    case 'address':
      return 'Address';
    case 'device':
      return 'Device / SIM';
    case 'voice':
      return 'Voice call';
    case 'identity':
      return 'Verified ID';
    case 'watchlist':
      return 'Watchlist';
    case 'media':
      return 'Adverse media';
  }
}

function KindIcon({ kind, className }: { kind: GraphNodeKind; className?: string }) {
  switch (kind) {
    case 'customer':
    case 'person':
      return <User className={className} />;
    case 'company':
      return <Building2 className={className} />;
    case 'ring':
      return <Users className={className} />;
    case 'address':
      return <MapPin className={className} />;
    case 'device':
      return <Smartphone className={className} />;
    case 'voice':
      return <PhoneCall className={className} />;
    case 'identity':
      return <IdCard className={className} />;
    case 'watchlist':
      return <ShieldAlert className={className} />;
    case 'media':
      return <Newspaper className={className} />;
  }
}

const hiddenHandleStyle = {
  width: 6,
  height: 6,
  opacity: 0,
  border: 'none',
  background: 'transparent',
};

function EntityCardNode({ data }: NodeProps<Node<EntityNodeData>>) {
  const { node, selected, dimmed } = data;

  const railColor =
    node.risk === 'danger'
      ? 'bg-danger'
      : node.risk === 'warn'
      ? 'bg-warn'
      : node.risk === 'clean'
      ? 'bg-success'
      : 'bg-line-strong';

  const iconCls =
    node.risk === 'danger'
      ? 'bg-danger-tint text-danger-text'
      : node.risk === 'warn'
      ? 'bg-warn-tint text-warn-text'
      : node.risk === 'clean'
      ? 'bg-success-tint text-success-text'
      : 'bg-surface-2 text-fg-3';

  const cardRing = selected
    ? 'border-ink ring-[3px] ring-ink/10 shadow-menu'
    : node.risk === 'danger'
    ? 'border-danger/35 hover:border-danger/70 shadow-card'
    : node.risk === 'warn'
    ? 'border-warn/35 hover:border-warn/70 shadow-card'
    : 'border-line hover:border-line-strong shadow-card';

  return (
    <div
      style={{ opacity: dimmed ? 0.22 : 1 }}
      className={`relative w-[208px] rounded-[12px] bg-page border overflow-hidden transition-all duration-150 select-none cursor-pointer ${cardRing}`}
    >
      <Handle id="left" type="target" position={Position.Left} style={hiddenHandleStyle} />
      <Handle id="right" type="source" position={Position.Right} style={hiddenHandleStyle} />
      <Handle id="top" type="target" position={Position.Top} style={hiddenHandleStyle} />
      <Handle id="bottom" type="target" position={Position.Bottom} style={hiddenHandleStyle} />
      <Handle id="top-src" type="source" position={Position.Top} style={hiddenHandleStyle} />
      <Handle id="bottom-src" type="source" position={Position.Bottom} style={hiddenHandleStyle} />
      <Handle id="left-src" type="source" position={Position.Left} style={hiddenHandleStyle} />
      <Handle id="right-tgt" type="target" position={Position.Right} style={hiddenHandleStyle} />

      <div className={`absolute inset-y-0 left-0 w-[3px] ${railColor}`} />

      <div className="pl-3.5 pr-3 py-2.5 flex items-start gap-2.5">
        <div className={`w-7 h-7 rounded-[8px] flex items-center justify-center shrink-0 mt-0.5 ${iconCls}`}>
          <KindIcon kind={node.kind} className="w-3.5 h-3.5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[10.5px] font-medium text-fg-3 truncate">
              {kindLabel(node.kind)}
            </span>
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${railColor}`} />
          </div>
          <div className="text-[13px] font-semibold text-fg leading-snug truncate mt-0.5">
            {node.label}
          </div>
          <div className="text-[11px] text-fg-2 leading-snug truncate mt-0.5">
            {node.sub}
          </div>
        </div>
      </div>
    </div>
  );
}

const nodeTypes = { entity: EntityCardNode };

/**
 * Computes a crisp, collision-free column layout from the node coordinates so cards
 * and edge labels always have generous breathing room (never colliding or clipping).
 */
function computeCleanPositions(rawNodes: GraphNode[]): Map<string, { x: number; y: number }> {
  const posMap = new Map<string, { x: number; y: number }>();
  if (rawNodes.length === 0) return posMap;

  // Cluster nodes into horizontal columns by x proximity (within 95px)
  const sortedByX = [...rawNodes].sort((a, b) => a.x - b.x || a.y - b.y);
  const columns: GraphNode[][] = [];
  for (const n of sortedByX) {
    const lastCol = columns[columns.length - 1];
    if (!lastCol || Math.abs(n.x - lastCol[0].x) > 95) {
      columns.push([n]);
    } else {
      lastCol.push(n);
    }
  }

  const COL_STEP = 262;
  const ROW_STEP = 104;
  const maxRows = Math.max(...columns.map((c) => c.length));
  const totalHeight = (maxRows - 1) * ROW_STEP;

  columns.forEach((col, colIdx) => {
    col.sort((a, b) => a.y - b.y);
    const colHeight = (col.length - 1) * ROW_STEP;
    const offsetY = (totalHeight - colHeight) / 2;
    col.forEach((n, rowIdx) => {
      posMap.set(n.id, {
        x: colIdx * COL_STEP,
        y: Math.round(offsetY + rowIdx * ROW_STEP),
      });
    });
  });

  return posMap;
}

function pickHandles(
  from: { x: number; y: number },
  to: { x: number; y: number }
): { sourceHandle: string; targetHandle: string } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) < 80) {
    return dy >= 0
      ? { sourceHandle: 'bottom-src', targetHandle: 'top' }
      : { sourceHandle: 'top-src', targetHandle: 'bottom' };
  }
  return dx >= 0
    ? { sourceHandle: 'right', targetHandle: 'left' }
    : { sourceHandle: 'left-src', targetHandle: 'right-tgt' };
}

function edgeStrokeColor(risk: 'clean' | 'warn' | 'danger') {
  if (risk === 'danger') return '#d93636';
  if (risk === 'warn') return '#c27a00';
  return '#8e8b82';
}

function FlowViewportInner({
  commit,
  selectedNodeId,
  riskPathOnly,
  onSelectNode,
  zoomAction,
}: {
  commit: NonNullable<GraphPayload['commit']>;
  selectedNodeId: string | null;
  riskPathOnly: boolean;
  onSelectNode: (id: string) => void;
  zoomAction: { type: 'in' | 'out' | 'fit'; nonce: number } | null;
}) {
  const { fitView, zoomIn, zoomOut } = useReactFlow();

  const layoutPositions = useMemo(() => computeCleanPositions(commit.nodes), [commit.commit_id, commit.nodes]);

  const initialNodes = useMemo<Node<EntityNodeData>[]>(() => {
    return commit.nodes.map((n) => ({
      id: n.id,
      type: 'entity',
      position: layoutPositions.get(n.id) ?? { x: n.x, y: n.y },
      data: {
        node: n,
        selected: n.id === selectedNodeId,
        dimmed: riskPathOnly && !n.on_risk_path,
      },
    }));
  }, [commit.commit_id, commit.nodes, layoutPositions]);

  const [nodes, setNodes, onNodesChange] = useNodesState<Node<EntityNodeData>>(initialNodes);

  useEffect(() => {
    setNodes(
      commit.nodes.map((n) => ({
        id: n.id,
        type: 'entity',
        position: layoutPositions.get(n.id) ?? { x: n.x, y: n.y },
        data: {
          node: n,
          selected: n.id === selectedNodeId,
          dimmed: riskPathOnly && !n.on_risk_path,
        },
      }))
    );
    const t = window.setTimeout(() => {
      fitView({ padding: 0.06, duration: 220, maxZoom: 1.1 });
    }, 35);
    return () => window.clearTimeout(t);
  }, [commit.commit_id]);

  useEffect(() => {
    if (!zoomAction) return;
    if (zoomAction.type === 'in') zoomIn({ duration: 160 });
    else if (zoomAction.type === 'out') zoomOut({ duration: 160 });
    else fitView({ padding: 0.06, duration: 220, maxZoom: 1.1 });
  }, [zoomAction, fitView, zoomIn, zoomOut]);

  useEffect(() => {
    setNodes((curr) =>
      curr.map((nd) => ({
        ...nd,
        data: {
          ...nd.data,
          selected: nd.id === selectedNodeId,
          dimmed: riskPathOnly && !nd.data.node.on_risk_path,
        },
      }))
    );
  }, [selectedNodeId, riskPathOnly, setNodes]);

  const computedEdges = useMemo<Edge[]>(() => {
    return commit.edges.flatMap((e, idx) => {
      const fromPos = layoutPositions.get(e.from);
      const toPos = layoutPositions.get(e.to);
      if (!fromPos || !toPos) return [];
      const handles = pickHandles(fromPos, toPos);
      const color = edgeStrokeColor(e.risk);
      const dimmed = riskPathOnly && !e.on_risk_path;
      const isHighlighted =
        selectedNodeId !== null && (e.from === selectedNodeId || e.to === selectedNodeId);

      return [
        {
          id: `${e.from}-${e.to}-${idx}`,
          source: e.from,
          target: e.to,
          sourceHandle: handles.sourceHandle,
          targetHandle: handles.targetHandle,
          type: 'smoothstep',
          animated: e.risk === 'danger' && Boolean(e.on_risk_path) && !dimmed,
          label: e.label,
          labelStyle: {
            fill: e.risk === 'danger' ? '#b42323' : '#4a4943',
            fontSize: 10.5,
            fontWeight: 500,
            fontFamily: 'Hanken Grotesk, sans-serif',
          },
          labelBgStyle: {
            fill: '#ffffff',
            fillOpacity: 0.96,
            stroke: isHighlighted ? color : '#e6e4df',
            strokeWidth: 1,
          },
          labelBgPadding: [6, 2.5] as [number, number],
          labelBgBorderRadius: 999,
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color,
            width: 14,
            height: 14,
          },
          style: {
            stroke: color,
            strokeWidth: isHighlighted ? 2 : e.on_risk_path ? 1.75 : 1.25,
            opacity: dimmed ? 0.14 : 1,
          },
        },
      ];
    });
  }, [commit, layoutPositions, selectedNodeId, riskPathOnly]);

  const [edges, setEdges, onEdgesChange] = useEdgesState(computedEdges);
  useEffect(() => {
    setEdges(computedEdges);
  }, [computedEdges, setEdges]);

  return (
    <ReactFlow
      className="light"
      style={{ background: '#faf9f6', colorScheme: 'light' }}
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onNodeClick={(_, n) => onSelectNode(n.id)}
      fitView
      fitViewOptions={{ padding: 0.06, maxZoom: 1.1 }}
      minZoom={0.3}
      maxZoom={1.5}
      proOptions={{ hideAttribution: true }}
    >
      <Background
        variant={BackgroundVariant.Dots}
        gap={20}
        size={1.1}
        color="#d8d5cc"
        bgColor="#faf9f6"
      />
    </ReactFlow>
  );
}

export function KnowledgeGraphStage({
  graph,
  onSelectCommit,
  loadingCommit,
  onOpenEvidence,
}: KnowledgeGraphStageProps) {
  const commit = graph.commit;
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [riskPathOnly, setRiskPathOnly] = useState(false);
  const [zoomAction, setZoomAction] = useState<{ type: 'in' | 'out' | 'fit'; nonce: number } | null>(null);

  const hasRiskPath = useMemo(
    () => Boolean(commit?.nodes.some((n) => n.on_risk_path)),
    [commit]
  );

  useEffect(() => {
    if (!commit || commit.nodes.length === 0) {
      setSelectedNodeId(null);
      return;
    }
    setSelectedNodeId((prev) => {
      if (prev && commit.nodes.some((n) => n.id === prev)) return prev;
      const priority =
        commit.nodes.find((n) => n.risk === 'danger' && n.kind === 'ring') ??
        commit.nodes.find((n) => n.risk === 'danger') ??
        commit.nodes.find((n) => n.risk === 'warn') ??
        commit.nodes[0];
      return priority.id;
    });
  }, [commit?.commit_id, commit?.nodes.length]);

  useEffect(() => {
    if (!hasRiskPath && riskPathOnly) setRiskPathOnly(false);
  }, [hasRiskPath, riskPathOnly]);

  if (!commit) return null;

  const nodeMap = new Map(commit.nodes.map((n) => [n.id, n]));
  const selectedNode =
    commit.nodes.find((n) => n.id === selectedNodeId) ?? commit.nodes[0] ?? null;

  const connectedEdges = selectedNode
    ? commit.edges.filter((e) => e.from === selectedNode.id || e.to === selectedNode.id)
    : [];

  const riskPct = Math.round(commit.risk_score * 100);
  const isIsolated = typeof commit.isolation_divider_x === 'number';

  return (
    <section className="flex flex-col gap-3.5">
      {/* Clean Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[18px] font-semibold text-fg leading-tight">Entity network</h2>
            <span className="font-mono-tabular text-xs text-fg-3">
              {commit.nodes.length} entities · {commit.edges.length} links
            </span>
          </div>
          <p className="text-sm text-fg-2 mt-1 max-w-[70ch]">{commit.narrative}</p>
        </div>

        {/* Minimal Snapshot Switcher (only when investigation evolved across steps) */}
        {graph.commits.length > 1 && (
          <div className="inline-flex items-center bg-surface p-0.5 rounded-control border border-line">
            {graph.commits.map((c, idx) => {
              const active = c.commit_id === commit.commit_id;
              const shortStage =
                idx === 0 ? 'Intake' : idx === 1 ? 'Registry' : 'After call';
              return (
                <button
                  key={c.commit_id}
                  type="button"
                  disabled={loadingCommit}
                  onClick={() => onSelectCommit(c.commit_id)}
                  className={`h-7 px-3 rounded-control text-xs font-medium cursor-pointer transition-colors ${
                    active ? 'bg-page text-fg shadow-card' : 'text-fg-3 hover:text-fg'
                  }`}
                >
                  {shortStage}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Unified Light Workbench: Toolbar + Left Canvas + Docked Right Inspector */}
      <div className="rounded-panel border border-line bg-page overflow-hidden shadow-card">
        {/* Clean Top Toolbar — ZERO floating controls over nodes */}
        <div className="px-4 py-2.5 border-b border-line bg-page flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3.5 text-xs text-fg-2">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-success" />
              <span>Clean</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-warn" />
              <span>Review</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-danger" />
              <span>Flagged</span>
            </span>
            {isIsolated && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-control bg-success-tint text-success-text font-medium">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Disconnected from watchlist</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {hasRiskPath && (
              <button
                type="button"
                onClick={() => setRiskPathOnly((v) => !v)}
                aria-pressed={riskPathOnly}
                className={`h-7 px-2.5 rounded-control text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  riskPathOnly
                    ? 'bg-accent-wash text-fg ring-1 ring-accent-line'
                    : 'bg-surface hover:bg-surface-2 text-fg-2 hover:text-fg'
                }`}
              >
                <Focus className="w-3.5 h-3.5" />
                <span>Risk path</span>
              </button>
            )}

            <div className="inline-flex items-center rounded-control border border-line bg-surface p-0.5">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setZoomAction({ type: 'out', nonce: Date.now() })}
                className="w-6 h-6 rounded-control hover:bg-page text-fg-2 hover:text-fg inline-flex items-center justify-center cursor-pointer transition-colors"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setZoomAction({ type: 'in', nonce: Date.now() })}
                className="w-6 h-6 rounded-control hover:bg-page text-fg-2 hover:text-fg inline-flex items-center justify-center cursor-pointer transition-colors"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Fit graph to view"
                onClick={() => setZoomAction({ type: 'fit', nonce: Date.now() })}
                className="w-6 h-6 rounded-control hover:bg-page text-fg-2 hover:text-fg inline-flex items-center justify-center cursor-pointer transition-colors"
              >
                <Maximize2 className="w-3 h-3" />
              </button>
            </div>

            <span
              className={`font-mono-tabular text-xs font-medium px-2.5 py-0.5 rounded-control ${
                riskPct >= 70
                  ? 'bg-danger-tint text-danger-text'
                  : riskPct >= 40
                  ? 'bg-warn-tint text-warn-text'
                  : 'bg-success-tint text-success-text'
              }`}
            >
              {riskPct}% · {commit.hop_count} hop{commit.hop_count === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        {/* Split Layout: Pure Light Canvas (left) + Docked Inspector (right) */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_264px]">
          <div
            className={`h-[540px] w-full bg-[#faf9f6] transition-opacity duration-200 ${
              loadingCommit ? 'opacity-50' : 'opacity-100'
            }`}
            role="region"
            aria-label="Interactive entity network graph"
          >
            <ReactFlowProvider>
              <FlowViewportInner
                commit={commit}
                selectedNodeId={selectedNodeId}
                riskPathOnly={riskPathOnly}
                onSelectNode={setSelectedNodeId}
                zoomAction={zoomAction}
              />
            </ReactFlowProvider>
          </div>

          {/* Docked Right-Hand Entity Inspector */}
          {selectedNode && (
            <aside className="border-t lg:border-t-0 lg:border-l border-line bg-page p-4 flex flex-col justify-between gap-4 overflow-y-auto max-h-[540px]">
              <div className="space-y-4">
                <div className="flex items-start gap-2.5">
                  <div
                    className={`w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0 mt-0.5 ${
                      selectedNode.risk === 'danger'
                        ? 'bg-danger-tint text-danger-text'
                        : selectedNode.risk === 'warn'
                        ? 'bg-warn-tint text-warn-text'
                        : selectedNode.risk === 'clean'
                        ? 'bg-success-tint text-success-text'
                        : 'bg-surface-2 text-fg-2'
                    }`}
                  >
                    <KindIcon kind={selectedNode.kind} className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-fg-3">
                      {kindLabel(selectedNode.kind)}
                    </div>
                    <h3 className="text-[14.5px] font-semibold text-fg leading-snug break-words">
                      {selectedNode.label}
                    </h3>
                    <p className="text-xs text-fg-2 mt-0.5">{selectedNode.sub}</p>
                  </div>
                </div>

                {selectedNode.on_risk_path && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-control bg-danger-tint text-danger-text text-xs font-medium">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>On flagged risk path</span>
                  </div>
                )}

                {selectedNode.facts && Object.keys(selectedNode.facts).length > 0 && (
                  <div className="rounded-field bg-surface divide-y divide-line">
                    {Object.entries(selectedNode.facts).map(([k, v]) => {
                      const isUrl = typeof v === 'string' && v.startsWith('http');
                      return (
                        <div key={k} className="px-3 py-2">
                          <div className="text-[10.5px] text-fg-3">{k}</div>
                          {isUrl ? (
                            <a
                              href={v}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs font-medium text-fg hover:underline inline-flex items-center gap-1 mt-0.5 break-all"
                            >
                              <span>View Companies House</span>
                              <ArrowUpRight className="w-3 h-3 shrink-0" />
                            </a>
                          ) : (
                            <div className="text-xs font-medium text-fg mt-0.5 break-words">
                              {v}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {connectedEdges.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-fg-3">Connected entities</div>
                    <div className="flex flex-col gap-1">
                      {connectedEdges.map((edge, idx) => {
                        const isOutbound = edge.from === selectedNode.id;
                        const other = nodeMap.get(isOutbound ? edge.to : edge.from);
                        if (!other) return null;
                        return (
                          <button
                            key={`${edge.from}-${edge.to}-${idx}`}
                            type="button"
                            onClick={() => setSelectedNodeId(other.id)}
                            className="w-full text-left px-2.5 py-1.5 rounded-[8px] bg-surface hover:bg-surface-2 transition-colors cursor-pointer flex items-center justify-between gap-2"
                          >
                            <span className="text-xs font-medium text-fg truncate">
                              {other.label}
                            </span>
                            <span className="text-[10.5px] text-fg-3 shrink-0">
                              {edge.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {selectedNode.evidence_id && (
                <button
                  type="button"
                  onClick={() => onOpenEvidence(selectedNode.evidence_id!)}
                  className="w-full h-8 px-3 rounded-control bg-surface-2 hover:bg-surface-3 text-fg text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <span className="font-mono-tabular">{selectedNode.evidence_id}</span>
                  <span>Open source record</span>
                  <ExternalLink className="w-3.5 h-3.5 text-fg-3" />
                </button>
              )}
            </aside>
          )}
        </div>
      </div>
    </section>
  );
}
