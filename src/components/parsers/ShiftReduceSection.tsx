import { ShiftReduceAnalysis } from '../../types/grammar';
import { StatusLabel } from '../StatusLabel';

interface ShiftReduceSectionProps {
  shiftReduce: ShiftReduceAnalysis;
}

export function ShiftReduceSection({ shiftReduce }: ShiftReduceSectionProps) {
  return (
    <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            03. Shift-Reduce Parsing
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Bottom-up handle reduction tracing shifts from input buffer onto stack and reductions back to the start symbol.
          </p>
        </div>
        <StatusLabel
          tone={
            shiftReduce.status === 'accepted'
              ? shiftReduce.isAmbiguousOnInput
                ? 'warning'
                : 'success'
              : 'error'
          }
          label={
            shiftReduce.status === 'accepted'
              ? shiftReduce.isAmbiguousOnInput
                ? 'Accepted · Ambiguous Input'
                : 'Accepted'
              : 'Rejected'
          }
        />
      </div>

      <div className="p-5 space-y-4">
        {shiftReduce.observations.length > 0 && (
          <div className="space-y-1.5">
            {shiftReduce.observations.map((obs, idx) => (
              <div
                key={idx}
                className={`text-xs rounded-lg px-3.5 py-2.5 border ${
                  shiftReduce.isAmbiguousOnInput && idx === 0
                    ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/70 text-amber-800 dark:text-amber-300'
                    : shiftReduce.status === 'rejected'
                      ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/70 text-rose-800 dark:text-rose-300'
                      : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {obs}
              </div>
            ))}
          </div>
        )}

        {shiftReduce.steps.length > 0 && (
          <div className="overflow-x-auto max-h-80 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                <tr>
                  <th className="py-2 px-3 w-14">Step</th>
                  <th className="py-2 px-3">Stack</th>
                  <th className="py-2 px-3">Input Buffer</th>
                  <th className="py-2 px-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {shiftReduce.steps.map((row) => (
                  <tr
                    key={row.step}
                    className={
                      row.kind === 'accept'
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/20'
                        : row.kind === 'error'
                          ? 'bg-rose-50/70 dark:bg-rose-950/20'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                    }
                  >
                    <td className="py-2 px-3 text-slate-500 tabular-nums">{row.step}</td>
                    <td className="py-2 px-3 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {row.stack}
                    </td>
                    <td className="py-2 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {row.input}
                    </td>
                    <td
                      className={`py-2 px-3 whitespace-nowrap ${
                        row.kind === 'accept'
                          ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                          : row.kind === 'error'
                            ? 'font-semibold text-rose-700 dark:text-rose-400'
                            : row.kind === 'reduce'
                              ? 'text-blue-700 dark:text-blue-400'
                              : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {row.action}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </article>
  );
}
