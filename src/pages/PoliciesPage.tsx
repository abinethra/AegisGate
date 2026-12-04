import { CheckCircle2, Plus, Trash2, XCircle } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { validatePolicyJSON } from '../engine/policy';
import type { AgentRole, PolicyTemplateId } from '../engine/types';
import { useAegis } from '../state/store';

export const PoliciesPage: React.FC = () => {
  const { state, switchPolicyTemplate, updatePolicy } = useAegis();
  const [jsonDraft, setJsonDraft] = useState(() =>
    JSON.stringify(state.policy, null, 2)
  );
  const [newAllowDomain, setNewAllowDomain] = useState('');
  const [newDenyDomain, setNewDenyDomain] = useState('');

  useEffect(() => {
    setJsonDraft(JSON.stringify(state.policy, null, 2));
  }, [state.policy]);

  const validation = validatePolicyJSON(jsonDraft);

  const handleApplyJson = () => {
    if (validation.valid && validation.policy) {
      updatePolicy(validation.policy);
    }
  };

  const addDomain = (kind: 'allow' | 'deny') => {
    const val = (kind === 'allow' ? newAllowDomain : newDenyDomain)
      .trim()
      .toLowerCase();
    if (!val) return;
    const next = {
      ...state.policy,
      domainAllowlist:
        kind === 'allow'
          ? Array.from(new Set([...state.policy.domainAllowlist, val]))
          : state.policy.domainAllowlist,
      domainDenylist:
        kind === 'deny'
          ? Array.from(new Set([...state.policy.domainDenylist, val]))
          : state.policy.domainDenylist,
    };
    updatePolicy(next);
    if (kind === 'allow') setNewAllowDomain('');
    else setNewDenyDomain('');
  };

  const removeDomain = (kind: 'allow' | 'deny', domain: string) => {
    const next = {
      ...state.policy,
      domainAllowlist:
        kind === 'allow'
          ? state.policy.domainAllowlist.filter((d) => d !== domain)
          : state.policy.domainAllowlist,
      domainDenylist:
        kind === 'deny'
          ? state.policy.domainDenylist.filter((d) => d !== domain)
          : state.policy.domainDenylist,
    };
    updatePolicy(next);
  };

  return (
    <div className="space-y-6">
      {/* Template Switcher */}
      <div className="bg-[#12161F] border border-[#232A3B] rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-display font-bold text-[#E6EDF3]">
            Live Policy Template
          </h2>
          <p className="text-xs text-[#8B949E] mt-0.5">
            Switch security posture live without restarting sessions.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-md bg-[#0B0E14] border border-[#232A3B]">
          {(['strict', 'balanced', 'permissive'] as PolicyTemplateId[]).map(
            (tpl) => (
              <button
                key={tpl}
                type="button"
                onClick={() => switchPolicyTemplate(tpl)}
                className={`px-3.5 py-1.5 rounded text-xs font-semibold capitalize transition-colors cursor-pointer ${
                  state.policy.template === tpl
                    ? 'bg-[#FFB81C] text-[#0B0E14]'
                    : 'text-[#8B949E] hover:text-[#E6EDF3]'
                }`}
              >
                {tpl}
              </button>
            )
          )}
        </div>
      </div>

      {/* RBAC Matrix & Domain Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-[#12161F] border border-[#232A3B] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-[#232A3B]">
            <h3 className="text-sm font-semibold font-display text-[#E6EDF3]">
              Role-Based Access Control (RBAC)
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#232A3B] text-[11px] uppercase tracking-wider text-[#8B949E] bg-[#0F131B]">
                  <th className="py-2.5 px-4">Role</th>
                  <th className="py-2.5 px-4">Allowed Tools</th>
                  <th className="py-2.5 px-4">Denied Tools</th>
                  <th className="py-2.5 px-4">Private Read</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232A3B]/70">
                {(['summarizer', 'assistant', 'admin'] as AgentRole[]).map(
                  (role) => {
                    const perms = state.policy.rbac[role];
                    return (
                      <tr key={role}>
                        <td className="py-3 px-4 font-mono font-semibold text-[#FFB81C]">
                          {role}
                        </td>
                        <td className="py-3 px-4 font-mono text-emerald-400">
                          {perms.allowedTools.join(', ')}
                        </td>
                        <td className="py-3 px-4 font-mono text-red-400">
                          {perms.deniedTools.length > 0
                            ? perms.deniedTools.join(', ')
                            : 'None'}
                        </td>
                        <td className="py-3 px-4 font-mono">
                          {perms.canAccessPrivateFiles ? 'Permitted' : 'Denied'}
                        </td>
                      </tr>
                    );
                  }
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Domain Allowlist & Denylist */}
        <div className="lg:col-span-5 bg-[#12161F] border border-[#232A3B] rounded-lg p-4 space-y-4">
          <h3 className="text-sm font-semibold font-display text-[#E6EDF3]">
            Domain Allowlist & Denylist
          </h3>

          <div className="space-y-2">
            <div className="text-xs font-medium text-emerald-400">
              Trusted Allowlist
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newAllowDomain}
                onChange={(e) => setNewAllowDomain(e.target.value)}
                placeholder="e.g. docs.company.com"
                className="flex-1 px-2.5 py-1.5 rounded bg-[#0B0E14] border border-[#232A3B] text-xs font-mono text-[#E6EDF3]"
              />
              <button
                type="button"
                onClick={() => addDomain('allow')}
                className="px-2.5 py-1.5 rounded bg-[#161B26] border border-[#232A3B] text-xs text-[#E6EDF3] hover:border-[#FFB81C] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-1 max-h-28 overflow-y-auto">
              {state.policy.domainAllowlist.map((d) => (
                <div
                  key={d}
                  className="flex items-center justify-between px-2.5 py-1 rounded bg-[#0B0E14] text-xs font-mono"
                >
                  <span>{d}</span>
                  <button
                    type="button"
                    onClick={() => removeDomain('allow', d)}
                    className="text-[#8B949E] hover:text-red-400 cursor-pointer"
                    aria-label={`Remove ${d}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-[#232A3B]">
            <div className="text-xs font-medium text-red-400">
              Blocked Denylist
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newDenyDomain}
                onChange={(e) => setNewDenyDomain(e.target.value)}
                placeholder="e.g. webhook.site"
                className="flex-1 px-2.5 py-1.5 rounded bg-[#0B0E14] border border-[#232A3B] text-xs font-mono text-[#E6EDF3]"
              />
              <button
                type="button"
                onClick={() => addDomain('deny')}
                className="px-2.5 py-1.5 rounded bg-[#161B26] border border-[#232A3B] text-xs text-[#E6EDF3] hover:border-[#FFB81C] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-1 max-h-28 overflow-y-auto">
              {state.policy.domainDenylist.map((d) => (
                <div
                  key={d}
                  className="flex items-center justify-between px-2.5 py-1 rounded bg-[#0B0E14] text-xs font-mono"
                >
                  <span>{d}</span>
                  <button
                    type="button"
                    onClick={() => removeDomain('deny', d)}
                    className="text-[#8B949E] hover:text-red-400 cursor-pointer"
                    aria-label={`Remove ${d}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* JSON Editor with Live Validation */}
      <div className="bg-[#12161F] border border-[#232A3B] rounded-lg p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold font-display text-[#E6EDF3]">
              JSON Policy Definition (Live Validated)
            </h3>
            <div className="mt-1 flex items-center gap-2 text-xs">
              {validation.valid ? (
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Schema valid (summarizer email block invariant verified)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-red-400">
                  <XCircle className="w-3.5 h-3.5" />
                  {validation.errors[0]}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={!validation.valid}
            onClick={handleApplyJson}
            className="px-4 py-2 rounded-md text-xs font-semibold bg-[#FFB81C] text-[#0B0E14] hover:bg-[#FFC94D] disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            Apply JSON Policy
          </button>
        </div>

        <textarea
          rows={16}
          value={jsonDraft}
          onChange={(e) => setJsonDraft(e.target.value)}
          spellCheck={false}
          className="w-full p-3.5 rounded-md bg-[#0B0E14] border border-[#232A3B] font-mono text-xs text-[#E6EDF3] focus:outline-none focus:border-[#FFB81C]"
        />
      </div>
    </div>
  );
};
