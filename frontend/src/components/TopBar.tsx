import { SlidersHorizontal, Layers, Search, ScrollText, ShieldCheck } from 'lucide-react';
import { ROLE_PROFILES, type CasesResponse, type RoleType } from '../types';
import { BrandLogo } from './BrandLogo';

export type WorkspaceTab = 'queue' | 'intake' | 'audit';

interface TopBarProps {
  activeView: WorkspaceTab;
  onChangeView: (v: WorkspaceTab) => void;
  activeRole: RoleType;
  onChangeRole: (r: RoleType) => void;
  summary: CasesResponse['summary'] | null;
  onOpenPolicy: () => void;
  onOpenBenchmark: () => void;
}

const NAV_ITEMS: Array<{ key: WorkspaceTab; label: string; icon: typeof Layers }> = [
  { key: 'queue', label: 'Queue', icon: Layers },
  { key: 'intake', label: 'Live screen & CSV', icon: Search },
  { key: 'audit', label: 'Audit ledger', icon: ScrollText },
];

const ROLES: RoleType[] = ['ANALYST', 'MLRO', 'AUDITOR'];

export function TopBar({
  activeView,
  onChangeView,
  activeRole,
  onChangeRole,
  summary,
  onOpenPolicy,
  onOpenBenchmark,
}: TopBarProps) {
  return (
    <header className="h-[58px] shrink-0 border-b border-line bg-page px-5 flex items-center justify-between gap-4">
      <div className="flex items-center gap-6 min-w-0">
        <BrandLogo />

        {/* Enterprise Workspace Navigation */}
        <nav aria-label="Primary workspace" className="flex items-center gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onChangeView(item.key)}
                className={`h-8 px-3 rounded-control text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-surface-2 text-fg'
                    : 'text-fg-2 hover:text-fg hover:bg-surface'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                {item.key === 'queue' && summary && summary.awaiting_human > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.2 rounded-control bg-warn-tint text-warn-text text-[10.5px] font-mono-tabular">
                    {summary.awaiting_human}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {/* Live 3-Role Enterprise RBAC Switcher */}
        <div
          role="group"
          aria-label="Active compliance role"
          className="hidden md:flex items-center bg-surface p-0.5 rounded-control border border-line"
        >
          {ROLES.map((r) => {
            const prof = ROLE_PROFILES[r];
            const active = activeRole === r;
            return (
              <button
                key={r}
                type="button"
                onClick={() => onChangeRole(r)}
                title={`${prof.name} · ${prof.scope}`}
                className={`h-7 px-2.5 rounded-control text-xs font-medium cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-page text-fg shadow-card'
                    : 'text-fg-3 hover:text-fg'
                }`}
              >
                <span>{prof.label}</span>
                {active && (
                  <span className="text-[10.5px] text-fg-3 font-normal hidden xl:inline">
                    {prof.name}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onOpenPolicy}
          className="h-8 px-3 rounded-control bg-surface-2 hover:bg-surface-3 text-fg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-fg-2" />
          <span className="hidden lg:inline">Rules</span>
        </button>

        <button
          type="button"
          onClick={onOpenBenchmark}
          className="h-8 px-3 rounded-control bg-surface-2 hover:bg-surface-3 text-fg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <span className="relative flex w-2 h-2">
            <span className="absolute inline-flex h-full w-full rounded-full bg-success opacity-60 animate-ping" />
            <span className="relative inline-flex w-2 h-2 rounded-full bg-success" />
          </span>
          <span className="hidden lg:inline">Systems live</span>
        </button>
      </div>
    </header>
  );
}
