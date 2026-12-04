import { CheckCircle2, Plus, ShieldCheck } from 'lucide-react';
import React, { useState } from 'react';
import { TaintStateBadge } from '../components/DecisionBadge';
import type { AgentRole } from '../engine/types';
import { useAegis } from '../state/store';

export const SessionsPage: React.FC = () => {
  const {
    state,
    activeSession,
    createSession,
    switchSession,
    setSessionRole,
    markSessionReviewed,
  } = useAegis();

  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<AgentRole>('assistant');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    createSession(newName || `Session ${state.sessions.length + 1}`, newRole);
    setNewName('');
  };

  return (
    <div className="space-y-6">
      {/* Create Session */}
      <form
        onSubmit={handleCreate}
        className="bg-[#12161F] border border-[#232A3B] rounded-lg p-4 flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
      >
        <div className="flex-1">
          <label className="block text-xs font-medium text-[#8B949E] mb-1">
            New Session Label
          </label>
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="e.g., Q4 Finance Triage"
            className="w-full px-3 py-2 rounded-md bg-[#0B0E14] border border-[#232A3B] text-sm text-[#E6EDF3] focus:outline-none focus:border-[#FFB81C]"
          />
        </div>
        <div className="w-full sm:w-44">
          <label className="block text-xs font-medium text-[#8B949E] mb-1">
            Agent Role
          </label>
          <select
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as AgentRole)}
            className="w-full px-3 py-2 rounded-md bg-[#0B0E14] border border-[#232A3B] text-sm font-mono text-[#E6EDF3] focus:outline-none focus:border-[#FFB81C]"
          >
            <option value="assistant">assistant</option>
            <option value="summarizer">summarizer</option>
            <option value="admin">admin</option>
          </select>
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold bg-[#FFB81C] text-[#0B0E14] hover:bg-[#FFC94D] whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Session
        </button>
      </form>

      {/* Active Session Deep View */}
      <div className="bg-[#12161F] border border-[#232A3B] rounded-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-base font-display font-bold text-[#E6EDF3]">
                {activeSession.name}
              </h2>
              <TaintStateBadge tainted={activeSession.tainted} />
            </div>
            <div className="text-xs text-[#8B949E] font-mono mt-1">
              ID: {activeSession.id} · Created{' '}
              {new Date(activeSession.createdAt).toLocaleString()}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={activeSession.role}
              onChange={(e) =>
                setSessionRole(activeSession.id, e.target.value as AgentRole)
              }
              className="px-3 py-1.5 rounded bg-[#0B0E14] border border-[#232A3B] text-xs font-mono text-[#E6EDF3]"
            >
              <option value="assistant">Role: assistant</option>
              <option value="summarizer">Role: summarizer</option>
              <option value="admin">Role: admin</option>
            </select>
            {activeSession.tainted && (
              <button
                type="button"
                onClick={() => markSessionReviewed(activeSession.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 hover:bg-emerald-500/25 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Mark session reviewed
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded bg-[#0B0E14] border border-[#232A3B] space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#8B949E]">
              Recorded Taint Sources ({activeSession.taintSources.length})
            </h3>
            {activeSession.taintSources.length === 0 ? (
              <p className="text-xs text-[#8B949E]">No untrusted inputs recorded.</p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {activeSession.taintSources.map((ts, i) => (
                  <li key={i} className="text-[#E6EDF3]">
                    <span className="font-mono text-[#FFB81C]">{ts.source}</span> ·{' '}
                    <span className="text-[#8B949E]">{ts.reason}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="p-4 rounded bg-[#0B0E14] border border-[#232A3B] space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#8B949E]">
              Private Data & Schema Baseline
            </h3>
            <div className="text-xs text-[#E6EDF3]">
              Private files accessed:{' '}
              <span className="font-mono text-red-400">
                {activeSession.privateDataAccessed.length > 0
                  ? activeSession.privateDataAccessed.join(', ')
                  : 'None'}
              </span>
            </div>
            <div className="text-xs text-[#8B949E]">
              Tool description hashes locked:{' '}
              <span className="font-mono text-[#E6EDF3]">
                {Object.keys(activeSession.toolDescriptionHashes).length} tools
              </span>
            </div>
            {activeSession.reviewedClearedAt && (
              <div className="text-xs text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Taint cleared by review at{' '}
                {new Date(activeSession.reviewedClearedAt).toLocaleTimeString()}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* All Sessions List */}
      <div className="bg-[#12161F] border border-[#232A3B] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#232A3B]">
          <h3 className="text-sm font-semibold font-display text-[#E6EDF3]">
            All Sessions ({state.sessions.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#232A3B] text-[11px] uppercase tracking-wider text-[#8B949E] bg-[#0F131B]">
                <th className="py-2.5 px-4">Session</th>
                <th className="py-2.5 px-4">Role</th>
                <th className="py-2.5 px-4">Taint</th>
                <th className="py-2.5 px-4 text-right">Calls</th>
                <th className="py-2.5 px-4 text-right">Blocked</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#232A3B]/70">
              {state.sessions.map((s) => {
                const isActive = s.id === activeSession.id;
                return (
                  <tr key={s.id} className={isActive ? 'bg-[#FFB81C]/6' : ''}>
                    <td className="py-2.5 px-4 font-medium text-[#E6EDF3]">
                      {s.name}
                      <div className="font-mono text-[11px] text-[#8B949E]">
                        {s.id}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[#E6EDF3]">
                      {s.role}
                    </td>
                    <td className="py-2.5 px-4">
                      <TaintStateBadge tainted={s.tainted} />
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {s.totalCalls}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-red-400">
                      {s.blockedCalls}
                    </td>
                    <td className="py-2.5 px-4 text-right space-x-2 whitespace-nowrap">
                      {s.tainted && (
                        <button
                          type="button"
                          onClick={() => markSessionReviewed(s.id)}
                          className="text-emerald-400 hover:underline cursor-pointer"
                        >
                          Clear taint
                        </button>
                      )}
                      {!isActive && (
                        <button
                          type="button"
                          onClick={() => switchSession(s.id)}
                          className="text-[#FFB81C] hover:underline cursor-pointer"
                        >
                          Activate
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
