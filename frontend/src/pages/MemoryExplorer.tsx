import React, { useCallback, useEffect, useState } from 'react';
import { BrainCircuit, Database, Loader2, Search, Sparkles, X } from 'lucide-react';
import { extractErrorMessage, opsApi } from '../services/api';
import { useToast } from '../hooks/useToast';
import type { MemoryHistoryResponse, MemoryUnit, RecalledMemory } from '../types';
import { MemoryCard } from '../components/MemoryCard';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';

export function MemoryExplorer() {
  const { pushToast } = useToast();

  const [history, setHistory] = useState<MemoryHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Recall search
  const [recallQuery, setRecallQuery] = useState('');
  const [recallResults, setRecallResults] = useState<RecalledMemory[] | null>(null);
  const [recalling, setRecalling] = useState(false);

  // Reflect synthesis
  const [reflectQuery, setReflectQuery] = useState(
    'What recurring incident patterns, root causes, and verified resolutions has the engineering team observed?',
  );
  const [reflectOutput, setReflectOutput] = useState<string>('');
  const [reflecting, setReflecting] = useState(false);

  // Filter for stored units
  const [typeFilter, setTypeFilter] = useState('');
  const [selectedMemory, setSelectedMemory] = useState<MemoryUnit | RecalledMemory | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await opsApi.getMemoryHistory({
        memory_type: typeFilter || undefined,
        limit: 60,
      });
      setHistory(res);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [typeFilter]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleRecall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recallQuery.trim()) return;
    setRecalling(true);
    try {
      const res = await opsApi.recallMemory({ query: recallQuery.trim(), budget: 'mid' });
      if (!res.success) {
        pushToast('Hindsight Recall Unavailable', res.error || 'Could not query Hindsight.', 'warning');
        setRecallResults([]);
      } else {
        setRecallResults(res.data?.results || []);
      }
    } catch (err) {
      pushToast('Recall Failed', extractErrorMessage(err), 'error');
    } finally {
      setRecalling(false);
    }
  };

  const handleReflect = async () => {
    if (!reflectQuery.trim()) return;
    setReflecting(true);
    try {
      const res = await opsApi.reflectMemory({ query: reflectQuery.trim(), budget: 'mid' });
      if (!res.success) {
        pushToast('Hindsight Reflect Unavailable', res.error || 'Could not generate reflection.', 'warning');
      } else {
        setReflectOutput(res.data?.text || 'No reflection generated.');
        pushToast('Hindsight Reflection Complete', 'Synthesized cross-incident engineering lessons.', 'success');
      }
    } catch (err) {
      pushToast('Reflect Failed', extractErrorMessage(err), 'error');
    } finally {
      setReflecting(false);
    }
  };

  if (loading) return <LoadingState label="Connecting to Hindsight Memory Bank..." />;
  if (error) return <ErrorState message={error} onRetry={loadHistory} />;
  if (!history) return null;

  const { bank_status, hindsight_memories } = history;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <BrainCircuit className="h-5 w-5 text-cyan-400" />
            Hindsight Memory Explorer
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Inspect live Hindsight memory units, run semantic RECALL queries, and synthesize lessons via REFLECT
          </p>
        </div>
      </div>

      {/* Bank Metadata Card */}
      <div className="ops-card rounded-xl p-4 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
        <div>
          <span className="text-slate-400">Memory Bank ID</span>
          <p className="font-mono text-sm font-semibold text-cyan-300 mt-0.5 flex items-center gap-1.5">
            <Database className="h-4 w-4" />
            {bank_status.bank_id}
          </p>
        </div>
        <div>
          <span className="text-slate-400">Connection Status</span>
          <p className="mt-1 flex items-center gap-2 font-medium">
            <span className={`h-2 w-2 rounded-full ${bank_status.connected ? 'bg-emerald-400' : 'bg-amber-400'}`} />
            <span className={bank_status.connected ? 'text-emerald-300' : 'text-amber-300'}>
              {bank_status.connected ? 'Connected (Live)' : bank_status.configured ? 'Connection Error' : 'Not Configured'}
            </span>
          </p>
        </div>
        <div>
          <span className="text-slate-400">Stored Hindsight Units</span>
          <p className="text-lg font-bold text-white mt-0.5">{hindsight_memories.total}</p>
        </div>
        <div>
          <span className="text-slate-400">Verified Local Resolutions Retained</span>
          <p className="text-lg font-bold text-white mt-0.5">{history.retained_resolutions_count}</p>
        </div>
      </div>

      {!bank_status.connected && (
        <div className="rounded-xl bg-amber-950/35 border border-amber-500/35 p-4 text-xs text-amber-200">
          <strong>Hindsight Bank Status:</strong> {bank_status.message} — OpsRecall never fabricates fake memories.
          Configure <span className="font-mono">HINDSIGHT_API_KEY</span> and{' '}
          <span className="font-mono">HINDSIGHT_BASE_URL</span> in <span className="font-mono">.env</span> to inspect live Hindsight memory records.
        </div>
      )}

      {/* Semantic RECALL & REFLECT Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="ops-card rounded-xl p-4 space-y-3">
          <h2 className="text-sm font-semibold text-white flex items-center gap-1.5">
            <Search className="h-4 w-4 text-cyan-400" />
            Semantic RECALL Query
          </h2>
          <form onSubmit={handleRecall} className="flex gap-2">
            <input
              type="text"
              value={recallQuery}
              onChange={(e) => setRecallQuery(e.target.value)}
              placeholder="e.g., PostgreSQL connection pool timeout in checkout..."
              className="flex-1 rounded-lg bg-[#070f23] border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
            />
            <button
              type="submit"
              disabled={recalling}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
            >
              {recalling && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Recall
            </button>
          </form>

          {recallResults !== null && (
            <div className="space-y-2.5 pt-2">
              <p className="text-[11px] text-slate-400">
                Returned {recallResults.length} memory match(es) from Hindsight
              </p>
              {recallResults.length === 0 ? (
                <p className="text-xs text-slate-400 italic">No matching memories returned for this query.</p>
              ) : (
                recallResults.map((m, idx) => (
                  <MemoryCard key={m.id || idx} memory={m} onSelect={(mem) => setSelectedMemory(mem)} />
                ))
              )}
            </div>
          )}
        </div>

        <div className="ops-card rounded-xl p-4 space-y-3">
          <h2 className="text-sm font-semibold text-white flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-blue-400" />
            Cross-Incident REFLECT Synthesis
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={reflectQuery}
              onChange={(e) => setReflectQuery(e.target.value)}
              className="flex-1 rounded-lg bg-[#070f23] border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
            />
            <button
              type="button"
              onClick={handleReflect}
              disabled={reflecting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
            >
              {reflecting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Reflect
            </button>
          </div>

          {reflectOutput ? (
            <div className="rounded-lg bg-[#081229] border border-blue-500/25 p-3.5 text-xs text-slate-200 whitespace-pre-wrap leading-relaxed max-h-64 overflow-y-auto">
              {reflectOutput}
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              Click Reflect to ask Hindsight to synthesize recurring patterns, root causes, and configuration lessons across stored memories.
            </p>
          )}
        </div>
      </div>

      {/* Stored Memory Units */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-white">Stored Hindsight Memory Units</h2>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg bg-[#0c1730] border border-slate-700 px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
          >
            <option value="">All Memory Types</option>
            <option value="world">world</option>
            <option value="experience">experience</option>
            <option value="observation">observation</option>
          </select>
        </div>

        {hindsight_memories.items.length === 0 ? (
          <EmptyState
            icon={<BrainCircuit className="h-5 w-5" />}
            title="No stored Hindsight memories returned"
            description={
              bank_status.connected
                ? 'Retain a verified incident resolution to populate the opsrecall-engineering memory bank.'
                : 'Connect Hindsight in .env and retain a confirmed incident resolution to view stored memories here.'
            }
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {hindsight_memories.items.map((unit) => (
              <MemoryCard
                key={unit.id}
                memory={{
                  id: unit.id,
                  text: unit.text,
                  type: unit.fact_type,
                  context: unit.context,
                  document_id: unit.document_id,
                  mentioned_at: unit.mentioned_at,
                  tags: unit.tags,
                  entities: unit.entities,
                  metadata: unit.metadata,
                }}
                onSelect={() => setSelectedMemory(unit)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Memory Detail Modal */}
      {selectedMemory && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="ops-panel rounded-2xl max-w-xl w-full p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <span className="font-mono text-xs text-cyan-300">
                Memory Unit: {selectedMemory.document_id || selectedMemory.id}
              </span>
              <button onClick={() => setSelectedMemory(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <pre className="rounded-lg bg-[#060d1f] border border-slate-800 p-3 text-xs font-mono text-slate-200 whitespace-pre-wrap max-h-80 overflow-y-auto">
              {selectedMemory.text}
            </pre>
            {selectedMemory.metadata && Object.keys(selectedMemory.metadata).length > 0 && (
              <div className="text-xs text-slate-300">
                <p className="font-semibold text-slate-400 mb-1">Metadata</p>
                <pre className="font-mono text-[11px] bg-[#060d1f] p-2.5 rounded border border-slate-800">
                  {JSON.stringify(selectedMemory.metadata, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
