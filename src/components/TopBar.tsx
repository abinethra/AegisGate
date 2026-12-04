import { Play, RotateCcw } from 'lucide-react';
import React from 'react';
import { type NavPage, useAegis } from '../state/store';
import { TaintStateBadge } from './DecisionBadge';
import { MobileMenuButton } from './Sidebar';

const PAGE_TITLES: Record<NavPage, string> = {
  'live-feed': 'Live Interception Feed',
  playground: 'Attack Playground',
  scenarios: 'One-Click Attack Scenarios',
  sessions: 'Sessions & Taint State',
  policies: 'Policy & RBAC Engine',
  canaries: 'Canary Tokens',
  detector: 'ML Prompt-Injection Detector',
  'audit-log': 'Hash-Chained Audit Log',
  benchmark: 'Security Benchmark Suite',
  about: 'Architecture & References',
};

export const TopBar: React.FC<{ onOpenMobileMenu: () => void }> = ({
  onOpenMobileMenu,
}) => {
  const {
    activePage,
    activeSession,
    demoProgress,
    runDemoMode,
    resetEverything,
  } = useAegis();

  return (
    <header className="sticky top-0 z-30 bg-[#0B0E14]/95 backdrop-blur border-b border-[#232A3B]">
      <div className="flex items-center justify-between gap-4 px-4 sm:px-6 py-3">
        {/* Left: Mobile menu + Page title */}
        <div className="flex items-center gap-3 min-w-0">
          <MobileMenuButton onClick={onOpenMobileMenu} />
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-display font-bold text-[#E6EDF3] truncate">
              {PAGE_TITLES[activePage]}
            </h1>
            <div className="hidden sm:flex items-center gap-2 text-xs text-[#8B949E]">
              <span className="truncate">{activeSession.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">Role: {activeSession.role}</span>
            </div>
          </div>
        </div>

        {/* Center/Right: Taint badge + Demo Mode + Reset */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden md:block">
            <TaintStateBadge tainted={activeSession.tainted} />
          </div>
          <button
            type="button"
            onClick={() => void runDemoMode()}
            disabled={demoProgress.running}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold bg-[#FFB81C] text-[#0B0E14] hover:bg-[#FFC94D] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            {demoProgress.running ? 'Running Demo...' : 'Demo Mode'}
          </button>
          <button
            type="button"
            onClick={resetEverything}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium bg-[#161B26] text-[#E6EDF3] border border-[#232A3B] hover:border-[#3A4560] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Reset everything</span>
          </button>
        </div>
      </div>

      {/* Live Demo Mode Story Banner when running or just completed */}
      {(demoProgress.running || demoProgress.completed) && (
        <div className="px-4 sm:px-6 py-2 bg-[#FFB81C]/10 border-t border-[#FFB81C]/25 flex items-center justify-between gap-3 text-xs">
          <span className="font-mono text-[#FFB81C] font-medium">
            {demoProgress.stepLabel}
          </span>
          <span className="text-[#8B949E] shrink-0 font-mono">
            {demoProgress.completed ? 'Verified' : `Step ${demoProgress.stepIndex}/4`}
          </span>
        </div>
      )}
    </header>
  );
};
