export const EPSILON = 'ε';
export const EOF = '$';

export interface Production {
  id: number;
  lhs: string;
  rhs: string[]; // empty array [] represents epsilon (ε)
}

export interface GrammarDiagnostic {
  severity: 'error' | 'warning' | 'info';
  line?: number;
  message: string;
}

export interface LeftRecursionIssue {
  nonTerminal: string;
  kind: 'direct' | 'indirect';
  cycle: string[];
  rules: string[];
}

export interface LeftFactoringHint {
  nonTerminal: string;
  prefix: string[];
  matchingProductions: string[];
  suggestion: string[];
}

export interface ParsedGrammar {
  valid: boolean;
  rawText: string;
  startSymbol: string;
  nonTerminals: string[];
  terminals: string[];
  productions: Production[];
  diagnostics: GrammarDiagnostic[];
  firstSets: Record<string, string[]>;
  followSets: Record<string, string[]>;
  nullable: Record<string, boolean>;
  leftRecursion: LeftRecursionIssue[];
  leftFactoring: LeftFactoringHint[];
  unreachableNonTerminals: string[];
  nonTerminatingNonTerminals: string[];
}

export interface TokenizeResult {
  tokens: string[];
  error?: string;
  unknownToken?: string;
}

export interface LL1Conflict {
  nonTerminal: string;
  terminal: string;
  entries: string[];
  reason: string;
}

export interface LL1TraceStep {
  step: number;
  stack: string;
  input: string;
  action: string;
  status: 'step' | 'accept' | 'error';
}

export interface LL1Analysis {
  isLL1: boolean;
  table: Record<string, Record<string, Production[]>>;
  conflicts: LL1Conflict[];
  reasonNotLL1?: string;
  trace: LL1TraceStep[];
  traceStatus: 'accepted' | 'rejected' | 'not-applicable' | 'empty-input';
  traceNote: string;
}

export interface RDWarning {
  nonTerminal: string;
  kind: 'left-recursion' | 'backtracking' | 'ambiguity';
  detail: string;
}

export interface RDTraceStep {
  step: number;
  depth: number;
  call: string;
  lookahead: string;
  action: string;
}

export interface RecursiveDescentAnalysis {
  canParseDeterministically: boolean;
  hasLeftRecursion: boolean;
  requiresBacktracking: boolean;
  warnings: RDWarning[];
  generatedCode: string;
  explanation: string;
  trace: RDTraceStep[];
  traceStatus: 'accepted' | 'rejected' | 'not-applicable' | 'empty-input';
  traceNote: string;
}

export interface ShiftReduceStep {
  step: number;
  stack: string;
  input: string;
  action: string;
  kind: 'shift' | 'reduce' | 'accept' | 'error';
  note?: string;
}

export interface ShiftReduceAnalysis {
  steps: ShiftReduceStep[];
  status: 'accepted' | 'rejected' | 'empty-input';
  isAmbiguousOnInput: boolean;
  parseCountOnInput: number;
  observations: string[];
}

export interface LRItem {
  prodId: number;
  lhs: string;
  rhs: string[];
  dot: number;
  lookaheads?: string[];
}

export interface LRState {
  id: number;
  items: LRItem[];
  transitions: Record<string, number>;
  mergedFrom?: number[]; // For LALR(1): which LR(1) states merged into this core
}

export type LRAction =
  | { type: 'shift'; target: number }
  | { type: 'reduce'; prodId: number }
  | { type: 'accept' };

export interface LRConflict {
  stateId: number;
  symbol: string;
  kind: 'shift-reduce' | 'reduce-reduce';
  actions: string[];
  involvedItems: string[];
}

export interface LRTraceStep {
  step: number;
  stateStack: string;
  symbolStack: string;
  input: string;
  action: string;
  kind: 'shift' | 'reduce' | 'accept' | 'error';
}

export interface LRAnalysis {
  method: 'SLR(1)' | 'LALR(1)' | 'LR(1)';
  augmentedStart: string;
  augmentedProductions: Production[];
  states: LRState[];
  canonicalLR1StateCount?: number;
  stateLimitReached: boolean;
  actionTable: Record<number, Record<string, LRAction[]>>;
  gotoTable: Record<number, Record<string, number>>;
  conflicts: LRConflict[];
  isConflictFree: boolean;
  trace: LRTraceStep[];
  traceStatus: 'accepted' | 'rejected' | 'conflict-blocked' | 'empty-input';
  traceNote: string;
}

export interface GrammarRecommendation {
  bestForGrammar: {
    parser: string;
    summary: string;
    reasons: string[];
  };
  bestForRealWorld: {
    primary: string;
    runnerUp: string;
    explanation: string[];
  };
}

export interface ComparisonRow {
  method: string;
  key: 'll1' | 'rd' | 'sr' | 'slr' | 'lalr' | 'lr1';
  direction: 'Top-Down' | 'Bottom-Up';
  grammarStatus: 'Ready' | 'Conflicts' | 'Incompatible' | 'Pending';
  grammarDetail: string;
}

export interface FullAnalysisResult {
  grammar: ParsedGrammar;
  inputTokens: TokenizeResult;
  ll1: LL1Analysis;
  recursiveDescent: RecursiveDescentAnalysis;
  shiftReduce: ShiftReduceAnalysis;
  slr: LRAnalysis;
  lalr: LRAnalysis;
  lr1: LRAnalysis;
  comparison: ComparisonRow[];
  recommendation: GrammarRecommendation;
}

export interface GrammarPreset {
  id: string;
  name: string;
  summary: string;
  grammar: string;
  testInput: string;
}
