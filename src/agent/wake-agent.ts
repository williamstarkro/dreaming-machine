import { MemoryStore } from './memory-store';
import { TaskEnvironment } from '../tasks/task-environment';
import { events } from '../shared/events';
import type { TaskResult, StrategyUpdate } from '../shared/types';

export class WakeAgent {
  memoryStore: MemoryStore;
  taskEnv: TaskEnvironment;
  private lastResults: TaskResult[] = [];

  constructor(memoryStore: MemoryStore) {
    this.memoryStore = memoryStore;
    this.taskEnv = new TaskEnvironment();
  }

  async runWakePhase(cycle: number): Promise<TaskResult[]> {
    console.log(`[WakeAgent] Starting wake phase, cycle ${cycle}`);
    const results = await this.taskEnv.runAllTasks(cycle);

    // Store memories
    for (const result of results) {
      this.memoryStore.add(result.memory);
    }

    this.lastResults = results;

    const avgPerf = results.reduce((s, r) => s + r.performance, 0) / results.length;
    console.log(`[WakeAgent] Wake phase complete. Avg performance: ${(avgPerf * 100).toFixed(1)}%`);
    console.log(`  Maze: ${(results.find(r => r.taskType === 'maze')?.performance ?? 0 * 100).toFixed(1)}%`);
    console.log(`  Pattern: ${(results.find(r => r.taskType === 'pattern')?.performance ?? 0 * 100).toFixed(1)}%`);
    console.log(`  Creative: ${(results.find(r => r.taskType === 'creative')?.performance ?? 0 * 100).toFixed(1)}%`);

    return results;
  }

  applyStrategyUpdates(updates: StrategyUpdate[]): void {
    const mapped = updates.map(u => ({
      taskType: u.taskType,
      newDirective: u.newDirective,
    }));
    this.taskEnv.updateStrategies(mapped);
    console.log(`[WakeAgent] Applied ${updates.length} strategy updates from dreams`);
  }

  getLastResults(): TaskResult[] {
    return this.lastResults;
  }

  getStrategies() {
    return this.taskEnv.getStrategies();
  }
}
