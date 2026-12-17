import { useCallback, useEffect, useState } from 'react';
import { BrainCircuit, Columns2, Cpu, Loader2 } from 'lucide-react';
import { extractErrorMessage, opsApi } from '../services/api';
import { useToast } from '../hooks/useToast';
import type { Analysis, IncidentDetail, IncidentSummary } from '../types';
import { AnalysisPanel } from '../components/AnalysisPanel';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';

export function AIAnalysis() {
  const { pushToast } = useToast();
  const [incidents, setIncidents] = useState<IncidentSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [detail, setDetail] = useState<IncidentDetail | null>(null);
  const [baselineAnalysis, setBaselineAnalysis] = useState<Analysis | null>(null);
  const [memoryAnalysis, setMemoryAnalysis] = useState<Analysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState<'baseline' | 'memory' | 'both' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await opsApi.listIncidents({ limit: 50 } as never);
      setIncidents(res.items);
      if (res.items.length > 0 && !selectedId) {
        setSelectedId(res.items[0].id);
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const loadDetail = useCallback(async (id: string) => {
    if (!id) return;
    try {
      const d = await opsApi.getIncident(id);
      setDetail(d);
      setBaselineAnalysis(d.analyses.find((a) => !a.used_memory) || null);
      setMemoryAnalysis(d.analyses.find((a) => a.used_memory) || null);
    } catch (err) {
      pushToast('Failed to load incident', extractErrorMessage(err), 'error');
    }
  }, [pushToast]);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const runComparison = async (mode: 'baseline' | 'memory' | 'both') => {
    if (!selectedId) return;
    setRunning(mode);
    try {
      if (mode === 'baseline' || mode === 'both') {
        const res = await opsApi.analyzeIncident(selectedId, false);
        setBaselineAnalysis(res.analysis);
      }
      if (mode === 'memory' || mode === 'both') {
        const res = await opsApi.analyzeIncident(selectedId, true);
        setMemoryAnalysis(res.analysis);
      }
      pushToast('AI Diagnosis Updated', 'Completed structured LLM analysis.', 'success');
      loadDetail(selectedId);
    } catch (err) {
      pushToast('Analysis Error', extractErrorMessage(err), 'error');
    } finally {
      setRunning(null);
    }
  };

  if (loading) return <LoadingState label="Loading AI Diagnosis workbench..." />;
  if (error) return <ErrorState message={error} onRetry={loadList} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">AI Diagnosis & Memory Comparison</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Compare Baseline LLM troubleshooting (without memory) side-by-side against Hindsight-informed recommendations
          </p>
        </div>

        {incidents.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="rounded-lg bg-[#0c1730] border border-slate-700 px-3 py-2 text-xs text-white max-w-xs focus:outline-none focus:border-cyan-500"
            >
              {incidents.map((inc) => (
                <option key={inc.id} value={inc.id}>
                  {inc.id} — {inc.title.slice(0, 48)}
                </option>
              ))}
            </select>

            <button
              onClick={() => runComparison('baseline')}
              disabled={running !== null}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer disabled:opacity-50"
            >
              {running === 'baseline' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Cpu className="h-3.5 w-3.5" />}
              Run Baseline
            </button>

            <button
              onClick={() => runComparison('memory')}
              disabled={running !== null}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
            >
              {running === 'memory' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BrainCircuit className="h-3.5 w-3.5" />}
              Run With Hindsight
            </button>

            <button
              onClick={() => runComparison('both')}
              disabled={running !== null}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
            >
              {running === 'both' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Columns2 className="h-3.5 w-3.5" />}
              Compare Side-by-Side
            </button>
          </div>
        )}
      </div>

      {incidents.length === 0 ? (
        <EmptyState
          title="No incidents available for diagnosis"
          description="Create an incident in Incident Management first, then return here to compare Baseline vs Hindsight AI Diagnosis."
        />
      ) : (
        <>
          {detail && (
            <div className="ops-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <span className="font-mono text-cyan-300 font-semibold">{detail.id}</span>
                <span className="text-slate-400 mx-2">•</span>
                <span className="text-white font-medium">{detail.title}</span>
              </div>
              <div className="text-slate-400">
                Service: <span className="text-slate-200">{detail.service}</span> ({detail.environment}) • Signature:{' '}
                <span className="font-mono text-cyan-300">{detail.error_signature}</span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Baseline Column */}
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-slate-400" />
                  WITHOUT MEMORY (Baseline Mode)
                </h2>
                <span className="text-[11px] text-slate-400">Generic log-only reasoning</span>
              </div>
              {baselineAnalysis ? (
                <AnalysisPanel analysis={baselineAnalysis} />
              ) : (
                <EmptyState
                  title="No Baseline Analysis Run Yet"
                  description="Click 'Run Baseline' or 'Compare Side-by-Side' to generate generic recommendations without Hindsight memory."
                />
              )}
            </div>

            {/* Hindsight Column */}
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-sm font-semibold text-cyan-300 flex items-center gap-2">
                  <BrainCircuit className="h-4 w-4 text-cyan-400" />
                  WITH HINDSIGHT (Memory-Augmented)
                </h2>
                <span className="text-[11px] text-cyan-400/80">Historical recall + verified solutions</span>
              </div>
              {memoryAnalysis ? (
                <AnalysisPanel analysis={memoryAnalysis} />
              ) : (
                <EmptyState
                  title="No Hindsight Analysis Run Yet"
                  description="Click 'Run With Hindsight' or 'Compare Side-by-Side' to retrieve historical incidents and generate context-aware recommendations."
                />
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
