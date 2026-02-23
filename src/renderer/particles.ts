// @ts-nocheck — Three.js WebGPU/TSL APIs lack full type definitions
import * as THREE from 'three';
import { PointsNodeMaterial, StorageBufferAttribute } from 'three/webgpu';
import {
  uniform,
  storage,
  instanceIndex,
  float,
  vec3,
  vec4,
  hash,
  sin,
  cos,
  mix,
  smoothstep,
  length,
  normalize,
  cross,
  If,
  Fn,
} from 'three/tsl';
import { CONFIG, runtime } from '../shared/config';
import type { Phase, EmotionalState } from '../shared/types';
import type { Scene } from './scene';

export class ParticleSystem {
  private mesh;
  private computeNode = null;

  // Uniforms
  private uTime = uniform(0);
  private uDeltaTime = uniform(0.016);
  private uPhase = uniform(0);
  private uTurbulence = uniform(CONFIG.particles.turbulence);
  private uFlowStrength = uniform(CONFIG.particles.flowStrength);
  private uColorPrimary = uniform(new THREE.Color(0x1a1a66));
  private uColorSecondary = uniform(new THREE.Color(0x0a0a33));
  private uColorAccent = uniform(new THREE.Color(0x4d3d80));
  private uInsightFlash = uniform(0);
  private uPhaseBlend = uniform(0);
  private uArousal = uniform(0);

  // Data-driven uniforms
  private uPerformance = uniform(0);       // 0-1: reduces turbulence (organized = smart)
  private uAttractorX = uniform(0);
  private uAttractorY = uniform(0);
  private uAttractorZ = uniform(0);
  private uAttractorStrength = uniform(0); // 0-1: pulls particles toward attractor point
  private uCycleProgress = uniform(0);     // cumulative improvement: strengthens centering
  private uCycleCount = uniform(0);        // completed cycles: increases base brightness

  // Strategy-driven visuals — learning shapes the particle field
  private uCoherence = uniform(0);         // 0-1: total strategies → organized flow vs chaos
  private uSpiralStrength = uniform(0);    // 0-1: fibonacci/modular → vortex/spiral force
  private uPulsePhase = uniform(0);        // continuous: breathing rhythm phase
  private uPulseRate = uniform(0);         // 0-2: backtrack → rhythmic expansion/contraction
  private uDriftX = uniform(0);            // directional drift: seekGoal → upward flow
  private uDriftY = uniform(0);
  private uDriftZ = uniform(0);
  private uStreamFactor = uniform(0);      // 0-1: trackVisited → coherent stream lines
  private uBurstForce = uniform(0);        // transient: dream word impulses (decays)
  private uConvergeForce = uniform(0);     // transient: dream word convergence (decays)
  private uSpinBoost = uniform(0);         // transient: dream word spin boost (decays)

  // Smooth targets for strategy visuals
  private targetCoherence = 0;
  private targetSpiralStrength = 0;
  private targetPulseRate = 0;
  private targetDrift = { x: 0, y: 0, z: 0 };
  private targetStreamFactor = 0;

  // Storage buffers
  private positionBuffer;
  private velocityBuffer;
  private colorBuffer;
  private lifeBuffer;

  private count;
  private scene;

  constructor(scene) {
    this.scene = scene;
    this.count = runtime.isWebGPU ? CONFIG.particles.count : CONFIG.particles.countFallback;
  }

  async init() {
    const count = this.count;

    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const colors = new Float32Array(count * 4);
    const lives = new Float32Array(count);

    const spread = 60;
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * spread;
      positions[i * 3 + 1] = (Math.random() - 0.5) * spread;
      positions[i * 3 + 2] = (Math.random() - 0.5) * spread;
      velocities[i * 3] = (Math.random() - 0.5) * 0.2;
      velocities[i * 3 + 1] = (Math.random() - 0.5) * 0.2;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.2;
      colors[i * 4] = 0.1;
      colors[i * 4 + 1] = 0.1;
      colors[i * 4 + 2] = 0.3;
      colors[i * 4 + 3] = Math.random();
      lives[i] = Math.random();
    }

    this.positionBuffer = new StorageBufferAttribute(positions, 3);
    this.velocityBuffer = new StorageBufferAttribute(velocities, 3);
    this.colorBuffer = new StorageBufferAttribute(colors, 4);
    this.lifeBuffer = new StorageBufferAttribute(lives, 1);

    this.buildCompute();
    this.buildMesh();

    this.scene.scene.add(this.mesh);
  }

  private buildCompute() {
    const posStorage = storage(this.positionBuffer, 'vec3', this.count);
    const velStorage = storage(this.velocityBuffer, 'vec3', this.count);
    const colorStorage = storage(this.colorBuffer, 'vec4', this.count);
    const lifeStorage = storage(this.lifeBuffer, 'float', this.count);

    const uTime = this.uTime;
    const uDT = this.uDeltaTime;
    const uTurb = this.uTurbulence;
    const uFlow = this.uFlowStrength;
    const uPrimary = this.uColorPrimary;
    const uSecondary = this.uColorSecondary;
    const uInsight = this.uInsightFlash;
    const uArousal = this.uArousal;
    const uPerf = this.uPerformance;
    const uAttrX = this.uAttractorX;
    const uAttrY = this.uAttractorY;
    const uAttrZ = this.uAttractorZ;
    const uAttrStr = this.uAttractorStrength;
    const uCycleProg = this.uCycleProgress;
    const uCycles = this.uCycleCount;

    // Strategy-driven uniforms
    const uCoherence = this.uCoherence;
    const uSpiral = this.uSpiralStrength;
    const uPulse = this.uPulsePhase;
    const uPulseRate = this.uPulseRate;
    const uDriftX = this.uDriftX;
    const uDriftY = this.uDriftY;
    const uDriftZ = this.uDriftZ;
    const uStream = this.uStreamFactor;
    const uBurst = this.uBurstForce;
    const uConverge = this.uConvergeForce;
    const uSpin = this.uSpinBoost;

    this.computeNode = Fn(() => {
      const idx = instanceIndex;
      const pos = posStorage.element(idx);
      const vel = velStorage.element(idx);
      const col = colorStorage.element(idx);
      const life = lifeStorage.element(idx);

      // Curl noise approximation for flow field
      // Coherence makes curl noise more structured (higher frequency, stronger)
      const noiseScale = float(0.04).sub(uCoherence.mul(0.015)); // tighter structure with coherence
      const p = pos.mul(noiseScale).add(uTime.mul(0.1));
      const curlX = sin(p.y.mul(2.1).add(p.z.mul(1.7))).mul(cos(p.z.mul(0.9)));
      const curlY = sin(p.z.mul(1.8).add(p.x.mul(2.3))).mul(cos(p.x.mul(1.1)));
      const curlZ = sin(p.x.mul(1.5).add(p.y.mul(2.0))).mul(cos(p.y.mul(1.3)));
      // Stream factor amplifies curl → particles follow field lines more strongly
      const curlMag = uFlow.add(uStream.mul(0.4));
      const curlForce = vec3(curlX, curlY, curlZ).mul(curlMag);

      // Turbulence — reduced by both performance AND coherence (learning = order)
      const turbReduction = uPerf.mul(0.6).add(uCoherence.mul(0.3));
      const turbScale = uTurb.mul(float(1).sub(turbReduction));
      const turbSeed = hash(idx.add(float(uTime.mul(100))));
      const turbForce = vec3(
        sin(turbSeed.mul(6.28)).mul(turbScale),
        cos(turbSeed.mul(6.28)).mul(turbScale),
        sin(turbSeed.mul(3.14)).mul(turbScale),
      );

      // Centering force — strengthened by cycle progress, modulated by pulse (breathing)
      const pulseModulator = sin(uPulse.mul(6.28)).mul(uPulseRate.mul(0.3)).add(1.0);
      const centerStrength = float(0.001).add(uCycleProg.mul(0.003)).mul(pulseModulator);
      const toCenter = pos.negate().mul(centerStrength);

      // Attractor force — pulls particles toward agent position (e.g. maze position)
      const attractorPos = vec3(uAttrX, uAttrY, uAttrZ);
      const toAttractor = attractorPos.sub(pos).mul(uAttrStr.mul(0.005));

      // Dream swirl — amplified by spiral strength (fibonacci/modular strategies)
      const radial = vec3(pos.x, float(0), pos.z);
      const swirlMag = float(0.003).add(uSpiral.mul(0.012)).add(uSpin.mul(0.02));
      const orbital = cross(normalize(radial.add(0.001)), vec3(0, 1, 0)).mul(swirlMag);

      // Spiral lift: spiral strategies add a helical vertical component
      const spiralLift = vec3(float(0), sin(length(radial).mul(0.3).add(uTime)).mul(uSpiral.mul(0.003)), float(0));

      // Directional drift from seekGoal strategy
      const driftForce = vec3(uDriftX, uDriftY, uDriftZ).mul(0.002);

      // Dream word impulses: burst pushes outward, converge pulls inward
      const radialDir = normalize(pos.add(0.001));
      const burstImpulse = radialDir.mul(uBurst.mul(0.05));
      const convergeImpulse = radialDir.negate().mul(uConverge.mul(0.04));

      const force = curlForce.add(turbForce).add(toCenter).add(orbital)
        .add(toAttractor).add(spiralLift).add(driftForce)
        .add(burstImpulse).add(convergeImpulse);

      // Update velocity with damping
      vel.assign(vel.mul(0.98).add(force.mul(uDT)));

      // Clamp speed
      const speed = length(vel);
      If(speed.greaterThan(CONFIG.particles.maxSpeed), () => {
        vel.assign(normalize(vel).mul(CONFIG.particles.maxSpeed));
      });

      // Update position
      pos.addAssign(vel.mul(uDT.mul(60)));

      // Life decay and respawn
      life.subAssign(float(CONFIG.particles.respawnRate).mul(uDT.mul(60)));

      If(life.lessThan(0), () => {
        const rng = hash(idx.add(float(uTime.mul(1000))));
        const rng2 = hash(idx.add(float(uTime.mul(1337))));
        const rng3 = hash(idx.add(float(uTime.mul(2047))));
        pos.assign(vec3(
          rng.sub(0.5).mul(60),
          rng2.sub(0.5).mul(60),
          rng3.sub(0.5).mul(60),
        ));
        vel.assign(vec3(0, 0, 0));
        life.assign(float(1));
      });

      // Respawn if too far
      If(length(pos).greaterThan(40), () => {
        pos.mulAssign(0.5);
        vel.mulAssign(-0.3);
      });

      // Color — cycle count increases base brightness (cycle 5 visibly brighter than cycle 1)
      const colorMix = hash(idx).mul(0.8).add(0.1);
      const baseColor = mix(uPrimary, uSecondary, colorMix);
      const cycleBrightness = float(1).add(uCycles.mul(0.06)); // +6% brightness per cycle
      const brightenedColor = baseColor.mul(cycleBrightness);
      const glowColor = mix(brightenedColor, vec3(1.0, 0.9, 0.5), uArousal.mul(speed.mul(0.5)));
      const flashColor = mix(glowColor, vec3(1.0, 0.85, 0.3), uInsight);

      const alpha = smoothstep(float(0), float(0.1), life).mul(
        smoothstep(float(0), float(0.3), speed.add(0.2)),
      );

      col.assign(vec4(flashColor, alpha));
    })().compute(this.count);
  }

  private buildMesh() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.positionBuffer);
    geometry.setAttribute('color', this.colorBuffer);

    const material = new PointsNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
      size: CONFIG.particles.baseSize,
    });

    const colorAttr = storage(this.colorBuffer, 'vec4', this.count);
    material.colorNode = colorAttr.element(instanceIndex).xyz;
    material.opacityNode = colorAttr.element(instanceIndex).w;

    this.mesh = new THREE.Points(geometry, material);
    this.mesh.frustumCulled = false;
  }

  update(dt, phase, emotion) {
    const time = this.scene.clock.elapsedTime;
    this.uTime.value = time;
    this.uDeltaTime.value = Math.min(dt, 0.05);

    const phaseMap = { IDLE: 0, WAKE: 1, DROWSY: 2, REM: 3, WAKING: 4 };
    const targetPhase = phaseMap[phase] ?? 0;
    this.uPhase.value += (targetPhase - this.uPhase.value) * 0.02;

    const turbTargets = { IDLE: 0.1, WAKE: 0.2, DROWSY: 0.4, REM: 0.8, WAKING: 0.3 };
    const turbTarget = turbTargets[phase] ?? 0.1;
    this.uTurbulence.value += (turbTarget - this.uTurbulence.value) * 0.01;

    const flowTargets = { IDLE: 0.2, WAKE: 0.4, DROWSY: 0.6, REM: 1.0, WAKING: 0.5 };
    const flowTarget = flowTargets[phase] ?? 0.2;
    this.uFlowStrength.value += (flowTarget - this.uFlowStrength.value) * 0.01;

    this.uColorPrimary.value.copy(this.scene.palette.currentPrimary);
    this.uColorSecondary.value.copy(this.scene.palette.currentSecondary);
    this.uArousal.value += (emotion.arousal - this.uArousal.value) * 0.02;

    this.uInsightFlash.value *= 0.95;

    // Smooth lerp strategy visuals toward targets
    this.uCoherence.value += (this.targetCoherence - this.uCoherence.value) * 0.005;
    this.uSpiralStrength.value += (this.targetSpiralStrength - this.uSpiralStrength.value) * 0.005;
    this.uPulseRate.value += (this.targetPulseRate - this.uPulseRate.value) * 0.01;
    this.uDriftX.value += (this.targetDrift.x - this.uDriftX.value) * 0.005;
    this.uDriftY.value += (this.targetDrift.y - this.uDriftY.value) * 0.005;
    this.uDriftZ.value += (this.targetDrift.z - this.uDriftZ.value) * 0.005;
    this.uStreamFactor.value += (this.targetStreamFactor - this.uStreamFactor.value) * 0.005;

    // Advance pulse phase
    this.uPulsePhase.value += dt * (0.2 + this.uPulseRate.value * 0.5);

    // Decay transient forces
    this.uBurstForce.value *= 0.92;
    this.uConvergeForce.value *= 0.92;
    this.uSpinBoost.value *= 0.95;
  }

  compute() {
    return this.computeNode;
  }

  setTaskData({ performance, attractorX, attractorY, attractorZ, attractorStrength }: {
    performance?: number;
    attractorX?: number;
    attractorY?: number;
    attractorZ?: number;
    attractorStrength?: number;
  }) {
    if (performance !== undefined) this.uPerformance.value = performance;
    if (attractorX !== undefined) this.uAttractorX.value = attractorX;
    if (attractorY !== undefined) this.uAttractorY.value = attractorY;
    if (attractorZ !== undefined) this.uAttractorZ.value = attractorZ;
    if (attractorStrength !== undefined) this.uAttractorStrength.value = attractorStrength;
  }

  setCycleProgress(progress: number) {
    // Smooth lerp toward target
    this.uCycleProgress.value += (progress - this.uCycleProgress.value) * 0.01;
  }

  setCycleCount(count: number) {
    this.uCycleCount.value = count;
  }

  triggerInsightFlash() {
    this.uInsightFlash.value = 1.0;
  }

  // Set strategy-driven visuals based on learned capabilities
  setStrategyVisuals(strategies: { maze: string[]; pattern: string[]; creative: string[] }) {
    const allStrats = [...strategies.maze, ...strategies.pattern, ...strategies.creative];
    const total = allStrats.length;
    const maxStrategies = 12;
    this.targetCoherence = Math.min(total / maxStrategies, 1);

    const mazeText = strategies.maze.join(' ').toLowerCase();
    const patternText = strategies.pattern.join(' ').toLowerCase();

    // seekGoal → gentle upward drift (particles flowing toward something)
    if (/toward goal|direction|closer|seek goal/.test(mazeText)) {
      this.targetDrift = { x: 0, y: 0.4, z: 0 };
    } else {
      this.targetDrift = { x: 0, y: 0, z: 0 };
    }

    // trackVisited → coherent stream lines (particles follow curl field)
    this.targetStreamFactor = /unvisited|explored|track explored/.test(mazeText) ? 0.6 : 0;

    // fibonacci/modular → spiral vortex
    this.targetSpiralStrength = /fibonacci|sum of prev|modular|cycle|repeating|periodic/.test(patternText) ? 0.5 : 0;

    // backtrack → breathing rhythm (retreat/advance pulsation)
    this.targetPulseRate = /backtrack|dead end|retreat/.test(mazeText) ? 1.0 : 0.1;

    // wallFollow → adds some spiral too (systematic exploration)
    if (/wall follow|hug|systematic/.test(mazeText)) {
      this.targetSpiralStrength = Math.max(this.targetSpiralStrength, 0.3);
    }

    // lookAhead → adds stream factor (deliberate movement)
    if (/look ahead|plan|corridor/.test(mazeText)) {
      this.targetStreamFactor = Math.max(this.targetStreamFactor, 0.4);
    }

    console.log(`[Particles] Strategy visuals: coherence=${this.targetCoherence.toFixed(2)}, spiral=${this.targetSpiralStrength.toFixed(2)}, pulse=${this.targetPulseRate.toFixed(2)}, stream=${this.targetStreamFactor.toFixed(2)}`);
  }

  // Dream word impulses — transient forces triggered by narrative
  triggerBurst(intensity = 1.0) {
    this.uBurstForce.value = intensity;
  }

  triggerConverge(intensity = 1.0) {
    this.uConvergeForce.value = intensity;
  }

  triggerSpin(intensity = 1.0) {
    this.uSpinBoost.value = intensity;
  }

  getCount() {
    return this.count;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.scene.scene.remove(this.mesh);
  }
}
