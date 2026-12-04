import { AlertCircle, AlertTriangle, Info, Play, Trash2 } from 'lucide-react';
import { formatRhs } from '../engine/grammarParser';
import { ParsedGrammar, TokenizeResult } from '../types/grammar';
import { StatusLabel } from './StatusLabel';

interface GrammarWorkspaceProps {
  grammarInput: string;
  testStringInput: string;
  grammar: ParsedGrammar;
  tokenResult: TokenizeResult;
  hasUnanalyzedEdits: boolean;
  onGrammarChange: (val: string) => void;
  onTestStringChange: (val: string) => void;
  onAnalyze: () => void;
  onClear: () => void;
}

export function GrammarWorkspace({
  grammarInput,
  testStringInput,
  grammar,
  tokenResult,
  hasUnanalyzedEdits,
  onGrammarChange,
  onTestStringChange,
  onAnalyze,
  onClear,
}: GrammarWorkspaceProps) {
  const isEmpty = !grammar.rawText.trim();

  return (
    <section id="workspace" className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: User Grammar & Input String Editor */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Enter Context-Free Grammar &amp; Test String
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Write production rules below. The first rule&apos;s left-hand side defines the start symbol.
                </p>
              </div>
              {(grammarInput.length > 0 || testStringInput.length > 0) && (
                <button
                  type="button"
                  onClick={onClear}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="grammar-editor"
                  className="text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Production Rules
                </label>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Syntax: <code className="font-mono text-slate-700 dark:text-slate-300">A -&gt; B c | ε</code> (supports <code className="font-mono">ε</code>, <code className="font-mono">eps</code>, <code className="font-mono">epsilon</code>)
                </span>
              </div>
              <textarea
                id="grammar-editor"
                value={grammarInput}
                onChange={(e) => onGrammarChange(e.target.value)}
                rows={8}
                spellCheck={false}
                placeholder={`Example:\nE -> E + T | T\nT -> T * F | F\nF -> ( E ) | id`}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 font-mono text-sm leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 dark:focus:border-blue-500 transition-colors"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="test-string-input"
                  className="text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Input Test String (Optional)
                </label>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {isEmpty
                    ? 'Waiting for grammar'
                    : tokenResult.error
                      ? 'Tokenization error'
                      : tokenResult.tokens.length === 0
                        ? 'Empty string (ε)'
                        : `${tokenResult.tokens.length} token${tokenResult.tokens.length === 1 ? '' : 's'} detected`}
                </span>
              </div>
              <input
                id="test-string-input"
                type="text"
                value={testStringInput}
                onChange={(e) => onTestStringChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    onAnalyze();
                  }
                }}
                spellCheck={false}
                placeholder="e.g. id + id * id"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 font-mono text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 dark:focus:border-blue-500 transition-colors"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {hasUnanalyzedEdits
                ? 'Input changed — click Analyze to update all parser tabs.'
                : isEmpty
                  ? 'Enter your grammar rules and click Analyze to begin.'
                  : 'All parsing tabs are updated for this grammar and test string.'}
            </div>
            <button
              type="button"
              onClick={onAnalyze}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>Analyze Grammar &amp; Parse</span>
            </button>
          </div>
        </div>

        {/* Right: Auto-Detected Grammar Structure & Diagnostics */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Parsed Grammar Summary
            </h2>
            {isEmpty ? (
              <StatusLabel tone="neutral" label="Awaiting Input" />
            ) : grammar.valid ? (
              <StatusLabel tone="success" label="Valid CFG" />
            ) : (
              <StatusLabel tone="error" label="Syntax Error" />
            )}
          </div>

          {isEmpty ? (
            <div className="flex-1 flex flex-col justify-center py-6 text-xs text-slate-600 dark:text-slate-400 space-y-2.5">
              <p>
                Enter production rules in the editor and click <strong className="font-semibold text-slate-800 dark:text-slate-200">Analyze Grammar &amp; Parse</strong>, then switch to any parsing method tab above to inspect its output.
              </p>
              <ul className="space-y-1 list-disc pl-4 text-slate-500 dark:text-slate-400">
                <li>Separate alternatives with <code className="font-mono text-slate-700 dark:text-slate-300">|</code> (e.g. <code className="font-mono text-slate-700 dark:text-slate-300">E -&gt; E + T | T</code>).</li>
                <li>Use <code className="font-mono text-slate-700 dark:text-slate-300">ε</code>, <code className="font-mono text-slate-700 dark:text-slate-300">eps</code>, or <code className="font-mono text-slate-700 dark:text-slate-300">epsilon</code> for empty rules.</li>
                <li>Separate multi-character tokens with spaces (e.g. <code className="font-mono text-slate-700 dark:text-slate-300">id + id * id</code>).</li>
              </ul>
            </div>
          ) : grammar.valid ? (
            <>
              <div className="grid grid-cols-1 gap-2.5 text-xs border-y border-slate-100 dark:border-slate-800 py-3">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-slate-500 dark:text-slate-400 shrink-0">Start Symbol</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {grammar.startSymbol}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-slate-500 dark:text-slate-400 shrink-0">
                    Non-Terminals ({grammar.nonTerminals.length})
                  </span>
                  <span className="font-mono text-slate-800 dark:text-slate-200 text-right">
                    {grammar.nonTerminals.join(', ')}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-slate-500 dark:text-slate-400 shrink-0">
                    Terminals ({grammar.terminals.length})
                  </span>
                  <span className="font-mono text-slate-800 dark:text-slate-200 text-right">
                    {grammar.terminals.length > 0 ? grammar.terminals.join(', ') : '(none)'}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-slate-500 dark:text-slate-400 shrink-0">Token Stream</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200 text-right truncate max-w-[260px]">
                    {tokenResult.error
                      ? 'Invalid token'
                      : tokenResult.tokens.length === 0
                        ? 'ε $'
                        : `${tokenResult.tokens.join(' · ')} · $`}
                  </span>
                </div>
              </div>

              <div className="flex-1 min-h-0 flex flex-col">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                  Indexed Productions ({grammar.productions.length})
                </div>
                <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70 border border-slate-100 dark:border-slate-800 rounded-lg bg-slate-50/70 dark:bg-slate-950/60">
                  {grammar.productions.map((prod) => (
                    <div
                      key={prod.id}
                      className="flex items-baseline gap-3 px-3 py-1.5 font-mono text-xs"
                    >
                      <span className="text-slate-400 dark:text-slate-500 tabular-nums w-7 shrink-0">
                        ({prod.id + 1})
                      </span>
                      <span className="text-slate-900 dark:text-slate-100">
                        <span className="font-semibold text-blue-700 dark:text-blue-400">
                          {prod.lhs}
                        </span>{' '}
                        <span className="text-slate-400">-&gt;</span> {formatRhs(prod.rhs)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-600 dark:text-slate-400 py-2">
              Fix the rule errors below and click Analyze Grammar &amp; Parse.
            </div>
          )}

          {!isEmpty && grammar.diagnostics.length > 0 && (
            <div className="space-y-1.5 pt-1">
              {grammar.diagnostics.map((d, i) => (
                <div
                  key={i}
                  className={`flex items-start gap-2 text-xs rounded-lg px-3 py-2 border ${
                    d.severity === 'error'
                      ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-300'
                      : d.severity === 'warning'
                        ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300'
                        : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {d.severity === 'error' ? (
                    <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
                  ) : d.severity === 'warning' ? (
                    <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{d.message}</span>
                </div>
              ))}
            </div>
          )}

          {!isEmpty && tokenResult.error && grammar.valid && (
            <div className="flex items-start gap-2 text-xs rounded-lg px-3 py-2 border bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-300">
              <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{tokenResult.error}</span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
