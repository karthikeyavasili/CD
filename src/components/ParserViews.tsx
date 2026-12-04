import { FullAnalysisResult } from '../types/grammar';
import { LL1Section } from './parsers/LL1Section';
import { LRSection } from './parsers/LRSection';
import { RecursiveDescentSection } from './parsers/RecursiveDescentSection';
import { ShiftReduceSection } from './parsers/ShiftReduceSection';

export type ParserTab = 'll1' | 'rd' | 'sr' | 'slr' | 'lalr' | 'lr1';

interface ParserViewsProps {
  result: FullAnalysisResult;
  activeTab: ParserTab;
  onGoToInput: () => void;
}

const METHOD_NAMES: Record<ParserTab, string> = {
  ll1: 'Predictive Parsing (LL(1))',
  rd: 'Recursive Descent Parsing',
  sr: 'Shift-Reduce Parsing',
  slr: 'SLR(1) Parsing',
  lalr: 'LALR(1) Parsing',
  lr1: 'Canonical LR(1) Parsing',
};

export function ParserViews({ result, activeTab, onGoToInput }: ParserViewsProps) {
  const isEmpty = !result.grammar.rawText.trim();

  if (isEmpty) {
    return (
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          {METHOD_NAMES[activeTab]}
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          No grammar has been analyzed yet. Enter your Context-Free Grammar and optional test string in the Grammar Input tab first.
        </p>
        <div>
          <button
            type="button"
            onClick={onGoToInput}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Go to Grammar Input
          </button>
        </div>
      </section>
    );
  }

  if (!result.grammar.valid) {
    return (
      <section className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-xl p-8 text-center space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          {METHOD_NAMES[activeTab]}
        </h2>
        <p className="text-xs text-rose-700 dark:text-rose-400 max-w-md mx-auto">
          Your grammar currently has syntax errors. Fix the production rules in the Grammar Input tab and run analysis again.
        </p>
        <div>
          <button
            type="button"
            onClick={onGoToInput}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Fix Grammar in Input Tab
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      {activeTab === 'll1' && (
        <LL1Section grammar={result.grammar} ll1={result.ll1} />
      )}

      {activeTab === 'rd' && (
        <RecursiveDescentSection rd={result.recursiveDescent} />
      )}

      {activeTab === 'sr' && (
        <ShiftReduceSection shiftReduce={result.shiftReduce} />
      )}

      {activeTab === 'slr' && (
        <LRSection
          indexLabel="04"
          title="SLR(1) Parsing"
          subtitle="Simple LR constructs LR(0) item sets and places reductions on FOLLOW(A) symbols."
          grammar={result.grammar}
          analysis={result.slr}
        />
      )}

      {activeTab === 'lalr' && (
        <LRSection
          indexLabel="05"
          title="LALR(1) Parsing"
          subtitle="Look-Ahead LR merges canonical LR(1) states sharing identical LR(0) cores to keep tables compact."
          grammar={result.grammar}
          analysis={result.lalr}
        />
      )}

      {activeTab === 'lr1' && (
        <LRSection
          indexLabel="06"
          title="Canonical LR(1) Parsing"
          subtitle="Full canonical LR(1) constructs separate states per distinct lookahead context for maximum 1-token deterministic power."
          grammar={result.grammar}
          analysis={result.lr1}
        />
      )}
    </section>
  );
}
