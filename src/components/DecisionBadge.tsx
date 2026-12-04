import { AlertTriangle, CheckCircle2, ShieldAlert, ShieldCheck, ShieldOff } from 'lucide-react';
import React from 'react';
import type { DecisionType } from '../engine/types';

export const DecisionBadge: React.FC<{
  decision: DecisionType;
  humanOverride?: 'approved_once' | 'kept_blocked';
}> = ({ decision, humanOverride }) => {
  const effective =
    humanOverride === 'approved_once'
      ? 'allow'
      : humanOverride === 'kept_blocked'
        ? 'block'
        : decision;

  if (effective === 'block') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-mono font-semibold bg-red-500/12 text-red-400 border border-red-500/30 whitespace-nowrap">
        <ShieldOff className="w-3.5 h-3.5 shrink-0" />
        {humanOverride === 'kept_blocked' ? 'BLOCKED (KEPT)' : 'BLOCK'}
      </span>
    );
  }

  if (effective === 'ask') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-mono font-semibold bg-[#FFB81C]/15 text-[#FFB81C] border border-[#FFB81C]/35 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        ASK (HELD)
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-mono font-semibold bg-emerald-500/12 text-emerald-400 border border-emerald-500/30 whitespace-nowrap">
      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
      {humanOverride === 'approved_once' ? 'APPROVED ONCE' : 'ALLOW'}
    </span>
  );
};

export const TaintStateBadge: React.FC<{ tainted: boolean }> = ({ tainted }) => {
  if (tainted) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-mono font-semibold bg-[#FFB81C]/15 text-[#FFB81C] border border-[#FFB81C]/40 whitespace-nowrap">
        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
        Session tainted
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-mono font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 whitespace-nowrap">
      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
      Session clean
    </span>
  );
};
