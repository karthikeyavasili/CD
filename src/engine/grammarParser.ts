import {
  EOF,
  EPSILON,
  GrammarDiagnostic,
  LeftFactoringHint,
  LeftRecursionIssue,
  ParsedGrammar,
  Production,
  TokenizeResult,
} from '../types/grammar';

const EPSILON_ALIASES = new Set(['ε', 'epsilon', 'eps', 'λ', "''", '""']);

function tokenizeRuleSide(side: string): string[] {
  const rawTokens = side.trim().split(/\s+/).filter(Boolean);
  const tokens: string[] = [];

  for (const tok of rawTokens) {
    if (EPSILON_ALIASES.has(tok.toLowerCase()) || EPSILON_ALIASES.has(tok)) {
      tokens.push(EPSILON);
      continue;
    }

    // Split leading/trailing parens only when attached to another symbol, e.g. "(S)" -> "(", "S", ")"
    let current = tok;
    const leading: string[] = [];
    const trailing: string[] = [];

    while (current.length > 1 && (current[0] === '(' || current[0] === '[' || current[0] === '{')) {
      leading.push(current[0]);
      current = current.slice(1);
    }
    while (
      current.length > 1 &&
      (current[current.length - 1] === ')' ||
        current[current.length - 1] === ']' ||
        current[current.length - 1] === '}')
    ) {
      trailing.unshift(current[current.length - 1]);
      current = current.slice(0, -1);
    }

    tokens.push(...leading);
    if (current.length > 0) {
      tokens.push(current);
    }
    tokens.push(...trailing);
  }

  return tokens;
}

export function formatProduction(prod: Production): string {
  return `${prod.lhs} -> ${prod.rhs.length === 0 ? EPSILON : prod.rhs.join(' ')}`;
}

export function formatRhs(rhs: string[]): string {
  return rhs.length === 0 ? EPSILON : rhs.join(' ');
}

export function firstOfSequence(
  seq: string[],
  firstSets: Record<string, string[]>,
  nonTerminalSet: Set<string>
): string[] {
  if (seq.length === 0) {
    return [EPSILON];
  }

  const result = new Set<string>();
  let allNullable = true;

  for (const sym of seq) {
    if (sym === EPSILON) {
      continue;
    }
    if (!nonTerminalSet.has(sym)) {
      result.add(sym);
      allNullable = false;
      break;
    }
    const symFirst = firstSets[sym] ?? [];
    for (const item of symFirst) {
      if (item !== EPSILON) {
        result.add(item);
      }
    }
    if (!symFirst.includes(EPSILON)) {
      allNullable = false;
      break;
    }
  }

  if (allNullable) {
    result.add(EPSILON);
  }

  return Array.from(result);
}

export function parseGrammar(rawText: string): ParsedGrammar {
  const lines = rawText.split(/\r?\n/);
  const diagnostics: GrammarDiagnostic[] = [];
  const rawProductions: Array<{ lhs: string; rhs: string[]; line: number }> = [];
  const lhsOrder: string[] = [];
  const lhsSet = new Set<string>();

  lines.forEach((rawLine, idx) => {
    const lineNum = idx + 1;
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//')) {
      return;
    }

    const arrowMatch = trimmed.match(/^([^\s]+)\s*(?:->|::=|→)\s*(.*)$/);
    if (!arrowMatch) {
      diagnostics.push({
        severity: 'error',
        line: lineNum,
        message: `Line ${lineNum} is missing a production arrow ("->" or "::="): "${trimmed}".`,
      });
      return;
    }

    const lhs = arrowMatch[1].trim();
    const rhsBody = arrowMatch[2].trim();

    if (lhs === EPSILON || EPSILON_ALIASES.has(lhs.toLowerCase()) || lhs === EOF) {
      diagnostics.push({
        severity: 'error',
        line: lineNum,
        message: `Line ${lineNum}: "${lhs}" cannot be used as a non-terminal on the left-hand side.`,
      });
      return;
    }

    if (!rhsBody) {
      diagnostics.push({
        severity: 'error',
        line: lineNum,
        message: `Line ${lineNum}: Production for "${lhs}" has an empty right-hand side. Use "ε" or "eps" for an empty production.`,
      });
      return;
    }

    if (!lhsSet.has(lhs)) {
      lhsSet.add(lhs);
      lhsOrder.push(lhs);
    }

    const alternatives = rhsBody.split('|');
    alternatives.forEach((alt) => {
      const altTrimmed = alt.trim();
      if (!altTrimmed) {
        diagnostics.push({
          severity: 'warning',
          line: lineNum,
          message: `Line ${lineNum}: Empty alternative near "|" in "${lhs}". Ignored (use "ε" explicitly for epsilon).`,
        });
        return;
      }

      const tokens = tokenizeRuleSide(altTrimmed);
      if (tokens.includes(EOF)) {
        diagnostics.push({
          severity: 'error',
          line: lineNum,
          message: `Line ${lineNum}: Reserved end-of-input marker "$" cannot appear in a production rule.`,
        });
        return;
      }

      const filtered = tokens.filter((t) => t !== EPSILON);
      if (tokens.includes(EPSILON) && filtered.length > 0) {
        diagnostics.push({
          severity: 'warning',
          line: lineNum,
          message: `Line ${lineNum}: Epsilon symbol "${EPSILON}" combined with other symbols in "${altTrimmed}" was simplified.`,
        });
      }

      rawProductions.push({
        lhs,
        rhs: filtered,
        line: lineNum,
      });
    });
  });

  if (rawProductions.length === 0 || lhsOrder.length === 0) {
    if (!diagnostics.some((d) => d.severity === 'error')) {
      diagnostics.push({
        severity: 'error',
        message: 'No valid production rules found. Enter rules like "E -> E + T | T".',
      });
    }
    return {
      valid: false,
      rawText,
      startSymbol: '',
      nonTerminals: [],
      terminals: [],
      productions: [],
      diagnostics,
      firstSets: {},
      followSets: {},
      nullable: {},
      leftRecursion: [],
      leftFactoring: [],
      unreachableNonTerminals: [],
      nonTerminatingNonTerminals: [],
    };
  }

  // Deduplicate identical productions while keeping deterministic order
  const seenProdKeys = new Set<string>();
  const productions: Production[] = [];
  for (const rp of rawProductions) {
    const key = `${rp.lhs}->${rp.rhs.join(' ')}`;
    if (seenProdKeys.has(key)) {
      diagnostics.push({
        severity: 'info',
        line: rp.line,
        message: `Duplicate production "${rp.lhs} -> ${formatRhs(rp.rhs)}" removed.`,
      });
      continue;
    }
    seenProdKeys.add(key);
    productions.push({
      id: productions.length,
      lhs: rp.lhs,
      rhs: rp.rhs,
    });
  }

  const startSymbol = lhsOrder[0];
  const nonTerminals = lhsOrder;
  const nonTerminalSet = new Set(nonTerminals);

  const terminalSet = new Set<string>();
  const terminals: string[] = [];
  const uppercaseUndefined = new Set<string>();

  for (const prod of productions) {
    for (const sym of prod.rhs) {
      if (!nonTerminalSet.has(sym)) {
        if (!terminalSet.has(sym)) {
          terminalSet.add(sym);
          terminals.push(sym);
          if (/^[A-Z][A-Z0-9_']*$/.test(sym) && sym.length <= 3) {
            uppercaseUndefined.add(sym);
          }
        }
      }
    }
  }

  for (const sym of uppercaseUndefined) {
    diagnostics.push({
      severity: 'info',
      message: `Symbol "${sym}" appears in uppercase on a right-hand side without its own rule, so it is treated as a terminal token.`,
    });
  }

  // Reachability check from startSymbol
  const reachable = new Set<string>([startSymbol]);
  const queue = [startSymbol];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const prod of productions) {
      if (prod.lhs === curr) {
        for (const sym of prod.rhs) {
          if (nonTerminalSet.has(sym) && !reachable.has(sym)) {
            reachable.add(sym);
            queue.push(sym);
          }
        }
      }
    }
  }
  const unreachableNonTerminals = nonTerminals.filter((nt) => !reachable.has(nt));
  for (const nt of unreachableNonTerminals) {
    diagnostics.push({
      severity: 'warning',
      message: `Non-terminal "${nt}" is unreachable from start symbol "${startSymbol}".`,
    });
  }

  // Terminating (productive) non-terminals check
  const terminating = new Set<string>();
  let changedTerm = true;
  while (changedTerm) {
    changedTerm = false;
    for (const prod of productions) {
      if (terminating.has(prod.lhs)) continue;
      const allDerive = prod.rhs.every((sym) => !nonTerminalSet.has(sym) || terminating.has(sym));
      if (allDerive) {
        terminating.add(prod.lhs);
        changedTerm = true;
      }
    }
  }
  const nonTerminatingNonTerminals = nonTerminals.filter((nt) => !terminating.has(nt));
  for (const nt of nonTerminatingNonTerminals) {
    diagnostics.push({
      severity: 'warning',
      message: `Non-terminal "${nt}" never derives a finite string of terminals (infinite derivation loop).`,
    });
  }

  // Compute FIRST sets
  const firstMap: Record<string, Set<string>> = {};
  for (const nt of nonTerminals) {
    firstMap[nt] = new Set<string>();
  }

  let changedFirst = true;
  while (changedFirst) {
    changedFirst = false;
    for (const prod of productions) {
      const target = firstMap[prod.lhs];
      if (prod.rhs.length === 0) {
        if (!target.has(EPSILON)) {
          target.add(EPSILON);
          changedFirst = true;
        }
        continue;
      }

      let allNullable = true;
      for (const sym of prod.rhs) {
        if (!nonTerminalSet.has(sym)) {
          if (!target.has(sym)) {
            target.add(sym);
            changedFirst = true;
          }
          allNullable = false;
          break;
        }
        const symFirst = firstMap[sym];
        for (const f of symFirst) {
          if (f !== EPSILON && !target.has(f)) {
            target.add(f);
            changedFirst = true;
          }
        }
        if (!symFirst.has(EPSILON)) {
          allNullable = false;
          break;
        }
      }

      if (allNullable && !target.has(EPSILON)) {
        target.add(EPSILON);
        changedFirst = true;
      }
    }
  }

  const firstSets: Record<string, string[]> = {};
  const nullable: Record<string, boolean> = {};
  for (const nt of nonTerminals) {
    const arr = Array.from(firstMap[nt]);
    arr.sort((a, b) => {
      if (a === EPSILON) return 1;
      if (b === EPSILON) return -1;
      return a.localeCompare(b);
    });
    firstSets[nt] = arr;
    nullable[nt] = firstMap[nt].has(EPSILON);
  }

  // Compute FOLLOW sets
  const followMap: Record<string, Set<string>> = {};
  for (const nt of nonTerminals) {
    followMap[nt] = new Set<string>();
  }
  followMap[startSymbol].add(EOF);

  let changedFollow = true;
  while (changedFollow) {
    changedFollow = false;
    for (const prod of productions) {
      for (let i = 0; i < prod.rhs.length; i++) {
        const sym = prod.rhs[i];
        if (!nonTerminalSet.has(sym)) continue;

        const beta = prod.rhs.slice(i + 1);
        const betaFirst = firstOfSequence(beta, firstSets, nonTerminalSet);

        for (const f of betaFirst) {
          if (f !== EPSILON && !followMap[sym].has(f)) {
            followMap[sym].add(f);
            changedFollow = true;
          }
        }

        if (beta.length === 0 || betaFirst.includes(EPSILON)) {
          for (const f of followMap[prod.lhs]) {
            if (!followMap[sym].has(f)) {
              followMap[sym].add(f);
              changedFollow = true;
            }
          }
        }
      }
    }
  }

  const followSets: Record<string, string[]> = {};
  for (const nt of nonTerminals) {
    const arr = Array.from(followMap[nt]);
    arr.sort((a, b) => {
      if (a === EOF) return 1;
      if (b === EOF) return -1;
      return a.localeCompare(b);
    });
    followSets[nt] = arr;
  }

  // Left recursion detection (direct and indirect via nullable prefixes)
  const leftRecursion: LeftRecursionIssue[] = [];
  const directLRSet = new Set<string>();

  for (const prod of productions) {
    if (prod.rhs.length > 0 && prod.rhs[0] === prod.lhs) {
      directLRSet.add(prod.lhs);
    }
  }

  // Build leftmost-derivable graph: A -> B if A -> γ B δ where γ =>* ε
  const leftGraph: Record<string, Array<{ target: string; prod: Production }>> = {};
  for (const nt of nonTerminals) {
    leftGraph[nt] = [];
  }
  for (const prod of productions) {
    for (const sym of prod.rhs) {
      if (nonTerminalSet.has(sym)) {
        leftGraph[prod.lhs].push({ target: sym, prod });
        if (!nullable[sym]) break;
      } else {
        break;
      }
    }
  }

  for (const nt of nonTerminals) {
    if (directLRSet.has(nt)) {
      const rules = productions
        .filter((p) => p.lhs === nt && p.rhs[0] === nt)
        .map(formatProduction);
      leftRecursion.push({
        nonTerminal: nt,
        kind: 'direct',
        cycle: [nt, nt],
        rules,
      });
      continue;
    }

    // BFS/DFS to find cycle back to nt of length >= 2
    const visited = new Set<string>();
    const pathStack: Array<{ node: string; rule?: Production }> = [{ node: nt }];

    const findCycle = (curr: string): { cycle: string[]; rules: string[] } | null => {
      for (const edge of leftGraph[curr] ?? []) {
        if (edge.target === nt && pathStack.length >= 2) {
          return {
            cycle: [...pathStack.map((p) => p.node), nt],
            rules: [...pathStack.slice(1).map((p) => formatProduction(p.rule!)), formatProduction(edge.prod)],
          };
        }
        if (!visited.has(edge.target) && edge.target !== nt) {
          visited.add(edge.target);
          pathStack.push({ node: edge.target, rule: edge.prod });
          const res = findCycle(edge.target);
          if (res) return res;
          pathStack.pop();
        }
      }
      return null;
    };

    const indirectCycle = findCycle(nt);
    if (indirectCycle) {
      leftRecursion.push({
        nonTerminal: nt,
        kind: 'indirect',
        cycle: indirectCycle.cycle,
        rules: indirectCycle.rules,
      });
    }
  }

  // Left factoring detection
  const leftFactoring: LeftFactoringHint[] = [];
  for (const nt of nonTerminals) {
    const ntProds = productions.filter((p) => p.lhs === nt && p.rhs.length > 0);
    if (ntProds.length < 2) continue;

    // Group by first symbol
    const byFirst: Record<string, Production[]> = {};
    for (const prod of ntProds) {
      const firstSym = prod.rhs[0];
      if (!byFirst[firstSym]) byFirst[firstSym] = [];
      byFirst[firstSym].push(prod);
    }

    for (const [firstSym, group] of Object.entries(byFirst)) {
      if (group.length < 2) continue;

      // Find longest common prefix across at least 2 items (start with shortest common prefix of the group, or pairwise max)
      let commonPrefix = group[0].rhs.slice();
      for (let i = 1; i < group.length; i++) {
        let len = 0;
        while (
          len < commonPrefix.length &&
          len < group[i].rhs.length &&
          commonPrefix[len] === group[i].rhs[len]
        ) {
          len++;
        }
        commonPrefix = commonPrefix.slice(0, len);
      }

      const prefix = commonPrefix.length > 0 ? commonPrefix : [firstSym];
      const matchingProductions = group.map(formatProduction);
      const primeName = `${nt}_fact`;
      const remainders = group.map((p) => {
        const rem = p.rhs.slice(prefix.length);
        return rem.length === 0 ? EPSILON : rem.join(' ');
      });

      leftFactoring.push({
        nonTerminal: nt,
        prefix,
        matchingProductions,
        suggestion: [
          `${nt} -> ${prefix.join(' ')} ${primeName}`,
          `${primeName} -> ${remainders.join(' | ')}`,
        ],
      });
    }
  }

  const hasErrors = diagnostics.some((d) => d.severity === 'error');

  return {
    valid: !hasErrors && productions.length > 0,
    rawText,
    startSymbol,
    nonTerminals,
    terminals,
    productions,
    diagnostics,
    firstSets,
    followSets,
    nullable,
    leftRecursion,
    leftFactoring,
    unreachableNonTerminals,
    nonTerminatingNonTerminals,
  };
}

export function tokenizeInput(inputText: string, grammar: ParsedGrammar): TokenizeResult {
  const trimmed = inputText.trim();
  if (!trimmed) {
    return { tokens: [] };
  }

  const terminalSet = new Set(grammar.terminals);
  const sortedTerminals = [...grammar.terminals].sort((a, b) => b.length - a.length);

  // Split by whitespace first, then perform greedy longest-match within each chunk
  // so both "id + id * id" and "(()())" and "id+id*id" work seamlessly.
  const chunks = trimmed.split(/\s+/).filter(Boolean);
  const tokens: string[] = [];

  for (const chunk of chunks) {
    if (terminalSet.has(chunk)) {
      tokens.push(chunk);
      continue;
    }

    let pos = 0;
    while (pos < chunk.length) {
      let matched: string | null = null;
      for (const term of sortedTerminals) {
        if (chunk.startsWith(term, pos)) {
          matched = term;
          break;
        }
      }
      if (!matched) {
        const remainder = chunk.slice(pos);
        return {
          tokens: [],
          unknownToken: remainder,
          error: `Unrecognized token near "${remainder}". Known terminals: ${
            grammar.terminals.length > 0 ? grammar.terminals.join(', ') : '(none)'
          }.`,
        };
      }
      tokens.push(matched);
      pos += matched.length;
    }
  }

  return { tokens };
}
