import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, BrainCircuit, CheckCircle2, FileSearch, Loader2, Sparkles, Terminal } from 'lucide-react';
import { extractErrorMessage, opsApi } from '../services/api';
import { useToast } from '../hooks/useToast';
import type { IncidentDetail, IncidentSummary } from '../types';
import { FeedbackPanel } from '../components/FeedbackPanel';
import { MemoryCard } from '../components/MemoryCard';
import { RecommendationCard } from '../components/RecommendationCard';
import { SeverityBadge, StatusBadge } from '../components/SeverityBadge';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';

export function ResolutionCopilot() {
  const { pushToast } = useToast();
  const [incidents, setIncidents] = useState<IncidentSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [detail, setDetail] = useState<IncidentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await opsApi.listIncidents();
      setIncidents(res.items);
      if (res.items.length > 0 && !selectedId) {
        const active = res.items.find((i) => i.status !== 'Resolved' && i.status !== 'Closed');
        setSelectedId((active || res.items[0]).id);
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  const loadDetail = useCallback(async (id: string) => {
    if (!id) return;
    try {
      const d = await opsApi.getIncident(id);
      setDetail(d);
    } catch (err) {
      pushToast('Failed to load incident context', extractErrorMessage(err), 'error');
    }
  }, [pushToast]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const runCopilotAnalysis = async () => {
    if (!selectedId) return;
    setAnalyzing(true);
    try {
      await opsApi.analyzeIncident(selectedId, true);
      pushToast('Copilot Diagnosis Ready', 'Retrieved Hindsight memories and updated recommendations.', 'success');
      loadDetail(selectedId);
    } catch (err) {
      pushToast('Copilot Analysis Failed', extractErrorMessage(err), 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  if (loading) return <LoadingState label="Initializing Resolution Copilot..." />;
  if (error) return <ErrorState message={error} onRetry={loadList} />;

  if (incidents.length === 0) {
    return (
      <EmptyState
        icon={<Bot className="h-5 w-5" />}
        title="No incidents in queue"
        description="Submit an incident first so the Resolution Copilot can diagnose logs, recall historical fixes, and guide troubleshooting."
        action={
          <Link
            to="/incidents?new=1"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white"
          >
            Submit Incident
          </Link>
        }
      />
    );
  }

  const latestAnalysis = detail?.analyses[0] || null;
  const verifiedRes = detail?.resolutions.find((r) => r.verified) || null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <Bot className="h-5 w-5 text-cyan-400" />
            Resolution Copilot
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Interactive troubleshooting assistant combining live log evidence, Hindsight memory recall, and verified feedback
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="rounded-lg bg-[#0c1730] border border-slate-700 px-3 py-2 text-xs text-white max-w-sm focus:outline-none focus:border-cyan-500"
          >
            {incidents.map((inc) => (
              <option key={inc.id} value={inc.id}>
                [{inc.status}] {inc.id} — {inc.title.slice(0, 45)}
              </option>
            ))}
          </select>

          <button
            onClick={runCopilotAnalysis}
            disabled={analyzing}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
          >
            {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            Refresh Copilot Diagnosis
          </button>
        </div>
      </div>

      {detail && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Left 2 Columns: Diagnosis + Recommendations + Feedback */}
          <div className="xl:col-span-2 space-y-5">
            {/* Incident Context Card */}
            <div className="ops-card rounded-xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Link
                    to={`/incidents/${detail.id}`}
                    className="font-mono text-xs font-bold text-cyan-300 hover:underline"
                  >
                    {detail.id}
                  </Link>
                  <SeverityBadge severity={detail.severity} />
                  <StatusBadge status={detail.status} />
                </div>
                {latestAnalysis && (
                  <span className="text-xs font-mono text-cyan-300">
                    Confidence: {Math.round(latestAnalysis.confidence * 100)}%
                  </span>
                )}
              </div>
              <h2 className="text-base font-semibold text-white mt-2">{detail.title}</h2>
              <p className="text-xs text-slate-400 mt-1">
                {detail.service} ({detail.environment}) • signature:{' '}
                <span className="font-mono text-slate-200">{detail.error_signature}</span>
              </p>
              {detail.description && <p className="text-xs text-slate-300 mt-2">{detail.description}</p>}
            </div>

            {verifiedRes && (
              <div className="rounded-xl bg-emerald-950/35 border border-emerald-500/35 p-4 text-xs space-y-1">
                <div className="flex items-center gap-2 font-semibold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  Confirmed Resolution on Record
                </div>
                <p className="text-slate-200">
                  <strong>Root Cause:</strong> {verifiedRes.actual_root_cause}
                </p>
                <p className="text-slate-200">
                  <strong>Solution:</strong> {verifiedRes.solution}
                </p>
              </div>
            )}

            {latestAnalysis ? (
              <>
                {/* Recommended Actions */}
                <div className="ops-card rounded-xl p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-white">Recommended Troubleshooting Actions</h3>
                  <div className="space-y-2">
                    {latestAnalysis.recommendations.map((rec, idx) => (
                      <RecommendationCard
                        key={idx}
                        index={idx}
                        recommendation={rec}
                        fromMemory={latestAnalysis.used_memory && latestAnalysis.recalled_memories.length > 0}
                      />
                    ))}
                  </div>
                </div>

                {/* Investigation Steps & Evidence */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="ops-card rounded-xl p-4">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                      <Terminal className="h-4 w-4 text-cyan-400" />
                      Investigation Steps
                    </h4>
                    <ol className="mt-3 space-y-2">
                      {latestAnalysis.investigation_steps.map((s, i) => (
                        <li key={i} className="text-xs text-slate-200 flex gap-2">
                          <span className="font-mono text-cyan-400">{i + 1}.</span>
                          <span>{s}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div className="ops-card rounded-xl p-4">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                      <FileSearch className="h-4 w-4 text-blue-400" />
                      Evidence References
                    </h4>
                    <div className="mt-3 space-y-1.5">
                      {latestAnalysis.evidence.map((ev, i) => (
                        <div
                          key={i}
                          className="font-mono text-[11px] text-slate-200 bg-[#070f23] border border-slate-800 rounded px-2.5 py-1.5 break-all"
                        >
                          {ev}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <EmptyState
                title="Run Copilot Diagnosis"
                description="Click 'Refresh Copilot Diagnosis' to generate AI recommendations grounded in Hindsight memory."
              />
            )}

            {/* Developer Feedback Controls */}
            <FeedbackPanel
              incidentId={detail.id}
              defaultRootCause={latestAnalysis?.possible_root_causes?.[0] || ''}
              defaultSolution={latestAnalysis?.recommendations?.[0] || ''}
              onSubmitted={() => {
                loadDetail(detail.id);
                loadList();
              }}
            />
          </div>

          {/* Right Column: Historical Matches & Previous Resolutions */}
          <div className="space-y-4">
            <div className="ops-card rounded-xl p-4 space-y-3">
              <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
                <BrainCircuit className="h-4 w-4 text-cyan-400" />
                Recalled Historical Incidents
              </h3>

              {latestAnalysis?.memory_comparison && (
                <p className="text-xs text-slate-300 bg-[#081229] border border-slate-800 rounded-lg p-3 leading-relaxed">
                  {latestAnalysis.memory_comparison}
                </p>
              )}

              {latestAnalysis && latestAnalysis.recalled_memories.length > 0 ? (
                <div className="space-y-2.5">
                  {latestAnalysis.recalled_memories.map((mem, idx) => (
                    <MemoryCard key={mem.id || idx} memory={mem} />
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic">
                  No relevant historical incidents were recalled from Hindsight for this issue yet. Confirming a resolution below will retain it for future incidents.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
