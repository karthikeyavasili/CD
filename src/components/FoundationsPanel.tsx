import { ParsedGrammar } from '../types/grammar';
import { StatusLabel } from './StatusLabel';

interface FoundationsPanelProps {
  grammar: ParsedGrammar;
  onApplyGrammarRewrite?: (newGrammar: string) => void;
}

export function FoundationsPanel({ grammar }: FoundationsPanelProps) {
  if (!grammar.valid) {
    return null;
  }

  return (
    <section id="foundations" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Grammar Foundations
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Auto-computed FIRST and FOLLOW sets, left recursion cycles, and left factoring opportunities.
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          <span>{grammar.nonTerminals.length} non-terminals</span>
          <span aria-hidden="true">·</span>
          <span>
            {grammar.leftRecursion.length === 0
              ? '0 left-recursion issues'
              : `${grammar.leftRecursion.length} left-recursion issue${grammar.leftRecursion.length === 1 ? '' : 's'}`}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {grammar.leftFactoring.length === 0
              ? '0 factoring hints'
              : `${grammar.leftFactoring.length} factoring hint${grammar.leftFactoring.length === 1 ? '' : 's'}`}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* FIRST & FOLLOW Table */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              FIRST &amp; FOLLOW Sets
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              $ marks end of input
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-medium text-slate-600 dark:text-slate-400">
                  <th className="py-2.5 px-4">Non-Terminal</th>
                  <th className="py-2.5 px-4">Nullable</th>
                  <th className="py-2.5 px-4">FIRST(X)</th>
                  <th className="py-2.5 px-4">FOLLOW(X)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs font-mono">
                {grammar.nonTerminals.map((nt) => (
                  <tr
                    key={nt}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 px-4 font-semibold text-blue-700 dark:text-blue-400">
                      {nt}
                      {nt === grammar.startSymbol && (
                        <span className="ml-1.5 font-sans font-normal text-slate-400 dark:text-slate-500">
                          (start)
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 font-sans text-slate-600 dark:text-slate-300">
                      {grammar.nullable[nt] ? 'Yes (ε)' : 'No'}
                    </td>
                    <td className="py-2.5 px-4 text-slate-800 dark:text-slate-200">
                      {'{ '}
                      {(grammar.firstSets[nt] ?? []).join(', ')}
                      {' }'}
                    </td>
                    <td className="py-2.5 px-4 text-slate-800 dark:text-slate-200">
                      {'{ '}
                      {(grammar.followSets[nt] ?? []).join(', ')}
                      {' }'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Left Recursion & Left Factoring Diagnostics */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
          {/* Left Recursion */}
          <div className="p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Left Recursion Detection
              </h3>
              {grammar.leftRecursion.length === 0 ? (
                <StatusLabel tone="success" label="None Detected" />
              ) : (
                <StatusLabel
                  tone="warning"
                  label={`${grammar.leftRecursion.length} Detected`}
                />
              )}
            </div>

            {grammar.leftRecursion.length === 0 ? (
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                No direct or indirect left recursion found. Top-down parsers will not enter infinite self-recursion on these rules.
              </p>
            ) : (
              <div className="space-y-2">
                {grammar.leftRecursion.map((lr, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/70 p-3 text-xs space-y-1"
                  >
                    <div className="font-medium text-amber-900 dark:text-amber-300">
                      {lr.kind === 'direct' ? 'Direct' : 'Indirect'} left recursion on{' '}
                      <code className="font-mono font-semibold">{lr.nonTerminal}</code>
                    </div>
                    <div className="font-mono text-amber-800 dark:text-amber-400">
                      Cycle: {lr.cycle.join(' -> ')}
                    </div>
                    <div className="font-mono text-slate-700 dark:text-slate-300">
                      {lr.rules.join(' · ')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Left Factoring */}
          <div className="p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Left Factoring Hints
              </h3>
              {grammar.leftFactoring.length === 0 ? (
                <StatusLabel tone="success" label="Factored" />
              ) : (
                <StatusLabel
                  tone="warning"
                  label={`${grammar.leftFactoring.length} Prefix Overlap${grammar.leftFactoring.length === 1 ? '' : 's'}`}
                />
              )}
            </div>

            {grammar.leftFactoring.length === 0 ? (
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                All alternatives for each non-terminal start with distinct symbols; no common-prefix factoring needed.
              </p>
            ) : (
              <div className="space-y-2">
                {grammar.leftFactoring.map((lf, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1.5"
                  >
                    <div className="text-slate-700 dark:text-slate-300">
                      Common prefix <code className="font-mono font-semibold">{lf.prefix.join(' ')}</code> in{' '}
                      <code className="font-mono font-semibold">{lf.nonTerminal}</code>:
                    </div>
                    <div className="font-mono text-slate-500 dark:text-slate-400">
                      {lf.matchingProductions.join(' | ')}
                    </div>
                    <div className="pt-1 border-t border-slate-200 dark:border-slate-800 font-mono text-blue-700 dark:text-blue-400 space-y-0.5">
                      {lf.suggestion.map((line, sIdx) => (
                        <div key={sIdx}>{line}</div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
