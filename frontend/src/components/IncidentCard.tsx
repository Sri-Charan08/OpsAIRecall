import { Link } from 'react-router-dom';
import { BrainCircuit, CheckCircle2, Clock, Server } from 'lucide-react';
import type { IncidentSummary } from '../types';
import { SeverityBadge, StatusBadge } from './SeverityBadge';

export function IncidentCard({ incident }: { incident: IncidentSummary }) {
  return (
    <Link
      to={`/incidents/${incident.id}`}
      className="ops-card rounded-xl p-4 block hover:border-cyan-500/40 transition-all group"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-semibold text-cyan-300 bg-cyan-500/10 border border-cyan-500/25 px-2 py-0.5 rounded">
            {incident.id}
          </span>
          {incident.is_synthetic && (
            <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
              Synthetic Demo
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <SeverityBadge severity={incident.severity} />
          <StatusBadge status={incident.status} />
        </div>
      </div>

      <h3 className="text-sm font-semibold text-white mt-2.5 group-hover:text-cyan-200 transition-colors line-clamp-1">
        {incident.title}
      </h3>
      {incident.description && (
        <p className="text-xs text-slate-400 mt-1 line-clamp-2">{incident.description}</p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 mt-3 pt-3 border-t border-slate-800/80 text-xs text-slate-400">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <Server className="h-3.5 w-3.5 text-slate-500" />
            <span className="text-slate-200">{incident.service}</span>
            <span className="text-slate-500">({incident.environment})</span>
          </span>
          {incident.error_signature && (
            <span className="font-mono text-[11px] text-slate-400 hidden sm:inline">
              {incident.error_signature}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {incident.used_memory && (
            <span className="inline-flex items-center gap-1 text-cyan-300" title="Analyzed with Hindsight Memory">
              <BrainCircuit className="h-3.5 w-3.5" />
              <span>Hindsight</span>
            </span>
          )}
          {incident.has_verified_resolution && (
            <span className="inline-flex items-center gap-1 text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Verified</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-slate-500" />
            {new Date(incident.created_at).toLocaleDateString()}
          </span>
        </div>
      </div>
    </Link>
  );
}
