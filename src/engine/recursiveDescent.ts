import {
  EOF,
  EPSILON,
  LL1Analysis,
  ParsedGrammar,
  RDTraceStep,
  RDWarning,
  RecursiveDescentAnalysis,
  TokenizeResult,
} from '../types/grammar';
import { firstOfSequence, formatRhs } from './grammarParser';

function sanitizeFnName(nt: string): string {
  return 'parse_' + nt.replace(/'/g, '_prime').replace(/[^a-zA-Z0-9_]/g, '_');
}

export function analyzeRecursiveDescent(
  grammar: ParsedGrammar,
  ll1: LL1Analysis,
  tokenResult: TokenizeResult
): RecursiveDescentAnalysis {
  if (!grammar.valid || grammar.productions.length === 0) {
    return {
      canParseDeterministically: false,
      hasLeftRecursion: false,
      requiresBacktracking: false,
      warnings: [],
      generatedCode: '// Fix grammar syntax errors to generate recursive descent functions.',
      explanation: 'A valid context-free grammar is required to derive recursive descent procedures.',
      trace: [],
      traceStatus: 'not-applicable',
      traceNote: 'Grammar is invalid.',
    };
  }

  const nonTerminalSet = new Set(grammar.nonTerminals);
  const warnings: RDWarning[] = [];
  const hasLeftRecursion = grammar.leftRecursion.length > 0;

  for (const lr of grammar.leftRecursion) {
    warnings.push({
      nonTerminal: lr.nonTerminal,
      kind: 'left-recursion',
      detail:
        lr.kind === 'direct'
          ? `${sanitizeFnName(lr.nonTerminal)}() calls itself before consuming any terminal (${lr.rules.join('; ')}), causing immediate infinite recursion (stack overflow).`
          : `Indirect left-recursion cycle (${lr.cycle.join(' -> ')}) causes ${sanitizeFnName(lr.nonTerminal)}() to loop infinitely without advancing the input cursor.`,
    });
  }

  // Group LL(1) conflicts by non-terminal as backtracking / lookahead ambiguity warnings
  const conflictsByNt: Record<string, typeof ll1.conflicts> = {};
  for (const c of ll1.conflicts) {
    if (!conflictsByNt[c.nonTerminal]) conflictsByNt[c.nonTerminal] = [];
    conflictsByNt[c.nonTerminal].push(c);
  }

  let requiresBacktracking = false;
  for (const [nt, list] of Object.entries(conflictsByNt)) {
    // Skip duplicate warning if solely caused by direct left recursion already flagged
    const isDirectLR = grammar.leftRecursion.some((lr) => lr.nonTerminal === nt);
    if (!isDirectLR) {
      requiresBacktracking = true;
      const sample = list[0];
      warnings.push({
        nonTerminal: nt,
        kind: 'backtracking',
        detail: `On lookahead "${sample.terminal}", ${sample.entries.length} alternatives compete (${sample.entries.join(' vs ')}). Predictive 1-token lookahead cannot choose without backtracking or left factoring.`,
      });
    }
  }

  // Generate conceptual TypeScript recursive descent parser
  const lines: string[] = [];
  lines.push(`// Predictive Recursive Descent Skeleton for Start = ${grammar.startSymbol}`);
  lines.push(`let pos = 0; // index into token stream, ending with "${EOF}"`);
  lines.push('');

  for (const nt of grammar.nonTerminals) {
    const prods = grammar.productions.filter((p) => p.lhs === nt);
    const fnName = sanitizeFnName(nt);
    const isLR = grammar.leftRecursion.some((lr) => lr.nonTerminal === nt);
    const hasConflict = Boolean(conflictsByNt[nt]);

    if (isLR) {
      lines.push(`// WARNING: Left recursion detected in ${nt}; naive recursion overflows the call stack.`);
    } else if (hasConflict) {
      lines.push(`// NOTE: Lookahead conflict in ${nt}; requires backtracking or left factoring.`);
    }

    lines.push(`function ${fnName}(): void {`);

    let nullableProd: (typeof prods)[0] | null = null;
    const nonEpsBranches: Array<{ prod: (typeof prods)[0]; lookaheads: string[] }> = [];

    for (const p of prods) {
      if (p.rhs.length === 0) {
        nullableProd = p;
      } else {
        const firstSet = firstOfSequence(p.rhs, grammar.firstSets, nonTerminalSet);
        const terminalsOnly = firstSet.filter((s) => s !== EPSILON);
        const followFallback = firstSet.includes(EPSILON) ? grammar.followSets[nt] ?? [] : [];
        const lookaheads = Array.from(new Set([...terminalsOnly, ...followFallback]));
        nonEpsBranches.push({ prod: p, lookaheads });
      }
    }

    nonEpsBranches.forEach((branch, idx) => {
      const condPrefix = idx === 0 ? 'if' : 'else if';
      const condTokens =
        branch.lookaheads.length > 0
          ? branch.lookaheads.map((t) => `peek() === "${t}"`).join(' || ')
          : 'true';
      lines.push(`  ${condPrefix} (${condTokens}) { // ${nt} -> ${formatRhs(branch.prod.rhs)}`);
      for (const sym of branch.prod.rhs) {
        if (nonTerminalSet.has(sym)) {
          lines.push(`    ${sanitizeFnName(sym)}();`);
        } else {
          lines.push(`    match("${sym}");`);
        }
      }
      lines.push('  }');
    });

    if (nullableProd) {
      const follow = grammar.followSets[nt] ?? [];
      const followCond = follow.map((t) => `peek() === "${t}"`).join(' || ') || 'true';
      const prefix = nonEpsBranches.length > 0 ? 'else if' : 'if';
      lines.push(`  ${prefix} (${followCond}) { // ${nt} -> ${EPSILON}`);
      lines.push(`    return; // epsilon production`);
      lines.push('  }');
    }

    lines.push(`  else {`);
    lines.push(`    throw new SyntaxError(\`Unexpected token "\${peek()}" in ${nt}\`);`);
    lines.push('  }');
    lines.push('}');
    lines.push('');
  }

  const canParseDeterministically = !hasLeftRecursion && !requiresBacktracking && ll1.isLL1;

  const explanation = canParseDeterministically
    ? 'This grammar is LL(1) and free of left recursion. Every non-terminal function inspects a single lookahead token and dispatches deterministically with zero backtracking.'
    : hasLeftRecursion
      ? 'Top-down recursive descent cannot execute directly on left-recursive productions because the non-terminal calls itself before matching input, causing infinite recursion. Rewrite left-recursive rules into right-recursive forms or iterative loops.'
      : 'This grammar contains overlapping FIRST/FOLLOW lookaheads, meaning a single-token predictive switch cannot select the right production deterministically. Left-factoring or backtracking is required.';

  if (tokenResult.error) {
    return {
      canParseDeterministically,
      hasLeftRecursion,
      requiresBacktracking,
      warnings,
      generatedCode: lines.join('\n'),
      explanation,
      trace: [],
      traceStatus: 'rejected',
      traceNote: tokenResult.error,
    };
  }

  if (!canParseDeterministically) {
    return {
      canParseDeterministically,
      hasLeftRecursion,
      requiresBacktracking,
      warnings,
      generatedCode: lines.join('\n'),
      explanation,
      trace: [],
      traceStatus: 'not-applicable',
      traceNote: hasLeftRecursion
        ? 'Execution blocked: left recursion would cause infinite call-stack recursion.'
        : 'Execution blocked: lookahead ambiguity requires backtracking or left factoring.',
    };
  }

  // Simulate recursive descent call trace deterministically using LL(1) table
  const input = [...tokenResult.tokens, EOF];
  let ip = 0;
  let stepCounter = 1;
  const trace: RDTraceStep[] = [];
  const MAX_CALLS = 350;
  let aborted = false;
  let syntaxErr: string | null = null;

  const execNT = (nt: string, depth: number) => {
    if (aborted || syntaxErr) return;
    if (stepCounter > MAX_CALLS) {
      aborted = true;
      return;
    }

    const lookahead = input[ip];
    const choices = ll1.table[nt]?.[lookahead] ?? [];
    if (choices.length === 0) {
      syntaxErr = `Unexpected token "${lookahead}" while in ${sanitizeFnName(nt)}().`;
      trace.push({
        step: stepCounter++,
        depth,
        call: `${sanitizeFnName(nt)}()`,
        lookahead,
        action: `SyntaxError: no matching alternative`,
      });
      return;
    }

    const prod = choices[0];
    trace.push({
      step: stepCounter++,
      depth,
      call: `${sanitizeFnName(nt)}()`,
      lookahead,
      action:
        prod.rhs.length === 0
          ? `Take ${nt} -> ${EPSILON} (return)`
          : `Enter ${nt} -> ${formatRhs(prod.rhs)}`,
    });

    for (const sym of prod.rhs) {
      if (aborted || syntaxErr) return;
      if (nonTerminalSet.has(sym)) {
        execNT(sym, depth + 1);
      } else {
        const cur = input[ip];
        if (cur === sym) {
          trace.push({
            step: stepCounter++,
            depth: depth + 1,
            call: `match("${sym}")`,
            lookahead: cur,
            action: `Consumed "${sym}"`,
          });
          ip++;
        } else {
          syntaxErr = `Expected "${sym}", found "${cur}".`;
          trace.push({
            step: stepCounter++,
            depth: depth + 1,
            call: `match("${sym}")`,
            lookahead: cur,
            action: `SyntaxError: expected "${sym}"`,
          });
          return;
        }
      }
    }
  };

  execNT(grammar.startSymbol, 0);

  if (!syntaxErr && !aborted && input[ip] !== EOF) {
    syntaxErr = `Trailing unconsumed input starting at "${input[ip]}".`;
    trace.push({
      step: stepCounter++,
      depth: 0,
      call: `expect("${EOF}")`,
      lookahead: input[ip],
      action: `SyntaxError: unconsumed input "${input[ip]}"`,
    });
  }

  if (syntaxErr) {
    return {
      canParseDeterministically,
      hasLeftRecursion,
      requiresBacktracking,
      warnings,
      generatedCode: lines.join('\n'),
      explanation,
      trace,
      traceStatus: 'rejected',
      traceNote: syntaxErr,
    };
  }

  if (aborted) {
    return {
      canParseDeterministically,
      hasLeftRecursion,
      requiresBacktracking,
      warnings,
      generatedCode: lines.join('\n'),
      explanation,
      trace,
      traceStatus: 'rejected',
      traceNote: `Trace truncated after ${MAX_CALLS} calls.`,
    };
  }

  return {
    canParseDeterministically,
    hasLeftRecursion,
    requiresBacktracking,
    warnings,
    generatedCode: lines.join('\n'),
    explanation,
    trace,
    traceStatus: 'accepted',
    traceNote: `Recursive descent completed cleanly in ${trace.length} trace events.`,
  };
}
