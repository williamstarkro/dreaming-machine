import type { Memory, TaskType } from '../shared/types';
import { events } from '../shared/events';

export class MemoryStore {
  private memories: Memory[] = [];
  private maxMemories = 200;

  add(memory: Memory): void {
    this.memories.push(memory);
    events.emit('memory:add', memory);

    // Prune low-value old memories
    if (this.memories.length > this.maxMemories) {
      this.prune();
    }
  }

  getAll(): Memory[] {
    return [...this.memories];
  }

  getById(id: string): Memory | undefined {
    return this.memories.find(m => m.id === id);
  }

  getByCycle(cycle: number): Memory[] {
    return this.memories.filter(m => m.cycle === cycle);
  }

  getByTask(taskType: TaskType): Memory[] {
    return this.memories.filter(m => m.taskType === taskType);
  }

  getRecent(n: number): Memory[] {
    return this.memories.slice(-n);
  }

  /**
   * Weighted retrieval: prioritize high surprisal, recent, failed experiences
   */
  getWeighted(n: number): Memory[] {
    const now = Date.now();
    const scored = this.memories.map(m => {
      const recency = Math.exp(-(now - m.timestamp) / (60 * 60 * 1000)); // decay over 1 hour
      const failure = 1 - m.performance; // failures are more interesting
      const score = m.surprisal * 0.4 + failure * 0.35 + recency * 0.25;
      return { memory: m, score };
    });

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, n).map(s => s.memory);
  }

  /**
   * Get memories with high emotional valence (positive or negative extremes)
   */
  getEmotional(n: number): Memory[] {
    return [...this.memories]
      .sort((a, b) => Math.abs(b.emotionalValence) - Math.abs(a.emotionalValence))
      .slice(0, n);
  }

  /**
   * Get cross-task pairs for recombination
   */
  getCrossTaskPairs(): [Memory, Memory][] {
    const pairs: [Memory, Memory][] = [];
    const types: TaskType[] = ['maze', 'pattern', 'creative'];

    for (let i = 0; i < types.length; i++) {
      for (let j = i + 1; j < types.length; j++) {
        const a = this.getByTask(types[i]);
        const b = this.getByTask(types[j]);
        if (a.length > 0 && b.length > 0) {
          // Pick random pair
          const ma = a[Math.floor(Math.random() * a.length)];
          const mb = b[Math.floor(Math.random() * b.length)];
          pairs.push([ma, mb]);
        }
      }
    }
    return pairs;
  }

  getCount(): number {
    return this.memories.length;
  }

  private prune(): void {
    // Keep the most valuable memories
    const scored = this.memories.map(m => {
      const value = m.surprisal * 0.3 + (1 - m.performance) * 0.3 +
        Math.abs(m.emotionalValence) * 0.2 + (m.cycle / (m.cycle + 5)) * 0.2;
      return { memory: m, value };
    });
    scored.sort((a, b) => b.value - a.value);
    this.memories = scored.slice(0, this.maxMemories * 0.8).map(s => s.memory);
  }
}
