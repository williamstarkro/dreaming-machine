import { events } from '../shared/events';
import { runtime } from '../shared/config';

export class Controls {
  private started = false;
  private onStartCallback: (() => void) | null = null;

  constructor() {
    this.bind();
  }

  onStart(cb: () => void): void {
    this.onStartCallback = cb;
  }

  private bind(): void {
    document.addEventListener('keydown', (e) => this.onKey(e));
    document.addEventListener('click', () => {
      if (!this.started) {
        this.started = true;
        this.onStartCallback?.();
        events.emit('input:start', undefined as never);
      }
    });
    document.addEventListener('mousemove', (e) => {
      events.emit('input:mousemove', {
        x: e.clientX / window.innerWidth,
        y: e.clientY / window.innerHeight,
      });
    });
  }

  private onKey(e: KeyboardEvent): void {
    switch (e.code) {
      case 'Space':
        e.preventDefault();
        if (!this.started) {
          this.started = true;
          this.onStartCallback?.();
          events.emit('input:start', undefined as never);
        } else {
          if (runtime.paused) {
            runtime.paused = false;
          } else {
            runtime.paused = true;
          }
          events.emit(runtime.paused ? 'input:pause' : 'input:start', undefined as never);
        }
        break;

      case 'Digit1':
        runtime.speed = 1;
        events.emit('input:speed', { multiplier: 1 });
        break;
      case 'Digit2':
        runtime.speed = 2;
        events.emit('input:speed', { multiplier: 2 });
        break;
      case 'Digit4':
        runtime.speed = 4;
        events.emit('input:speed', { multiplier: 4 });
        break;
      case 'Digit8':
        runtime.speed = 8;
        events.emit('input:speed', { multiplier: 8 });
        break;

      case 'KeyN':
        // Manual advance to next phase
        events.emit('input:start', undefined as never);
        break;

    }
  }
}
