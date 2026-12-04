import { formatRhs } from '../../engine/grammarParser';
import { EOF, LL1Analysis, ParsedGrammar } from '../../types/grammar';
import { StatusLabel } from '../StatusLabel';

interface LL1SectionProps {
  grammar: ParsedGrammar;
  ll1: LL1Analysis;
}

export function LL1Section({ grammar, ll1 }: LL1SectionProps) {
  const columns = [...grammar.terminals, EOF];

  return (
    <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            01. Predictive Parsing (LL(1))
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Top-down, non-backtracking parser driven by an M[Non-Terminal, Lookahead] table built from FIRST and FOLLOW sets.
          </p>
        </div>
        <StatusLabel
          tone={ll1.isLL1 ? 'success' : 'error'}
          label={
            ll1.isLL1
              ? 'LL(1) · 0 Conflicts'
              : `Not LL(1) · ${ll1.conflicts.length} Table Conflict${ll1.conflicts.length === 1 ? '' : 's'}`
          }
        />
      </div>

      <div className="divide-y divide-slate-200 dark:divide-slate-800">
        {/* Conflict explanation if not LL(1) */}
        {!ll1.isLL1 && (
          <div className="p-5 bg-rose-50/60 dark:bg-rose-950/15 space-y-2.5">
            <div className="text-xs font-semibold text-rose-800 dark:text-rose-300">
              Why this grammar is not LL(1)
            </div>
            {ll1.reasonNotLL1 && (
              <p className="text-xs text-rose-700 dark:text-rose-300">{ll1.reasonNotLL1}</p>
            )}
            {ll1.conflicts.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {ll1.conflicts.map((c, idx) => (
                  <div
                    key={idx}
                    className="text-xs font-mono bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/70 rounded-lg px-3 py-2 text-slate-800 dark:text-slate-200"
                  >
                    <span className="font-semibold text-rose-700 dark:text-rose-400">
                      CONFLICT M[{c.nonTerminal}, {c.terminal}]
                    </span>
                    <span className="text-slate-500 dark:text-slate-400"> — </span>
                    <span>{c.entries.join('  vs  ')}</span>
                    <div className="font-sans text-slate-600 dark:text-slate-400 mt-0.5">
                      {c.reason}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* LL(1) Parsing Table */}
        <div className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              LL(1) Parsing Table M[A, a]
            </h4>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {grammar.nonTerminals.length} rows × {columns.length} columns
            </span>
          </div>

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                  <th className="py-2 px-3 border-r border-slate-200 dark:border-slate-800">
                    NT \ Lookahead
                  </th>
                  {columns.map((col) => (
                    <th key={col} className="py-2 px-3 whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {grammar.nonTerminals.map((nt) => (
                  <tr key={nt} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="py-2 px-3 font-semibold text-blue-700 dark:text-blue-400 border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                      {nt}
                    </td>
                    {columns.map((col) => {
                      const entries = ll1.table[nt]?.[col] ?? [];
                      const isConflict = entries.length > 1;
                      return (
                        <td
                          key={col}
                          className={`py-2 px-3 whitespace-nowrap align-top ${
                            isConflict
                              ? 'bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300'
                              : entries.length === 1
                                ? 'text-slate-800 dark:text-slate-200'
                                : 'text-slate-300 dark:text-slate-700'
                          }`}
                        >
                          {entries.length === 0 ? (
                            '—'
                          ) : (
                            <div className="space-y-0.5">
                              {isConflict && (
                                <div className="font-sans text-[11px] font-semibold text-rose-700 dark:text-rose-400">
                                  CONFLICT
                                </div>
                              )}
                              {entries.map((p) => (
                                <div key={p.id}>
                                  {p.lhs} -&gt; {formatRhs(p.rhs)}
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Step-by-Step Stack Trace */}
        <div className="p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Predictive Stack Trace
            </h4>
            <StatusLabel
              tone={
                ll1.traceStatus === 'accepted'
                  ? 'success'
                  : ll1.traceStatus === 'not-applicable'
                    ? 'warning'
                    : 'error'
              }
              label={
                ll1.traceStatus === 'accepted'
                  ? 'Accepted'
                  : ll1.traceStatus === 'not-applicable'
                    ? 'Blocked by Table Conflicts'
                    : 'Rejected'
              }
            />
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-400">{ll1.traceNote}</p>

          {ll1.trace.length > 0 && (
            <div className="overflow-x-auto max-h-72 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-left border-collapse text-xs font-mono">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                  <tr>
                    <th className="py-2 px-3 w-14">Step</th>
                    <th className="py-2 px-3">Stack (bottom → top)</th>
                    <th className="py-2 px-3">Input Buffer</th>
                    <th className="py-2 px-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {ll1.trace.map((row) => (
                    <tr
                      key={row.step}
                      className={
                        row.status === 'accept'
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/20'
                          : row.status === 'error'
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
                          row.status === 'accept'
                            ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                            : row.status === 'error'
                              ? 'font-semibold text-rose-700 dark:text-rose-400'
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
      </div>
    </article>
  );
}
