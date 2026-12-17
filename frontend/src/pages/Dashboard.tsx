import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  BrainCircuit,
  CheckCircle2,
  Clock,
  Flame,
  Plus,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { extractErrorMessage, opsApi } from '../services/api';
import type { AnalyticsOverview } from '../types';
import { AnalyticsChart } from '../components/AnalyticsChart';
import { SeverityBadge, StatusBadge } from '../components/SeverityBadge';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';
import { ActivityTimeline } from '../components/ActivityTimeline';

const SEV_COLORS: Record<string, string> = {
  Critical: '#f43f5e',
  High: '#f59e0b',
  Medium: '#06b6d4',
  Low: '#64748b',
};

export function Dashboard() {
  const [data, setData] = useState<AnalyticsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await opsApi.getAnalyticsOverview();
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

  if (loading) return <LoadingState label="Loading OpsRecall Command Center..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return null;

  const { kpis, charts } = data;

  const kpiCards = [
    {
      label: 'Total Incidents',
      value: kpis.total_incidents,
      sub: `${kpis.synthetic_incidents} synthetic demo`,
      icon: Activity,
      accent: 'text-blue-400 bg-blue-500/15 border-blue-500/30',
    },
    {
      label: 'Active Incidents',
      value: kpis.active_incidents,
      sub: 'New / Investigating',
      icon: AlertOctagon,
      accent: 'text-amber-400 bg-amber-500/15 border-amber-500/30',
    },
    {
      label: 'Resolved Incidents',
      value: kpis.resolved_incidents,
      sub: `${kpis.resolution_success_rate}% feedback success`,
      icon: CheckCircle2,
      accent: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30',
    },
    {
      label: 'Critical Incidents',
      value: kpis.critical_incidents,
      sub: 'Highest severity tier',
      icon: Flame,
      accent: 'text-rose-400 bg-rose-500/15 border-rose-500/30',
    },
    {
      label: 'Avg Resolution Time',
      value: kpis.avg_resolution_minutes > 0 ? `${kpis.avg_resolution_minutes}m` : 'N/A',
      sub: 'Across verified fixes',
      icon: Clock,
      accent: 'text-cyan-400 bg-cyan-500/15 border-cyan-500/30',
    },
    {
      label: 'Memory Records',
      value: kpis.memory_records,
      sub: data.hindsight_connected ? 'Live Hindsight bank' : `${kpis.retained_resolutions} local retained`,
      icon: BrainCircuit,
      accent: 'text-cyan-300 bg-cyan-500/15 border-cyan-400/30',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">Command Center</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Real-time operational telemetry backed by SQLAlchemy incident records and Hindsight memory
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={load}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-medium text-slate-200 hover:border-cyan-500/50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <Link
            to="/incidents?new=1"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            New Incident
          </Link>
        </div>
      </div>

      {/* Synthetic label banner if synthetic records exist */}
      {kpis.synthetic_incidents > 0 && (
        <div className="rounded-lg bg-blue-500/10 border border-blue-500/25 px-4 py-2.5 text-xs text-blue-200 flex items-center justify-between gap-2">
          <span>
            Showing <strong>{kpis.real_incidents}</strong> live incident(s) and{' '}
            <strong>{kpis.synthetic_incidents}</strong> clearly labeled synthetic demonstration incident(s).
          </span>
          <Link to="/learning-history" className="text-cyan-300 hover:underline font-medium shrink-0">
            View Learning Progression →
          </Link>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {kpiCards.map(({ label, value, sub, icon: Icon, accent }) => (
          <div key={label} className="ops-card rounded-xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400 font-medium">{label}</span>
              <span className={`h-8 w-8 rounded-lg border flex items-center justify-center ${accent}`}>
                <Icon className="h-4 w-4" />
              </span>
            </div>
            <p className="text-2xl font-bold text-white mt-2">{value}</p>
            <p className="text-[11px] text-slate-400 mt-1 truncate">{sub}</p>
          </div>
        ))}
      </div>

      {kpis.total_incidents === 0 ? (
        <EmptyState
          title="No incidents recorded yet"
          description="Submit your first production incident or load a synthetic demonstration log to watch OpsRecall analyze logs, recall memories, and learn from verified fixes."
          action={
            <Link
              to="/incidents?new=1"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              Submit First Incident
            </Link>
          }
        />
      ) : (
        <>
          {/* Charts Row 1 */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2">
              <AnalyticsChart
                title="Incident Trends"
                subtitle="Total, resolved, and active incidents grouped by date"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={charts.incident_trends}>
                    <defs>
                      <linearGradient id="totalGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="date" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0c1730',
                        borderColor: '#1e3a5f',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Area type="monotone" dataKey="total" stroke="#06b6d4" fill="url(#totalGrad)" strokeWidth={2} />
                    <Area type="monotone" dataKey="resolved" stroke="#10b981" fill="transparent" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </AnalyticsChart>
            </div>

            <AnalyticsChart title="Severity Distribution" subtitle="Breakdown across severity tiers">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={charts.severity_distribution.filter((d) => d.value > 0)}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={4}
                  >
                    {charts.severity_distribution
                      .filter((d) => d.value > 0)
                      .map((entry) => (
                        <Cell key={entry.name} fill={SEV_COLORS[entry.name] || '#3b82f6'} />
                      ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0c1730',
                      borderColor: '#1e3a5f',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </AnalyticsChart>
          </div>

          {/* Charts Row 2 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <AnalyticsChart title="Service-Wise Incidents" subtitle="Most impacted microservices">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.service_breakdown} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis type="number" stroke="#64748b" fontSize={11} allowDecimals={false} />
                  <YAxis type="category" dataKey="service" stroke="#94a3b8" fontSize={11} width={120} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0c1730',
                      borderColor: '#1e3a5f',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" fill="#3b82f6" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </AnalyticsChart>

            <AnalyticsChart title="Recurring Error Signatures" subtitle="Repeated technical failure patterns">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.recurring_errors}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="signature" stroke="#94a3b8" fontSize={10} interval={0} angle={-15} textAnchor="end" height={55} />
                  <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0c1730',
                      borderColor: '#1e3a5f',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </AnalyticsChart>
          </div>
        </>
      )}

      {/* Bottom Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Recent Incidents */}
        <div className="ops-card rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-white">Recent Incidents</h3>
            <Link to="/incidents" className="text-xs text-cyan-400 hover:underline">
              View all
            </Link>
          </div>
          {data.recent_incidents.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">No incidents yet.</p>
          ) : (
            <div className="space-y-2.5">
              {data.recent_incidents.map((inc) => (
                <Link
                  key={inc.id}
                  to={`/incidents/${inc.id}`}
                  className="block p-3 rounded-lg bg-[#081229] border border-slate-800 hover:border-cyan-500/40 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-cyan-300">{inc.id}</span>
                    <div className="flex items-center gap-1.5">
                      <SeverityBadge severity={inc.severity} />
                      <StatusBadge status={inc.status} />
                    </div>
                  </div>
                  <p className="text-xs font-medium text-slate-100 mt-1.5 truncate">{inc.title}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {inc.service} • {inc.environment}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Latest AI Recommendations & Recalled Memories */}
        <div className="ops-card rounded-xl p-4 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-cyan-400" />
              Latest AI Recommendations
            </h3>
            {data.latest_recommendations.length === 0 ? (
              <p className="text-xs text-slate-400 mt-2">Run AI analysis on an incident to view recommendations.</p>
            ) : (
              <div className="space-y-2 mt-2.5">
                {data.latest_recommendations.slice(0, 3).map((rec, i) => (
                  <Link
                    key={`${rec.incident_id}-${i}`}
                    to={`/incidents/${rec.incident_id}`}
                    className="block p-2.5 rounded-lg bg-[#081229] border border-slate-800 hover:border-cyan-500/40"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-mono text-cyan-300">{rec.incident_id}</span>
                      <span className="text-slate-400">
                        {Math.round(rec.confidence * 100)}% conf • {rec.recalled_count} memories
                      </span>
                    </div>
                    <p className="text-xs text-slate-200 mt-1 line-clamp-2">{rec.top_recommendation}</p>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-800">
            <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
              <BrainCircuit className="h-4 w-4 text-cyan-400" />
              Recently Recalled Memories
            </h3>
            {data.recently_recalled_memories.length === 0 ? (
              <p className="text-xs text-slate-400 mt-2">No historical memories recalled yet.</p>
            ) : (
              <div className="space-y-2 mt-2.5">
                {data.recently_recalled_memories.slice(0, 2).map((m, idx) => (
                  <div key={idx} className="p-2.5 rounded-lg bg-[#081229] border border-cyan-500/20 text-xs">
                    <div className="flex items-center justify-between text-[11px] text-cyan-300 font-mono">
                      <span>For {m.for_incident_id}</span>
                      <span>{m.document_id || 'memory'}</span>
                    </div>
                    <p className="text-slate-300 mt-1 line-clamp-2">{m.text}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Learning Activity */}
        <div className="ops-card rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-white">Learning Activity</h3>
            <Link to="/learning-history" className="text-xs text-cyan-400 hover:underline">
              Timeline
            </Link>
          </div>
          <div className="max-h-[380px] overflow-y-auto pr-1">
            <ActivityTimeline events={data.learning_activity} />
          </div>
        </div>
      </div>
    </div>
  );
}
