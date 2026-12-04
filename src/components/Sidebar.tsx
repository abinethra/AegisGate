import {
  Activity,
  BarChart3,
  BookOpen,
  Cpu,
  FileCode2,
  FlaskConical,
  KeyRound,
  Layers,
  Link2,
  Menu,
  PlaySquare,
  X,
} from 'lucide-react';
import React from 'react';
import { type NavPage, useAegis } from '../state/store';
import { ShieldLogo } from './ShieldLogo';

interface NavItem {
  id: NavPage;
  label: string;
  icon: React.FC<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'live-feed', label: 'Live Feed', icon: Activity },
  { id: 'playground', label: 'Attack Playground', icon: FlaskConical },
  { id: 'scenarios', label: 'Scenarios', icon: PlaySquare },
  { id: 'sessions', label: 'Sessions', icon: Layers },
  { id: 'policies', label: 'Policies', icon: FileCode2 },
  { id: 'canaries', label: 'Canaries', icon: KeyRound },
  { id: 'detector', label: 'Detector', icon: Cpu },
  { id: 'audit-log', label: 'Audit Log', icon: Link2 },
  { id: 'benchmark', label: 'Benchmark', icon: BarChart3 },
  { id: 'about', label: 'About', icon: BookOpen },
];

export const Sidebar: React.FC<{
  mobileOpen: boolean;
  onCloseMobile: () => void;
}> = ({ mobileOpen, onCloseMobile }) => {
  const { activePage, setActivePage, state } = useAegis();
  const heldCount = state.events.filter(
    (e) => e.decision.decision === 'ask' && !e.decision.humanOverride
  ).length;

  const navContent = (
    <div className="flex flex-col h-full bg-[#0F131B] border-r border-[#232A3B] w-64">
      <div className="flex items-center justify-between px-5 py-4 border-b border-[#232A3B]">
        <div className="flex items-center gap-2.5">
          <ShieldLogo className="w-7 h-7 shrink-0" />
          <span className="font-display font-bold text-lg tracking-tight text-[#E6EDF3] whitespace-nowrap">
            AegisGate
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 text-[#8B949E] hover:text-[#E6EDF3]"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActivePage(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#FFB81C]/12 text-[#FFB81C]'
                  : 'text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#161B26]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.id === 'live-feed' && heldCount > 0 && (
                <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-[#FFB81C] text-[#0B0E14] font-bold">
                  {heldCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-[#232A3B] text-xs text-[#8B949E] space-y-1">
        <div className="font-medium text-[#E6EDF3]">Taint-Aware Agent Proxy</div>
        <div>Stops a hijacked AI agent before its tool call runs.</div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block shrink-0">{navContent}</aside>

      {/* Mobile overlay drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 h-full">{navContent}</div>
        </div>
      )}
    </>
  );
};

export const MobileMenuButton: React.FC<{ onClick: () => void }> = ({
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className="lg:hidden p-2 rounded-md text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#161B26]"
    aria-label="Open menu"
  >
    <Menu className="w-5 h-5" />
  </button>
);
