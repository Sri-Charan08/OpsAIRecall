import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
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
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';

const PIE_COLORS = ['#10b981', '#f59e0b', '#06b6d4', '#3b82f6', '#f43f5e'];

export function Analytics() {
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

  if (loading) return <LoadingState label="Calculating engineering analytics..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return null;

  const { kpis, charts } = data;

  if (kpis.total_incidents === 0) {
    return (
      <EmptyState
        title="No analytics data available yet"
        description="Submit or seed incidents to compute service reliability metrics, recurring categories, and resolution rates."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white tracking-tight">Engineering Analytics</h1>
        <p className="text-xs text-slate-400 mt-0.5">
          Aggregated from structured SQLAlchemy incident, analysis, feedback, and resolution records
        </p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="ops-card rounded-xl p-4">
          <p className="text-xs text-slate-400">Resolution Success Rate</p>
          <p className="text-2xl font-bold text-emerald-400 mt-1">{kpis.resolution_success_rate}%</p>
          <p className="text-[11px] text-slate-500 mt-1">From developer feedback</p>
        </div>
        <div className="ops-card rounded-xl p-4">
          <p className="text-xs text-slate-400">Mean Time to Resolve</p>
          <p className="text-2xl font-bold text-cyan-300 mt-1">
            {kpis.avg_resolution_minutes > 0 ? `${kpis.avg_resolution_minutes} min` : 'N/A'}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Verified resolutions</p>
        </div>
        <div className="ops-card rounded-xl p-4">
          <p className="text-xs text-slate-400">With Memory Avg Confidence</p>
          <p className="text-2xl font-bold text-blue-300 mt-1">
            {Math.round(charts.memory_comparison.with_memory_avg_confidence * 100)}%
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {charts.memory_comparison.with_memory_count} analyses
          </p>
        </div>
        <div className="ops-card rounded-xl p-4">
          <p className="text-xs text-slate-400">Baseline Avg Confidence</p>
          <p className="text-2xl font-bold text-slate-200 mt-1">
            {Math.round(charts.memory_comparison.without_memory_avg_confidence * 100)}%
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {charts.memory_comparison.without_memory_count} analyses
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <AnalyticsChart title="Incident Volume Trend" subtitle="Total vs Resolved over time">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={charts.incident_trends}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="date" stroke="#64748b" fontSize={11} />
              <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
              <Tooltip
                contentStyle={{ backgroundColor: '#0c1730', borderColor: '#1e3a5f', borderRadius: '8px', fontSize: '12px' }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Line type="monotone" dataKey="total" stroke="#06b6d4" strokeWidth={2} />
              <Line type="monotone" dataKey="resolved" stroke="#10b981" strokeWidth={2} />
              <Line type="monotone" dataKey="active" stroke="#f59e0b" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </AnalyticsChart>

        <AnalyticsChart title="Resolved vs Unresolved Incidents" subtitle="Current lifecycle split">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={charts.resolved_vs_unresolved}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={55}
                outerRadius={85}
                paddingAngle={4}
              >
                {charts.resolved_vs_unresolved.map((entry, idx) => (
                  <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{ backgroundColor: '#0c1730', borderColor: '#1e3a5f', borderRadius: '8px', fontSize: '12px' }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
            </PieChart>
          </ResponsiveContainer>
        </AnalyticsChart>

        <AnalyticsChart title="Incidents by Service" subtitle="Service distribution">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.service_breakdown}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="service" stroke="#94a3b8" fontSize={11} />
              <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
              <Tooltip
                contentStyle={{ backgroundColor: '#0c1730', borderColor: '#1e3a5f', borderRadius: '8px', fontSize: '12px' }}
              />
              <Bar dataKey="count" fill="#3b82f6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </AnalyticsChart>

        <AnalyticsChart title="Recurring Incident Categories" subtitle="LLM-classified incident taxonomy">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.category_distribution} layout="vertical" margin={{ left: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis type="number" stroke="#64748b" fontSize={11} allowDecimals={false} />
              <YAxis type="category" dataKey="category" stroke="#94a3b8" fontSize={11} width={130} />
              <Tooltip
                contentStyle={{ backgroundColor: '#0c1730', borderColor: '#1e3a5f', borderRadius: '8px', fontSize: '12px' }}
              />
              <Bar dataKey="count" fill="#06b6d4" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </AnalyticsChart>
      </div>
    </div>
  );
}
