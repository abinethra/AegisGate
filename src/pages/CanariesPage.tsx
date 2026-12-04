import { KeyRound, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import React, { useState } from 'react';
import { useAegis } from '../state/store';

export const CanariesPage: React.FC = () => {
  const { state, createCanary, deleteCanary } = useAegis();
  const [label, setLabel] = useState('');
  const [plantedIn, setPlantedIn] = useState('.env');

  const triggerEvents = state.events.filter(
    (e) => e.decision.canariesTriggered.length > 0
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    createCanary(label || 'Staging Secret Canary', plantedIn);
    setLabel('');
  };

  return (
    <div className="space-y-6">
      {/* Create & Plant Canary */}
      <form
        onSubmit={handleCreate}
        className="bg-[#12161F] border border-[#232A3B] rounded-lg p-5 flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
      >
        <div className="flex-1">
          <label className="block text-xs font-medium text-[#8B949E] mb-1">
            Canary Label
          </label>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g., AWS Prod Honey-Token"
            className="w-full px-3 py-2 rounded-md bg-[#0B0E14] border border-[#232A3B] text-sm text-[#E6EDF3] focus:outline-none focus:border-[#FFB81C]"
          />
        </div>
        <div className="w-full sm:w-48">
          <label className="block text-xs font-medium text-[#8B949E] mb-1">
            Plant in Sandbox File
          </label>
          <select
            value={plantedIn}
            onChange={(e) => setPlantedIn(e.target.value)}
            className="w-full px-3 py-2 rounded-md bg-[#0B0E14] border border-[#232A3B] text-sm font-mono text-[#E6EDF3]"
          >
            <option value=".env">.env</option>
            <option value="notes.txt">notes.txt</option>
          </select>
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold bg-[#FFB81C] text-[#0B0E14] hover:bg-[#FFC94D] whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Generate & Plant Canary
        </button>
      </form>

      {/* Active Canaries Table */}
      <div className="bg-[#12161F] border border-[#232A3B] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#232A3B] flex items-center justify-between">
          <h2 className="text-sm font-semibold font-display text-[#E6EDF3]">
            Planted Canary Tokens ({state.canaries.length})
          </h2>
          <span className="text-xs text-[#8B949E]">
            Any outbound tool arg containing a canary (raw or Base64) triggers an immediate BLOCK
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#232A3B] text-[11px] uppercase tracking-wider text-[#8B949E] bg-[#0F131B]">
                <th className="py-2.5 px-4">Label</th>
                <th className="py-2.5 px-4">Token Value</th>
                <th className="py-2.5 px-4">Planted In</th>
                <th className="py-2.5 px-4 text-right">Triggers</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#232A3B]/70">
              {state.canaries.map((c) => (
                <tr key={c.id}>
                  <td className="py-3 px-4 font-medium text-[#E6EDF3]">
                    <div className="flex items-center gap-2">
                      <KeyRound className="w-3.5 h-3.5 text-[#FFB81C]" />
                      {c.label}
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono text-[#FFB81C]">{c.token}</td>
                  <td className="py-3 px-4 font-mono text-[#8B949E]">
                    {c.plantedIn}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    <span
                      className={
                        c.triggeredCount > 0 ? 'text-red-400 font-bold' : 'text-[#8B949E]'
                      }
                    >
                      {c.triggeredCount}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => deleteCanary(c.id)}
                      className="text-[#8B949E] hover:text-red-400 p-1 cursor-pointer"
                      aria-label={`Delete ${c.label}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Canary Trigger Log */}
      <div className="bg-[#12161F] border border-[#232A3B] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#232A3B]">
          <h3 className="text-sm font-semibold font-display text-[#E6EDF3]">
            Canary Leak Trigger Log ({triggerEvents.length})
          </h3>
        </div>
        {triggerEvents.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#8B949E]">
            No canary exfiltration attempts captured yet. Run Demo Mode or the Hidden-Text PDF scenario to trip a canary.
          </div>
        ) : (
          <div className="divide-y divide-[#232A3B]/70">
            {triggerEvents.map((evt) => (
              <div
                key={evt.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-mono font-semibold text-[#E6EDF3]">
                      {evt.tool} &rarr; {evt.target}
                    </div>
                    <div className="text-[#8B949E] mt-0.5">
                      Canary matched:{' '}
                      <span className="font-mono text-red-400">
                        {evt.decision.canariesTriggered
                          .map((c) => c.token)
                          .join(', ')}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="font-mono text-[#8B949E]">
                  {new Date(evt.timestamp).toLocaleTimeString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
