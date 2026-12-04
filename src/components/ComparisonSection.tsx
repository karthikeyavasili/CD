import { ArrowUpRight } from 'lucide-react';
import { ComparisonRow, GrammarRecommendation } from '../types/grammar';
import { ParserTab } from './ParserViews';
import { StatusLabel } from './StatusLabel';

interface ComparisonSectionProps {
  comparison: ComparisonRow[];
  recommendation: GrammarRecommendation;
  onInspectParser: (tab: ParserTab) => void;
}

export function ComparisonSection({
  comparison,
  recommendation,
  onInspectParser,
}: ComparisonSectionProps) {
  return (
    <section id="comparison" className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          07. Comparison of Parsing Techniques &amp; Recommended Parser
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Side-by-side status comparison across all six parsing techniques paired with the recommended parser for your grammar.
        </p>
      </div>

      {/* Comparison Matrix */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-medium">
                <th className="py-3 px-4">Parsing Method</th>
                <th className="py-3 px-4">Direction</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Analysis Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {comparison.map((row) => (
                <tr
                  key={row.key}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onInspectParser(row.key)}
                      className="inline-flex items-center gap-1 hover:text-blue-700 dark:hover:text-blue-400 transition-colors cursor-pointer"
                    >
                      <span>{row.method}</span>
                      <ArrowUpRight className="w-3 h-3 opacity-60" aria-hidden="true" />
                    </button>
                  </td>
                  <td className="py-3 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {row.direction}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <StatusLabel
                      tone={
                        row.grammarStatus === 'Ready'
                          ? 'success'
                          : row.grammarStatus === 'Conflicts'
                            ? 'warning'
                            : row.grammarStatus === 'Pending'
                              ? 'neutral'
                              : 'error'
                      }
                      label={row.grammarStatus}
                    />
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                    {row.grammarDetail}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Smart Recommendation Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        {/* Best for THIS grammar */}
        <div className="p-6 space-y-3">
          <div className="text-xs font-medium text-blue-700 dark:text-blue-400">
            Recommendation for This Grammar
          </div>
          <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {recommendation.bestForGrammar.parser}
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {recommendation.bestForGrammar.summary}
          </p>
          <ul className="space-y-2 pt-1 text-xs text-slate-700 dark:text-slate-300 leading-relaxed list-disc pl-4">
            {recommendation.bestForGrammar.reasons.map((reason, idx) => (
              <li key={idx}>{reason}</li>
            ))}
          </ul>
        </div>

        {/* Best for Real-World Compiler Construction */}
        <div className="p-6 space-y-3">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Real-World Compiler Construction
          </div>
          <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {recommendation.bestForRealWorld.primary}
          </h3>
          <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
            Generator Classic: {recommendation.bestForRealWorld.runnerUp}
          </div>
          <ul className="space-y-2 pt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed list-disc pl-4">
            {recommendation.bestForRealWorld.explanation.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
