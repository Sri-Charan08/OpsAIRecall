import { useState } from 'react';
import { Bell, Calendar, Menu, Server, User } from 'lucide-react';
import type { ActivityLog, HealthStatus } from '../types';

interface NavbarProps {
  health: HealthStatus | null;
  recentEvents?: ActivityLog[];
  onOpenMobileMenu: () => void;
}

export function Navbar({ health, recentEvents = [], onOpenMobileMenu }: NavbarProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const envLabel = health?.environment || 'development';
  const dbOk = health?.database?.connected;
  const hindsightOk = health?.hindsight?.connected;
  const llmOk = health?.llm?.configured;

  const statusText =
    dbOk && hindsightOk && llmOk
      ? 'All Systems Operational'
      : dbOk
        ? 'Core Operational (Check AI/Memory Keys)'
        : 'Backend Offline';

  const statusDot =
    dbOk && hindsightOk && llmOk
      ? 'bg-emerald-400'
      : dbOk
        ? 'bg-amber-400'
        : 'bg-rose-400';

  return (
    <header className="h-16 sticky top-0 z-20 bg-[#081024]/90 backdrop-blur-md border-b border-slate-800/80 px-4 lg:px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <button
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 rounded-lg text-slate-300 hover:bg-slate-800 cursor-pointer"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-md bg-slate-900/90 border border-slate-700/70 text-xs">
          <Server className="h-3.5 w-3.5 text-cyan-400" />
          <span className="text-slate-400">Env:</span>
          <span className="font-mono font-medium text-cyan-300 uppercase">{envLabel}</span>
        </div>

        <div
          className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-slate-900/90 border border-slate-700/70 text-xs"
          title={`DB: ${dbOk ? 'OK' : 'Down'} | Hindsight: ${hindsightOk ? 'Connected' : 'Pending'} | Groq: ${llmOk ? 'Ready' : 'Pending'}`}
        >
          <span className={`h-2 w-2 rounded-full ${statusDot}`} />
          <span className="text-slate-200 hidden md:inline">{statusText}</span>
          <span className="text-slate-200 md:hidden">{dbOk ? 'Online' : 'Offline'}</span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-400 px-2.5 py-1 rounded-md bg-slate-900/60 border border-slate-800">
          <Calendar className="h-3.5 w-3.5 text-slate-400" />
          <span>{today}</span>
        </div>

        <div className="relative">
          <button
            onClick={() => setNotifOpen((v) => !v)}
            className="relative p-2 rounded-lg bg-slate-900/80 border border-slate-700/60 text-slate-300 hover:text-white hover:border-cyan-500/40 transition-colors cursor-pointer"
            aria-label="Recent notifications"
          >
            <Bell className="h-4 w-4" />
            {recentEvents.length > 0 && (
              <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-cyan-400" />
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 rounded-xl bg-[#0d1833] border border-slate-700/80 shadow-2xl p-3 z-50">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800">
                <span className="text-xs font-semibold text-white">Recent Audit Activity</span>
                <button
                  onClick={() => setNotifOpen(false)}
                  className="text-[11px] text-cyan-400 hover:underline cursor-pointer"
                >
                  Close
                </button>
              </div>
              {recentEvents.length === 0 ? (
                <p className="text-xs text-slate-400 py-3 text-center">No recent audit events yet.</p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {recentEvents.slice(0, 6).map((ev) => (
                    <div key={ev.id} className="p-2 rounded-lg bg-slate-900/70 border border-slate-800/80">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-mono text-cyan-300">{ev.action}</span>
                        <span className="text-slate-500">
                          {new Date(ev.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1 line-clamp-2">{ev.details}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
          <div className="h-8 w-8 rounded-full bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-blue-300">
            <User className="h-4 w-4" />
          </div>
          <div className="hidden sm:block text-left">
            <p className="text-xs font-medium text-slate-100 leading-none">SRE On-Call</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Engineering Team</p>
          </div>
        </div>
      </div>
    </header>
  );
}
