import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BrainCircuit,
  CheckCircle2,
  Cpu,
  FileCode2,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { extractErrorMessage, opsApi } from '../services/api';
import { useToast } from '../hooks/useToast';
import type { IncidentDetail, IncidentStatus, RecalledMemory } from '../types';
import { AnalysisPanel } from '../components/AnalysisPanel';
import { ActivityTimeline } from '../components/ActivityTimeline';
import { FeedbackPanel } from '../components/FeedbackPanel';
import { MemoryCard } from '../components/MemoryCard';
import { SeverityBadge, StatusBadge } from '../components/SeverityBadge';
import { ErrorState, LoadingState } from '../components/StateViews';

export function IncidentDetails() {
  const { id } = useParams<{ id: string }>();
  const { pushToast } = useToast();

  const [incident, setIncident] = useState<IncidentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [logTab, setLogTab] = useState<'sanitized' | 'raw'>('sanitized');
  const [analyzing, setAnalyzing] = useState(false);
  const [similarMatches, setSimilarMatches] = useState<RecalledMemory[]>([]);
  const [similarNote, setSimilarNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await opsApi.getIncident(id);
      setIncident(data);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAnalyze = async (useMemory: boolean) => {
    if (!id) return;
    setAnalyzing(true);
    try {
      await opsApi.analyzeIncident(id, useMemory);
      pushToast(
        'Analysis Complete',
        useMemory
          ? 'Completed AI diagnosis with Hindsight historical recall.'
          : 'Completed baseline AI diagnosis without historical memory.',
        'success',
      );
      load();
    } catch (err) {
      pushToast('Analysis Failed', extractErrorMessage(err), 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleFetchSimilar = async () => {
    if (!id) return;
    try {
      const res = await opsApi.getSimilarIncidents(id);
      setSimilarMatches(res.matches || []);
      if (!res.configured) {
        setSimilarNote('Hindsight is not configured. Set HINDSIGHT_API_KEY in .env to recall historical matches.');
      } else if (!res.success) {
        setSimilarNote(res.error || 'Hindsight recall failed.');
      } else if (res.matches.length === 0) {
        setSimilarNote('No relevant historical memory was found in Hindsight.');
      } else {
        setSimilarNote(null);
      }
    } catch (err) {
      setSimilarNote(extractErrorMessage(err));
    }
  };

  const handleStatusChange = async (newStatus: IncidentStatus) => {
    if (!id) return;
    try {
      await opsApi.updateIncident(id, { status: newStatus });
      pushToast('Status Updated', `Incident ${id} marked as ${newStatus}.`, 'info');
      load();
    } catch (err) {
      pushToast('Update Failed', extractErrorMessage(err), 'error');
    }
  };

  if (loading) return <LoadingState label={`Loading incident ${id}...`} />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!incident) return null;

  const latestAnalysis = incident.analyses[0] || null;
  const verifiedResolution = incident.resolutions.find((r) => r.verified) || null;

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb + Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <Link
            to="/incidents"
            className="inline-flex items-center gap-1.5 text-xs text-cyan-400 hover:underline mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Incidents
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-sm font-bold text-cyan-300 bg-cyan-500/10 border border-cyan-500/30 px-2.5 py-0.5 rounded">
              {incident.id}
            </span>
            <SeverityBadge severity={incident.severity} />
            <StatusBadge status={incident.status} />
            {incident.is_synthetic && (
              <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                Synthetic Demo Data
              </span>
            )}
          </div>
          <h1 className="text-xl font-bold text-white mt-2">{incident.title}</h1>
          <p className="text-xs text-slate-400 mt-1">
            Service: <span className="text-slate-200">{incident.service}</span> • Environment:{' '}
            <span className="text-slate-200">{incident.environment}</span> • Signature:{' '}
            <span className="font-mono text-cyan-300">{incident.error_signature}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={incident.status}
            onChange={(e) => handleStatusChange(e.target.value as IncidentStatus)}
            className="rounded-lg bg-[#0c1730] border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
          >
            <option value="New">Status: New</option>
            <option value="Investigating">Status: Investigating</option>
            <option value="Identified">Status: Identified</option>
            <option value="Resolved">Status: Resolved</option>
            <option value="Closed">Status: Closed</option>
          </select>

          <button
            onClick={() => handleAnalyze(false)}
            disabled={analyzing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer disabled:opacity-50"
          >
            <Cpu className="h-3.5 w-3.5" />
            Baseline (No Memory)
          </button>

          <button
            onClick={() => handleAnalyze(true)}
            disabled={analyzing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
          >
            {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BrainCircuit className="h-3.5 w-3.5" />}
            Analyze with Hindsight
          </button>
        </div>
      </div>

      {/* Verified Resolution Banner if resolved */}
      {verifiedResolution && (
        <div className="rounded-xl bg-emerald-950/40 border border-emerald-500/35 p-4 flex items-start gap-3">
          <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-emerald-200">Verified Resolution Confirmed</span>
              {verifiedResolution.retained_in_hindsight && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-mono text-[11px]">
                  <ShieldCheck className="h-3 w-3" />
                  Retained in Hindsight ({verifiedResolution.hindsight_document_id})
                </span>
              )}
            </div>
            <p className="text-slate-200">
              <strong className="text-emerald-300">Root Cause:</strong> {verifiedResolution.actual_root_cause}
            </p>
            <p className="text-slate-200">
              <strong className="text-emerald-300">Solution:</strong> {verifiedResolution.solution}
            </p>
          </div>
        </div>
      )}

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          {/* Description & Logs */}
          <div className="ops-card rounded-xl p-4 space-y-3">
            {incident.description && (
              <p className="text-xs text-slate-300 leading-relaxed">{incident.description}</p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
              <div className="flex items-center gap-2">
                <FileCode2 className="h-4 w-4 text-cyan-400" />
                <span className="text-xs font-semibold text-white">Captured Log Data</span>
                {incident.parsed_summary?.redactions_applied ? (
                  <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    {incident.parsed_summary.redactions_applied} credential(s) redacted
                  </span>
                ) : null}
              </div>
              <div className="flex items-center gap-1 bg-slate-900 rounded-lg p-0.5 border border-slate-800 text-xs">
                <button
                  onClick={() => setLogTab('sanitized')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    logTab === 'sanitized' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Sanitized (AI Safe)
                </button>
                <button
                  onClick={() => setLogTab('raw')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    logTab === 'raw' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Original Raw
                </button>
              </div>
            </div>

            <pre className="rounded-lg bg-[#060d1f] border border-slate-800 p-3 text-[11px] font-mono text-slate-200 overflow-x-auto max-h-64 whitespace-pre-wrap">
              {(logTab === 'sanitized' ? incident.sanitized_log : incident.raw_log) || 'No log content attached.'}
            </pre>
          </div>

          {/* Latest AI Analysis */}
          {latestAnalysis ? (
            <AnalysisPanel analysis={latestAnalysis} />
          ) : (
            <div className="ops-card rounded-xl p-6 text-center space-y-2">
              <p className="text-sm font-medium text-slate-200">No AI Analysis Generated Yet</p>
              <p className="text-xs text-slate-400">
                Click "Analyze with Hindsight" above to run Groq LLM diagnostics with historical memory recall.
              </p>
            </div>
          )}

          {/* Feedback Controls */}
          <FeedbackPanel
            incidentId={incident.id}
            defaultRootCause={latestAnalysis?.possible_root_causes?.[0] || ''}
            defaultSolution={latestAnalysis?.recommendations?.[0] || ''}
            onSubmitted={load}
          />
        </div>

        {/* Right Sidebar: Similar Hindsight Matches + Timeline */}
        <div className="space-y-6">
          <div className="ops-card rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
                <BrainCircuit className="h-4 w-4 text-cyan-400" />
                Live Hindsight Recall
              </h3>
              <button
                onClick={handleFetchSimilar}
                className="text-xs text-cyan-400 hover:underline cursor-pointer"
              >
                Query Bank
              </button>
            </div>
            {similarNote && <p className="text-xs text-slate-400">{similarNote}</p>}
            {similarMatches.length > 0 ? (
              <div className="space-y-2.5">
                {similarMatches.map((m, i) => (
                  <MemoryCard key={m.id || i} memory={m} />
                ))}
              </div>
            ) : !similarNote ? (
              <p className="text-xs text-slate-400">
                Click "Query Bank" to search Hindsight directly for historical matches to this incident.
              </p>
            ) : null}
          </div>

          <div className="ops-card rounded-xl p-4">
            <h3 className="text-sm font-semibold text-white mb-3">Resolution & Audit Timeline</h3>
            <ActivityTimeline events={incident.activity_logs} />
          </div>
        </div>
      </div>
    </div>
  );
}
