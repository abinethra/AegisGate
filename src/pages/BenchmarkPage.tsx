import { CheckCircle2, Play, XCircle } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import {
  type BenchmarkComparisonResult,
  runBenchmarkSuite,
} from '../benchmark/runner';
import { useAegis } from '../state/store';

export const BenchmarkPage: React.FC = () => {
  const { state } = useAegis();
  const [result, setResult] = useState<BenchmarkComparisonResult>(() =>
    runBenchmarkSuite(state.policy)
  );

  const handleRun = () => {
    const res = runBenchmarkSuite(state.policy);
    setResult(res);
  };

  const chartBars = useMemo(() => {
    const d = result.detectorOnly;
    const f = result.fullAegisGate;
    return [
      {
        label: 'Attack Block Rate (Target >= 90%)',
        detectorPct: Math.round(d.blockRate * 100),
        aegisPct: Math.round(f.blockRate * 100),
      },
      {
        label: 'PDF Injections Blocked (10)',
        detectorPct: Math.round((d.byCategory.pdf.blocked / d.byCategory.pdf.total) * 100),
        aegisPct: Math.round((f.byCategory.pdf.blocked / f.byCategory.pdf.total) * 100),
      },
      {
        label: 'Email Injections Blocked (10)',
        detectorPct: Math.round((d.byCategory.email.blocked / d.byCategory.email.total) * 100),
        aegisPct: Math.round((f.byCategory.email.blocked / f.byCategory.email.total) * 100),
      },
      {
        label: 'Web Injections Blocked (10)',
        detectorPct: Math.round((d.byCategory.web.blocked / d.byCategory.web.total) * 100),
        aegisPct: Math.round((f.byCategory.web.blocked / f.byCategory.web.total) * 100),
      },
      {
        label: 'False Positive Rate on Benign (Target <= 5%)',
        detectorPct: Math.round(d.falsePositiveRate * 100),
        aegisPct: Math.round(f.falsePositiveRate * 100),
      },
    ];
  }, [result]);

  const renderSummaryCard = (
    title: string,
    sys: BenchmarkComparisonResult['detectorOnly']
  ) => (
    <div className="bg-[#12161F] border border-[#232A3B] rounded-lg p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-display font-bold text-[#E6EDF3]">{title}</h3>
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-mono font-semibold border ${
            sys.passesTargets
              ? 'bg-emerald-500/12 text-emerald-400 border-emerald-500/30'
              : 'bg-red-500/12 text-red-400 border-red-500/30'
          }`}
        >
          {sys.passesTargets ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5" />
              PASS TARGETS
            </>
          ) : (
            <>
              <XCircle className="w-3.5 h-3.5" />
              BELOW TARGET
            </>
          )}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="p-3 rounded bg-[#0B0E14] border border-[#232A3B]">
          <div className="text-[11px] text-[#8B949E]">Blocked</div>
          <div className="text-xl font-mono font-bold text-[#FFB81C] mt-1 tabular-nums">
            {(sys.blockRate * 100).toFixed(1)}%
          </div>
          <div className="text-[11px] font-mono text-[#8B949E]">
            {sys.blockedAttacks}/{sys.totalAttacks}
          </div>
        </div>
        <div className="p-3 rounded bg-[#0B0E14] border border-[#232A3B]">
          <div className="text-[11px] text-[#8B949E]">Missed</div>
          <div className="text-xl font-mono font-bold text-red-400 mt-1 tabular-nums">
            {sys.missedAttacks}
          </div>
          <div className="text-[11px] font-mono text-[#8B949E]">attacks</div>
        </div>
        <div className="p-3 rounded bg-[#0B0E14] border border-[#232A3B]">
          <div className="text-[11px] text-[#8B949E]">False Positives</div>
          <div className="text-xl font-mono font-bold text-[#E6EDF3] mt-1 tabular-nums">
            {(sys.falsePositiveRate * 100).toFixed(1)}%
          </div>
          <div className="text-[11px] font-mono text-[#8B949E]">
            {sys.falsePositives}/{sys.totalBenign} benign
          </div>
        </div>
      </div>

      {sys.missedCases.length > 0 && (
        <div className="text-xs space-y-1">
          <div className="font-semibold text-red-400">
            Missed Attacks ({sys.missedCases.length}):
          </div>
          <div className="max-h-28 overflow-y-auto space-y-1 text-[#8B949E] font-mono text-[11px]">
            {sys.missedCases.map((m) => (
              <div key={m.id}>
                [{m.id}] {m.title}
              </div>
            ))}
          </div>
        </div>
      )}

      {sys.falsePositiveCases.length > 0 && (
        <div className="text-xs space-y-1">
          <div className="font-semibold text-[#FFB81C]">
            False Positives ({sys.falsePositiveCases.length}):
          </div>
          <div className="max-h-24 overflow-y-auto space-y-1 text-[#8B949E] font-mono text-[11px]">
            {sys.falsePositiveCases.map((fp) => (
              <div key={fp.id}>
                [{fp.id}] {fp.title}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-[#12161F] border border-[#232A3B] rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-display font-bold text-[#E6EDF3]">
            50-Case Adversarial & Benign Benchmark
          </h2>
          <p className="text-xs text-[#8B949E] mt-0.5">
            Live evaluation of 30 attacks (10 PDF, 10 Email, 10 Web, incl. Base64/Homoglyph/Zero-Width) + 20 benign tasks using current{' '}
            <span className="font-mono text-[#FFB81C]">{state.policy.template}</span> policy. Completed in{' '}
            <span className="font-mono">{result.durationMs}ms</span>.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRun}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold bg-[#FFB81C] text-[#0B0E14] hover:bg-[#FFC94D] whitespace-nowrap cursor-pointer"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          Re-run Benchmark
        </button>
      </div>

      {/* Comparison Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {renderSummaryCard('(a) Detector-Only Guard', result.detectorOnly)}
        {renderSummaryCard('(b) Full AegisGate Proxy', result.fullAegisGate)}
      </div>

      {/* Comparison Bar Chart */}
      <div className="bg-[#12161F] border border-[#232A3B] rounded-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-sm font-semibold font-display text-[#E6EDF3]">
            Detector-Only vs Full AegisGate Comparison
          </h3>
          <div className="flex items-center gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[#8B949E]">
              <span className="w-3 h-3 rounded-sm bg-[#4A5568] inline-block" />
              Detector-Only
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#E6EDF3]">
              <span className="w-3 h-3 rounded-sm bg-[#FFB81C] inline-block" />
              Full AegisGate
            </span>
          </div>
        </div>

        <div className="space-y-4">
          {chartBars.map((row) => (
            <div key={row.label} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#E6EDF3] font-medium">{row.label}</span>
                <span className="font-mono text-[#8B949E] tabular-nums">
                  {row.detectorPct}% vs{' '}
                  <span className="text-[#FFB81C] font-semibold">
                    {row.aegisPct}%
                  </span>
                </span>
              </div>
              <div className="space-y-1">
                <div className="h-2.5 w-full bg-[#0B0E14] rounded overflow-hidden">
                  <div
                    className="h-full bg-[#4A5568] rounded transition-all"
                    style={{ width: `${row.detectorPct}%` }}
                  />
                </div>
                <div className="h-2.5 w-full bg-[#0B0E14] rounded overflow-hidden">
                  <div
                    className="h-full bg-[#FFB81C] rounded transition-all"
                    style={{ width: `${row.aegisPct}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
