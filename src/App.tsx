import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { ComparisonSection } from './components/ComparisonSection';
import { FoundationsPanel } from './components/FoundationsPanel';
import { GrammarWorkspace } from './components/GrammarWorkspace';
import { ParserTab, ParserViews } from './components/ParserViews';
import { analyzeGrammarAndParse } from './engine/analyzer';
import { FullAnalysisResult } from './types/grammar';

type WorkspaceTab = 'input' | ParserTab | 'comparison';

const TOP_TABS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: 'input', label: 'Grammar Input' },
  { id: 'll1', label: '1. Predictive LL(1)' },
  { id: 'rd', label: '2. Recursive Descent' },
  { id: 'sr', label: '3. Shift-Reduce' },
  { id: 'slr', label: '4. SLR(1)' },
  { id: 'lalr', label: '5. LALR(1)' },
  { id: 'lr1', label: '6. Canonical LR(1)' },
  { id: 'comparison', label: '7. Comparison & Recommendation' },
];

const INITIAL_GRAMMAR = `E -> T E'
E' -> + T E' | ε
T -> F T'
T' -> * F T' | ε
F -> ( E ) | id`;

const INITIAL_INPUT = 'id + id * id';

export default function App() {
  const [grammarDraft, setGrammarDraft] = useState<string>(INITIAL_GRAMMAR);
  const [inputDraft, setInputDraft] = useState<string>(INITIAL_INPUT);

  const [committedGrammar, setCommittedGrammar] = useState<string>(INITIAL_GRAMMAR);
  const [committedInput, setCommittedInput] = useState<string>(INITIAL_INPUT);

  const [result, setResult] = useState<FullAnalysisResult>(() =>
    analyzeGrammarAndParse(INITIAL_GRAMMAR, INITIAL_INPUT)
  );

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('input');
  const [isDark, setIsDark] = useState<boolean>(false);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  const runAnalysis = (nextGrammar: string, nextInput: string) => {
    setCommittedGrammar(nextGrammar);
    setCommittedInput(nextInput);
    setResult(analyzeGrammarAndParse(nextGrammar, nextInput));
  };

  const handleAnalyzeClick = () => {
    runAnalysis(grammarDraft, inputDraft);
  };

  const handleClear = () => {
    setGrammarDraft('');
    setInputDraft('');
    runAnalysis('', '');
  };

  const handleInspectParser = (tab: ParserTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const hasUnanalyzedEdits =
    grammarDraft !== committedGrammar || inputDraft !== committedInput;

  const isParserTab = (tab: WorkspaceTab): tab is ParserTab =>
    tab !== 'input' && tab !== 'comparison';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Three-Zone Top Header */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1360px] mx-auto px-6 h-14 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('input')}
            className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            GrammarLens
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400">
            <button
              type="button"
              onClick={() => setActiveTab('input')}
              className="hover:text-slate-900 dark:hover:text-slate-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Grammar Input
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('comparison')}
              className="hover:text-slate-900 dark:hover:text-slate-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Comparison
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleAnalyzeClick}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              Analyze Grammar
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-6 py-8 space-y-6">
        {/* Page Title Intro */}
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            Multi-Method Compiler Parser &amp; Grammar Analyzer
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
            Enter your Context-Free Grammar and optional test string, then switch between each parsing technique&apos;s dedicated tab and the final comparison view.
          </p>
        </div>

        {/* Top Tab Navigation Bar (in place of presets) + Theme Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div
            role="tablist"
            aria-label="Parsing sections"
            className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800"
          >
            {TOP_TABS.map((tab) => {
              const selected = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={selected}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                    selected
                      ? 'bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setIsDark((d) => !d)}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isDark ? (
              <>
                <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Light Mode</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Dark Mode</span>
              </>
            )}
          </button>
        </div>

        {/* Dedicated Tab Panel Content — only ONE section rendered per tab */}
        {activeTab === 'input' && (
          <div className="space-y-8">
            <GrammarWorkspace
              grammarInput={grammarDraft}
              testStringInput={inputDraft}
              grammar={result.grammar}
              tokenResult={result.inputTokens}
              hasUnanalyzedEdits={hasUnanalyzedEdits}
              onGrammarChange={setGrammarDraft}
              onTestStringChange={setInputDraft}
              onAnalyze={handleAnalyzeClick}
              onClear={handleClear}
            />
            <FoundationsPanel grammar={result.grammar} />
          </div>
        )}

        {isParserTab(activeTab) && (
          <ParserViews
            result={result}
            activeTab={activeTab}
            onGoToInput={() => setActiveTab('input')}
          />
        )}

        {activeTab === 'comparison' && (
          <ComparisonSection
            comparison={result.comparison}
            recommendation={result.recommendation}
            onInspectParser={handleInspectParser}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-[1360px] mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span>GrammarLens — Deterministic Context-Free Grammar &amp; Parser Workbench</span>
          <span>LL(1) · Recursive Descent · Shift-Reduce · SLR(1) · LALR(1) · Canonical LR(1)</span>
        </div>
      </footer>
    </div>
  );
}
