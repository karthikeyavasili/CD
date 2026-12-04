import {
  EOF,
  EPSILON,
  LL1Analysis,
  LL1Conflict,
  LL1TraceStep,
  ParsedGrammar,
  Production,
  TokenizeResult,
} from '../types/grammar';
import { firstOfSequence, formatProduction, formatRhs } from './grammarParser';

export function analyzeLL1(grammar: ParsedGrammar, tokenResult: TokenizeResult): LL1Analysis {
  if (!grammar.valid || grammar.productions.length === 0) {
    return {
      isLL1: false,
      table: {},
      conflicts: [],
      reasonNotLL1: 'Fix grammar syntax errors before constructing the LL(1) table.',
      trace: [],
      traceStatus: 'not-applicable',
      traceNote: 'Grammar is invalid.',
    };
  }

  const nonTerminalSet = new Set(grammar.nonTerminals);
  const allCols = [...grammar.terminals, EOF];
  const table: Record<string, Record<string, Production[]>> = {};

  for (const nt of grammar.nonTerminals) {
    table[nt] = {};
    for (const col of allCols) {
      table[nt][col] = [];
    }
  }

  for (const prod of grammar.productions) {
    const firstRhs = firstOfSequence(prod.rhs, grammar.firstSets, nonTerminalSet);

    for (const sym of firstRhs) {
      if (sym !== EPSILON) {
        const cell = table[prod.lhs][sym];
        if (!cell.some((p) => p.id === prod.id)) {
          cell.push(prod);
        }
      }
    }

    if (firstRhs.includes(EPSILON)) {
      const followLhs = grammar.followSets[prod.lhs] ?? [];
      for (const f of followLhs) {
        const cell = table[prod.lhs][f];
        if (!cell.some((p) => p.id === prod.id)) {
          cell.push(prod);
        }
      }
    }
  }

  const conflicts: LL1Conflict[] = [];
  for (const nt of grammar.nonTerminals) {
    for (const col of allCols) {
      const entries = table[nt][col];
      if (entries.length > 1) {
        const hasEps = entries.some((p) => {
          const f = firstOfSequence(p.rhs, grammar.firstSets, nonTerminalSet);
          return f.includes(EPSILON);
        });
        const reason = hasEps
          ? `FIRST/FOLLOW overlap on "${col}" because "${nt}" has a nullable alternative.`
          : `FIRST/FIRST overlap: multiple productions of "${nt}" can begin with "${col}".`;
        conflicts.push({
          nonTerminal: nt,
          terminal: col,
          entries: entries.map(formatProduction),
          reason,
        });
      }
    }
  }

  const isLL1 = conflicts.length === 0 && grammar.leftRecursion.length === 0;
  let reasonNotLL1: string | undefined;
  if (!isLL1) {
    const reasons: string[] = [];
    if (grammar.leftRecursion.length > 0) {
      reasons.push(
        `Left recursion in ${grammar.leftRecursion.map((l) => l.nonTerminal).join(', ')} causes LL(1) table conflicts.`
      );
    }
    if (conflicts.length > 0) {
      reasons.push(`${conflicts.length} multiple-entry conflict${conflicts.length > 1 ? 's' : ''} detected in M[A, a].`);
    }
    reasonNotLL1 = reasons.join(' ');
  }

  if (tokenResult.error) {
    return {
      isLL1,
      table,
      conflicts,
      reasonNotLL1,
      trace: [],
      traceStatus: 'rejected',
      traceNote: tokenResult.error,
    };
  }

  if (!isLL1) {
    return {
      isLL1,
      table,
      conflicts,
      reasonNotLL1,
      trace: [],
      traceStatus: 'not-applicable',
      traceNote:
        'Predictive LL(1) parsing requires a conflict-free table. Eliminate left recursion or left-factor the conflicting rules.',
    };
  }

  // Run deterministic LL(1) stack trace
  const input = [...tokenResult.tokens, EOF];
  const stack: string[] = [EOF, grammar.startSymbol];
  const trace: LL1TraceStep[] = [];
  let ip = 0;
  let step = 1;
  const MAX_STEPS = 400;

  while (stack.length > 0 && step <= MAX_STEPS) {
    const top = stack[stack.length - 1];
    const lookahead = input[ip];
    const stackStr = stack.join(' ');
    const inputStr = input.slice(ip).join(' ');

    if (top === EOF && lookahead === EOF) {
      trace.push({
        step,
        stack: stackStr,
        input: inputStr,
        action: 'Accept',
        status: 'accept',
      });
      return {
        isLL1,
        table,
        conflicts,
        trace,
        traceStatus: 'accepted',
        traceNote:
          tokenResult.tokens.length === 0
            ? 'Empty string ε accepted by LL(1) predictive parser.'
            : `Input accepted in ${step} steps.`,
      };
    }

    if (!nonTerminalSet.has(top)) {
      if (top === lookahead) {
        stack.pop();
        ip++;
        trace.push({
          step,
          stack: stackStr,
          input: inputStr,
          action: `Match terminal "${lookahead}"`,
          status: 'step',
        });
      } else {
        trace.push({
          step,
          stack: stackStr,
          input: inputStr,
          action: `Error: expected "${top}", found "${lookahead}"`,
          status: 'error',
        });
        return {
          isLL1,
          table,
          conflicts,
          trace,
          traceStatus: 'rejected',
          traceNote: `Syntax error at token "${lookahead}": expected "${top}".`,
        };
      }
    } else {
      const cell = table[top]?.[lookahead] ?? [];
      if (cell.length === 0) {
        const expected = allCols.filter((c) => (table[top]?.[c]?.length ?? 0) > 0);
        trace.push({
          step,
          stack: stackStr,
          input: inputStr,
          action: `Error: M[${top}, ${lookahead}] is empty`,
          status: 'error',
        });
        return {
          isLL1,
          table,
          conflicts,
          trace,
          traceStatus: 'rejected',
          traceNote: `Syntax error at "${lookahead}" while expanding ${top}. Expected: ${
            expected.length > 0 ? expected.join(', ') : 'none'
          }.`,
        };
      }

      const prod = cell[0];
      stack.pop();
      for (let i = prod.rhs.length - 1; i >= 0; i--) {
        stack.push(prod.rhs[i]);
      }
      trace.push({
        step,
        stack: stackStr,
        input: inputStr,
        action: `Output ${prod.lhs} -> ${formatRhs(prod.rhs)}`,
        status: 'step',
      });
    }

    step++;
  }

  return {
    isLL1,
    table,
    conflicts,
    trace,
    traceStatus: 'rejected',
    traceNote: `Trace aborted after reaching ${MAX_STEPS} steps.`,
  };
}
