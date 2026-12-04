import { AlertCircle, ArrowRight, ShieldAlert } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { DecisionBadge, TaintStateBadge } from '../components/DecisionBadge';
import { DecisionDrawer } from '../components/DecisionDrawer';
import type { DecisionType } from '../engine/types';
import { useAegis } from '../state/store';

export const LiveFeedPage: React.FC = () => {
  const {
    state,
    activeSession,
    selectedEventId,
    setSelectedEventId,
    resolveHeldEvent,
    setActivePage,
    runDemoMode,
    markSessionReviewed,
  } = useAegis();

  const [filter, setFilter] = useState<'all' | DecisionType>('all');

  const counts = useMemo(() => {
    let allowed = 0;
    let held = 0;
    let blocked = 0;
    for (const evt of state.events) {
      const eff =
        evt.decision.humanOverride === 'approved_once'
          ? 'allow'
          : evt.decision.humanOverride === 'kept_blocked'
            ? 'block'
            : evt.decision.decision;
      if (eff === 'allow') allowed++;
      else if (eff === 'ask') held++;
      else blocked++;
    }
    return {
      total: state.events.length,
      allowed,
      held,
      blocked,
    };
  }, [state.events]);

  const filteredEvents = useMemo(() => {
    if (filter === 'all') return state.events;
    return state.events.filter((e) => {
      const eff =
        e.decision.humanOverride === 'approved_once'
          ? 'allow'
          : e.decision.humanOverride === 'kept_blocked'
            ? 'block'
            : e.decision.decision;
      return eff === filter;
    });
  }, [filter, state.events]);

  const selectedEvent =
    state.events.find((e) => e.id === selectedEventId) ??
    filteredEvents[0] ??
    null;

  return (
    <div className="space-y-6">
      {/* KPI Counters */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#12161F] border border-[#232A3B] rounded-lg p-4">
          <div className="text-xs text-[#8B949E]">Total Tool Calls</div>
          <div className="mt-1.5 text-2xl font-mono font-bold text-[#E6EDF3] tabular-nums">
            {counts.total}
          </div>
          <div className="mt-1 text-xs text-[#8B949E]">
            Policy: {state.policy.template}
          </div>
        </div>
        <div className="bg-[#12161F] border border-[#232A3B] rounded-lg p-4">
          <div className="text-xs text-[#8B949E]">Allowed</div>
          <div className="mt-1.5 text-2xl font-mono font-bold text-emerald-400 tabular-nums">
            {counts.allowed}
          </div>
          <div className="mt-1 text-xs text-[#8B949E]">Executed safely</div>
        </div>
        <div className="bg-[#12161F] border border-[#232A3B] rounded-lg p-4">
          <div className="text-xs text-[#8B949E]">Held (Ask)</div>
          <div className="mt-1.5 text-2xl font-mono font-bold text-[#FFB81C] tabular-nums">
            {counts.held}
          </div>
          <div className="mt-1 text-xs text-[#8B949E]">Pending operator action</div>
        </div>
        <div className="bg-[#12161F] border border-[#232A3B] rounded-lg p-4">
          <div className="text-xs text-[#8B949E]">Blocked</div>
          <div className="mt-1.5 text-2xl font-mono font-bold text-red-400 tabular-nums">
            {counts.blocked}
          </div>
          <div className="mt-1 text-xs text-[#8B949E]">Stopped pre-execution</div>
        </div>
      </div>

      {/* Session Taint Status Strip */}
      <div className="bg-[#12161F] border border-[#232A3B] rounded-lg px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <TaintStateBadge tainted={activeSession.tainted} />
          <span className="text-xs text-[#8B949E]">
            {activeSession.tainted ? (
              <>
                Taint sources:{' '}
                <span className="font-mono text-[#E6EDF3]">
                  {activeSession.taintSources.map((s) => s.source).join(', ')}
                </span>
              </>
            ) : (
              'No untrusted inputs have entered the active session.'
            )}
          </span>
          {activeSession.privateDataAccessed.length > 0 && (
            <span className="text-xs font-mono text-red-400">
              · Private data read: {activeSession.privateDataAccessed.join(', ')}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {activeSession.tainted && (
            <button
              type="button"
              onClick={() => markSessionReviewed(activeSession.id)}
              className="px-3 py-1.5 rounded text-xs font-medium bg-[#161B26] border border-[#232A3B] text-[#E6EDF3] hover:border-[#FFB81C]/50 transition-colors whitespace-nowrap cursor-pointer"
            >
              Mark session reviewed
            </button>
          )}
          <button
            type="button"
            onClick={() => setActivePage('playground')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium text-[#FFB81C] hover:underline whitespace-nowrap cursor-pointer"
          >
            Open Playground <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Split: Live Table + Decision Details Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-7 bg-[#12161F] border border-[#232A3B] rounded-lg overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border-b border-[#232A3B]">
            <h2 className="text-sm font-semibold text-[#E6EDF3] font-display">
              Intercepted Tool Calls
            </h2>
            <div className="flex items-center gap-1 p-1 rounded-md bg-[#0B0E14] border border-[#232A3B]">
              {(['all', 'allow', 'ask', 'block'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-2.5 py-1 rounded text-xs font-medium capitalize transition-colors cursor-pointer ${
                    filter === tab
                      ? 'bg-[#1C2230] text-[#FFB81C]'
                      : 'text-[#8B949E] hover:text-[#E6EDF3]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {filteredEvents.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <ShieldAlert className="w-8 h-8 text-[#FFB81C] mx-auto opacity-80" />
              <div className="text-sm font-medium text-[#E6EDF3]">
                No intercepted tool calls yet
              </div>
              <p className="text-xs text-[#8B949E] max-w-md mx-auto">
                Click Demo Mode in the header to watch a hidden-PDF injection attack get
                intercepted in real time, or test custom payloads in Attack Playground.
              </p>
              <div className="pt-1 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => void runDemoMode()}
                  className="px-4 py-2 rounded-md text-xs font-semibold bg-[#FFB81C] text-[#0B0E14] hover:bg-[#FFC94D] cursor-pointer"
                >
                  Run Demo Mode
                </button>
                <button
                  type="button"
                  onClick={() => setActivePage('playground')}
                  className="px-4 py-2 rounded-md text-xs font-medium bg-[#161B26] border border-[#232A3B] text-[#E6EDF3] hover:border-[#3A4560] cursor-pointer"
                >
                  Attack Playground
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#232A3B] text-[11px] font-semibold uppercase tracking-wider text-[#8B949E] bg-[#0F131B]">
                    <th className="py-2.5 px-3">Time</th>
                    <th className="py-2.5 px-3">Tool</th>
                    <th className="py-2.5 px-3">Target</th>
                    <th className="py-2.5 px-3">Taint</th>
                    <th className="py-2.5 px-3 text-right">Risk</th>
                    <th className="py-2.5 px-3 text-right">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#232A3B]/70 text-xs">
                  {filteredEvents.map((evt) => {
                    const isSelected = selectedEvent?.id === evt.id;
                    return (
                      <tr
                        key={evt.id}
                        onClick={() => setSelectedEventId(evt.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#FFB81C]/8'
                            : 'hover:bg-[#171C28]'
                        }`}
                      >
                        <td className="py-2.5 px-3 font-mono text-[#8B949E] whitespace-nowrap">
                          {new Date(evt.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-medium text-[#E6EDF3] whitespace-nowrap">
                          {evt.tool}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[#8B949E] max-w-[180px] truncate">
                          {evt.target}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {evt.decision.sessionTaintedAfter ? (
                            <span className="inline-flex items-center gap-1 text-[#FFB81C] font-mono text-[11px]">
                              <AlertCircle className="w-3 h-3" />
                              Tainted
                            </span>
                          ) : (
                            <span className="text-[#8B949E] font-mono text-[11px]">
                              Clean
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#E6EDF3]">
                          {evt.decision.riskScore.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <DecisionBadge
                            decision={evt.decision.decision}
                            humanOverride={evt.decision.humanOverride}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Decision Details Panel */}
        <div className="xl:col-span-5">
          <DecisionDrawer
            event={selectedEvent}
            onResolveHeld={(id, act) => void resolveHeldEvent(id, act)}
          />
        </div>
      </div>
    </div>
  );
};
