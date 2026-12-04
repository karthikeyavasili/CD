import {
  EOF,
  EPSILON,
  LRAction,
  LRAnalysis,
  LRConflict,
  LRItem,
  LRState,
  LRTraceStep,
  ParsedGrammar,
  Production,
  TokenizeResult,
} from '../types/grammar';
import { firstOfSequence, formatProduction } from './grammarParser';

const MAX_LR_STATES = 180;

function makeAugmentedGrammar(grammar: ParsedGrammar): {
  augmentedStart: string;
  augmentedProductions: Production[];
  nonTerminalSet: Set<string>;
} {
  let augStart = `${grammar.startSymbol}'`;
  const existing = new Set([...grammar.nonTerminals, ...grammar.terminals]);
  while (existing.has(augStart)) {
    augStart += "'";
  }

  const augProd: Production = {
    id: 0,
    lhs: augStart,
    rhs: [grammar.startSymbol],
  };

  const shiftedProds: Production[] = grammar.productions.map((p, idx) => ({
    id: idx + 1,
    lhs: p.lhs,
    rhs: p.rhs,
  }));

  const augmentedProductions = [augProd, ...shiftedProds];
  const nonTerminalSet = new Set([augStart, ...grammar.nonTerminals]);

  return { augmentedStart: augStart, augmentedProductions, nonTerminalSet };
}

function formatAction(action: LRAction): string {
  if (action.type === 'shift') return `s${action.target}`;
  if (action.type === 'reduce') return `r${action.prodId}`;
  return 'acc';
}

function formatItem(prod: Production, dot: number, lookaheads?: string[]): string {
  const parts = [...prod.rhs];
  parts.splice(dot, 0, '•');
  const core = `${prod.lhs} -> ${parts.join(' ')}`;
  if (lookaheads && lookaheads.length > 0) {
    return `[${core}, ${lookaheads.join(' / ')}]`;
  }
  return `[${core}]`;
}

function traceLRParse(
  states: LRState[],
  actionTable: Record<number, Record<string, LRAction[]>>,
  gotoTable: Record<number, Record<string, number>>,
  augmentedProductions: Production[],
  conflicts: LRConflict[],
  tokenResult: TokenizeResult
): {
  trace: LRTraceStep[];
  traceStatus: LRAnalysis['traceStatus'];
  traceNote: string;
} {
  if (tokenResult.error) {
    return {
      trace: [],
      traceStatus: 'rejected',
      traceNote: tokenResult.error,
    };
  }

  if (conflicts.length > 0) {
    return {
      trace: [],
      traceStatus: 'conflict-blocked',
      traceNote: `Deterministic parsing halted: table has ${conflicts.length} unresolved conflict${
        conflicts.length > 1 ? 's' : ''
      } (e.g. State ${conflicts[0].stateId} on "${conflicts[0].symbol}").`,
    };
  }

  const input = [...tokenResult.tokens, EOF];
  const stateStack: number[] = [0];
  const symbolStack: string[] = [EOF];
  const trace: LRTraceStep[] = [];
  let ip = 0;
  let step = 1;
  const MAX_STEPS = 500;

  while (step <= MAX_STEPS) {
    const currState = stateStack[stateStack.length - 1];
    const lookahead = input[ip];
    const actions = actionTable[currState]?.[lookahead] ?? [];
    const stateStr = stateStack.join(' ');
    const symbolStr = symbolStack.join(' ');
    const inputStr = input.slice(ip).join(' ');

    if (actions.length === 0) {
      const validLookaheads = Object.entries(actionTable[currState] ?? {})
        .filter(([, acts]) => acts.length > 0)
        .map(([sym]) => sym);
      trace.push({
        step,
        stateStack: stateStr,
        symbolStack: symbolStr,
        input: inputStr,
        action: `Error: no ACTION[${currState}, "${lookahead}"]`,
        kind: 'error',
      });
      return {
        trace,
        traceStatus: 'rejected',
        traceNote: `Syntax error at "${lookahead}" in State ${currState}. Expected: ${
          validLookaheads.length > 0 ? validLookaheads.join(', ') : 'none'
        }.`,
      };
    }

    const act = actions[0];
    if (act.type === 'shift') {
      trace.push({
        step,
        stateStack: stateStr,
        symbolStack: symbolStr,
        input: inputStr,
        action: `Shift "${lookahead}" -> State ${act.target}`,
        kind: 'shift',
      });
      symbolStack.push(lookahead);
      stateStack.push(act.target);
      ip++;
    } else if (act.type === 'reduce') {
      const prod = augmentedProductions[act.prodId];
      trace.push({
        step,
        stateStack: stateStr,
        symbolStack: symbolStr,
        input: inputStr,
        action: `Reduce (${act.prodId}) ${formatProduction(prod)}`,
        kind: 'reduce',
      });
      if (prod.rhs.length > 0) {
        symbolStack.splice(symbolStack.length - prod.rhs.length, prod.rhs.length);
        stateStack.splice(stateStack.length - prod.rhs.length, prod.rhs.length);
      }
      const prevTop = stateStack[stateStack.length - 1];
      const nextState = gotoTable[prevTop]?.[prod.lhs];
      if (nextState === undefined) {
        return {
          trace,
          traceStatus: 'rejected',
          traceNote: `Internal GOTO error: missing GOTO[${prevTop}, ${prod.lhs}].`,
        };
      }
      symbolStack.push(prod.lhs);
      stateStack.push(nextState);
    } else {
      trace.push({
        step,
        stateStack: stateStr,
        symbolStack: symbolStr,
        input: inputStr,
        action: 'Accept',
        kind: 'accept',
      });
      return {
        trace,
        traceStatus: 'accepted',
        traceNote:
          tokenResult.tokens.length === 0
            ? 'Empty string ε accepted.'
            : `Input accepted in ${step} steps using ${states.length} states.`,
      };
    }

    step++;
  }

  return {
    trace,
    traceStatus: 'rejected',
    traceNote: `Trace aborted after ${MAX_STEPS} steps.`,
  };
}

function collectConflicts(
  states: LRState[],
  actionTable: Record<number, Record<string, LRAction[]>>,
  augmentedProductions: Production[]
): LRConflict[] {
  const conflicts: LRConflict[] = [];
  for (const state of states) {
    const row = actionTable[state.id] ?? {};
    for (const [sym, acts] of Object.entries(row)) {
      if (acts.length <= 1) continue;
      const hasShift = acts.some((a) => a.type === 'shift');
      const reduceCount = acts.filter((a) => a.type === 'reduce').length;
      const kind: LRConflict['kind'] = hasShift ? 'shift-reduce' : 'reduce-reduce';
      if (!hasShift && reduceCount <= 1) continue;

      const involvedItems: string[] = [];
      for (const act of acts) {
        if (act.type === 'shift') {
          state.items
            .filter((it) => it.dot < it.rhs.length && it.rhs[it.dot] === sym)
            .forEach((it) =>
              involvedItems.push(formatItem(augmentedProductions[it.prodId], it.dot, it.lookaheads))
            );
        } else if (act.type === 'reduce') {
          const it = state.items.find((x) => x.prodId === act.prodId && x.dot === x.rhs.length);
          if (it) {
            involvedItems.push(formatItem(augmentedProductions[it.prodId], it.dot, it.lookaheads));
          }
        }
      }

      conflicts.push({
        stateId: state.id,
        symbol: sym,
        kind,
        actions: acts.map(formatAction),
        involvedItems: Array.from(new Set(involvedItems)),
      });
    }
  }
  return conflicts;
}

// ---------- SLR(1) ----------

export function analyzeSLR(grammar: ParsedGrammar, tokenResult: TokenizeResult): LRAnalysis {
  if (!grammar.valid || grammar.productions.length === 0) {
    return emptyLR('SLR(1)', 'Grammar is invalid.');
  }

  const { augmentedStart, augmentedProductions, nonTerminalSet } = makeAugmentedGrammar(grammar);
  const allSymbols = [...grammar.terminals, ...grammar.nonTerminals];

  const closureLR0 = (seed: Array<{ prodId: number; dot: number }>): LRItem[] => {
    const map = new Map<string, { prodId: number; dot: number }>();
    const queue = [...seed];
    for (const item of seed) {
      map.set(`${item.prodId}:${item.dot}`, item);
    }

    while (queue.length > 0) {
      const curr = queue.shift()!;
      const prod = augmentedProductions[curr.prodId];
      if (curr.dot >= prod.rhs.length) continue;
      const nextSym = prod.rhs[curr.dot];
      if (!nonTerminalSet.has(nextSym)) continue;

      for (const p of augmentedProductions) {
        if (p.lhs === nextSym) {
          const key = `${p.id}:0`;
          if (!map.has(key)) {
            const added = { prodId: p.id, dot: 0 };
            map.set(key, added);
            queue.push(added);
          }
        }
      }
    }

    return Array.from(map.values())
      .sort((a, b) => (a.prodId !== b.prodId ? a.prodId - b.prodId : a.dot - b.dot))
      .map((it) => ({
        prodId: it.prodId,
        lhs: augmentedProductions[it.prodId].lhs,
        rhs: augmentedProductions[it.prodId].rhs,
        dot: it.dot,
      }));
  };

  const stateKeyLR0 = (items: LRItem[]) => items.map((i) => `${i.prodId}:${i.dot}`).join('|');

  const startItems = closureLR0([{ prodId: 0, dot: 0 }]);
  const states: LRState[] = [{ id: 0, items: startItems, transitions: {} }];
  const stateMap = new Map<string, number>([[stateKeyLR0(startItems), 0]]);
  let stateLimitReached = false;

  for (let i = 0; i < states.length; i++) {
    const state = states[i];
    for (const sym of allSymbols) {
      const moved = state.items
        .filter((it) => it.dot < it.rhs.length && it.rhs[it.dot] === sym)
        .map((it) => ({ prodId: it.prodId, dot: it.dot + 1 }));

      if (moved.length === 0) continue;
      const closed = closureLR0(moved);
      const key = stateKeyLR0(closed);
      let targetId = stateMap.get(key);

      if (targetId === undefined) {
        if (states.length >= MAX_LR_STATES) {
          stateLimitReached = true;
          continue;
        }
        targetId = states.length;
        stateMap.set(key, targetId);
        states.push({ id: targetId, items: closed, transitions: {} });
      }
      state.transitions[sym] = targetId;
    }
  }

  const actionTable: Record<number, Record<string, LRAction[]>> = {};
  const gotoTable: Record<number, Record<string, number>> = {};

  const pushAction = (st: number, sym: string, act: LRAction) => {
    if (!actionTable[st]) actionTable[st] = {};
    if (!actionTable[st][sym]) actionTable[st][sym] = [];
    const list = actionTable[st][sym];
    const dup = list.some(
      (a) =>
        a.type === act.type &&
        (a.type === 'shift' && act.type === 'shift'
          ? a.target === act.target
          : a.type === 'reduce' && act.type === 'reduce'
            ? a.prodId === act.prodId
            : a.type === 'accept')
    );
    if (!dup) list.push(act);
  };

  for (const state of states) {
    actionTable[state.id] = {};
    gotoTable[state.id] = {};

    for (const [sym, target] of Object.entries(state.transitions)) {
      if (nonTerminalSet.has(sym)) {
        gotoTable[state.id][sym] = target;
      } else {
        pushAction(state.id, sym, { type: 'shift', target });
      }
    }

    for (const item of state.items) {
      if (item.dot === item.rhs.length) {
        if (item.prodId === 0) {
          pushAction(state.id, EOF, { type: 'accept' });
        } else {
          const follow = grammar.followSets[item.lhs] ?? [];
          for (const f of follow) {
            pushAction(state.id, f, { type: 'reduce', prodId: item.prodId });
          }
        }
      }
    }
  }

  const conflicts = collectConflicts(states, actionTable, augmentedProductions);
  const { trace, traceStatus, traceNote } = traceLRParse(
    states,
    actionTable,
    gotoTable,
    augmentedProductions,
    conflicts,
    tokenResult
  );

  return {
    method: 'SLR(1)',
    augmentedStart,
    augmentedProductions,
    states,
    stateLimitReached,
    actionTable,
    gotoTable,
    conflicts,
    isConflictFree: conflicts.length === 0 && !stateLimitReached,
    trace,
    traceStatus,
    traceNote,
  };
}

// ---------- Canonical LR(1) & LALR(1) ----------

type LR1ItemMap = Map<string, Set<string>>; // key: `${prodId}:${dot}` -> lookaheads

function serializeLR1Map(map: LR1ItemMap): string {
  const keys = Array.from(map.keys()).sort((a, b) => {
    const [p1, d1] = a.split(':').map(Number);
    const [p2, d2] = b.split(':').map(Number);
    return p1 !== p2 ? p1 - p2 : d1 - d2;
  });
  return keys
    .map((k) => {
      const la = Array.from(map.get(k)!).sort().join(',');
      return `${k}[${la}]`;
    })
    .join('|');
}

function mapToLRItems(map: LR1ItemMap, prods: Production[]): LRItem[] {
  const keys = Array.from(map.keys()).sort((a, b) => {
    const [p1, d1] = a.split(':').map(Number);
    const [p2, d2] = b.split(':').map(Number);
    return p1 !== p2 ? p1 - p2 : d1 - d2;
  });
  return keys.map((k) => {
    const [prodId, dot] = k.split(':').map(Number);
    const lookaheads = Array.from(map.get(k)!).sort((a, b) => {
      if (a === EOF) return 1;
      if (b === EOF) return -1;
      return a.localeCompare(b);
    });
    return {
      prodId,
      lhs: prods[prodId].lhs,
      rhs: prods[prodId].rhs,
      dot,
      lookaheads,
    };
  });
}

export function analyzeLR1AndLALR(
  grammar: ParsedGrammar,
  tokenResult: TokenizeResult
): { lr1: LRAnalysis; lalr: LRAnalysis } {
  if (!grammar.valid || grammar.productions.length === 0) {
    return {
      lr1: emptyLR('LR(1)', 'Grammar is invalid.'),
      lalr: emptyLR('LALR(1)', 'Grammar is invalid.'),
    };
  }

  const { augmentedStart, augmentedProductions, nonTerminalSet } = makeAugmentedGrammar(grammar);
  const allSymbols = [...grammar.terminals, ...grammar.nonTerminals];

  // Extended firstSets map (augStart isn't needed for FIRST of RHS because augStart never appears on RHS)
  const closureLR1 = (seed: LR1ItemMap): LR1ItemMap => {
    const map: LR1ItemMap = new Map();
    const queue: string[] = [];

    for (const [k, las] of seed.entries()) {
      map.set(k, new Set(las));
      queue.push(k);
    }

    while (queue.length > 0) {
      const key = queue.shift()!;
      const [prodId, dot] = key.split(':').map(Number);
      const prod = augmentedProductions[prodId];
      if (dot >= prod.rhs.length) continue;

      const B = prod.rhs[dot];
      if (!nonTerminalSet.has(B)) continue;

      const beta = prod.rhs.slice(dot + 1);
      const firstBeta = firstOfSequence(beta, grammar.firstSets, nonTerminalSet);
      const itemLookaheads = map.get(key)!;

      const propagated = new Set<string>();
      for (const f of firstBeta) {
        if (f !== EPSILON) propagated.add(f);
      }
      if (firstBeta.includes(EPSILON)) {
        for (const la of itemLookaheads) propagated.add(la);
      }

      for (const p of augmentedProductions) {
        if (p.lhs !== B) continue;
        const targetKey = `${p.id}:0`;
        let targetSet = map.get(targetKey);
        if (!targetSet) {
          targetSet = new Set<string>();
          map.set(targetKey, targetSet);
        }
        let addedAny = false;
        for (const la of propagated) {
          if (!targetSet.has(la)) {
            targetSet.add(la);
            addedAny = true;
          }
        }
        if (addedAny) {
          queue.push(targetKey);
        }
      }
    }

    return map;
  };

  const initMap: LR1ItemMap = new Map([['0:0', new Set([EOF])]]);
  const startClosed = closureLR1(initMap);

  const lr1Maps: LR1ItemMap[] = [startClosed];
  const lr1States: LRState[] = [
    { id: 0, items: mapToLRItems(startClosed, augmentedProductions), transitions: {} },
  ];
  const lr1KeyToId = new Map<string, number>([[serializeLR1Map(startClosed), 0]]);
  let stateLimitReached = false;

  for (let i = 0; i < lr1States.length; i++) {
    const currMap = lr1Maps[i];
    const currState = lr1States[i];

    for (const sym of allSymbols) {
      const moved: LR1ItemMap = new Map();
      for (const [k, las] of currMap.entries()) {
        const [prodId, dot] = k.split(':').map(Number);
        const prod = augmentedProductions[prodId];
        if (dot < prod.rhs.length && prod.rhs[dot] === sym) {
          const nextKey = `${prodId}:${dot + 1}`;
          if (!moved.has(nextKey)) moved.set(nextKey, new Set());
          const targetSet = moved.get(nextKey)!;
          for (const la of las) targetSet.add(la);
        }
      }
      if (moved.size === 0) continue;

      const closed = closureLR1(moved);
      const serialized = serializeLR1Map(closed);
      let targetId = lr1KeyToId.get(serialized);

      if (targetId === undefined) {
        if (lr1States.length >= MAX_LR_STATES) {
          stateLimitReached = true;
          continue;
        }
        targetId = lr1States.length;
        lr1KeyToId.set(serialized, targetId);
        lr1Maps.push(closed);
        lr1States.push({
          id: targetId,
          items: mapToLRItems(closed, augmentedProductions),
          transitions: {},
        });
      }

      currState.transitions[sym] = targetId;
    }
  }

  const buildTables = (states: LRState[]) => {
    const actionTable: Record<number, Record<string, LRAction[]>> = {};
    const gotoTable: Record<number, Record<string, number>> = {};

    const pushAction = (st: number, sym: string, act: LRAction) => {
      if (!actionTable[st]) actionTable[st] = {};
      if (!actionTable[st][sym]) actionTable[st][sym] = [];
      const list = actionTable[st][sym];
      const dup = list.some(
        (a) =>
          a.type === act.type &&
          (a.type === 'shift' && act.type === 'shift'
            ? a.target === act.target
            : a.type === 'reduce' && act.type === 'reduce'
              ? a.prodId === act.prodId
              : a.type === 'accept')
      );
      if (!dup) list.push(act);
    };

    for (const state of states) {
      actionTable[state.id] = {};
      gotoTable[state.id] = {};

      for (const [sym, target] of Object.entries(state.transitions)) {
        if (nonTerminalSet.has(sym)) {
          gotoTable[state.id][sym] = target;
        } else {
          pushAction(state.id, sym, { type: 'shift', target });
        }
      }

      for (const item of state.items) {
        if (item.dot === item.rhs.length) {
          if (item.prodId === 0) {
            pushAction(state.id, EOF, { type: 'accept' });
          } else {
            for (const la of item.lookaheads ?? []) {
              pushAction(state.id, la, { type: 'reduce', prodId: item.prodId });
            }
          }
        }
      }
    }

    return { actionTable, gotoTable };
  };

  // Build Canonical LR(1)
  const lr1Tables = buildTables(lr1States);
  const lr1Conflicts = collectConflicts(lr1States, lr1Tables.actionTable, augmentedProductions);
  const lr1TraceRes = traceLRParse(
    lr1States,
    lr1Tables.actionTable,
    lr1Tables.gotoTable,
    augmentedProductions,
    lr1Conflicts,
    tokenResult
  );

  const lr1: LRAnalysis = {
    method: 'LR(1)',
    augmentedStart,
    augmentedProductions,
    states: lr1States,
    stateLimitReached,
    actionTable: lr1Tables.actionTable,
    gotoTable: lr1Tables.gotoTable,
    conflicts: lr1Conflicts,
    isConflictFree: lr1Conflicts.length === 0 && !stateLimitReached,
    trace: lr1TraceRes.trace,
    traceStatus: lr1TraceRes.traceStatus,
    traceNote: lr1TraceRes.traceNote,
  };

  // Merge LR(1) states with identical LR(0) cores to build LALR(1)
  const coreKeyOf = (state: LRState) => state.items.map((i) => `${i.prodId}:${i.dot}`).join('|');

  const coreToLalrId = new Map<string, number>();
  const lr1ToLalrId = new Map<number, number>();
  const lalrGroups: Array<{ coreKey: string; mergedFrom: number[]; itemMap: LR1ItemMap }> = [];

  for (const s of lr1States) {
    const ck = coreKeyOf(s);
    let lalrId = coreToLalrId.get(ck);
    if (lalrId === undefined) {
      lalrId = lalrGroups.length;
      coreToLalrId.set(ck, lalrId);
      lalrGroups.push({
        coreKey: ck,
        mergedFrom: [],
        itemMap: new Map(),
      });
    }
    lr1ToLalrId.set(s.id, lalrId);
    const group = lalrGroups[lalrId];
    group.mergedFrom.push(s.id);
    for (const item of s.items) {
      const k = `${item.prodId}:${item.dot}`;
      if (!group.itemMap.has(k)) group.itemMap.set(k, new Set());
      const target = group.itemMap.get(k)!;
      for (const la of item.lookaheads ?? []) target.add(la);
    }
  }

  const lalrStates: LRState[] = lalrGroups.map((grp, idx) => {
    const transitions: Record<string, number> = {};
    for (const srcId of grp.mergedFrom) {
      const srcState = lr1States[srcId];
      for (const [sym, tgtLr1] of Object.entries(srcState.transitions)) {
        const tgtLalr = lr1ToLalrId.get(tgtLr1);
        if (tgtLalr !== undefined) {
          transitions[sym] = tgtLalr;
        }
      }
    }
    return {
      id: idx,
      items: mapToLRItems(grp.itemMap, augmentedProductions),
      transitions,
      mergedFrom: grp.mergedFrom,
    };
  });

  const lalrTables = buildTables(lalrStates);
  const lalrConflicts = collectConflicts(lalrStates, lalrTables.actionTable, augmentedProductions);
  const lalrTraceRes = traceLRParse(
    lalrStates,
    lalrTables.actionTable,
    lalrTables.gotoTable,
    augmentedProductions,
    lalrConflicts,
    tokenResult
  );

  const lalr: LRAnalysis = {
    method: 'LALR(1)',
    augmentedStart,
    augmentedProductions,
    states: lalrStates,
    canonicalLR1StateCount: lr1States.length,
    stateLimitReached,
    actionTable: lalrTables.actionTable,
    gotoTable: lalrTables.gotoTable,
    conflicts: lalrConflicts,
    isConflictFree: lalrConflicts.length === 0 && !stateLimitReached,
    trace: lalrTraceRes.trace,
    traceStatus: lalrTraceRes.traceStatus,
    traceNote: lalrTraceRes.traceNote,
  };

  return { lr1, lalr };
}

function emptyLR(method: LRAnalysis['method'], note: string): LRAnalysis {
  return {
    method,
    augmentedStart: '',
    augmentedProductions: [],
    states: [],
    stateLimitReached: false,
    actionTable: {},
    gotoTable: {},
    conflicts: [],
    isConflictFree: false,
    trace: [],
    traceStatus: 'conflict-blocked',
    traceNote: note,
  };
}
