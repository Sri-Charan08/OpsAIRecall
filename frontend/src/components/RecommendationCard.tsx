import { CheckCircle2, Sparkles } from 'lucide-react';

export function RecommendationCard({
  index,
  recommendation,
  fromMemory,
}: {
  index: number;
  recommendation: string;
  fromMemory?: boolean;
}) {
  return (
    <div className="rounded-lg bg-[#081229] border border-slate-800 p-3 flex items-start gap-3">
      <div className="h-6 w-6 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-mono text-xs flex items-center justify-center shrink-0">
        {index + 1}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs text-slate-100 leading-relaxed">{recommendation}</p>
        {fromMemory && (
          <span className="inline-flex items-center gap-1 text-[10px] text-cyan-300 mt-1.5">
            <Sparkles className="h-3 w-3" />
            Informed by Hindsight historical memory
          </span>
        )}
      </div>
      <CheckCircle2 className="h-4 w-4 text-slate-600 shrink-0 mt-0.5" />
    </div>
  );
}
