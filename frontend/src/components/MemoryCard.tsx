import { BrainCircuit, Calendar, Tag } from 'lucide-react';
import type { RecalledMemory } from '../types';

export function MemoryCard({
  memory,
  onSelect,
}: {
  memory: RecalledMemory;
  onSelect?: (m: RecalledMemory) => void;
}) {
  return (
    <div
      onClick={onSelect ? () => onSelect(memory) : undefined}
      className={`rounded-lg bg-[#081229] border border-cyan-500/20 p-3.5 ${
        onSelect ? 'cursor-pointer hover:border-cyan-400/50 transition-colors' : ''
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 font-mono text-cyan-300 bg-cyan-500/10 border border-cyan-500/25 px-2 py-0.5 rounded">
            <BrainCircuit className="h-3 w-3" />
            {memory.document_id || memory.id?.slice(0, 12) || 'memory'}
          </span>
          {memory.type && (
            <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700 capitalize">
              {memory.type}
            </span>
          )}
          {memory.context && (
            <span className="px-2 py-0.5 rounded bg-blue-500/10 text-blue-300 border border-blue-500/20">
              {memory.context}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-slate-400">
          {typeof memory.score === 'number' && (
            <span className="font-mono text-emerald-300">score: {memory.score.toFixed(2)}</span>
          )}
          {memory.mentioned_at && (
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {new Date(memory.mentioned_at).toLocaleDateString()}
            </span>
          )}
        </div>
      </div>

      <p className="text-xs text-slate-200 mt-2 whitespace-pre-line leading-relaxed">{memory.text}</p>

      {memory.tags && memory.tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
          <Tag className="h-3 w-3 text-slate-500" />
          {memory.tags.slice(0, 6).map((t) => (
            <span
              key={t}
              className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800/90 text-slate-300 border border-slate-700/70"
            >
              {t}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
