import { formatProduction } from '../../engine/grammarParser';
import { EOF, LRAction, LRAnalysis, ParsedGrammar } from '../../types/grammar';
import { StatusLabel } from '../StatusLabel';

interface LRSectionProps {
  indexLabel: string;
  title: string;
  subtitle: string;
  grammar: ParsedGrammar;
  analysis: LRAnalysis;
}

function renderActionCell(actions: LRAction[] | undefined): string {
  if (!actions || actions.length === 0) return '—';
  return actions
    .map((a) => {
      if (a.type === 'shift') return `s${a.target}`;
      if (a.type === 'reduce') return `r${a.prodId}`;
      return 'acc';
    })
    .join(' / ');
}

export function LRSection({
  indexLabel,
  title,
  subtitle,
  grammar,
  analysis,
}: LRSectionProps) {
  const terminalsPlusEOF = [...grammar.terminals, EOF];

  return (
    <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {indexLabel}. {title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>{analysis.states.length} states</span>
            {analysis.canonicalLR1StateCount !== undefined && (
              <>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span>merged from {analysis.canonicalLR1StateCount} LR(1) states</span>
              </>
            )}
          </div>
          <StatusLabel
            tone={analysis.isConflictFree ? 'success' : 'error'}
            label={
              analysis.isConflictFree
                ? 'Conflict-Free'
                : `${analysis.conflicts.length} Conflict${analysis.conflicts.length === 1 ? '' : 's'}`
            }
          />
        </div>
      </div>

      <div className="divide-y divide-slate-200 dark:divide-slate-800">
        {analysis.stateLimitReached && (
          <div className="p-4 bg-amber-50 dark:bg-amber-950/20 text-xs text-amber-800 dark:text-amber-300">
            Automaton generation reached the 180-state safety cap for interactive browser rendering. Results reflect the first 180 states.
          </div>
        )}

        {/* Conflict Diagnostics */}
        {analysis.conflicts.length > 0 && (
          <div className="p-5 bg-rose-50/60 dark:bg-rose-950/15 space-y-2.5">
            <div className="text-xs font-semibold text-rose-800 dark:text-rose-300">
              {analysis.method} Conflicts Detected ({analysis.conflicts.length})
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {analysis.conflicts.map((c, idx) => (
                <div
                  key={idx}
                  className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/70 rounded-lg p-3 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-rose-700 dark:text-rose-400">
                      State I{c.stateId} on &quot;{c.symbol}&quot;
                    </span>
                    <span className="font-medium text-rose-700 dark:text-rose-400">
                      {c.kind === 'shift-reduce' ? 'Shift-Reduce' : 'Reduce-Reduce'}
                    </span>
                  </div>
                  <div className="font-mono text-slate-700 dark:text-slate-300">
                    Competing actions: {c.actions.join(' vs ')}
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                    {c.involvedItems.map((it, i) => (
                      <div key={i}>{it}</div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ACTION & GOTO Table */}
        <div className="p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              ACTION &amp; GOTO Parsing Table
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              sN = Shift to State N · rK = Reduce by Production K
            </span>
          </div>

          <div className="overflow-x-auto max-h-96 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                <tr>
                  <th className="py-2 px-3 border-r border-slate-200 dark:border-slate-800">
                    State
                  </th>
                  {terminalsPlusEOF.map((term) => (
                    <th key={`act-${term}`} className="py-2 px-2.5 whitespace-nowrap">
                      {term}
                    </th>
                  ))}
                  {grammar.nonTerminals.map((nt, idx) => (
                    <th
                      key={`goto-${nt}`}
                      className={`py-2 px-2.5 whitespace-nowrap text-blue-700 dark:text-blue-400 ${
                        idx === 0 ? 'border-l border-slate-200 dark:border-slate-800' : ''
                      }`}
                    >
                      {nt}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {analysis.states.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="py-2 px-3 font-semibold text-slate-700 dark:text-slate-300 border-r border-slate-200 dark:border-slate-800 tabular-nums whitespace-nowrap">
                      I{st.id}
                    </td>
                    {terminalsPlusEOF.map((term) => {
                      const acts = analysis.actionTable[st.id]?.[term] ?? [];
                      const isConflict = acts.length > 1;
                      return (
                        <td
                          key={`cell-${st.id}-${term}`}
                          className={`py-2 px-2.5 whitespace-nowrap ${
                            isConflict
                              ? 'bg-rose-50 dark:bg-rose-950/30 font-semibold text-rose-700 dark:text-rose-400'
                              : acts.some((a) => a.type === 'accept')
                                ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                : acts.length > 0
                                  ? 'text-slate-800 dark:text-slate-200'
                                  : 'text-slate-300 dark:text-slate-700'
                          }`}
                        >
                          {renderActionCell(acts)}
                        </td>
                      );
                    })}
                    {grammar.nonTerminals.map((nt, idx) => {
                      const target = analysis.gotoTable[st.id]?.[nt];
                      return (
                        <td
                          key={`g-${st.id}-${nt}`}
                          className={`py-2 px-2.5 whitespace-nowrap tabular-nums ${
                            idx === 0 ? 'border-l border-slate-200 dark:border-slate-800' : ''
                          } ${
                            target !== undefined
                              ? 'text-blue-700 dark:text-blue-400 font-medium'
                              : 'text-slate-300 dark:text-slate-700'
                          }`}
                        >
                          {target !== undefined ? target : '—'}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs font-mono text-slate-600 dark:text-slate-400">
            {analysis.augmentedProductions
              .filter((p) => p.id > 0)
              .map((p) => (
                <span key={p.id}>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    r{p.id}:
                  </span>{' '}
                  {formatProduction(p)}
                </span>
              ))}
          </div>
        </div>

        {/* Input Parse Trace */}
        <div className="p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {analysis.method} Parse Trace
            </h3>
            <StatusLabel
              tone={
                analysis.traceStatus === 'accepted'
                  ? 'success'
                  : analysis.traceStatus === 'conflict-blocked'
                    ? 'warning'
                    : 'error'
              }
              label={
                analysis.traceStatus === 'accepted'
                  ? 'Accepted'
                  : analysis.traceStatus === 'conflict-blocked'
                    ? 'Blocked by Conflicts'
                    : 'Rejected'
              }
            />
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-400">{analysis.traceNote}</p>

          {analysis.trace.length > 0 && (
            <div className="overflow-x-auto max-h-72 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-left border-collapse text-xs font-mono">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                  <tr>
                    <th className="py-2 px-3 w-14">Step</th>
                    <th className="py-2 px-3">State Stack</th>
                    <th className="py-2 px-3">Symbol Stack</th>
                    <th className="py-2 px-3">Input Buffer</th>
                    <th className="py-2 px-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {analysis.trace.map((row) => (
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
                      <td className="py-2 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap tabular-nums">
                        {row.stateStack}
                      </td>
                      <td className="py-2 px-3 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {row.symbolStack}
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

        {/* Item Sets */}
        <div className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {analysis.method} Automaton Item Sets ({analysis.states.length} States)
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 max-h-[420px] overflow-y-auto pr-1">
            {analysis.states.map((st) => {
              const stateHasConflict = analysis.conflicts.some((c) => c.stateId === st.id);
              return (
                <div
                  key={st.id}
                  className={`rounded-lg border p-3.5 text-xs space-y-2 ${
                    stateHasConflict
                      ? 'border-rose-300 dark:border-rose-800 bg-rose-50/40 dark:bg-rose-950/15'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-1.5">
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      State I{st.id}
                    </span>
                    {st.mergedFrom && st.mergedFrom.length > 1 && (
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                        LR(1): {st.mergedFrom.map((m) => `I${m}`).join('+')}
                      </span>
                    )}
                  </div>

                  <div className="font-mono space-y-1 text-slate-800 dark:text-slate-200">
                    {st.items.map((item, idx) => {
                      const parts = [...item.rhs];
                      parts.splice(item.dot, 0, '•');
                      return (
                        <div key={idx} className="leading-snug">
                          <span>
                            {item.lhs} -&gt; {parts.join(' ')}
                          </span>
                          {item.lookaheads && item.lookaheads.length > 0 && (
                            <span className="text-blue-700 dark:text-blue-400">
                              {' '}
                              , {item.lookaheads.join(' / ')}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {Object.keys(st.transitions).length > 0 && (
                    <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-3 gap-y-0.5">
                      {Object.entries(st.transitions).map(([sym, tgt]) => (
                        <span key={sym}>
                          {sym} → I{tgt}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </article>
  );
}
