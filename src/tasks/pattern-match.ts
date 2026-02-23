import type { PatternMemory } from '../shared/types';
import { CONFIG } from '../shared/config';

type RuleType = 'arithmetic' | 'geometric' | 'fibonacci' | 'modular' | 'composite' | 'alternating' | 'prime-indexed';

interface PatternRule {
  type: RuleType;
  generate: (len: number) => number[];
  describe: () => string;
}

function makeArithmetic(): PatternRule {
  const start = Math.floor(Math.random() * 20);
  const diff = Math.floor(Math.random() * 10) + 1;
  return {
    type: 'arithmetic',
    generate: (len) => Array.from({ length: len }, (_, i) => start + diff * i),
    describe: () => `arithmetic: start=${start}, diff=${diff}`,
  };
}

function makeGeometric(): PatternRule {
  const start = Math.floor(Math.random() * 5) + 1;
  const ratio = Math.floor(Math.random() * 3) + 2;
  return {
    type: 'geometric',
    generate: (len) => Array.from({ length: len }, (_, i) => start * Math.pow(ratio, i)),
    describe: () => `geometric: start=${start}, ratio=${ratio}`,
  };
}

function makeFibonacci(): PatternRule {
  const a = Math.floor(Math.random() * 5) + 1;
  const b = Math.floor(Math.random() * 5) + 1;
  return {
    type: 'fibonacci',
    generate: (len) => {
      const seq = [a, b];
      for (let i = 2; i < len; i++) seq.push(seq[i - 1] + seq[i - 2]);
      return seq;
    },
    describe: () => `fibonacci-like: start=${a},${b}`,
  };
}

function makeModular(): PatternRule {
  const mod = Math.floor(Math.random() * 7) + 3;
  const mult = Math.floor(Math.random() * 5) + 2;
  return {
    type: 'modular',
    generate: (len) => Array.from({ length: len }, (_, i) => (i * mult) % mod),
    describe: () => `modular: (i*${mult}) mod ${mod}`,
  };
}

function makeComposite(): PatternRule {
  const base = Math.floor(Math.random() * 10);
  const linear = Math.floor(Math.random() * 5) + 1;
  const quad = Math.floor(Math.random() * 3) + 1;
  return {
    type: 'composite',
    generate: (len) => Array.from({ length: len }, (_, i) => base + linear * i + quad * i * i),
    describe: () => `composite: ${base} + ${linear}*i + ${quad}*i^2`,
  };
}

function makeAlternating(): PatternRule {
  const a0 = Math.floor(Math.random() * 10);
  const a1 = Math.floor(Math.random() * 10) + 10;
  const dA = Math.floor(Math.random() * 4) + 1;
  const dB = Math.floor(Math.random() * 4) + 1;
  return {
    type: 'alternating',
    generate: (len) => Array.from({ length: len }, (_, i) =>
      i % 2 === 0 ? a0 + Math.floor(i / 2) * dA : a1 + Math.floor(i / 2) * dB,
    ),
    describe: () => `alternating: evens=${a0}+${dA}*n, odds=${a1}+${dB}*n`,
  };
}

function isPrime(n: number): boolean {
  if (n < 2) return false;
  for (let i = 2; i * i <= n; i++) {
    if (n % i === 0) return false;
  }
  return true;
}

function makePrimeIndexed(): PatternRule {
  const base = Math.floor(Math.random() * 5) + 1;
  const primeVal = Math.floor(Math.random() * 5) + 5;
  const nonPrimeVal = Math.floor(Math.random() * 3) + 1;
  return {
    type: 'prime-indexed',
    generate: (len) => Array.from({ length: len }, (_, i) =>
      isPrime(i) ? base + i * primeVal : base + i * nonPrimeVal,
    ),
    describe: () => `prime-indexed: base=${base}, prime*${primeVal}, non-prime*${nonPrimeVal}`,
  };
}

// Adversarial mode state
let lastPatternPerformance = -1;

function generateRule(cycle: number): PatternRule {
  const easyTypes: (() => PatternRule)[] = [makeArithmetic, makeGeometric, makeFibonacci];
  const hardTypes: (() => PatternRule)[] = [makeModular, makeComposite, makeAlternating, makePrimeIndexed];

  // Adversarial mode: if last performance was perfect, force hard rules only
  if (lastPatternPerformance === 1.0) {
    return hardTypes[Math.floor(Math.random() * hardTypes.length)]();
  }

  const allTypes = [...easyTypes, ...hardTypes];
  return allTypes[Math.floor(Math.random() * allTypes.length)]();
}

// ─── Capability Flags ───────────────────────────────────────────────────────
// Strategies unlock analysis methods. Without strategies, the agent can only
// extrapolate from the last difference — the weakest possible heuristic.

interface PredictorCapabilities {
  ratioDetection: boolean;     // check for geometric patterns (constant ratios)
  secondOrder: boolean;        // compute second-order differences (quadratic)
  modularDetection: boolean;   // detect repeating cycles
  fibonacciCheck: boolean;     // check if each = sum of previous two
  alternatingCheck: boolean;   // check interleaved subsequences
}

function parsePredictorCapabilities(strategies: string[]): PredictorCapabilities {
  const all = strategies.join(' ').toLowerCase();
  return {
    ratioDetection: /ratio|geometric|multiply|division|quotient/.test(all),
    secondOrder: /second.?order|second.?diff|quadratic|acceleration|curvature/.test(all),
    modularDetection: /modular|mod|cycle|repeating|periodic|wrap/.test(all),
    fibonacciCheck: /fibonacci|sum.?of.?prev|add.?previous|recursive.?sum/.test(all),
    alternatingCheck: /alternating|interleav|even.?odd|two.?sub|split/.test(all),
  };
}

function predictWithStrategy(
  sequence: number[],
  strategies: string[],
): { prediction: number; confidence: number; reasoning: string } {
  const caps = parsePredictorCapabilities(strategies);

  // Compute first-order differences (always available)
  const diffs = sequence.slice(1).map((v, i) => v - sequence[i]);

  // Check constant difference (arithmetic) — always available
  if (diffs.every(d => d === diffs[0])) {
    return {
      prediction: sequence[sequence.length - 1] + diffs[0],
      confidence: 0.95,
      reasoning: 'Constant first-order difference (arithmetic)',
    };
  }

  // ── Capability-gated analysis methods ──

  // Ratio detection (geometric)
  if (caps.ratioDetection) {
    const ratios = sequence.slice(1).map((v, i) => v / sequence[i]);
    if (ratios.every(r => Math.abs(r - ratios[0]) < 0.01) && isFinite(ratios[0])) {
      return {
        prediction: Math.round(sequence[sequence.length - 1] * ratios[0]),
        confidence: 0.9,
        reasoning: `Constant ratio ${ratios[0].toFixed(2)} (geometric)`,
      };
    }
  }

  // Second-order differences (quadratic/composite)
  if (caps.secondOrder && diffs.length > 1) {
    const diffs2 = diffs.slice(1).map((v, i) => v - diffs[i]);
    if (diffs2.every(d => d === diffs2[0])) {
      const nextDiff = diffs[diffs.length - 1] + diffs2[0];
      return {
        prediction: sequence[sequence.length - 1] + nextDiff,
        confidence: 0.85,
        reasoning: `Constant second-order difference ${diffs2[0]} (quadratic)`,
      };
    }
  }

  // Fibonacci check
  if (caps.fibonacciCheck && sequence.length >= 3) {
    const isFib = sequence.slice(2).every((v, i) => v === sequence[i] + sequence[i + 1]);
    if (isFib) {
      return {
        prediction: sequence[sequence.length - 1] + sequence[sequence.length - 2],
        confidence: 0.9,
        reasoning: 'Each term = sum of previous two (fibonacci-like)',
      };
    }
  }

  // Modular/cycle detection
  if (caps.modularDetection && sequence.length > 4) {
    for (let period = 2; period <= Math.floor(sequence.length / 2); period++) {
      const isRepeating = sequence.slice(period).every((v, i) => v === sequence[i % period]);
      if (isRepeating) {
        return {
          prediction: sequence[sequence.length % period],
          confidence: 0.8,
          reasoning: `Repeating cycle with period ${period} (modular)`,
        };
      }
    }
  }

  // Alternating check
  if (caps.alternatingCheck && sequence.length >= 4) {
    const evens = sequence.filter((_, i) => i % 2 === 0);
    const odds = sequence.filter((_, i) => i % 2 === 1);
    const evenDiffs = evens.slice(1).map((v, i) => v - evens[i]);
    const oddDiffs = odds.slice(1).map((v, i) => v - odds[i]);

    if (evenDiffs.length > 0 && evenDiffs.every(d => d === evenDiffs[0]) &&
        oddDiffs.length > 0 && oddDiffs.every(d => d === oddDiffs[0])) {
      // Next index determines which subsequence
      const nextIdx = sequence.length;
      if (nextIdx % 2 === 0) {
        return {
          prediction: evens[evens.length - 1] + evenDiffs[0],
          confidence: 0.85,
          reasoning: `Alternating subsequences: evens diff=${evenDiffs[0]}, odds diff=${oddDiffs[0]}`,
        };
      } else {
        return {
          prediction: odds[odds.length - 1] + oddDiffs[0],
          confidence: 0.85,
          reasoning: `Alternating subsequences: evens diff=${evenDiffs[0]}, odds diff=${oddDiffs[0]}`,
        };
      }
    }
  }

  // ── Fallback: extrapolate from last difference (always available, weak) ──
  if (diffs.length > 0) {
    return {
      prediction: sequence[sequence.length - 1] + diffs[diffs.length - 1],
      confidence: 0.2,
      reasoning: 'Fallback: extrapolating last difference (no applicable strategy)',
    };
  }

  return {
    prediction: sequence[sequence.length - 1],
    confidence: 0.05,
    reasoning: 'No analysis possible — repeating last value',
  };
}

export async function runPatternTask(cycle: number, strategies: string[]): Promise<{
  performance: number;
  data: PatternMemory;
}> {
  const rule = generateRule(cycle);
  const len = CONFIG.tasks.patternMinLength +
    Math.floor(Math.random() * (CONFIG.tasks.patternMaxLength - CONFIG.tasks.patternMinLength));
  const fullSequence = rule.generate(len + 1);
  const visibleSequence = fullSequence.slice(0, len);
  const correctAnswer = fullSequence[len];

  // Always use heuristic predictor — Claude is the dreaming mind, not the solver
  const caps = parsePredictorCapabilities(strategies);
  const capList = Object.entries(caps).filter(([_, v]) => v).map(([k]) => k);
  console.log(`[Pattern] Rule: ${rule.describe()}, capabilities: [${capList.join(', ') || 'NONE — extrapolate only'}]`);

  const result = predictWithStrategy(visibleSequence, strategies);
  const { prediction, confidence, reasoning } = result;

  const correct = prediction === correctAnswer;
  const performance = correct ? 1.0 : 0.0;

  console.log(`[Pattern] ${correct ? 'CORRECT' : 'WRONG'} — predicted=${prediction}, actual=${correctAnswer}, reasoning="${reasoning}"`);

  // Update adversarial mode state
  lastPatternPerformance = performance;

  return {
    performance,
    data: {
      type: 'pattern',
      sequence: visibleSequence,
      prediction,
      correctAnswer,
      rule: rule.describe(),
      confidence,
      reasoning,
    },
  };
}
