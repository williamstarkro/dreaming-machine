import * as THREE from 'three';
import type { Scene } from './scene';
import type { DreamNarrative, DreamFragment, EmotionalState, CreativeMemory } from '../shared/types';
import type { ParticleSystem } from './particles';
import { TextParticles } from './text-particles';
import { ImageMesh } from './image-mesh';
import { events } from '../shared/events';

// Dream word categories that trigger particle impulses
const BURST_WORDS = new Set(['explode', 'scatter', 'dissolve', 'shatter', 'burst', 'expand', 'release', 'erupt', 'fragment', 'break', 'disperse', 'radiate']);
const CONVERGE_WORDS = new Set(['crystallize', 'converge', 'form', 'solidify', 'gather', 'focus', 'coalesce', 'merge', 'fuse', 'unite', 'condense', 'collapse']);
const SPIN_WORDS = new Set(['spiral', 'vortex', 'spin', 'orbit', 'revolve', 'swirl', 'whirl', 'tornado', 'cyclone', 'twist', 'helix', 'rotate']);

/**
 * Orchestrates all visual layers during REM phase.
 * Maps dream narrative + emotional arc → visual state changes.
 */
export class DreamVisualizer {
  private scene: Scene;
  textParticles: TextParticles;
  imageMesh: ImageMesh;

  private currentNarrative: DreamNarrative | null = null;
  private narrativeProgress = 0;
  private emotionalArcIndex = 0;
  private insightTriggered = new Set<number>();

  private dreamActive = false;
  private dreamTime = 0;
  private dreamDuration = 30; // seconds, matches REM duration

  // Visual seed state for tinting particles
  private activeVisualSeeds: string[] = [];
  private visualSeedColor: THREE.Color | null = null;

  // Reference to particle system for dream word impulses
  private particles: ParticleSystem | null = null;

  constructor(scene: Scene) {
    this.scene = scene;
    this.textParticles = new TextParticles(scene);
    this.imageMesh = new ImageMesh(scene);

    // Listen for dream events
    events.on('dream:narrative', (narrative) => {
      this.setNarrative(narrative);
    });

    events.on('dream:image', ({ url }) => {
      this.imageMesh.addImage(url);
    });

    // Memory archaeology: show source labels at REM entry
    events.on('dream:sources', ({ sources }) => {
      if (!this.dreamActive) return;
      // Display memory source tags as dim floating labels that drift toward center
      sources.forEach((source, i) => {
        const label = `${source.taskType} cycle ${source.cycle}`;
        const perfPct = (source.performance * 100).toFixed(0);
        const fullLabel = `${label} (${perfPct}%)`;

        // Stagger appearance over first 3 seconds
        setTimeout(() => {
          // Start at periphery
          const angle = (i / sources.length) * Math.PI * 2;
          const radius = 25;
          const startPos = new THREE.Vector3(
            Math.cos(angle) * radius,
            Math.sin(angle) * 5,
            -20 + Math.sin(angle) * 5,
          );
          this.textParticles.addWord(fullLabel, startPos);
        }, i * 600);
      });
    });

    // Visual seed effects from dream narrative
    events.on('dream:narrative', (narrative) => {
      this.applyVisualSeedEffects(narrative.text);
    });

    // Wire dream words to floating text in the 3D scene + particle impulses
    events.on('dream:word', ({ word, index, total }) => {
      // Position words along a 3D arc
      const t = total > 1 ? index / (total - 1) : 0.5;
      const angle = (t - 0.5) * Math.PI * 0.8; // arc spanning ~144 degrees
      const radius = 20;
      const x = Math.sin(angle) * radius;
      const y = Math.cos(angle) * 4 - 2; // gentle vertical curve
      const z = -15 + Math.cos(angle) * 5;
      this.textParticles.addWord(word, new THREE.Vector3(x, y, z));

      // Dream word → particle impulses
      if (this.particles) {
        const w = word.toLowerCase().replace(/[^a-z]/g, '');
        if (BURST_WORDS.has(w)) {
          this.particles.triggerBurst(0.7);
        } else if (CONVERGE_WORDS.has(w)) {
          this.particles.triggerConverge(0.7);
        } else if (SPIN_WORDS.has(w)) {
          this.particles.triggerSpin(0.6);
        }
      }
    });

    events.on('dream:insight', ({ moment }) => {
      this.triggerInsight(moment);
    });

    events.on('phase:change', ({ to }) => {
      if (to === 'REM') {
        this.dreamActive = true;
        this.dreamTime = 0;
        this.activeVisualSeeds = [];
        this.visualSeedColor = null;
      } else {
        this.dreamActive = false;
        // Gradual cleanup
        setTimeout(() => {
          this.textParticles.clear();
          this.imageMesh.clear();
        }, 3000);
      }
    });
  }

  private applyVisualSeedEffects(narrativeText: string): void {
    const lower = narrativeText.toLowerCase();

    // Detect visual themes and map to color tints
    const themes: { keywords: string[]; color: THREE.Color }[] = [
      { keywords: ['fire', 'flame', 'burn', 'ember', 'molten', 'heat'], color: new THREE.Color(1.0, 0.3, 0.05) },
      { keywords: ['ocean', 'wave', 'water', 'sea', 'flow', 'tide'], color: new THREE.Color(0.1, 0.4, 0.9) },
      { keywords: ['forest', 'tree', 'leaf', 'green', 'grow', 'vine'], color: new THREE.Color(0.1, 0.7, 0.3) },
      { keywords: ['star', 'constellation', 'cosmic', 'nebula', 'galaxy'], color: new THREE.Color(0.8, 0.6, 1.0) },
      { keywords: ['gold', 'light', 'sun', 'glow', 'radiant', 'bright'], color: new THREE.Color(1.0, 0.85, 0.3) },
      { keywords: ['ice', 'crystal', 'frost', 'frozen', 'glass'], color: new THREE.Color(0.7, 0.9, 1.0) },
      { keywords: ['shadow', 'dark', 'void', 'abyss', 'night'], color: new THREE.Color(0.15, 0.05, 0.25) },
    ];

    let bestMatch: { color: THREE.Color; count: number } | null = null;
    for (const theme of themes) {
      const count = theme.keywords.filter(k => lower.includes(k)).length;
      if (count > 0 && (!bestMatch || count > bestMatch.count)) {
        bestMatch = { color: theme.color, count };
      }
    }

    if (bestMatch) {
      this.visualSeedColor = bestMatch.color;
    }
  }

  setNarrative(narrative: DreamNarrative): void {
    this.currentNarrative = narrative;
    this.narrativeProgress = 0;
    this.emotionalArcIndex = 0;
    this.insightTriggered.clear();
  }

  update(dt: number, emotion: EmotionalState): void {
    this.textParticles.update(dt);
    this.imageMesh.update(dt);

    if (!this.dreamActive || !this.currentNarrative) return;

    this.dreamTime += dt;
    this.narrativeProgress = Math.min(this.dreamTime / this.dreamDuration, 1);

    // Check for insight moments
    for (const moment of this.currentNarrative.insightMoments) {
      if (this.narrativeProgress >= moment && !this.insightTriggered.has(moment)) {
        this.insightTriggered.add(moment);
        this.onInsightMoment();
      }
    }

    // Update emotional arc
    const arc = this.currentNarrative.emotionalArc;
    if (arc.length > 0) {
      const arcIndex = Math.floor(this.narrativeProgress * (arc.length - 1));
      if (arcIndex !== this.emotionalArcIndex) {
        this.emotionalArcIndex = arcIndex;
        const valence = arc[arcIndex];
        events.emit('emotion:update', {
          valence,
          arousal: Math.abs(valence) * 0.8 + 0.2,
          novelty: this.narrativeProgress * 0.5,
        });
      }
    }

    // Apply visual seed color tint to palette if active
    if (this.visualSeedColor && this.dreamActive) {
      const blend = Math.sin(this.dreamTime * 0.5) * 0.15 + 0.15; // subtle pulsing blend
      this.scene.palette.currentAccent.lerp(this.visualSeedColor, blend * dt);
    }
  }

  private onInsightMoment(): void {
    console.log('[DreamVisualizer] Insight moment!');

    // Add "insight" text
    this.textParticles.addWord('INSIGHT', new THREE.Vector3(0, 2, -10));

    // Surface a narrative sentence during the insight
    if (this.currentNarrative) {
      const sentences = this.currentNarrative.text.split(/[.!?]+/).filter(s => s.trim().length > 5);
      const sentenceIdx = Math.min(
        Math.floor(this.narrativeProgress * sentences.length),
        sentences.length - 1,
      );
      if (sentences[sentenceIdx]) {
        this.textParticles.addSentence(sentences[sentenceIdx].trim());
      }
    }

    // Trigger visual flash in particles
    events.emit('dream:insight', {
      moment: this.narrativeProgress,
      description: 'A moment of crystalline clarity within the dream',
    });
  }

  private triggerInsight(_moment: number): void {
    // This is called from the event system
    // Flash effect handled by particle system's uInsightFlash
  }

  setParticleSystem(particles: ParticleSystem): void {
    this.particles = particles;
  }

  getVisualSeedColor(): THREE.Color | null {
    return this.visualSeedColor;
  }

  getEmotionalState(): EmotionalState {
    if (!this.currentNarrative || !this.dreamActive) {
      return { valence: 0, arousal: 0.1, novelty: 0 };
    }

    const arc = this.currentNarrative.emotionalArc;
    const idx = Math.floor(this.narrativeProgress * (arc.length - 1));
    const valence = arc[Math.min(idx, arc.length - 1)] ?? 0;

    return {
      valence,
      arousal: Math.abs(valence) * 0.7 + 0.3,
      novelty: this.narrativeProgress,
    };
  }

  dispose(): void {
    this.textParticles.dispose();
    this.imageMesh.dispose();
  }
}
