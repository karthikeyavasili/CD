import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { RecursiveDescentAnalysis } from '../../types/grammar';
import { StatusLabel } from '../StatusLabel';

interface RecursiveDescentSectionProps {
  rd: RecursiveDescentAnalysis;
}

export function RecursiveDescentSection({ rd }: RecursiveDescentSectionProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rd.generatedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be restricted in some contexts
    }
  };

  return (
    <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            02. Recursive Descent Parsing
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Top-down procedural parser assigning one mutually recursive function per non-terminal.
          </p>
        </div>
        <StatusLabel
          tone={
            rd.canParseDeterministically
              ? 'success'
              : rd.hasLeftRecursion
                ? 'error'
                : 'warning'
          }
          label={
            rd.canParseDeterministically
              ? 'Deterministic · Ready'
              : rd.hasLeftRecursion
                ? 'Blocked · Left Recursion'
                : 'Needs Backtracking / Factoring'
          }
        />
      </div>

      <div className="divide-y divide-slate-200 dark:divide-slate-800">
        {/* Explanation & Pitfalls */}
        <div className="p-5 space-y-3">
          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            {rd.explanation}
          </p>

          {rd.warnings.length > 0 && (
            <div className="space-y-2">
              {rd.warnings.map((w, idx) => (
                <div
                  key={idx}
                  className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                    w.kind === 'left-recursion'
                      ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/70 text-rose-800 dark:text-rose-300'
                      : 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/70 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  <span className="font-semibold">
                    {w.kind === 'left-recursion' ? 'Left Recursion Pitfall' : 'Backtracking / Lookahead Pitfall'} ({w.nonTerminal}):
                  </span>{' '}
                  {w.detail}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Generated TypeScript Skeleton + Call Trace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
          <div className="lg:col-span-6 p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Generated Recursive Function Structure
              </h4>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copy Code</span>
                  </>
                )}
              </button>
            </div>
            <pre className="max-h-80 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-slate-800 dark:text-slate-200">
              <code>{rd.generatedCode}</code>
            </pre>
          </div>

          <div className="lg:col-span-6 p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Call-Stack Execution Trace
              </h4>
              <StatusLabel
                tone={
                  rd.traceStatus === 'accepted'
                    ? 'success'
                    : rd.traceStatus === 'not-applicable'
                      ? 'warning'
                      : 'error'
                }
                label={
                  rd.traceStatus === 'accepted'
                    ? 'Accepted'
                    : rd.traceStatus === 'not-applicable'
                      ? 'Blocked'
                      : 'Rejected'
                }
              />
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400">{rd.traceNote}</p>

            {rd.trace.length > 0 && (
              <div className="max-h-72 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                <table className="w-full text-left border-collapse text-xs font-mono">
                  <thead className="sticky top-0 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                    <tr>
                      <th className="py-2 px-3 w-12">Step</th>
                      <th className="py-2 px-3">Call</th>
                      <th className="py-2 px-3">Lookahead</th>
                      <th className="py-2 px-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {rd.trace.map((row) => (
                      <tr
                        key={row.step}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                      >
                        <td className="py-1.5 px-3 text-slate-500 tabular-nums">{row.step}</td>
                        <td className="py-1.5 px-3 text-blue-700 dark:text-blue-400 whitespace-nowrap">
                          <span style={{ paddingLeft: `${Math.min(row.depth, 8) * 10}px` }}>
                            {row.call}
                          </span>
                        </td>
                        <td className="py-1.5 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {row.lookahead}
                        </td>
                        <td
                          className={`py-1.5 px-3 whitespace-nowrap ${
                            row.action.startsWith('SyntaxError')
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
      </div>
    </article>
  );
}
