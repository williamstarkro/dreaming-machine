import type { Memory, TaskResult, AgentStrategy, TaskType } from '../shared/types';
import { CONFIG, runtime } from '../shared/config';
import { events } from '../shared/events';
import { runMazeTask } from './maze';
import { runPatternTask } from './pattern-match';
import { runCreativeTask } from './creative-writing';

let memoryCounter = 0;
function makeId(): string {
  return `mem_${Date.now()}_${memoryCounter++}`;
}

// ─── Strategy with Fitness ──────────────────────────────────────────────────
// Each strategy is tagged with a fitness score derived from performance deltas.
// High-fitness strategies are retained; low-fitness ones are pruned.
// This implements: Generate → Evaluate → Retain → Improve → Repeat

interface FitnessStrategy {
  directive: string;
  fitness: number;       // rolling average of performance delta when this strategy was active
  addedCycle: number;    // when this strategy was learned
  timesUsed: number;     // how many cycles it's been active
}

const MAX_STRATEGIES_PER_TASK = 8;

export class TaskEnvironment {
  private strategies: Record<TaskType, FitnessStrategy[]> = {
    maze: [],      // starts EMPTY — agent has no capabilities
    pattern: [],   // starts EMPTY — can only extrapolate last difference
    creative: [],  // starts EMPTY — Claude writes with no style directives
  };

  // Track performance before/after for fitness attribution
  private lastPerformance: Record<TaskType, number> = {
    maze: 0,
    pattern: 0,
    creative: 0,
  };

  getStrategies(): AgentStrategy {
    return {
      maze: this.strategies.maze.map(s => s.directive),
      pattern: this.strategies.pattern.map(s => s.directive),
      creative: this.strategies.creative.map(s => s.directive),
    };
  }

  getStrategyDetails(): Record<TaskType, FitnessStrategy[]> {
    return this.strategies;
  }

  updateStrategies(updates: { taskType: TaskType; newDirective: string }[]): void {
    for (const { taskType, newDirective } of updates) {
      const list = this.strategies[taskType];
      if (!list) continue;

      // Check for duplicates (fuzzy match on first 25 chars)
      const normalized = newDirective.toLowerCase().slice(0, 25);
      if (list.some(s => s.directive.toLowerCase().slice(0, 25) === normalized)) {
        continue;
      }

      // Add new strategy with neutral fitness
      list.push({
        directive: newDirective,
        fitness: 0,
        addedCycle: runtime.cycle,
        timesUsed: 0,
      });

      // If over max, prune the lowest-fitness strategy
      if (list.length > MAX_STRATEGIES_PER_TASK) {
        // Never prune strategies added this cycle (give them a chance)
        const prunable = list
          .map((s, i) => ({ ...s, index: i }))
          .filter(s => s.timesUsed > 0)
          .sort((a, b) => a.fitness - b.fitness);

        if (prunable.length > 0) {
          const toPrune = prunable[0];
          console.log(`[Strategy] Pruning low-fitness strategy for ${taskType}: "${toPrune.directive.slice(0, 40)}" (fitness: ${toPrune.fitness.toFixed(2)})`);
          list.splice(toPrune.index, 1);
        } else {
          // All strategies are new — just remove the oldest
          list.shift();
        }
      }
    }
  }

  // Called after each cycle to update fitness scores based on performance delta
  updateFitness(taskType: TaskType, currentPerformance: number): void {
    const delta = currentPerformance - this.lastPerformance[taskType];
    const list = this.strategies[taskType];

    for (const strategy of list) {
      // Rolling average fitness: blend current delta with historical
      strategy.timesUsed++;
      const alpha = 1 / strategy.timesUsed; // decreasing learning rate
      strategy.fitness = strategy.fitness * (1 - alpha) + delta * alpha;
    }

    this.lastPerformance[taskType] = currentPerformance;
  }

  async runAllTasks(cycle: number): Promise<TaskResult[]> {
    const results: TaskResult[] = [];

    // Maze task
    events.emit('task:start', { taskType: 'maze', cycle });
    const mazeStrategies = this.strategies.maze.map(s => s.directive);
    const mazeResult = await runMazeTask(cycle, mazeStrategies);
    const mazeMemory = this.createMemory('maze', cycle, mazeResult.performance, mazeResult.data);
    results.push({ taskType: 'maze', performance: mazeResult.performance, memory: mazeMemory });
    events.emit('task:complete', results[results.length - 1]);
    events.emit('task:visualize', { taskType: 'maze', data: mazeResult.data });
    this.updateFitness('maze', mazeResult.performance);

    // Small delay for visual pacing
    await delay(500);

    // Pattern task
    events.emit('task:start', { taskType: 'pattern', cycle });
    const patternStrategies = this.strategies.pattern.map(s => s.directive);
    const patternResult = await runPatternTask(cycle, patternStrategies);
    const patternMemory = this.createMemory('pattern', cycle, patternResult.performance, patternResult.data);
    results.push({ taskType: 'pattern', performance: patternResult.performance, memory: patternMemory });
    events.emit('task:complete', results[results.length - 1]);
    events.emit('task:visualize', { taskType: 'pattern', data: patternResult.data });
    this.updateFitness('pattern', patternResult.performance);

    await delay(500);

    // Creative writing task
    events.emit('task:start', { taskType: 'creative', cycle });
    const creativeStrategies = this.strategies.creative.map(s => s.directive);
    const creativeResult = await runCreativeTask(cycle, creativeStrategies);
    const creativeMemory = this.createMemory('creative', cycle, creativeResult.performance, creativeResult.data);
    results.push({ taskType: 'creative', performance: creativeResult.performance, memory: creativeMemory });
    events.emit('task:complete', results[results.length - 1]);
    events.emit('task:visualize', { taskType: 'creative', data: creativeResult.data });
    this.updateFitness('creative', creativeResult.performance);

    return results;
  }

  private createMemory(
    taskType: TaskType,
    cycle: number,
    performance: number,
    data: Memory['data'],
  ): Memory {
    const emotionalValence = performance > 0.7 ? 0.5 + Math.random() * 0.5
      : performance < 0.3 ? -0.5 - Math.random() * 0.5
      : (Math.random() - 0.5) * 0.6;

    const surprisal = performance < 0.5
      ? 0.5 + Math.random() * 0.5  // failures are surprising
      : Math.random() * 0.5;

    const activeStrategies = this.strategies[taskType].map(s => s.directive).join('; ');

    return {
      id: makeId(),
      cycle,
      taskType,
      timestamp: Date.now(),
      data,
      performance,
      emotionalValence,
      surprisal,
      strategyUsed: activeStrategies || '(none — no learned strategies yet)',
    };
  }
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
