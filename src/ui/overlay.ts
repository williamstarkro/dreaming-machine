import type { Phase, StrategyUpdate } from '../shared/types';
import { CONFIG } from '../shared/config';
import { events } from '../shared/events';

interface CycleRecord {
  cycle: number;
  avgPerformance: number;
  taskScores: Record<string, number>;
}

interface ConsolidationData {
  updates: StrategyUpdate[];
  metrics: { taskType: string; before: number; after: number }[];
  dreamInsight?: string;
}

export class Overlay {
  private container: HTMLElement;
  private phaseEl!: HTMLElement;
  private cycleEl!: HTMLElement;
  private startPrompt!: HTMLElement;
  private dreamTextEl!: HTMLElement;
  private consolidationEl!: HTMLElement;
  private timelineEl!: HTMLElement;
  private hudVisible = true;
  private fadeTimer: number | null = null;
  private started = false;

  // Cycle timeline data
  private cycleHistory: CycleRecord[] = [];

  constructor() {
    this.container = document.getElementById('overlay')!;
    this.build();
    this.bindEvents();
  }

  private build(): void {
    this.container.innerHTML = `
      <div class="hud-bottom-left overlay-element">
        <div class="phase-indicator" id="phase-indicator">IDLE</div>
        <div class="cycle-count" id="cycle-count">CYCLE 0</div>
      </div>
      <div class="hud-bottom-right overlay-element">
        <div class="cycle-count" id="speed-indicator">1x</div>
      </div>
      <div class="hud-center overlay-element">
        <div class="start-prompt" id="start-prompt">PRESS SPACE OR CLICK TO BEGIN</div>
      </div>
      <div class="dream-text" id="dream-text"></div>
      <div class="consolidation-overlay" id="consolidation-overlay"></div>
      <div class="cycle-timeline" id="cycle-timeline"></div>
    `;

    this.phaseEl = document.getElementById('phase-indicator')!;
    this.cycleEl = document.getElementById('cycle-count')!;
    this.startPrompt = document.getElementById('start-prompt')!;
    this.dreamTextEl = document.getElementById('dream-text')!;
    this.consolidationEl = document.getElementById('consolidation-overlay')!;
    this.timelineEl = document.getElementById('cycle-timeline')!;

    // Style the consolidation overlay
    Object.assign(this.consolidationEl.style, {
      position: 'fixed',
      left: '24px',
      top: '50%',
      transform: 'translateY(-50%)',
      background: 'rgba(0, 0, 0, 0.75)',
      borderLeft: '2px solid rgba(255, 200, 50, 0.4)',
      padding: '16px 20px',
      fontFamily: '"SF Mono", "Fira Code", "Cascadia Code", monospace',
      fontSize: '13px',
      lineHeight: '1.6',
      color: 'rgba(255, 255, 255, 0.8)',
      maxWidth: '380px',
      pointerEvents: 'none',
      opacity: '0',
      transition: 'opacity 1s ease-in-out',
      zIndex: '100',
      borderRadius: '0 4px 4px 0',
    });

    // Style the cycle timeline
    Object.assign(this.timelineEl.style, {
      position: 'fixed',
      bottom: '12px',
      left: '50%',
      transform: 'translateX(-50%)',
      display: 'flex',
      gap: '8px',
      alignItems: 'center',
      pointerEvents: 'none',
      opacity: '0.6',
      transition: 'opacity 0.5s',
      zIndex: '100',
    });
  }

  private bindEvents(): void {
    document.addEventListener('mousemove', () => this.showHud());
    document.addEventListener('keydown', () => this.showHud());

    events.on('dream:word', ({ word, index, total }) => {
      if (index === 0) this.dreamTextEl.textContent = '';
      this.dreamTextEl.textContent += word + ' ';
      this.dreamTextEl.style.opacity = '0.6';
      if (index >= total - 1) {
        setTimeout(() => {
          this.dreamTextEl.style.opacity = '0';
        }, 3000);
      }
    });
  }

  onStart(): void {
    this.started = true;
    this.startPrompt.style.display = 'none';
  }

  updatePhase(phase: Phase, cycle: number): void {
    const phaseLabels: Record<string, string> = {
      IDLE: 'IDLE',
      WAKE: 'AWAKE',
      DROWSY: 'FALLING ASLEEP',
      REM: 'DREAMING',
      WAKING: 'WAKING UP',
    };
    this.phaseEl.textContent = phaseLabels[phase] ?? phase;
    this.cycleEl.textContent = `CYCLE ${cycle}`;

    // Phase-specific opacity
    if (phase === 'REM') {
      this.phaseEl.style.opacity = '0.6';
    } else {
      this.phaseEl.style.opacity = '0.4';
    }
  }

  updateSpeed(speed: number): void {
    const el = document.getElementById('speed-indicator');
    if (el) el.textContent = `${speed}x`;
  }

  showDreamText(text: string): void {
    this.dreamTextEl.textContent = text;
    this.dreamTextEl.style.opacity = '0.6';
    setTimeout(() => {
      this.dreamTextEl.style.opacity = '0';
    }, 5000);
  }

  /**
   * Show consolidation overlay during WAKING phase.
   * Displays strategy diffs, performance deltas, and a dream insight quote.
   */
  showConsolidation(data: ConsolidationData): void {
    let html = '';

    // Performance deltas
    if (data.metrics.length > 0) {
      html += '<div style="margin-bottom: 10px;">';
      for (const m of data.metrics) {
        const delta = m.after - m.before;
        const deltaStr = delta >= 0 ? `+${(delta * 100).toFixed(0)}%` : `${(delta * 100).toFixed(0)}%`;
        const color = delta >= 0 ? '#6f6' : '#f66';
        html += `<div><span style="color: rgba(255,255,255,0.5);">${m.taskType.toUpperCase()}</span> <span style="color: rgba(255,255,255,0.7);">${(m.before * 100).toFixed(0)}%</span> → <span style="color: rgba(255,255,255,0.9);">${(m.after * 100).toFixed(0)}%</span> <span style="color: ${color};">(${deltaStr})</span></div>`;
      }
      html += '</div>';
    }

    // Strategy updates
    if (data.updates.length > 0) {
      html += '<div style="border-top: 1px solid rgba(255,200,50,0.2); padding-top: 8px; margin-top: 4px;">';
      for (const u of data.updates) {
        html += `<div style="margin-bottom: 4px;"><span style="color: rgba(255,200,50,0.7);">${u.taskType.toUpperCase()}:</span> <span style="color: rgba(255,255,255,0.7);">+${u.newDirective.slice(0, 55)}</span></div>`;
      }
      html += '</div>';
    }

    // Dream insight quote
    if (data.dreamInsight) {
      html += `<div style="margin-top: 8px; font-style: italic; color: rgba(200,180,255,0.6); font-size: 11px;">"${data.dreamInsight.slice(0, 80)}"</div>`;
    }

    if (!html) return;

    this.consolidationEl.innerHTML = html;

    // Fade in over 1s, hold 4s, fade out over 1s
    this.consolidationEl.style.transition = 'opacity 1s ease-in-out';
    this.consolidationEl.style.opacity = '1';

    setTimeout(() => {
      this.consolidationEl.style.opacity = '0';
    }, 5000); // 1s fade in + 4s hold
  }

  /**
   * Record a completed cycle for the timeline display.
   */
  addCycleRecord(record: CycleRecord): void {
    this.cycleHistory.push(record);
    this.renderTimeline();
  }

  private renderTimeline(): void {
    this.timelineEl.innerHTML = '';

    for (let i = 0; i < this.cycleHistory.length; i++) {
      const record = this.cycleHistory[i];
      const dot = document.createElement('div');
      const isLatest = i === this.cycleHistory.length - 1;

      // Color from red (0%) → yellow (50%) → green (100%)
      const perf = record.avgPerformance;
      const r = perf < 0.5 ? 255 : Math.round(255 * (1 - (perf - 0.5) * 2));
      const g = perf < 0.5 ? Math.round(255 * perf * 2) : 255;
      const color = `rgb(${r}, ${g}, 50)`;

      Object.assign(dot.style, {
        width: isLatest ? '10px' : '8px',
        height: isLatest ? '10px' : '8px',
        borderRadius: '50%',
        backgroundColor: color,
        opacity: isLatest ? '1' : '0.7',
        transition: 'all 0.3s',
        boxShadow: isLatest ? `0 0 8px ${color}` : 'none',
      });

      // Pulsing animation for current cycle
      if (isLatest) {
        dot.style.animation = 'pulse-dot 2s ease-in-out infinite';
      }

      // Tooltip with per-task scores
      dot.title = `Cycle ${record.cycle}: ${(perf * 100).toFixed(0)}% avg\n${
        Object.entries(record.taskScores)
          .map(([t, s]) => `  ${t}: ${(s * 100).toFixed(0)}%`)
          .join('\n')
      }`;
      dot.style.pointerEvents = 'auto';
      dot.style.cursor = 'default';

      this.timelineEl.appendChild(dot);
    }

    // Add pulse animation if not already present
    if (!document.getElementById('pulse-dot-style')) {
      const style = document.createElement('style');
      style.id = 'pulse-dot-style';
      style.textContent = `
        @keyframes pulse-dot {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.4); }
        }
      `;
      document.head.appendChild(style);
    }
  }

  private showHud(): void {
    if (!this.started) return;
    if (this.fadeTimer !== null) clearTimeout(this.fadeTimer);

    const els = this.container.querySelectorAll('.overlay-element');
    els.forEach(el => {
      (el as HTMLElement).style.opacity = '1';
    });
    this.hudVisible = true;

    this.fadeTimer = window.setTimeout(() => {
      els.forEach(el => {
        (el as HTMLElement).style.opacity = '0';
      });
      this.hudVisible = false;
    }, CONFIG.overlay.fadeOutDelay);
  }
}
