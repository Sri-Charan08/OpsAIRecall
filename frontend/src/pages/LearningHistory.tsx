import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BrainCircuit, CheckCircle2, Cpu, History, Loader2, Sparkles } from 'lucide-react';
import { extractErrorMessage, opsApi } from '../services/api';
import { useToast } from '../hooks/useToast';
import type { MemoryHistoryResponse } from '../types';
import { SeverityBadge, StatusBadge } from '../components/SeverityBadge';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';

export function LearningHistory() {
  const { pushToast } = useToast();
  const [data, setData] = useState<MemoryHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reflection, setReflection] = useState('');
  const [reflecting, setReflecting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await opsApi.getMemoryHistory({ limit: 40 });
      setData(res);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const runReflection = async () => {
    setReflecting(true);
    try {
      const res = await opsApi.reflectMemory({
        query:
          'Summarize recurring production failure patterns (such as database connection timeouts or pool exhaustion), confirmed root causes, and cross-service engineering lessons.',
        budget: 'mid',
      });
      if (!res.success) {
        pushToast('Hindsight Reflect Unavailable', res.error || 'Unable to run reflection.', 'warning');
      } else {
        setReflection(res.data?.text || '');
        pushToast('Reflection Synthesized', 'Generated cross-incident summary from Hindsight.', 'success');
      }
    } catch (err) {
      pushToast('Reflection Failed', extractErrorMessage(err), 'error');
    } finally {
      setReflecting(false);
    }
  };

  if (loading) return <LoadingState label="Loading OpsRecall learning timeline..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <History className="h-5 w-5 text-cyan-400" />
            Agent Learning History
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Chronological progression showing Incident → Analysis → Retention → Recall → Context-Aware Fix → Reflection
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            to="/ai-diagnosis"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200"
          >
            <Cpu className="h-3.5 w-3.5" />
            Compare Baseline vs Hindsight
          </Link>
          <button
            onClick={runReflection}
            disabled={reflecting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
          >
            {reflecting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            Generate Hindsight Reflection
          </button>
        </div>
      </div>

      {/* Learning Loop Overview Banner */}
      <div className="ops-card rounded-xl p-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300 mb-3">
          Continuous Incident Learning Loop
        </p>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {[
            '1. First Incident Submitted',
            '2. Log Parse + Groq Analysis',
            '3. Developer Verifies Fix',
            '4. Hindsight RETAIN',
            '5. Similar Incident Occurs',
            '6. Hindsight RECALL',
            '7. Context-Aware Copilot Fix',
            '8. Hindsight REFLECT',
          ].map((step, i, arr) => (
            <div key={step} className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-md bg-[#081229] border border-cyan-500/25 text-slate-200">
                {step}
              </span>
              {i < arr.length - 1 && <ArrowRight className="h-3.5 w-3.5 text-cyan-500/70" />}
            </div>
          ))}
        </div>
      </div>

      {/* Hindsight Reflection Output */}
      {reflection && (
        <div className="rounded-xl bg-blue-950/35 border border-blue-500/35 p-4 space-y-2">
          <h2 className="text-sm font-semibold text-blue-200 flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-cyan-400" />
            Hindsight Cross-Incident Reflection
          </h2>
          <div className="text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">{reflection}</div>
        </div>
      )}

      {/* Chronological Timeline */}
      {data.learning_timeline.length === 0 ? (
        <EmptyState
          title="No learning interactions recorded yet"
          description="Submit an incident, confirm its root cause and resolution, then submit a similar incident in another service to observe Hindsight recall in action."
        />
      ) : (
        <div className="space-y-4">
          {data.learning_timeline.map((item, idx) => (
            <div key={item.incident_id} className="relative pl-6 border-l-2 border-cyan-500/30">
              <span className="absolute -left-[9px] top-4 h-4 w-4 rounded-full bg-[#060d1f] border-2 border-cyan-400 flex items-center justify-center text-[9px] font-bold text-cyan-300" />
              <div className="ops-card rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-400">Interaction #{idx + 1}</span>
                    <Link
                      to={`/incidents/${item.incident_id}`}
                      className="font-mono text-xs font-bold text-cyan-300 hover:underline"
                    >
                      {item.incident_id}
                    </Link>
                    <SeverityBadge severity={item.severity} />
                    <StatusBadge status={item.status} />
                    {item.is_synthetic && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                        Synthetic
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {new Date(item.created_at).toLocaleString()}
                  </span>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Service: <span className="text-slate-200">{item.service}</span> ({item.environment}) • Signature:{' '}
                    <span className="font-mono text-cyan-300">{item.error_signature}</span>
                  </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg bg-[#081229] border border-slate-800 p-3 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-cyan-300 flex items-center gap-1.5">
                        <BrainCircuit className="h-3.5 w-3.5" />
                        Memory Recall Stage
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {item.used_memory ? `${item.recalled_count} memory match(es)` : 'Baseline (No Memory)'}
                      </span>
                    </div>
                    <p className="text-slate-300 leading-relaxed">
                      {item.memory_comparison || 'Pending AI analysis.'}
                    </p>
                  </div>

                  <div className="rounded-lg bg-[#081229] border border-slate-800 p-3 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-emerald-300 flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Verification & Retention Stage
                      </span>
                      {item.verified_resolution?.retained_in_hindsight && (
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/25">
                          Retained in Hindsight
                        </span>
                      )}
                    </div>
                    {item.verified_resolution ? (
                      <div className="space-y-1 text-slate-300">
                        <p>
                          <strong className="text-slate-200">Root Cause:</strong>{' '}
                          {item.verified_resolution.actual_root_cause}
                        </p>
                        <p>
                          <strong className="text-slate-200">Solution:</strong> {item.verified_resolution.solution}
                        </p>
                      </div>
                    ) : (
                      <p className="text-slate-400 italic">Awaiting developer verification and retention.</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
