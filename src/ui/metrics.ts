import { events } from '../shared/events';
import type { Evaluator } from '../agent/evaluator';

/**
 * Performance data rendered as subtle overlay text.
 * Numbers appear briefly on mouse movement, then fade.
 */
export class MetricsDisplay {
  private evaluator: Evaluator;
  private container: HTMLElement;
  private metricsEl!: HTMLElement;

  constructor(evaluator: Evaluator) {
    this.evaluator = evaluator;
    this.container = document.getElementById('overlay')!;
    this.build();
    this.bindEvents();
  }

  private build(): void {
    this.metricsEl = document.createElement('div');
    this.metricsEl.className = 'overlay-element';
    this.metricsEl.style.cssText = `
      position: fixed;
      top: 24px;
      right: 24px;
      font-size: 10px;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      text-align: right;
      opacity: 0;
      transition: opacity 1s ease;
      color: rgba(255, 255, 255, 0.4);
      line-height: 1.8;
    `;
    this.container.appendChild(this.metricsEl);
  }

  private bindEvents(): void {
    events.on('performance:update', ({ cycle, taskType, before, after, delta }) => {
      this.showImprovement(taskType, delta);
    });
  }

  update(): void {
    const latest = this.evaluator.getLatest();
    if (!latest) return;

    const cumulative = this.evaluator.getCumulativeImprovement();
    const history = this.evaluator.getHistory();

    let html = '';
    if (history.length > 0) {
      html += `<div>MAZE ${(latest.maze * 100).toFixed(0)}%</div>`;
      html += `<div>PATTERN ${(latest.pattern * 100).toFixed(0)}%</div>`;
      html += `<div>CREATIVE ${(latest.creative * 100).toFixed(0)}%</div>`;
      if (cumulative !== 0) {
        const sign = cumulative > 0 ? '+' : '';
        html += `<div style="margin-top: 8px; color: rgba(255, 220, 150, 0.5)">`;
        html += `GROWTH ${sign}${(cumulative * 100).toFixed(1)}%</div>`;
      }
    }
    this.metricsEl.innerHTML = html;
  }

  private showImprovement(taskType: string, delta: number): void {
    if (Math.abs(delta) < 0.01) return;

    const sign = delta > 0 ? '+' : '';
    const color = delta > 0 ? 'rgba(150, 255, 150, 0.6)' : 'rgba(255, 150, 150, 0.6)';

    const el = document.createElement('div');
    el.style.cssText = `
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      font-size: 16px;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: ${color};
      opacity: 0;
      transition: opacity 2s ease, transform 3s ease;
      pointer-events: none;
    `;
    el.textContent = `${taskType} ${sign}${(delta * 100).toFixed(0)}%`;
    this.container.appendChild(el);

    requestAnimationFrame(() => {
      el.style.opacity = '0.7';
      el.style.transform = 'translate(-50%, -70%)';
    });

    setTimeout(() => {
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 2000);
    }, 3000);
  }
}
