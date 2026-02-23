// @ts-nocheck — Three.js WebGPU/TSL post-processing APIs lack type definitions
import { PostProcessing as PP } from 'three/webgpu';
import { pass, uniform, screenUV, vec4, float, sin, smoothstep, length, Fn } from 'three/tsl';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
import { CONFIG } from '../shared/config';

export class PostProcessing {
  private postProcessing;
  private uBloomStrength = uniform(CONFIG.renderer.bloomStrength);
  private uVignetteIntensity = uniform(CONFIG.renderer.vignetteIntensity);
  private uGrainIntensity = uniform(CONFIG.renderer.filmGrain);
  private uTime = uniform(0);

  constructor(scene) {
    this.postProcessing = new PP(scene.renderer);

    const scenePass = pass(scene.scene, scene.camera);

    // Bloom
    const bloomPass = bloom(scenePass, this.uBloomStrength, CONFIG.renderer.bloomRadius, CONFIG.renderer.bloomThreshold);

    // Custom post: vignette + film grain
    const uVig = this.uVignetteIntensity;
    const uGrain = this.uGrainIntensity;
    const uT = this.uTime;

    const finalPass = Fn(() => {
      const uv = screenUV;

      // Vignette
      const dist = length(uv.sub(0.5)).mul(1.4);
      const vig = smoothstep(float(0.5), float(1.5), dist);
      const vigFactor = float(1).sub(vig.mul(uVig));

      // Film grain
      const grain = sin(uv.x.mul(1000).add(uv.y.mul(1000)).add(uT.mul(100))).mul(uGrain);

      return vec4(
        bloomPass.r.mul(vigFactor).add(grain),
        bloomPass.g.mul(vigFactor).add(grain),
        bloomPass.b.mul(vigFactor).add(grain),
        float(1),
      );
    })();

    this.postProcessing.outputNode = finalPass;
  }

  update(dt, phase) {
    this.uTime.value += dt;

    const bloomTargets = { IDLE: 0.3, WAKE: 0.6, DROWSY: 0.9, REM: 1.4, WAKING: 0.8 };
    const bloomTarget = bloomTargets[phase] ?? 0.3;
    this.uBloomStrength.value += (bloomTarget - this.uBloomStrength.value) * 0.01;

    const grainTargets = { IDLE: 0.02, WAKE: 0.03, DROWSY: 0.05, REM: 0.06, WAKING: 0.04 };
    const grainTarget = grainTargets[phase] ?? 0.02;
    this.uGrainIntensity.value += (grainTarget - this.uGrainIntensity.value) * 0.01;
  }

  render() {
    this.postProcessing.renderAsync();
  }

  dispose() {
    this.postProcessing.dispose();
  }
}
