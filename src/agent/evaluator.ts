import type { TaskType } from '../shared/types';
import { events } from '../shared/events';

interface CycleMetrics {
  cycle: number;
  maze: number;
  pattern: number;
  creative: number;
  average: number;
}

export class Evaluator {
  private history: CycleMetrics[] = [];

  record(cycle: number, taskType: TaskType, performance: number): void {
    let entry = this.history.find(h => h.cycle === cycle);
    if (!entry) {
      entry = { cycle, maze: 0, pattern: 0, creative: 0, average: 0 };
      this.history.push(entry);
    }
    entry[taskType] = performance;
    entry.average = (entry.maze + entry.pattern + entry.creative) / 3;
  }

  getImprovement(cycle: number): { maze: number; pattern: number; creative: number; overall: number } | null {
    if (cycle < 2 || this.history.length < 2) return null;

    const current = this.history.find(h => h.cycle === cycle);
    const previous = this.history.find(h => h.cycle === cycle - 1);
    if (!current || !previous) return null;

    const result = {
      maze: current.maze - previous.maze,
      pattern: current.pattern - previous.pattern,
      creative: current.creative - previous.creative,
      overall: current.average - previous.average,
    };

    // Emit performance updates
    for (const taskType of ['maze', 'pattern', 'creative'] as TaskType[]) {
      events.emit('performance:update', {
        cycle,
        taskType,
        before: previous[taskType],
        after: current[taskType],
        delta: result[taskType],
      });
    }

    return result;
  }

  getCumulativeImprovement(): number {
    if (this.history.length < 2) return 0;
    const first = this.history[0];
    const last = this.history[this.history.length - 1];
    return last.average - first.average;
  }

  getHistory(): CycleMetrics[] {
    return [...this.history];
  }

  getLatest(): CycleMetrics | null {
    return this.history[this.history.length - 1] ?? null;
  }
}
