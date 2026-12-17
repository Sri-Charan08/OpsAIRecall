import { Clock } from 'lucide-react';
import type { ActivityLog } from '../types';

export function ActivityTimeline({ events }: { events: ActivityLog[] }) {
  if (!events.length) {
    return <p className="text-xs text-slate-400 italic">No activity events recorded yet.</p>;
  }

  return (
    <div className="space-y-3">
      {events.map((ev) => (
        <div key={ev.id} className="relative pl-5 pb-3 border-l border-slate-800 last:pb-0">
          <span className="absolute -left-1.5 top-1 h-2.5 w-2.5 rounded-full bg-cyan-400 ring-4 ring-[#0c1730]" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-xs font-semibold text-cyan-300">{ev.action}</span>
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
              <Clock className="h-3 w-3" />
              {new Date(ev.timestamp).toLocaleString()}
            </span>
          </div>
          <p className="text-xs text-slate-300 mt-1">{ev.details}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">actor: {ev.actor}</p>
        </div>
      ))}
    </div>
  );
}
