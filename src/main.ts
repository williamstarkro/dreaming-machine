// @ts-nocheck — integrates WebGPU modules that lack full type definitions
import * as THREE from 'three';
import { Scene } from './renderer/scene';
import { ParticleSystem } from './renderer/particles';
import { PostProcessing } from './renderer/post-processing';
import { FlowField } from './renderer/flow-field';
import { DreamVisualizer } from './renderer/dream-visualizer';
import { WakeVisualizer } from './renderer/wake-visualizer';
import { Transitions } from './renderer/transitions';
import { SleepCycle } from './agent/sleep-cycle';
import { WakeAgent } from './agent/wake-agent';
import { DreamAgent } from './agent/dream-agent';
import { MemoryStore } from './agent/memory-store';
import { Evaluator } from './agent/evaluator';
import { Overlay } from './ui/overlay';
import { Controls } from './ui/controls';
import { MetricsDisplay } from './ui/metrics';
import { events } from './shared/events';
import { runtime } from './shared/config';
import type { EmotionalState, Phase, StrategyUpdate } from './shared/types';

class DreamingMachine {
  // Renderer
  private scene!: Scene;
  private particles!: ParticleSystem;
  private postProcessing!: PostProcessing;
  private flowField!: FlowField;
  private dreamVisualizer!: DreamVisualizer;
  private wakeVisualizer!: WakeVisualizer;
  private transitions!: Transitions;

  // Agent
  private sleepCycle!: SleepCycle;
  private wakeAgent!: WakeAgent;
  private dreamAgent!: DreamAgent;
  private memoryStore!: MemoryStore;
  private evaluator!: Evaluator;

  // UI
  private overlay!: Overlay;
  private controls!: Controls;
  private metrics!: MetricsDisplay;

  // State
  private emotion: EmotionalState = { valence: 0, arousal: 0.1, novelty: 0 };
  private running = false;
  private wakeTasksRunning = false;
  private dreamRunning = false;

  // Consolidation tracking
  private lastCycleMetrics: Map<string, number> = new Map();
  private pendingConsolidation: StrategyUpdate[] | null = null;
  private lastDreamNarrativeText = '';
  private currentCycleScores: Map<string, number> = new Map();

  async init(): Promise<void> {
    console.log('[DreamingMachine] Initializing...');

    // Canvas
    const canvas = document.getElementById('canvas') as HTMLCanvasElement;

    // Scene + renderer
    this.scene = new Scene(canvas);
    await this.scene.init();

    // Particle system
    this.particles = new ParticleSystem(this.scene);
    await this.particles.init();

    // Flow field
    this.flowField = new FlowField();

    // Post-processing
    this.postProcessing = new PostProcessing(this.scene);

    // Dream visualizer
    this.dreamVisualizer = new DreamVisualizer(this.scene);
    this.dreamVisualizer.setParticleSystem(this.particles);

    // Wake visualizer
    this.wakeVisualizer = new WakeVisualizer(this.scene);

    // Transitions
    this.transitions = new Transitions(this.scene, this.particles);

    // Agent systems
    this.memoryStore = new MemoryStore();
    this.wakeAgent = new WakeAgent(this.memoryStore);
    this.dreamAgent = new DreamAgent(this.memoryStore);
    this.sleepCycle = new SleepCycle();
    this.evaluator = new Evaluator();

    // UI
    this.overlay = new Overlay();
    this.controls = new Controls();
    this.metrics = new MetricsDisplay(this.evaluator);

    // Wire up events
    this.bindEvents();

    // Start render loop
    this.animate();

    console.log('[DreamingMachine] Ready. Press Space or click to begin.');
  }

  private bindEvents(): void {
    // Start trigger
    this.controls.onStart(() => this.start());

    // Phase changes drive agent behavior
    events.on('phase:change', async ({ from, to }) => {
      console.log(`[Phase] ${from} → ${to}`);

      if (to === 'WAKE' && !this.wakeTasksRunning) {
        this.runWakePhase();
      }

      if (to === 'REM' && !this.dreamRunning) {
        this.runDreamPhase();
      }

      // On WAKING phase: show consolidation overlay with strategy updates + performance deltas
      if (to === 'WAKING' && this.pendingConsolidation) {
        const metrics: { taskType: string; before: number; after: number }[] = [];
        for (const [taskType, afterScore] of this.currentCycleScores) {
          const before = this.lastCycleMetrics.get(taskType) ?? 0;
          metrics.push({ taskType, before, after: afterScore });
        }

        // Extract a dream insight quote from the last narrative
        const dreamInsight = this.lastDreamNarrativeText
          ? this.lastDreamNarrativeText.split(/[.!?]+/).filter(s => s.trim().length > 10)[0]?.trim()
          : undefined;

        this.overlay.showConsolidation({
          updates: this.pendingConsolidation,
          metrics,
          dreamInsight,
        });

        // Update last cycle metrics for next delta comparison
        for (const [taskType, score] of this.currentCycleScores) {
          this.lastCycleMetrics.set(taskType, score);
        }

        this.pendingConsolidation = null;
      }
    });

    // Emotion updates
    events.on('emotion:update', (emotion) => {
      this.emotion = emotion;
    });

    // Dream insights trigger particle flash + audio
    events.on('dream:insight', () => {
      this.particles.triggerInsightFlash();
    });

    // Capture dream narrative text for consolidation overlay
    events.on('dream:narrative', (narrative) => {
      this.lastDreamNarrativeText = narrative.text;
    });

    // Task completion → drive particles with performance data + track scores
    events.on('task:complete', ({ taskType, performance }) => {
      this.particles.setTaskData({ performance });
      this.currentCycleScores.set(taskType, performance);
    });

    // Maze visualization → set attractor at agent's maze position
    events.on('task:visualize', ({ taskType, data }) => {
      if (taskType === 'maze') {
        const mazeData = data as { path?: [number, number][]; size?: number };
        if (mazeData.path && mazeData.path.length > 0 && mazeData.size) {
          // Map maze position to 3D space (-20 to 20 range)
          const lastPos = mazeData.path[mazeData.path.length - 1];
          const scale = 40 / mazeData.size;
          this.particles.setTaskData({
            attractorX: (lastPos[0] - mazeData.size / 2) * scale,
            attractorY: 0,
            attractorZ: (lastPos[1] - mazeData.size / 2) * scale,
            attractorStrength: 0.5,
          });
          // Fade attractor after 3 seconds
          setTimeout(() => {
            this.particles.setTaskData({ attractorStrength: 0 });
          }, 3000);
        }
      }
    });

    // Performance improvement → floating text particles
    events.on('performance:update', ({ taskType, delta }) => {
      if (delta > 0.01) {
        const sign = '+';
        const pct = (delta * 100).toFixed(0);
        const text = `${taskType} ${sign}${pct}%`;
        this.dreamVisualizer.textParticles.addWord(
          text,
          new THREE.Vector3(
            (Math.random() - 0.5) * 20,
            5 + Math.random() * 5,
            -10 + Math.random() * 5,
          ),
        );
      }
    });

    // Dream consolidation → store for WAKING overlay + show strategy insight text + update particle visuals
    events.on('dream:consolidation', (updates) => {
      this.pendingConsolidation = updates;

      updates.forEach((update, i) => {
        setTimeout(() => {
          this.dreamVisualizer.textParticles.addSentence(
            update.newDirective.slice(0, 60),
            150,
          );
          // Flash particles on each strategy reveal
          this.particles.triggerInsightFlash();
        }, i * 2000);
      });

      // Update particle strategy visuals with current strategy state
      const strategies = this.wakeAgent.getStrategies();
      if (strategies) {
        this.particles.setStrategyVisuals(strategies);
      }
    });

    // Speed control
    events.on('input:speed', ({ multiplier }) => {
      this.overlay.updateSpeed(multiplier);
    });

    // Keyboard N for manual advance
    document.addEventListener('keydown', (e) => {
      if (e.code === 'KeyN' && this.running) {
        this.sleepCycle.manualAdvance();
      }
    });
  }

  private async start(): Promise<void> {
    if (this.running) return;
    this.running = true;

    this.overlay.onStart();
    this.sleepCycle.start();
    this.runWakePhase();

    console.log('[DreamingMachine] Started!');
  }

  private async runWakePhase(): Promise<void> {
    if (this.wakeTasksRunning) return;
    this.wakeTasksRunning = true;

    const cycle = this.sleepCycle.cycle;
    console.log(`[Wake] Running tasks for cycle ${cycle}`);

    // Reset current cycle scores
    this.currentCycleScores.clear();

    // Update particle visuals with current learned strategies
    const strategies = this.wakeAgent.getStrategies();
    if (strategies) {
      this.particles.setStrategyVisuals(strategies);
    }

    try {
      // Set awake emotion
      this.emotion = { valence: 0.1, arousal: 0.3, novelty: 0.2 };
      events.emit('emotion:update', this.emotion);

      const results = await this.wakeAgent.runWakePhase(cycle);

      // Record performance
      for (const r of results) {
        this.evaluator.record(cycle, r.taskType, r.performance);
      }

      // Update emotion based on performance
      const avgPerf = results.reduce((s, r) => s + r.performance, 0) / results.length;
      this.emotion = {
        valence: avgPerf * 2 - 1, // 0→-1, 1→+1
        arousal: 0.3 + avgPerf * 0.3,
        novelty: 0.2,
      };
      events.emit('emotion:update', this.emotion);

      // Record cycle for timeline
      const taskScores: Record<string, number> = {};
      for (const r of results) {
        taskScores[r.taskType] = r.performance;
      }
      this.overlay.addCycleRecord({
        cycle,
        avgPerformance: avgPerf,
        taskScores,
      });

      // Check improvement
      const improvement = this.evaluator.getImprovement(cycle);
      if (improvement) {
        console.log(`[Improvement] Overall: ${(improvement.overall * 100).toFixed(1)}%`);
      }
    } catch (e) {
      console.error('[Wake] Error running tasks:', e);
    }

    this.wakeTasksRunning = false;
  }

  private async runDreamPhase(): Promise<void> {
    if (this.dreamRunning) return;
    this.dreamRunning = true;

    const cycle = this.sleepCycle.cycle;
    console.log(`[Dream] Starting dream for cycle ${cycle}`);

    try {
      // Set dreaming emotion
      this.emotion = { valence: 0, arousal: 0.5, novelty: 0.5 };
      events.emit('emotion:update', this.emotion);

      const dreamSequence = await this.dreamAgent.runDreamPhase(cycle);

      // Apply strategy updates to wake agent
      if (dreamSequence.strategyUpdates.length > 0) {
        this.wakeAgent.applyStrategyUpdates(dreamSequence.strategyUpdates);
        events.emit('dream:consolidation', dreamSequence.strategyUpdates);
      }

      console.log(`[Dream] Complete. ${dreamSequence.strategyUpdates.length} strategy updates.`);
    } catch (e) {
      console.error('[Dream] Error:', e);
    }

    this.dreamRunning = false;
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);

    if (runtime.paused) return;

    // Update sleep cycle
    this.sleepCycle.update();
    const phase = this.sleepCycle.phase;

    // Update scene (camera, palette, background)
    const dt = this.scene.update(phase, this.emotion);

    // Update flow field
    this.flowField.update(dt, phase);

    // Feed cumulative improvement to particles + palette
    const cumulativeImprovement = this.evaluator.getCumulativeImprovement();
    this.particles.setCycleProgress(Math.max(0, cumulativeImprovement));
    this.scene.palette.setGrowthFactor(Math.max(0, cumulativeImprovement));

    // Feed cycle count to particles + palette for brightness/hue evolution
    const cycleCount = this.sleepCycle.cycle;
    this.particles.setCycleCount(cycleCount);
    this.scene.palette.setCycleCount(cycleCount);

    // Update particles
    this.particles.update(dt, phase, this.emotion);

    // Update dream visualizer
    this.dreamVisualizer.update(dt, this.emotion);

    // Update wake visualizer
    this.wakeVisualizer.update(dt);

    // Update transitions
    this.transitions.update(dt);

    // Update post-processing
    this.postProcessing.update(dt, phase);

    // Update UI
    this.overlay.updatePhase(phase, this.sleepCycle.cycle);
    this.metrics.update();

    // Compute particles (GPU)
    const computeNode = this.particles.compute();
    if (computeNode) {
      this.scene.renderer.computeAsync(computeNode);
    }

    // Render with post-processing
    this.postProcessing.render();
  };
}

// Boot
const machine = new DreamingMachine();
machine.init().catch(err => {
  console.error('Failed to initialize Dreaming Machine:', err);
  document.body.innerHTML = `
    <div style="color: white; font-family: monospace; padding: 40px; text-align: center;">
      <h2>Dreaming Machine</h2>
      <p>Failed to initialize. WebGPU or WebGL2 required.</p>
      <p style="opacity: 0.5; font-size: 12px;">${err?.message ?? err}</p>
    </div>
  `;
});
