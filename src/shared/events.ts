import type { Phase, DreamNarrative, DreamFragment, TaskResult, EmotionalState, StrategyUpdate, Memory } from './types';

type EventMap = {
  'phase:change': { from: Phase; to: Phase };
  'phase:transition': { from: Phase; to: Phase; progress: number };
  'cycle:start': { cycle: number };
  'cycle:complete': { cycle: number };

  'task:start': { taskType: string; cycle: number };
  'task:complete': TaskResult;
  'task:visualize': { taskType: string; data: unknown };

  'dream:start': { cycle: number };
  'dream:sources': { sources: { taskType: string; cycle: number; performance: number; snippet: string }[] };
  'dream:fragment': DreamFragment;
  'dream:narrative': DreamNarrative;
  'dream:word': { word: string; index: number; total: number };
  'dream:image': { url: string; prompt: string };
  'dream:insight': { moment: number; description: string };
  'dream:consolidation': StrategyUpdate[];
  'dream:complete': { cycle: number };

  'memory:add': Memory;
  'memory:distort': { memoryId: string; type: string };

  'emotion:update': EmotionalState;

  'input:start': void;
  'input:pause': void;
  'input:speed': { multiplier: number };
  'input:mousemove': { x: number; y: number };

  'performance:update': { cycle: number; taskType: string; before: number; after: number; delta: number };
};

type EventCallback<T> = (data: T) => void;

class EventEmitter {
  private listeners = new Map<string, Set<EventCallback<unknown>>>();

  on<K extends keyof EventMap>(event: K, callback: EventCallback<EventMap[K]>): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    const cb = callback as EventCallback<unknown>;
    this.listeners.get(event)!.add(cb);
    return () => this.listeners.get(event)?.delete(cb);
  }

  once<K extends keyof EventMap>(event: K, callback: EventCallback<EventMap[K]>): () => void {
    const unsub = this.on(event, (data) => {
      unsub();
      callback(data);
    });
    return unsub;
  }

  emit<K extends keyof EventMap>(event: K, data: EventMap[K]): void {
    this.listeners.get(event)?.forEach(cb => {
      try {
        cb(data);
      } catch (e) {
        console.error(`Event handler error [${event}]:`, e);
      }
    });
  }

  off<K extends keyof EventMap>(event: K, callback: EventCallback<EventMap[K]>): void {
    this.listeners.get(event)?.delete(callback as EventCallback<unknown>);
  }

  clear(): void {
    this.listeners.clear();
  }
}

export const events = new EventEmitter();
