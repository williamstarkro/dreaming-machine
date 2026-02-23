import type { Phase } from '../shared/types';
import { CONFIG, runtime } from '../shared/config';
import { events } from '../shared/events';

const PHASE_ORDER: Phase[] = ['WAKE', 'DROWSY', 'REM', 'WAKING'];

export class SleepCycle {
  phase: Phase = 'IDLE';
  cycle = 0;
  private phaseStartTime = 0;
  private phaseElapsed = 0;
  private phaseIndex = 0;
  private running = false;

  start(): void {
    if (this.running) return;
    this.running = true;
    this.cycle = 1;
    runtime.cycle = 1;
    events.emit('cycle:start', { cycle: this.cycle });
    this.enterPhase('WAKE');
  }

  pause(): void {
    this.running = false;
  }

  resume(): void {
    this.running = true;
    this.phaseStartTime = performance.now() - this.phaseElapsed;
  }

  setSpeed(multiplier: number): void {
    runtime.speed = multiplier;
  }

  manualAdvance(): void {
    if (!this.running) return;
    this.advancePhase();
  }

  update(): void {
    if (!this.running || runtime.paused) return;

    const now = performance.now();
    this.phaseElapsed = (now - this.phaseStartTime) * runtime.speed;

    const duration = this.getPhaseDuration();

    // Emit transition progress
    const progress = Math.min(this.phaseElapsed / duration, 1);
    const nextPhase = this.getNextPhase();
    events.emit('phase:transition', {
      from: this.phase,
      to: nextPhase,
      progress,
    });

    if (this.phaseElapsed >= duration) {
      this.advancePhase();
    }
  }

  getPhaseProgress(): number {
    const duration = this.getPhaseDuration();
    return Math.min(this.phaseElapsed / duration, 1);
  }

  private getPhaseDuration(): number {
    const durations: Record<string, number> = {
      WAKE: CONFIG.cycle.wake,
      DROWSY: CONFIG.cycle.drowsy,
      REM: CONFIG.cycle.rem,
      WAKING: CONFIG.cycle.waking,
    };
    return durations[this.phase] ?? CONFIG.cycle.wake;
  }

  private getNextPhase(): Phase {
    const nextIndex = (this.phaseIndex + 1) % PHASE_ORDER.length;
    return PHASE_ORDER[nextIndex];
  }

  private advancePhase(): void {
    const oldPhase = this.phase;
    this.phaseIndex = (this.phaseIndex + 1) % PHASE_ORDER.length;

    // If we've wrapped back to WAKE, new cycle
    if (this.phaseIndex === 0) {
      events.emit('cycle:complete', { cycle: this.cycle });
      this.cycle++;
      runtime.cycle = this.cycle;
      events.emit('cycle:start', { cycle: this.cycle });
    }

    this.enterPhase(PHASE_ORDER[this.phaseIndex]);
    events.emit('phase:change', { from: oldPhase, to: this.phase });
  }

  private enterPhase(phase: Phase): void {
    this.phase = phase;
    runtime.currentPhase = phase;
    this.phaseStartTime = performance.now();
    this.phaseElapsed = 0;

    if (phase === 'REM') {
      events.emit('dream:start', { cycle: this.cycle });
    }
  }
}
