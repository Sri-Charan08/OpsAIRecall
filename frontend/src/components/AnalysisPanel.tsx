import { BrainCircuit, CheckCircle2, Cpu, FileSearch, ShieldAlert, Terminal } from 'lucide-react';
import type { Analysis } from '../types';
import { MemoryCard } from './MemoryCard';

export function AnalysisPanel({ analysis }: { analysis: Analysis }) {
  const confidencePct = Math.round((analysis.confidence || 0) * 100);

  return (
    <div className="space-y-4">
      {/* Header Metrics */}
      <div className="ops-card rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-blue-500/15 text-blue-300 border border-blue-500/30">
              <Cpu className="h-3.5 w-3.5" />
              {analysis.category}
            </span>
            <span className="font-mono text-xs px-2.5 py-1 rounded-md bg-slate-800 text-slate-200 border border-slate-700">
              {analysis.error_signature}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border ${
                analysis.used_memory
                  ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                  : 'bg-slate-800 text-slate-300 border-slate-700'
              }`}
            >
              <BrainCircuit className="h-3.5 w-3.5" />
              {analysis.used_memory ? 'Hindsight Memory Enabled' : 'Baseline (No Memory)'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-[11px] text-slate-400">Confidence</p>
              <p className="text-sm font-semibold text-cyan-300">{confidencePct}%</p>
            </div>
            <div className="w-24 h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-blue-500 to-cyan-400"
                style={{ width: `${confidencePct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-slate-800/80 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div>
            <span className="text-slate-400">Affected Component: </span>
            <span className="text-slate-100 font-medium">{analysis.affected_component}</span>
          </div>
          <div>
            <span className="text-slate-400">LLM Model: </span>
            <span className="font-mono text-slate-200">{analysis.llm_model}</span>
          </div>
        </div>

        {analysis.possible_impact && (
          <div className="mt-3 p-3 rounded-lg bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200">
            <span className="font-semibold">Potential Impact: </span>
            {analysis.possible_impact}
          </div>
        )}
      </div>

      {/* Memory Comparison */}
      <div className="ops-card rounded-xl p-4">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
          <BrainCircuit className="h-4 w-4" />
          Historical Memory Comparison
        </h4>
        <p className="text-xs text-slate-300 mt-2 leading-relaxed">{analysis.memory_comparison}</p>

        {analysis.recalled_memories && analysis.recalled_memories.length > 0 ? (
          <div className="grid grid-cols-1 gap-2.5 mt-3">
            {analysis.recalled_memories.map((mem, idx) => (
              <MemoryCard key={mem.id || idx} memory={mem} />
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400 mt-2 italic">
            {analysis.used_memory
              ? 'No relevant historical memory was found in Hindsight for this incident.'
              : 'Baseline mode active: Hindsight memory recall was bypassed.'}
          </p>
        )}
      </div>

      {/* Root Cause Hypotheses & Evidence */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="ops-card rounded-xl p-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <ShieldAlert className="h-4 w-4 text-amber-400" />
            Potential Root Causes (Hypotheses)
          </h4>
          <ul className="mt-3 space-y-2">
            {analysis.possible_root_causes.map((cause, idx) => (
              <li key={idx} className="text-xs text-slate-200 flex items-start gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400 mt-1.5 shrink-0" />
                <span>{cause}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="ops-card rounded-xl p-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <FileSearch className="h-4 w-4 text-blue-400" />
            Observed Log Evidence
          </h4>
          <ul className="mt-3 space-y-2">
            {analysis.evidence.map((ev, idx) => (
              <li
                key={idx}
                className="text-[11px] font-mono text-slate-200 bg-[#070f23] border border-slate-800 rounded px-2.5 py-1.5 break-all"
              >
                {ev}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Investigation Steps & Recommended Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="ops-card rounded-xl p-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <Terminal className="h-4 w-4 text-cyan-400" />
            Investigation Steps
          </h4>
          <ol className="mt-3 space-y-2">
            {analysis.investigation_steps.map((step, idx) => (
              <li key={idx} className="text-xs text-slate-200 flex items-start gap-2.5">
                <span className="font-mono text-[11px] text-cyan-400 bg-cyan-500/10 border border-cyan-500/25 rounded px-1.5 py-0.5 shrink-0">
                  {idx + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="ops-card rounded-xl p-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            Recommended Troubleshooting Actions
          </h4>
          <ol className="mt-3 space-y-2">
            {analysis.recommendations.map((rec, idx) => (
              <li key={idx} className="text-xs text-slate-200 flex items-start gap-2.5">
                <span className="font-mono text-[11px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 rounded px-1.5 py-0.5 shrink-0">
                  {idx + 1}
                </span>
                <span>{rec}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
