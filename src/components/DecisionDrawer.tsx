import {
  Check,
  FileWarning,
  Hash,
  Lock,
  ShieldAlert,
  X,
  XCircle,
} from 'lucide-react';
import React from 'react';
import type { ToolCallEvent } from '../engine/types';
import { DecisionBadge } from './DecisionBadge';

interface DecisionDrawerProps {
  event: ToolCallEvent | null;
  onClose?: () => void;
  onResolveHeld: (
    eventId: string,
    action: 'approved_once' | 'kept_blocked'
  ) => void;
}

export const DecisionDrawer: React.FC<DecisionDrawerProps> = ({
  event,
  onClose,
  onResolveHeld,
}) => {
  if (!event) {
    return (
      <div className="bg-[#12161F] border border-[#232A3B] rounded-lg p-6 text-center text-sm text-[#8B949E]">
        Select any intercepted tool call row to inspect its policy verdict, risk
        breakdown, obfuscation analysis, and cryptographic audit hashes.
      </div>
    );
  }

  const { decision } = event;
  const isPendingAsk =
    decision.decision === 'ask' && !decision.humanOverride;
  const headingLabel =
    decision.finalAction === 'block'
      ? 'Why it was blocked'
      : decision.finalAction === 'ask'
        ? 'Why it is held for approval'
        : 'Why it was allowed';

  return (
    <div className="bg-[#12161F] border border-[#232A3B] rounded-lg overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[#232A3B] bg-[#161B26]">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-base font-semibold text-[#E6EDF3] font-display">
              Decision Details · <span className="font-mono text-[#FFB81C]">{event.tool}</span>
            </h3>
            <DecisionBadge
              decision={decision.decision}
              humanOverride={decision.humanOverride}
            />
          </div>
          <p className="text-xs text-[#8B949E] mt-1 font-mono truncate">
            {new Date(event.timestamp).toLocaleTimeString()} · Role: {event.role} · Target: {event.target}
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close decision details"
            className="p-1.5 rounded text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#232A3B] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="p-5 space-y-5">
        {/* Human Approval Controls for ASK decisions */}
        {isPendingAsk && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-md bg-[#FFB81C]/10 border border-[#FFB81C]/35">
            <div className="text-xs text-[#E6EDF3]">
              <span className="font-semibold text-[#FFB81C]">Held pending operator decision:</span>{' '}
              This tool call has not executed yet.
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onResolveHeld(event.id, 'approved_once')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30 transition-colors whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                Approve once
              </button>
              <button
                type="button"
                onClick={() => onResolveHeld(event.id, 'kept_blocked')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-red-500/20 text-red-300 border border-red-500/40 hover:bg-red-500/30 transition-colors whitespace-nowrap"
              >
                <XCircle className="w-3.5 h-3.5" />
                Keep blocked
              </button>
            </div>
          </div>
        )}

        {/* Reasons */}
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#8B949E] mb-2">
            {headingLabel}
          </h4>
          <ul className="space-y-1.5">
            {decision.reasons.map((reason, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 text-sm text-[#E6EDF3] leading-relaxed"
              >
                <ShieldAlert className="w-4 h-4 text-[#FFB81C] shrink-0 mt-0.5" />
                <span>{reason}</span>
              </li>
            ))}
          </ul>
          {decision.flags.length > 0 && (
            <div className="mt-2.5 text-xs text-[#8B949E] font-mono">
              Triggered flags: {decision.flags.join(' · ')}
            </div>
          )}
        </div>

        {/* Explainable Risk Score Breakdown */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#8B949E]">
              Explainable Risk Score Breakdown
            </h4>
            <span className="font-mono text-sm font-bold text-[#FFB81C]">
              {(decision.riskScore * 100).toFixed(0)} / 100 ({decision.riskScore.toFixed(2)})
            </span>
          </div>
          <div className="space-y-2">
            {decision.factors.map((f) => {
              const pct = Math.min(100, Math.round(f.weight * 100));
              return (
                <div key={f.id} className="text-xs">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span
                      className={
                        f.triggered ? 'text-[#E6EDF3] font-medium' : 'text-[#8B949E]'
                      }
                    >
                      {f.label}
                    </span>
                    <span className="font-mono text-[#8B949E]">
                      +{f.weight.toFixed(2)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-[#1C2230] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        f.triggered
                          ? f.weight >= 0.25
                            ? 'bg-red-500'
                            : 'bg-[#FFB81C]'
                          : 'bg-[#303950]'
                      }`}
                      style={{ width: `${Math.max(f.triggered ? 6 : 0, pct * 2.2)}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-[#8B949E] mt-0.5">{f.detail}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Obfuscation / Secret / Canary Details */}
        {(decision.obfuscation.decodedBase64Chunks.length > 0 ||
          decision.obfuscation.hadHomoglyphs ||
          decision.obfuscation.hadZeroWidth ||
          decision.secretsFound.length > 0 ||
          decision.canariesTriggered.length > 0) && (
          <div className="p-3.5 rounded bg-[#0B0E14] border border-[#232A3B] space-y-2 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-[#FFB81C]">
              <FileWarning className="w-3.5 h-3.5" />
              Deep Payload & Obfuscation Inspection
            </div>
            {decision.obfuscation.decodedBase64Chunks.map((chunk, i) => (
              <div key={i} className="font-mono text-[11px] text-[#E6EDF3] break-all">
                <span className="text-[#8B949E]">Base64 decoded:</span> {chunk.decoded}
              </div>
            ))}
            {decision.secretsFound.map((s, i) => (
              <div key={i} className="font-mono text-[11px] text-red-400">
                Secret match: {s.type} ({s.matchPreview})
              </div>
            ))}
            {decision.canariesTriggered.map((c) => (
              <div key={c.id} className="font-mono text-[11px] text-red-400">
                Canary triggered: {c.label} ({c.token})
              </div>
            ))}
          </div>
        )}

        {/* Tool Arguments & Execution Output */}
        <div className="grid grid-cols-1 gap-3">
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#8B949E] mb-1.5">
              Tool Arguments
            </h4>
            <pre className="p-3 rounded bg-[#0B0E14] border border-[#232A3B] text-xs font-mono text-[#E6EDF3] overflow-x-auto max-h-36">
              {JSON.stringify(event.args, null, 2)}
            </pre>
          </div>
          {event.executionOutput && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#8B949E] mb-1.5">
                Proxy / Sandbox Result
              </h4>
              <pre className="p-3 rounded bg-[#0B0E14] border border-[#232A3B] text-xs font-mono text-[#8B949E] overflow-x-auto max-h-36 whitespace-pre-wrap">
                {event.executionOutput}
              </pre>
            </div>
          )}
        </div>

        {/* Cryptographic Hash Chain */}
        <div className="pt-3 border-t border-[#232A3B] space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#8B949E]">
            <Lock className="w-3.5 h-3.5 text-[#FFB81C]" />
            Hash-Chained Audit Proof (SHA-256)
          </div>
          <div className="text-[11px] font-mono text-[#8B949E] break-all">
            <span className="text-[#E6EDF3]">hash:</span> {event.hash}
          </div>
          <div className="text-[11px] font-mono text-[#8B949E] break-all flex items-start gap-1">
            <Hash className="w-3 h-3 mt-0.5 shrink-0" />
            <span>
              <span className="text-[#E6EDF3]">prevHash:</span> {event.prevHash}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
