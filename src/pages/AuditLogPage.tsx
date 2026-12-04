import {
  AlertOctagon,
  CheckCircle2,
  Download,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import React from 'react';
import { DecisionBadge } from '../components/DecisionBadge';
import { exportAuditCEF } from '../engine/audit';
import { useAegis } from '../state/store';

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const AuditLogPage: React.FC = () => {
  const { state, lastAuditVerification, verifyAuditNow, tamperAuditEntry } =
    useAegis();

  const handleExportJSON = () => {
    downloadTextFile(
      `aegisgate-audit-${Date.now()}.json`,
      JSON.stringify(state.auditChain, null, 2),
      'application/json'
    );
  };

  const handleExportCEF = () => {
    downloadTextFile(
      `aegisgate-audit-${Date.now()}.cef.log`,
      exportAuditCEF(state.auditChain),
      'text/plain'
    );
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-[#12161F] border border-[#232A3B] rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold font-display text-[#E6EDF3]">
            SHA-256 Hash-Chained Audit Ledger ({state.auditChain.length} entries)
          </h2>
          <p className="text-xs text-[#8B949E] mt-0.5">
            Every entry stores the SHA-256 digest of the previous entry so any post-hoc edit breaks chain verification.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void verifyAuditNow()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold bg-[#FFB81C] text-[#0B0E14] hover:bg-[#FFC94D] cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Verify chain
          </button>
          <button
            type="button"
            disabled={state.auditChain.length === 0}
            onClick={() => tamperAuditEntry()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold bg-red-500/15 text-red-300 border border-red-500/35 hover:bg-red-500/25 disabled:opacity-45 cursor-pointer"
          >
            <Wrench className="w-3.5 h-3.5" />
            Tamper with an entry
          </button>
          <button
            type="button"
            disabled={state.auditChain.length === 0}
            onClick={handleExportJSON}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium bg-[#161B26] border border-[#232A3B] text-[#E6EDF3] hover:border-[#3A4560] disabled:opacity-45 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            disabled={state.auditChain.length === 0}
            onClick={handleExportCEF}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium bg-[#161B26] border border-[#232A3B] text-[#E6EDF3] hover:border-[#3A4560] disabled:opacity-45 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CEF/Syslog
          </button>
        </div>
      </div>

      {/* Verification Status Banner */}
      {lastAuditVerification && (
        <div
          className={`p-4 rounded-lg border flex items-start gap-3 text-xs ${
            lastAuditVerification.valid
              ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
              : 'bg-red-500/12 border-red-500/45 text-red-200'
          }`}
        >
          {lastAuditVerification.valid ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <AlertOctagon className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          )}
          <div>
            <div className="font-semibold">
              {lastAuditVerification.valid
                ? `Chain Integrity Verified (${lastAuditVerification.totalEntries} linked records intact)`
                : 'CHAIN VERIFICATION FAILED — TAMPERING DETECTED'}
            </div>
            {lastAuditVerification.brokenReason && (
              <div className="font-mono mt-1">{lastAuditVerification.brokenReason}</div>
            )}
          </div>
        </div>
      )}

      {/* Audit Entries Table */}
      <div className="bg-[#12161F] border border-[#232A3B] rounded-lg overflow-hidden">
        {state.auditChain.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#8B949E]">
            Audit ledger is empty. Run Demo Mode or any scenario to generate signed SHA-256 audit entries.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#232A3B] text-[11px] uppercase tracking-wider text-[#8B949E] bg-[#0F131B]">
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3">Tool</th>
                  <th className="py-2.5 px-3">Target</th>
                  <th className="py-2.5 px-3">Decision</th>
                  <th className="py-2.5 px-3">SHA-256 Hash</th>
                  <th className="py-2.5 px-3">Prev Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232A3B]/70">
                {[...state.auditChain].reverse().map((e) => {
                  const isBroken =
                    lastAuditVerification &&
                    !lastAuditVerification.valid &&
                    lastAuditVerification.brokenAtIndex === e.index;
                  return (
                    <tr
                      key={e.id}
                      className={
                        isBroken || e.tampered ? 'bg-red-500/12' : 'hover:bg-[#171C28]'
                      }
                    >
                      <td className="py-2.5 px-3 font-mono text-[#8B949E]">
                        {e.index}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[#8B949E] whitespace-nowrap">
                        {new Date(e.timestamp).toLocaleTimeString()}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[#E6EDF3]">
                        {e.tool}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[#8B949E] max-w-[180px] truncate">
                        {e.target}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <DecisionBadge decision={e.decision} />
                      </td>
                      <td
                        className="py-2.5 px-3 font-mono text-[11px] text-[#FFB81C]"
                        title={e.hash}
                      >
                        {e.hash.slice(0, 14)}...
                      </td>
                      <td
                        className="py-2.5 px-3 font-mono text-[11px] text-[#8B949E]"
                        title={e.prevHash}
                      >
                        {e.prevHash.slice(0, 14)}...
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
