import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Filter, Loader2, Plus, Search, Sparkles, X } from 'lucide-react';
import { extractErrorMessage, opsApi } from '../services/api';
import { useToast } from '../hooks/useToast';
import type { IncidentSummary, SeverityLevel } from '../types';
import { SAMPLE_LOG_PRESETS } from '../constants/sampleLogs';
import { IncidentCard } from '../components/IncidentCard';
import { LogUploader } from '../components/LogUploader';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';

export function Incidents() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { pushToast } = useToast();

  const [incidents, setIncidents] = useState<IncidentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');

  // Create Modal
  const [showCreate, setShowCreate] = useState(searchParams.get('new') === '1');
  const [title, setTitle] = useState('');
  const [service, setService] = useState('checkout-service');
  const [environment, setEnvironment] = useState('production');
  const [severity, setSeverity] = useState<SeverityLevel>('High');
  const [description, setDescription] = useState('');
  const [rawLog, setRawLog] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [autoAnalyze, setAutoAnalyze] = useState(true);
  const [useMemory, setUseMemory] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadIncidents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await opsApi.listIncidents({
        q: query || undefined,
        status: statusFilter || undefined,
        severity: severityFilter || undefined,
      });
      setIncidents(res.items);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [query, statusFilter, severityFilter]);

  useEffect(() => {
    loadIncidents();
  }, [loadIncidents]);

  const applyPreset = (presetId: string) => {
    const preset = SAMPLE_LOG_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSelectedFile(null);
    setTitle(preset.title);
    setService(preset.service);
    setEnvironment(preset.environment);
    setSeverity(preset.severity);
    setDescription(preset.description);
    setRawLog(preset.raw_log);
  };

  const closeModal = () => {
    setShowCreate(false);
    if (searchParams.get('new')) {
      setSearchParams({});
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !service.trim()) {
      pushToast('Missing Required Fields', 'Title and affected service are required.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      let res;
      if (selectedFile) {
        const fd = new FormData();
        fd.append('title', title.trim());
        fd.append('service', service.trim());
        fd.append('environment', environment.trim());
        fd.append('severity', severity);
        fd.append('description', description.trim());
        fd.append('auto_analyze', String(autoAnalyze));
        fd.append('use_memory', String(useMemory));
        fd.append('file', selectedFile);
        res = await opsApi.uploadIncidentFile(fd);
      } else {
        res = await opsApi.createIncident({
          title: title.trim(),
          service: service.trim(),
          environment: environment.trim(),
          severity,
          description: description.trim(),
          raw_log: rawLog,
          auto_analyze: autoAnalyze,
          use_memory: useMemory,
        });
      }

      if (res.analysis_error) {
        pushToast(
          `Incident ${res.incident.id} Created`,
          `Saved to database, but AI analysis deferred: ${res.analysis_error}`,
          'warning',
        );
      } else {
        pushToast(
          `Incident ${res.incident.id} Created`,
          res.analysis ? 'Log parsed and AI analysis completed.' : 'Incident recorded.',
          'success',
        );
      }

      setTitle('');
      setDescription('');
      setRawLog('');
      setSelectedFile(null);
      closeModal();
      loadIncidents();
    } catch (err) {
      pushToast('Failed to Create Incident', extractErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">Incident Management</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Create incidents, upload .log/.txt files, search incident history, and trigger AI + Hindsight analysis
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Report Incident
        </button>
      </div>

      {/* Search & Filters */}
      <div className="ops-card rounded-xl p-3.5 flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by ID (INC-2026-...), title, service, or error signature..."
            className="w-full rounded-lg bg-[#070f23] border border-slate-700/80 pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Filter className="h-4 w-4 text-slate-400 hidden sm:block" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg bg-[#070f23] border border-slate-700/80 px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
          >
            <option value="">All Statuses</option>
            <option value="New">New</option>
            <option value="Investigating">Investigating</option>
            <option value="Identified">Identified</option>
            <option value="Resolved">Resolved</option>
            <option value="Closed">Closed</option>
          </select>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="rounded-lg bg-[#070f23] border border-slate-700/80 px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
          >
            <option value="">All Severities</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
        </div>
      </div>

      {/* Incident List */}
      {loading ? (
        <LoadingState label="Loading incidents..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadIncidents} />
      ) : incidents.length === 0 ? (
        <EmptyState
          title="No matching incidents found"
          description="Try clearing your filters or submit a new production incident log."
          action={
            <button
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Report Incident
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {incidents.map((inc) => (
            <IncidentCard key={inc.id} incident={inc} />
          ))}
        </div>
      )}

      {/* Create Incident Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="ops-panel rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h2 className="text-base font-bold text-white">Submit New Production Incident</h2>
                <p className="text-xs text-slate-400">Logs are sanitized before AI & Hindsight processing</p>
              </div>
              <button onClick={closeModal} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Quick Sample Log Loader */}
            <div className="rounded-lg bg-[#081229] border border-cyan-500/20 p-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-cyan-300 mb-2">
                <Sparkles className="h-3.5 w-3.5" />
                Load Demo Scenario Preset (Optional)
              </div>
              <select
                onChange={(e) => applyPreset(e.target.value)}
                defaultValue=""
                className="w-full rounded-lg bg-[#070f23] border border-slate-700 px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
              >
                <option value="" disabled>
                  Select a realistic synthetic incident log...
                </option>
                {SAMPLE_LOG_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Incident Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., PostgreSQL connection pool timeout in checkout-service"
                  className="w-full rounded-lg bg-[#070f23] border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Affected Service *</label>
                  <input
                    type="text"
                    required
                    value={service}
                    onChange={(e) => setService(e.target.value)}
                    placeholder="checkout-service"
                    className="w-full rounded-lg bg-[#070f23] border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Environment</label>
                  <select
                    value={environment}
                    onChange={(e) => setEnvironment(e.target.value)}
                    className="w-full rounded-lg bg-[#070f23] border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                  >
                    <option value="production">production</option>
                    <option value="staging">staging</option>
                    <option value="development">development</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Severity</label>
                  <select
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as SeverityLevel)}
                    className="w-full rounded-lg bg-[#070f23] border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                  >
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Technical Description</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  placeholder="Describe symptoms, recent deployments, or alert triggers..."
                  className="w-full rounded-lg bg-[#070f23] border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <LogUploader
                rawLog={rawLog}
                onRawLogChange={setRawLog}
                selectedFile={selectedFile}
                onFileSelect={setSelectedFile}
              />

              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-300">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoAnalyze}
                    onChange={(e) => setAutoAnalyze(e.target.checked)}
                    className="accent-cyan-500"
                  />
                  Run AI Diagnosis immediately
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useMemory}
                    onChange={(e) => setUseMemory(e.target.checked)}
                    disabled={!autoAnalyze}
                    className="accent-cyan-500"
                  />
                  Recall Hindsight historical memory
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 rounded-lg text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Create & Process Incident
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
