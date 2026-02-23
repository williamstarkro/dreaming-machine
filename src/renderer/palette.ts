import * as THREE from 'three';
import type { Phase, EmotionalState } from '../shared/types';
import { CONFIG } from '../shared/config';

const c = CONFIG.colors;

const phaseColors: Record<string, THREE.Color[]> = {
  IDLE: [new THREE.Color(c.deepSleep.r, c.deepSleep.g, c.deepSleep.b)],
  WAKE: [
    new THREE.Color(c.neutral.r, c.neutral.g, c.neutral.b),
    new THREE.Color(c.calm.r, c.calm.g, c.calm.b),
  ],
  DROWSY: [
    new THREE.Color(c.calm.r, c.calm.g, c.calm.b),
    new THREE.Color(c.deepSleep.r, c.deepSleep.g, c.deepSleep.b),
  ],
  REM: [
    new THREE.Color(c.wonder.r, c.wonder.g, c.wonder.b),
    new THREE.Color(c.euphoria.r, c.euphoria.g, c.euphoria.b),
    new THREE.Color(c.anxiety.r, c.anxiety.g, c.anxiety.b),
  ],
  WAKING: [
    new THREE.Color(c.deepSleep.r, c.deepSleep.g, c.deepSleep.b),
    new THREE.Color(c.insight.r, c.insight.g, c.insight.b),
  ],
};

const _tempColor = new THREE.Color();
const _targetColor = new THREE.Color();
const _hslTemp = { h: 0, s: 0, l: 0 };

export class Palette {
  currentPrimary = new THREE.Color(c.deepSleep.r, c.deepSleep.g, c.deepSleep.b);
  currentSecondary = new THREE.Color(c.deepSleep.r, c.deepSleep.g, c.deepSleep.b);
  currentAccent = new THREE.Color(c.neutral.r, c.neutral.g, c.neutral.b);
  currentBackground = new THREE.Color(0x000000);
  ambientIntensity = 0.1;

  // Growth factor: cumulative improvement shifts colors warmer/brighter
  private growthFactor = 0;
  // Cycle count for hue rotation
  private cycleCount = 0;

  private lerpSpeed = 0.008;

  update(phase: Phase, emotion: EmotionalState, _dt: number): void {
    const colors = phaseColors[phase] || phaseColors.IDLE;

    // Primary color from phase
    _targetColor.copy(colors[0]);

    // Modulate by emotion
    if (emotion.valence > 0.3) {
      _tempColor.set(c.insight.r, c.insight.g, c.insight.b);
      _targetColor.lerp(_tempColor, emotion.valence * 0.3);
    } else if (emotion.valence < -0.3) {
      _tempColor.set(c.anxiety.r, c.anxiety.g, c.anxiety.b);
      _targetColor.lerp(_tempColor, Math.abs(emotion.valence) * 0.3);
    }

    this.currentPrimary.lerp(_targetColor, this.lerpSpeed);

    // Growth: blend warmer/brighter as cumulative improvement increases
    // More aggressive: noticeable shift by cycle 3-4
    if (this.growthFactor > 0) {
      _tempColor.set(c.insight.r, c.insight.g, c.insight.b); // warm gold
      this.currentPrimary.lerp(_tempColor, this.growthFactor * 0.35);
    }

    // Hue rotation per cycle — prevents colors from being static
    if (this.cycleCount > 0) {
      this.currentPrimary.getHSL(_hslTemp);
      const hueShift = this.cycleCount * 0.03; // ~11 degrees per cycle
      _hslTemp.h = (_hslTemp.h + hueShift) % 1;
      _hslTemp.l = Math.min(1, _hslTemp.l + this.cycleCount * 0.01); // slightly brighter per cycle
      _tempColor.setHSL(_hslTemp.h, _hslTemp.s, _hslTemp.l);
      this.currentPrimary.lerp(_tempColor, this.lerpSpeed * 2);
    }

    // Secondary color
    if (colors.length > 1) {
      this.currentSecondary.lerp(colors[1], this.lerpSpeed);
    }

    // Growth also warms the secondary
    if (this.growthFactor > 0) {
      _tempColor.set(c.insight.r * 0.7, c.insight.g * 0.7, c.insight.b * 0.5);
      this.currentSecondary.lerp(_tempColor, this.growthFactor * 0.2);
    }

    // Accent from novelty/arousal
    if (emotion.arousal > 0.7) {
      _tempColor.set(c.euphoria.r, c.euphoria.g, c.euphoria.b);
    } else {
      _tempColor.set(c.neutral.r, c.neutral.g, c.neutral.b);
    }
    this.currentAccent.lerp(_tempColor, this.lerpSpeed);

    // Background brightness — slightly brighter with growth
    const bgBoost = this.growthFactor * 0.02;
    const targetBg = phase === 'REM' ? 0x020208 : phase === 'WAKE' ? 0x030310 : 0x010105;
    _tempColor.set(targetBg);
    _tempColor.r += bgBoost;
    _tempColor.g += bgBoost;
    _tempColor.b += bgBoost;
    this.currentBackground.lerp(_tempColor, this.lerpSpeed * 0.5);

    // Ambient intensity — increases slightly with growth
    const targetAmbient = (phase === 'REM' ? 0.25 : phase === 'WAKE' ? 0.15 : 0.05) + this.growthFactor * 0.1;
    this.ambientIntensity += (targetAmbient - this.ambientIntensity) * this.lerpSpeed;
  }

  getInsightColor(): THREE.Color {
    return new THREE.Color(c.insight.r, c.insight.g, c.insight.b);
  }

  setGrowthFactor(factor: number): void {
    // Clamp to 0-1, faster approach for more visible effect
    const target = Math.max(0, Math.min(1, factor));
    this.growthFactor += (target - this.growthFactor) * 0.01;
  }

  setCycleCount(count: number): void {
    this.cycleCount = count;
  }

  getPhaseHue(phase: Phase): number {
    const h = { IDLE: 0, WAKE: 0.6, DROWSY: 0.7, REM: 0.8, WAKING: 0.15 };
    return h[phase] ?? 0;
  }
}
