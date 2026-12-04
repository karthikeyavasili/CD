import {
  ComparisonRow,
  FullAnalysisResult,
  GrammarRecommendation,
  LRAnalysis,
  LL1Analysis,
  ParsedGrammar,
  RecursiveDescentAnalysis,
  ShiftReduceAnalysis,
} from '../types/grammar';
import { parseGrammar, tokenizeInput } from './grammarParser';
import { analyzeLL1 } from './ll1';
import { analyzeLR1AndLALR, analyzeSLR } from './lrEngine';
import { analyzeRecursiveDescent } from './recursiveDescent';
import { analyzeShiftReduce } from './shiftReduce';

function buildRecommendation(
  grammar: ParsedGrammar,
  ll1: LL1Analysis,
  rd: RecursiveDescentAnalysis,
  slr: LRAnalysis,
  lalr: LRAnalysis,
  lr1: LRAnalysis
): GrammarRecommendation {
  const realWorld: GrammarRecommendation['bestForRealWorld'] = {
    primary: 'Hand-Written Recursive Descent + Pratt Parsing (Modern Compilers)',
    runnerUp: 'LALR(1) Parser Generators (Classic Tooling)',
    explanation: [
      'LALR(1) (used in Yacc, Bison, and Menhir) is the classic generator sweet spot: it handles nearly the full LR(1) grammar class—including natural left-recursive expressions—while merging LR(1) states into compact tables.',
      'In modern production compilers (GCC, Clang, Rustc, Go, TypeScript), hand-written Recursive Descent paired with Pratt (precedence-climbing) expression parsing is widely favored because it produces clearer syntax error recovery, contextual diagnostics, and zero generated-table indirection.',
    ],
  };

  if (!grammar.rawText.trim()) {
    return {
      bestForGrammar: {
        parser: 'Awaiting Grammar Input',
        summary: 'Enter a Context-Free Grammar and optional test string above, then click "Analyze Grammar & Parse".',
        reasons: [
          'Define production rules such as "E -> E + T | T" with one rule per line (use "|" for alternatives and "ε" or "eps" for epsilon).',
          'Once analyzed, this card will identify the best parsing strategy for your exact grammar and explain any conflicts.',
        ],
      },
      bestForRealWorld: realWorld,
    };
  }

  if (!grammar.valid || grammar.productions.length === 0) {
    return {
      bestForGrammar: {
        parser: 'Grammar Fix Required',
        summary: 'Resolve syntax errors in your production rules before selecting a parser.',
        reasons: grammar.diagnostics
          .filter((d) => d.severity === 'error')
          .map((d) => d.message),
      },
      bestForRealWorld: realWorld,
    };
  }

  const reasons: string[] = [];

  // Case 1: Clean LL(1) grammar -> LL(1) / Recursive Descent shine
  if (ll1.isLL1 && rd.canParseDeterministically) {
    reasons.push(
      `Your grammar is strictly LL(1) with 0 table conflicts and no left recursion.`
    );
    if (grammar.leftFactoring.length === 0) {
      reasons.push(
        `Every non-terminal decision is resolved with a single lookahead token, making a Recursive Descent or table-driven LL(1) parser fast, O(n), and straightforward to maintain.`
      );
    }
    if (slr.isConflictFree && lalr.isConflictFree) {
      reasons.push(
        `Bottom-up parsers (SLR ${slr.states.length} states, LALR ${lalr.states.length} states) also succeed with 0 conflicts, though top-down LL(1)/RD avoids automaton tables altogether.`
      );
    }
    return {
      bestForGrammar: {
        parser: 'Predictive LL(1) or Recursive Descent',
        summary:
          'This grammar is already factored into LL(1) form, allowing zero-backtracking top-down parsing.',
        reasons,
      },
      bestForRealWorld: realWorld,
    };
  }

  // Case 2: SLR succeeds (and LALR/LR(1) succeed), while LL(1)/RD fail (e.g., left-recursive arithmetic)
  if (slr.isConflictFree && lalr.isConflictFree) {
    if (grammar.leftRecursion.length > 0) {
      reasons.push(
        `Left recursion in ${grammar.leftRecursion.map((l) => l.nonTerminal).join(', ')} blocks LL(1) and naive Recursive Descent unless rewritten.`
      );
    } else if (ll1.conflicts.length > 0) {
      reasons.push(
        `LL(1) hits ${ll1.conflicts.length} lookahead conflict${ll1.conflicts.length > 1 ? 's' : ''}, whereas bottom-up shift-reduce parsing handles the structure directly.`
      );
    }
    reasons.push(
      `SLR(1) builds only ${slr.states.length} states with 0 conflicts, and LALR(1) confirms ${lalr.states.length} conflict-free states (merged from ${lr1.states.length} canonical LR(1) states).`
    );
    reasons.push(
      `SLR(1) is the lightest deterministic table here, while LALR(1) offers the same state footprint (${lalr.states.length} states) with stricter lookahead precision.`
    );
    return {
      bestForGrammar: {
        parser: 'SLR(1) / LALR(1)',
        summary:
          'Bottom-up parsing handles left recursion natively without rewriting your grammar, with zero conflicts.',
        reasons,
      },
      bestForRealWorld: realWorld,
    };
  }

  // Case 3: SLR has conflicts, but LALR(1) succeeds!
  if (!slr.isConflictFree && lalr.isConflictFree) {
    reasons.push(
      `SLR(1) suffers ${slr.conflicts.length} conflict${slr.conflicts.length > 1 ? 's' : ''} (e.g. State ${slr.conflicts[0].stateId} on "${slr.conflicts[0].symbol}") because FOLLOW sets over-approximate valid reduction contexts.`
    );
    reasons.push(
      `LALR(1) eliminates those false conflicts using per-item lookaheads while keeping the exact same compact state count (${lalr.states.length} states vs ${lr1.states.length} in canonical LR(1)).`
    );
    if (!ll1.isLL1) {
      reasons.push(
        `LL(1) also fails (${ll1.conflicts.length} conflict${ll1.conflicts.length > 1 ? 's' : ''}), making LALR(1) the clear winner.`
      );
    }
    return {
      bestForGrammar: {
        parser: 'LALR(1)',
        summary:
          'LALR(1) resolves SLR lookahead conflicts without the state explosion of full Canonical LR(1).',
        reasons,
      },
      bestForRealWorld: realWorld,
    };
  }

  // Case 4: LALR has reduce-reduce conflict from state merging, but Canonical LR(1) succeeds!
  if (!lalr.isConflictFree && lr1.isConflictFree) {
    reasons.push(
      `Merging LR(1) states with identical LR(0) cores introduced ${lalr.conflicts.length} LALR conflict${lalr.conflicts.length > 1 ? 's' : ''} (e.g. State ${lalr.conflicts[0].stateId} on "${lalr.conflicts[0].symbol}").`
    );
    reasons.push(
      `Canonical LR(1) keeps contexts separate across ${lr1.states.length} states (compared to ${lalr.states.length} LALR states) and parses deterministically with 0 conflicts.`
    );
    return {
      bestForGrammar: {
        parser: 'Canonical LR(1)',
        summary:
          'Full Canonical LR(1) preserves distinct lookahead contexts that LALR state merging conflated.',
        reasons,
      },
      bestForRealWorld: realWorld,
    };
  }

  // Case 5: All deterministic LR(1) and LL(1) parsers hit conflicts (ambiguous or LR(k>1))
  reasons.push(
    `All deterministic 1-token parsers hit conflicts: LL(1) has ${ll1.conflicts.length}, SLR has ${slr.conflicts.length}, LALR has ${lalr.conflicts.length}, and LR(1) has ${lr1.conflicts.length} conflict${lr1.conflicts.length === 1 ? '' : 's'}.`
  );
  if (lr1.conflicts.some((c) => c.kind === 'shift-reduce')) {
    reasons.push(
      `Shift-Reduce conflicts (such as State ${lr1.conflicts[0].stateId} on "${lr1.conflicts[0].symbol}") often indicate genuine grammar ambiguity (like dangling-else) or non-LR(1) lookahead requirements.`
    );
  }
  reasons.push(
    `Recommended path: resolve ambiguity via operator precedence / associativity rules (classic Shift-on-conflict in Yacc/Bison), left-factor overlapping prefixes, or use a general CFG parser (Earley / GLR).`
  );

  return {
    bestForGrammar: {
      parser: 'LALR(1) with Precedence Rules or GLR / Earley',
      summary:
        'This grammar is ambiguous or requires >1 token lookahead; deterministic parsers hit conflicts without disambiguation.',
      reasons,
    },
    bestForRealWorld: realWorld,
  };
}

function buildComparison(
  grammar: ParsedGrammar,
  ll1: LL1Analysis,
  rd: RecursiveDescentAnalysis,
  sr: ShiftReduceAnalysis,
  slr: LRAnalysis,
  lalr: LRAnalysis,
  lr1: LRAnalysis
): ComparisonRow[] {
  const isEmpty = !grammar.rawText.trim();
  const valid = grammar.valid && grammar.productions.length > 0;
  const fallbackStatus: ComparisonRow['grammarStatus'] = isEmpty ? 'Pending' : 'Incompatible';
  const fallbackDetail = isEmpty ? 'Awaiting grammar input' : 'Invalid grammar';

  return [
    {
      method: 'Predictive (LL(1))',
      key: 'll1',
      direction: 'Top-Down',
      grammarStatus: !valid ? fallbackStatus : ll1.isLL1 ? 'Ready' : 'Conflicts',
      grammarDetail: !valid
        ? fallbackDetail
        : ll1.isLL1
          ? '0 conflicts · Deterministic'
          : `${ll1.conflicts.length} table conflict${ll1.conflicts.length === 1 ? '' : 's'}${
              grammar.leftRecursion.length > 0 ? ' · Left recursion' : ''
            }`,
    },
    {
      method: 'Recursive Descent',
      key: 'rd',
      direction: 'Top-Down',
      grammarStatus: !valid
        ? fallbackStatus
        : rd.canParseDeterministically
          ? 'Ready'
          : rd.hasLeftRecursion
            ? 'Incompatible'
            : 'Conflicts',
      grammarDetail: !valid
        ? fallbackDetail
        : rd.canParseDeterministically
          ? 'Deterministic · No backtracking'
          : rd.hasLeftRecursion
            ? 'Infinite recursion risk (left recursion)'
            : 'Requires backtracking / factoring',
    },
    {
      method: 'Shift-Reduce',
      key: 'sr',
      direction: 'Bottom-Up',
      grammarStatus: !valid ? fallbackStatus : sr.isAmbiguousOnInput ? 'Conflicts' : 'Ready',
      grammarDetail: !valid
        ? fallbackDetail
        : sr.status === 'accepted'
          ? sr.isAmbiguousOnInput
            ? `${sr.parseCountOnInput}+ trees on input · Ambiguous`
            : `${sr.steps.length} trace steps · Accepted`
          : sr.status === 'rejected'
            ? 'Input rejected (handle trace shown)'
            : 'Ready to trace input',
    },
    {
      method: 'SLR(1)',
      key: 'slr',
      direction: 'Bottom-Up',
      grammarStatus: !valid ? fallbackStatus : slr.isConflictFree ? 'Ready' : 'Conflicts',
      grammarDetail: !valid
        ? fallbackDetail
        : slr.isConflictFree
          ? `${slr.states.length} states · 0 conflicts`
          : `${slr.states.length} states · ${slr.conflicts.length} conflict${slr.conflicts.length === 1 ? '' : 's'}`,
    },
    {
      method: 'LALR(1)',
      key: 'lalr',
      direction: 'Bottom-Up',
      grammarStatus: !valid ? fallbackStatus : lalr.isConflictFree ? 'Ready' : 'Conflicts',
      grammarDetail: !valid
        ? fallbackDetail
        : lalr.isConflictFree
          ? `${lalr.states.length} states · 0 conflicts`
          : `${lalr.states.length} states · ${lalr.conflicts.length} conflict${lalr.conflicts.length === 1 ? '' : 's'}`,
    },
    {
      method: 'Canonical LR(1)',
      key: 'lr1',
      direction: 'Bottom-Up',
      grammarStatus: !valid ? fallbackStatus : lr1.isConflictFree ? 'Ready' : 'Conflicts',
      grammarDetail: !valid
        ? fallbackDetail
        : lr1.isConflictFree
          ? `${lr1.states.length} states · 0 conflicts`
          : `${lr1.states.length} states · ${lr1.conflicts.length} conflict${lr1.conflicts.length === 1 ? '' : 's'}`,
    },
  ];
}

export function analyzeGrammarAndParse(
  grammarText: string,
  inputText: string
): FullAnalysisResult {
  const grammar = parseGrammar(grammarText);
  const inputTokens = tokenizeInput(inputText, grammar);

  const ll1 = analyzeLL1(grammar, inputTokens);
  const recursiveDescent = analyzeRecursiveDescent(grammar, ll1, inputTokens);
  const shiftReduce = analyzeShiftReduce(grammar, inputTokens);
  const slr = analyzeSLR(grammar, inputTokens);
  const { lr1, lalr } = analyzeLR1AndLALR(grammar, inputTokens);

  const comparison = buildComparison(grammar, ll1, recursiveDescent, shiftReduce, slr, lalr, lr1);
  const recommendation = buildRecommendation(grammar, ll1, recursiveDescent, slr, lalr, lr1);

  return {
    grammar,
    inputTokens,
    ll1,
    recursiveDescent,
    shiftReduce,
    slr,
    lalr,
    lr1,
    comparison,
    recommendation,
  };
}
