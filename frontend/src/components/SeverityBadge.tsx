import type { IncidentStatus, SeverityLevel } from '../types';

const SEVERITY_STYLES: Record<SeverityLevel, string> = {
  Critical: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
  High: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  Medium: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
  Low: 'bg-slate-500/20 text-slate-300 border-slate-500/35',
};

const STATUS_STYLES: Record<IncidentStatus, string> = {
  New: 'bg-blue-500/15 text-blue-300 border-blue-500/35',
  Investigating: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  Identified: 'bg-purple-500/15 text-purple-300 border-purple-500/35',
  Resolved: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  Closed: 'bg-slate-500/15 text-slate-300 border-slate-500/35',
};

export function SeverityBadge({ severity }: { severity: SeverityLevel }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium border ${
        SEVERITY_STYLES[severity] || SEVERITY_STYLES.Medium
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          severity === 'Critical'
            ? 'bg-rose-400'
            : severity === 'High'
              ? 'bg-amber-400'
              : severity === 'Medium'
                ? 'bg-cyan-400'
                : 'bg-slate-400'
        }`}
      />
      {severity}
    </span>
  );
}

export function StatusBadge({ status }: { status: IncidentStatus }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border ${
        STATUS_STYLES[status] || STATUS_STYLES.New
      }`}
    >
      {status}
    </span>
  );
}
