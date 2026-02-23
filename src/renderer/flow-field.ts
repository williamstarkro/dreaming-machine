import * as THREE from 'three';
import { CONFIG } from '../shared/config';
import type { Phase } from '../shared/types';

export class FlowField {
  turbulence: number = CONFIG.flowField.noiseScale;
  speed: number = CONFIG.flowField.noiseSpeed;
  time = 0;

  private targetTurbulence: number = CONFIG.flowField.noiseScale;
  private targetSpeed: number = CONFIG.flowField.noiseSpeed;

  update(dt: number, phase: Phase): void {
    this.time += dt;

    switch (phase) {
      case 'WAKE':
        this.targetTurbulence = 0.003;
        this.targetSpeed = 0.0002;
        break;
      case 'DROWSY':
        this.targetTurbulence = 0.005;
        this.targetSpeed = 0.0004;
        break;
      case 'REM':
        this.targetTurbulence = 0.008;
        this.targetSpeed = 0.0008;
        break;
      case 'WAKING':
        this.targetTurbulence = 0.004;
        this.targetSpeed = 0.0003;
        break;
      default:
        this.targetTurbulence = 0.002;
        this.targetSpeed = 0.0001;
    }

    this.turbulence += (this.targetTurbulence - this.turbulence) * 0.01;
    this.speed += (this.targetSpeed - this.speed) * 0.01;
  }

  sample(x: number, y: number, z: number): THREE.Vector3 {
    const s = this.turbulence * 100;
    const t = this.time * this.speed * 100;

    const px = x * s + t;
    const py = y * s + t * 0.7;
    const pz = z * s + t * 1.3;

    return new THREE.Vector3(
      Math.sin(py * 2.1 + pz * 1.7) * Math.cos(pz * 0.9),
      Math.sin(pz * 1.8 + px * 2.3) * Math.cos(px * 1.1),
      Math.sin(px * 1.5 + py * 2.0) * Math.cos(py * 1.3),
    );
  }
}
