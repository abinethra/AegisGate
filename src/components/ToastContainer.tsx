import { AlertTriangle, CheckCircle2, Info, ShieldOff, X } from 'lucide-react';
import React from 'react';
import { useAegis } from '../state/store';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useAegis();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 w-full max-w-sm pointer-events-none px-4 sm:px-0"
    >
      {toasts.map((t) => {
        const toneStyles =
          t.tone === 'block'
            ? 'bg-[#1A1215] border-red-500/50 text-red-200'
            : t.tone === 'ask'
              ? 'bg-[#1D180E] border-[#FFB81C]/50 text-[#FFE29A]'
              : t.tone === 'success'
                ? 'bg-[#0F1B17] border-emerald-500/45 text-emerald-200'
                : 'bg-[#161B26] border-[#2D364B] text-[#E6EDF3]';

        const Icon =
          t.tone === 'block'
            ? ShieldOff
            : t.tone === 'ask'
              ? AlertTriangle
              : t.tone === 'success'
                ? CheckCircle2
                : Info;

        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-lg border shadow-xl ${toneStyles}`}
          >
            <Icon className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold">{t.title}</div>
              <div className="text-xs opacity-85 mt-0.5 line-clamp-2">{t.detail}</div>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="opacity-70 hover:opacity-100 p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
