// @ts-nocheck
import * as THREE from 'three';
import type { Scene } from './scene';
import type { ParticleSystem } from './particles';
import type { Phase } from '../shared/types';
import { CONFIG } from '../shared/config';
import { events } from '../shared/events';

/**
 * Manages cinematic transitions between wake and dream states.
 * Controls camera movement, fog, and particle system behavior during transitions.
 */
export class Transitions {
  private scene: Scene;
  private particles: ParticleSystem;
  private transitioning = false;
  private transitionType: 'none' | 'fallAsleep' | 'deepDream' | 'insight' | 'wakeUp' = 'none';
  private transitionProgress = 0;

  constructor(scene: Scene, particles: ParticleSystem) {
    this.scene = scene;
    this.particles = particles;

    events.on('phase:change', ({ from, to }) => {
      this.onPhaseChange(from, to);
    });

    events.on('dream:insight', () => {
      this.triggerInsightFlash();
    });
  }

  private onPhaseChange(from: Phase, to: Phase): void {
    if (from === 'WAKE' && to === 'DROWSY') {
      this.startTransition('fallAsleep');
    } else if (from === 'DROWSY' && to === 'REM') {
      this.startTransition('deepDream');
    } else if (to === 'WAKING') {
      this.startTransition('wakeUp');
    }
  }

  private startTransition(type: typeof this.transitionType): void {
    this.transitioning = true;
    this.transitionType = type;
    this.transitionProgress = 0;
  }

  triggerInsightFlash(): void {
    this.particles.triggerInsightFlash();
    this.startTransition('insight');
  }

  update(dt: number): void {
    if (!this.transitioning) return;

    const durations: Record<string, number> = {
      fallAsleep: CONFIG.transitions.fallAsleep / 1000,
      deepDream: CONFIG.transitions.deepDreamEntry / 1000,
      insight: CONFIG.transitions.insightFlash / 1000,
      wakeUp: CONFIG.transitions.wakeUp / 1000,
    };

    const duration = durations[this.transitionType] ?? 3;
    this.transitionProgress += dt / duration;

    if (this.transitionProgress >= 1) {
      this.transitioning = false;
      this.transitionType = 'none';
      this.transitionProgress = 0;
      return;
    }

    const t = this.transitionProgress;

    switch (this.transitionType) {
      case 'fallAsleep':
        this.animateFallAsleep(t);
        break;
      case 'deepDream':
        this.animateDeepDream(t);
        break;
      case 'insight':
        this.animateInsight(t);
        break;
      case 'wakeUp':
        this.animateWakeUp(t);
        break;
    }
  }

  /**
   * Falling asleep: particles slow, colors shift warm→cool, camera pulls back
   */
  private animateFallAsleep(t: number): void {
    const ease = smoothstep(t);

    // Camera pulls back slowly
    const targetZ = CONFIG.camera.distance + 20 * ease;
    this.scene.camera.position.z += (targetZ - this.scene.camera.position.z) * 0.02;

    // Fog density increases
    if (this.scene.scene.fog instanceof THREE.FogExp2) {
      this.scene.scene.fog.density = 0.008 + ease * 0.005;
    }

    // Exposure dims
    this.scene.renderer.toneMappingExposure = 1.0 - ease * 0.3;
  }

  /**
   * Deep dream entry: explosion of particles, turbulence spikes, colors saturate
   */
  private animateDeepDream(t: number): void {
    const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    // Camera moves in
    const targetZ = CONFIG.camera.distance + 20 - 25 * ease;
    this.scene.camera.position.z += (targetZ - this.scene.camera.position.z) * 0.05;

    // Exposure brightens with the dream
    this.scene.renderer.toneMappingExposure = 0.7 + ease * 0.6;

    // Fog lifts
    if (this.scene.scene.fog instanceof THREE.FogExp2) {
      this.scene.scene.fog.density = 0.013 - ease * 0.008;
    }
  }

  /**
   * Insight flash: all particles rush inward, golden flash, crystalline structure
   */
  private animateInsight(t: number): void {
    if (t < 0.3) {
      // Converge phase
      this.scene.renderer.toneMappingExposure = 1.3 + t * 5;
    } else if (t < 0.5) {
      // Peak flash
      this.scene.renderer.toneMappingExposure = 3.0 - (t - 0.3) * 10;
    } else {
      // Settle
      this.scene.renderer.toneMappingExposure = 1.0 + (1 - t) * 0.3;
    }
  }

  /**
   * Waking up: dream imagery fades, particles re-organize, colors warm
   */
  private animateWakeUp(t: number): void {
    const ease = smoothstep(t);

    // Camera returns to default
    const targetZ = CONFIG.camera.distance;
    this.scene.camera.position.z += (targetZ - this.scene.camera.position.z) * 0.02;

    // Exposure normalizes
    this.scene.renderer.toneMappingExposure = 1.0 + (1 - ease) * 0.3;

    // Fog normalizes
    if (this.scene.scene.fog instanceof THREE.FogExp2) {
      this.scene.scene.fog.density = 0.005 + (1 - ease) * 0.005;
    }
  }
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}
