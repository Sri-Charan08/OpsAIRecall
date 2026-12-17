import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Database, KeyRound, RefreshCw, Server, ShieldAlert } from 'lucide-react';
import { extractErrorMessage, opsApi } from '../services/api';
import { useToast } from '../hooks/useToast';
import type { HealthStatus, SafeSettings } from '../types';
import { ErrorState, LoadingState } from '../components/StateViews';

export function Settings() {
  const { pushToast } = useToast();
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [settings, setSettings] = useState<SafeSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [h, s] = await Promise.all([opsApi.getHealth(), opsApi.getSettings()]);
      setHealth(h);
      setSettings(s);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const testConnections = async () => {
    setTesting(true);
    try {
      const h = await opsApi.getHealth();
      setHealth(h);
      pushToast(
        h.status === 'healthy' ? 'All Integrations Healthy' : 'Partial Connectivity',
        `DB: ${h.database.connected ? 'OK' : 'Fail'} | Hindsight: ${h.hindsight.connected ? 'Connected' : 'Pending'} | Groq: ${h.llm.configured ? 'Configured' : 'Pending'}`,
        h.status === 'healthy' ? 'success' : 'warning',
      );
    } catch (err) {
      pushToast('Connectivity Check Failed', extractErrorMessage(err), 'error');
    } finally {
      setTesting(false);
    }
  };

  if (loading) return <LoadingState label="Loading system settings..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!health || !settings) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">Settings & Integrations</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Runtime configuration, security guardrails, Hindsight bank connectivity, and Groq LLM diagnostics
          </p>
        </div>

        <button
          onClick={testConnections}
          disabled={testing}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${testing ? 'animate-spin' : ''}`} />
          Test Live Connections
        </button>
      </div>

      {/* Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="ops-card rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Database className="h-4 w-4 text-blue-400" />
              Relational Database
            </span>
            {health.database.connected ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-rose-400" />
            )}
          </div>
          <p className="font-mono text-sm text-white uppercase">{health.database.dialect}</p>
          <p className="text-xs text-slate-400">
            {health.database.connected ? 'Connected and persisting incidents.' : health.database.error}
          </p>
        </div>

        <div className="ops-card rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Server className="h-4 w-4 text-cyan-400" />
              Hindsight Memory Engine
            </span>
            {health.hindsight.connected ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-amber-400" />
            )}
          </div>
          <p className="font-mono text-sm text-cyan-300">{health.hindsight.bank_id}</p>
          <p className="text-xs text-slate-400">{health.hindsight.message}</p>
        </div>

        <div className="ops-card rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <KeyRound className="h-4 w-4 text-purple-400" />
              Groq LLM Engine
            </span>
            {health.llm.configured ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-amber-400" />
            )}
          </div>
          <p className="font-mono text-sm text-white">{health.llm.model}</p>
          <p className="text-xs text-slate-400">{health.llm.message}</p>
        </div>
      </div>

      {/* Safe Runtime Config Table */}
      <div className="ops-card rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-white">Active Runtime Configuration</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-[#081229] border border-slate-800 flex justify-between">
            <span className="text-slate-400">Environment</span>
            <span className="font-mono text-slate-100">{settings.app_env}</span>
          </div>
          <div className="p-3 rounded-lg bg-[#081229] border border-slate-800 flex justify-between">
            <span className="text-slate-400">Hindsight Endpoint</span>
            <span className="font-mono text-slate-100 truncate max-w-[240px]">{settings.hindsight_base_url}</span>
          </div>
          <div className="p-3 rounded-lg bg-[#081229] border border-slate-800 flex justify-between">
            <span className="text-slate-400">Allowed Upload Types</span>
            <span className="font-mono text-slate-100">{settings.allowed_log_extensions.join(', ')}</span>
          </div>
          <div className="p-3 rounded-lg bg-[#081229] border border-slate-800 flex justify-between">
            <span className="text-slate-400">Max Upload Size</span>
            <span className="font-mono text-slate-100">{settings.max_upload_size_kb} KB</span>
          </div>
        </div>
      </div>

      {/* Security & Env Setup Instructions */}
      <div className="ops-card rounded-xl p-5 space-y-3 text-xs text-slate-300">
        <h2 className="text-sm font-semibold text-white">Credential & Security Policy</h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            API keys (<span className="font-mono text-cyan-300">GROQ_API_KEY</span>,{' '}
            <span className="font-mono text-cyan-300">HINDSIGHT_API_KEY</span>) are strictly stored in backend{' '}
            <span className="font-mono">.env</span> files and never exposed to the React frontend.
          </li>
          <li>
            All uploaded or pasted logs undergo credential redaction (DB URLs, Bearer tokens, JWTs, API keys, private keys) prior to external LLM or Hindsight transmission.
          </li>
          <li>
            OpsRecall operates strictly as a human-in-the-loop recommendation assistant and never executes autonomous production commands.
          </li>
        </ul>
      </div>
    </div>
  );
}
