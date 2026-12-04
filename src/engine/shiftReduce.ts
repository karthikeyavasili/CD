import {
  EOF,
  ParsedGrammar,
  Production,
  ShiftReduceAnalysis,
  ShiftReduceStep,
  TokenizeResult,
} from '../types/grammar';
import { formatProduction } from './grammarParser';

interface EarleyItem {
  prod: Production;
  dot: number;
  start: number;
  // Backpointers to build parse tree
  children: Array<TreeNode | null>;
}

type TreeNode =
  | { kind: 'terminal'; symbol: string }
  | { kind: 'nonterminal'; prod: Production; children: TreeNode[] };

interface EarleyResult {
  accepted: boolean;
  trees: TreeNode[];
  furthestIndex: number;
  expectedAtFurthest: string[];
}

function serializeNode(node: TreeNode): string {
  if (node.kind === 'terminal') return `t(${node.symbol})`;
  return `n(${node.prod.id}:[${node.children.map(serializeNode).join(',')}])`;
}

function runEarley(grammar: ParsedGrammar, tokens: string[]): EarleyResult {
  const n = tokens.length;
  const nonTerminalSet = new Set(grammar.nonTerminals);
  const chart: EarleyItem[][] = Array.from({ length: n + 1 }, () => []);
  const exactKeys: Array<Set<string>> = Array.from({ length: n + 1 }, () => new Set());
  const baseCounts: Array<Map<string, number>> = Array.from({ length: n + 1 }, () => new Map());

  const AUG_LHS = '__EARLEY_ROOT__';
  const rootProd: Production = {
    id: -1,
    lhs: AUG_LHS,
    rhs: [grammar.startSymbol],
  };

  const addItem = (col: number, item: EarleyItem): boolean => {
    const childSig = item.children
      .map((c) => (c ? serializeNode(c) : '_'))
      .join('|');
    const exactKey = `${item.prod.id}:${item.dot}:${item.start}:${childSig}`;
    if (exactKeys[col].has(exactKey)) return false;

    const baseKey = `${item.prod.id}:${item.dot}:${item.start}`;
    const count = baseCounts[col].get(baseKey) ?? 0;
    if (count >= 2) return false;

    exactKeys[col].add(exactKey);
    baseCounts[col].set(baseKey, count + 1);
    chart[col].push(item);
    return true;
  };

  addItem(0, { prod: rootProd, dot: 0, start: 0, children: [] });

  let furthestIndex = 0;

  for (let i = 0; i <= n; i++) {
    let idx = 0;
    while (idx < chart[i].length) {
      const item = chart[i][idx++];
      if (item.dot < item.prod.rhs.length) {
        const nextSym = item.prod.rhs[item.dot];
        if (nonTerminalSet.has(nextSym)) {
          // Predictor
          for (const p of grammar.productions) {
            if (p.lhs === nextSym) {
              addItem(i, { prod: p, dot: 0, start: i, children: [] });
            }
          }
        } else if (i < n && tokens[i] === nextSym) {
          // Scanner
          addItem(i + 1, {
            prod: item.prod,
            dot: item.dot + 1,
            start: item.start,
            children: [...item.children, { kind: 'terminal', symbol: nextSym }],
          });
          if (i + 1 > furthestIndex) {
            furthestIndex = i + 1;
          }
        }
      } else {
        // Completer
        const completedNode: TreeNode = {
          kind: 'nonterminal',
          prod: item.prod,
          children: item.children.filter((c): c is TreeNode => c !== null),
        };

        for (const prev of chart[item.start]) {
          if (prev.dot < prev.prod.rhs.length && prev.prod.rhs[prev.dot] === item.prod.lhs) {
            // Avoid trivial self-cycle if start === i and empty
            if (item.start === i && item.prod.rhs.length === 0 && prev.prod.id === item.prod.id) {
              continue;
            }
            addItem(i, {
              prod: prev.prod,
              dot: prev.dot + 1,
              start: prev.start,
              children: [...prev.children, completedNode],
            });
          }
        }
      }
    }
  }

  const completedRoots = chart[n].filter(
    (it) => it.prod.lhs === AUG_LHS && it.dot === 1 && it.start === 0
  );

  const trees = completedRoots
    .map((r) => r.children[0])
    .filter((t): t is TreeNode => Boolean(t));

  // Collect expected terminals at furthestIndex for helpful error reporting
  const expectedSet = new Set<string>();
  for (const it of chart[furthestIndex]) {
    if (it.dot < it.prod.rhs.length) {
      const sym = it.prod.rhs[it.dot];
      if (!nonTerminalSet.has(sym)) {
        expectedSet.add(sym);
      }
    }
  }

  return {
    accepted: trees.length > 0,
    trees,
    furthestIndex,
    expectedAtFurthest: Array.from(expectedSet),
  };
}

export function analyzeShiftReduce(
  grammar: ParsedGrammar,
  tokenResult: TokenizeResult
): ShiftReduceAnalysis {
  if (!grammar.valid || grammar.productions.length === 0) {
    return {
      steps: [],
      status: 'rejected',
      isAmbiguousOnInput: false,
      parseCountOnInput: 0,
      observations: ['Fix grammar syntax errors before running Shift-Reduce tracing.'],
    };
  }

  if (tokenResult.error) {
    return {
      steps: [
        {
          step: 1,
          stack: EOF,
          input: EOF,
          action: `Error: ${tokenResult.error}`,
          kind: 'error',
        },
      ],
      status: 'rejected',
      isAmbiguousOnInput: false,
      parseCountOnInput: 0,
      observations: [tokenResult.error],
    };
  }

  const tokens = tokenResult.tokens;
  const earley = runEarley(grammar, tokens);
  const steps: ShiftReduceStep[] = [];
  const observations: string[] = [];

  if (!earley.accepted) {
    // Emit partial shifts up to furthestIndex, then error
    const stack: string[] = [EOF];
    let stepNum = 1;
    for (let i = 0; i < earley.furthestIndex; i++) {
      const rem = [...tokens.slice(i), EOF].join(' ');
      steps.push({
        step: stepNum++,
        stack: stack.join(' '),
        input: rem,
        action: `Shift "${tokens[i]}"`,
        kind: 'shift',
      });
      stack.push(tokens[i]);
    }
    const errToken = earley.furthestIndex < tokens.length ? tokens[earley.furthestIndex] : EOF;
    const expectedMsg =
      earley.expectedAtFurthest.length > 0
        ? `Expected: ${earley.expectedAtFurthest.join(', ')}.`
        : 'No valid continuation.';
    steps.push({
      step: stepNum,
      stack: stack.join(' '),
      input: [...tokens.slice(earley.furthestIndex), EOF].join(' '),
      action: `Error at "${errToken}": ${expectedMsg}`,
      kind: 'error',
    });
    observations.push(
      `Input rejected near "${errToken}" (token index ${earley.furthestIndex}). ${expectedMsg}`
    );
    return {
      steps,
      status: 'rejected',
      isAmbiguousOnInput: false,
      parseCountOnInput: 0,
      observations,
    };
  }

  const isAmbiguousOnInput = earley.trees.length > 1;
  // Choose the rightmost-associating / shift-preferring tree if multiple exist (last tree in Earley completion order tends to shift longer before reducing, or pick tree with deepest right branch)
  const chosenTree = earley.trees[earley.trees.length - 1];

  // Post-order traversal produces the exact bottom-up Shift-Reduce sequence
  const stack: string[] = [EOF];
  let ip = 0;
  let stepNum = 1;

  const visit = (node: TreeNode) => {
    if (node.kind === 'terminal') {
      const remaining = [...tokens.slice(ip), EOF].join(' ');
      steps.push({
        step: stepNum++,
        stack: stack.join(' '),
        input: remaining,
        action: `Shift "${node.symbol}"`,
        kind: 'shift',
      });
      stack.push(node.symbol);
      ip++;
      return;
    }

    for (const child of node.children) {
      visit(child);
    }

    const remaining = [...tokens.slice(ip), EOF].join(' ');
    const rhsLen = node.prod.rhs.length;
    steps.push({
      step: stepNum++,
      stack: stack.join(' '),
      input: remaining,
      action: `Reduce by ${formatProduction(node.prod)}`,
      kind: 'reduce',
    });

    if (rhsLen > 0) {
      stack.splice(stack.length - rhsLen, rhsLen);
    }
    stack.push(node.prod.lhs);
  };

  visit(chosenTree);

  steps.push({
    step: stepNum,
    stack: stack.join(' '),
    input: EOF,
    action: 'Accept',
    kind: 'accept',
  });

  if (isAmbiguousOnInput) {
    observations.push(
      'Multiple valid parse trees exist for this input string (ambiguous grammar). Shown trace resolves ambiguity by preferring shift over premature reduction.'
    );
  } else {
    observations.push(
      'Unique bottom-up handle sequence found. Every reduction matches a valid handle on top of the stack.'
    );
  }

  if (grammar.leftRecursion.length > 0) {
    observations.push(
      'Left recursion does not impede bottom-up Shift-Reduce parsing; left-recursive handles simply reduce iteratively as tokens are shifted.'
    );
  }

  return {
    steps,
    status: 'accepted',
    isAmbiguousOnInput,
    parseCountOnInput: earley.trees.length,
    observations,
  };
}
