import React, { useState } from 'react';
import { CheckCircle2, Edit3, Loader2, XCircle } from 'lucide-react';
import { extractErrorMessage, opsApi } from '../services/api';
import { useToast } from '../hooks/useToast';
import type { FeedbackType } from '../types';

interface FeedbackPanelProps {
  incidentId: string;
  defaultRootCause?: string;
  defaultSolution?: string;
  onSubmitted: () => void;
}

export function FeedbackPanel({
  incidentId,
  defaultRootCause = '',
  defaultSolution = '',
  onSubmitted,
}: FeedbackPanelProps) {
  const { pushToast } = useToast();
  const [mode, setMode] = useState<FeedbackType | null>(null);
  const [rootCause, setRootCause] = useState(defaultRootCause);
  const [solution, setSolution] = useState(defaultSolution);
  const [comments, setComments] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submitAction = async (feedbackType: FeedbackType) => {
    setSubmitting(true);
    try {
      const res = await opsApi.submitFeedback(incidentId, {
        feedback_type: feedbackType,
        comments,
        actual_root_cause: rootCause,
        corrected_solution: solution,
      });
      const retained = res?.hindsight_retain?.success;
      if (feedbackType === 'solution_failed') {
        pushToast(
          'Failure Feedback Recorded',
          'Outcome marked as failed so OpsRecall does not treat it as a verified resolution.',
          'warning',
        );
      } else {
        pushToast(
          'Verified Resolution Recorded',
          retained
            ? 'Confirmed root cause & fix retained in Hindsight memory.'
            : 'Saved in application database (configure Hindsight key for cloud retention).',
          retained ? 'success' : 'info',
        );
      }
      setMode(null);
      setComments('');
      onSubmitted();
    } catch (err) {
      pushToast('Feedback Submission Failed', extractErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mode) return;
    if (mode === 'corrected_solution' && !solution.trim()) {
      pushToast('Missing Corrected Solution', 'Please describe the solution that resolved the incident.', 'warning');
      return;
    }
    submitAction(mode);
  };

  return (
    <div className="ops-card rounded-xl p-4 space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-white">Developer Feedback & Hindsight Learning</h3>
        <p className="text-xs text-slate-400 mt-0.5">
          Confirm whether the AI recommendation worked. Only verified or corrected resolutions are retained as solved playbooks.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => setMode('solution_worked')}
          disabled={submitting}
          className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
            mode === 'solution_worked'
              ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
              : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
          }`}
        >
          <CheckCircle2 className="h-4 w-4" />
          Solution Worked
        </button>

        <button
          type="button"
          onClick={() => setMode('solution_failed')}
          disabled={submitting}
          className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
            mode === 'solution_failed'
              ? 'bg-rose-500/20 text-rose-200 border-rose-400/50'
              : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border-rose-500/30'
          }`}
        >
          <XCircle className="h-4 w-4" />
          Solution Failed
        </button>

        <button
          type="button"
          onClick={() => setMode('corrected_solution')}
          disabled={submitting}
          className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
            mode === 'corrected_solution'
              ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50'
              : 'bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border-cyan-500/30'
          }`}
        >
          <Edit3 className="h-4 w-4" />
          Provide Corrected Solution
        </button>
      </div>

      {mode && (
        <form onSubmit={handleFormSubmit} className="space-y-3 pt-3 border-t border-slate-800">
          {mode !== 'solution_failed' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Confirmed Root Cause
                </label>
                <input
                  type="text"
                  value={rootCause}
                  onChange={(e) => setRootCause(e.target.value)}
                  placeholder="e.g., SQLAlchemy connection pool exhaustion (max_overflow=10 too low for peak traffic)"
                  className="w-full rounded-lg bg-[#070f23] border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  {mode === 'corrected_solution' ? 'Corrected Verified Solution *' : 'Verified Resolution Steps'}
                </label>
                <textarea
                  value={solution}
                  onChange={(e) => setSolution(e.target.value)}
                  rows={3}
                  placeholder="Document exact configuration changes, rollback steps, or fixes applied..."
                  className="w-full rounded-lg bg-[#070f23] border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Developer Notes / Verification Context
            </label>
            <textarea
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              rows={2}
              placeholder={
                mode === 'solution_failed'
                  ? 'Explain why the suggested fix did not work...'
                  : 'Optional notes on latency recovery, monitoring checks, etc.'
              }
              className="w-full rounded-lg bg-[#070f23] border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setMode(null)}
              className="px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {mode === 'solution_failed' ? 'Record Failure' : 'Confirm & Retain in Hindsight'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
