// @ts-nocheck — Three.js WebGPU APIs lack full type definitions
import * as THREE from 'three';
import { WebGPURenderer } from 'three/webgpu';
import { CONFIG, runtime } from '../shared/config';
import { Palette } from './palette';
import type { Phase, EmotionalState } from '../shared/types';

export class Scene {
  renderer!: WebGPURenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  palette: Palette;
  clock: THREE.Clock;

  private canvas: HTMLCanvasElement;
  private ambientLight: THREE.AmbientLight;
  private _cameraAngle = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.scene = new THREE.Scene();
    this.palette = new Palette();
    this.clock = new THREE.Clock();

    const { fov, near, far, distance } = CONFIG.camera;
    this.camera = new THREE.PerspectiveCamera(
      fov,
      window.innerWidth / window.innerHeight,
      near,
      far,
    );
    this.camera.position.set(0, 0, distance);
    this.camera.lookAt(0, 0, 0);

    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.1);
    this.scene.add(this.ambientLight);

    this.scene.fog = new THREE.FogExp2(0x000000, 0.008);

    window.addEventListener('resize', this.onResize);
  }

  async init(): Promise<void> {
    try {
      this.renderer = new WebGPURenderer({
        canvas: this.canvas,
        antialias: true,
        alpha: false,
      });
      await this.renderer.init();
      runtime.isWebGPU = true;
      console.log('WebGPU renderer initialized');
    } catch {
      console.warn('WebGPU not available, using WebGL fallback');
      this.renderer = new WebGPURenderer({
        canvas: this.canvas,
        antialias: true,
        alpha: false,
        forceWebGL: true,
      });
      await this.renderer.init();
      runtime.isWebGPU = false;
    }

    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
  }

  update(phase: Phase, emotion: EmotionalState): number {
    const dt = this.clock.getDelta();

    this.palette.update(phase, emotion, dt);

    this.scene.background = this.palette.currentBackground;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.palette.currentBackground);
    }
    this.ambientLight.intensity = this.palette.ambientIntensity;

    this._cameraAngle += CONFIG.camera.driftSpeed * dt * 1000;
    const drift = CONFIG.camera.driftAmount;
    const targetX = Math.sin(this._cameraAngle) * drift;
    const targetY = Math.cos(this._cameraAngle * 0.7) * drift * 0.5;
    this.camera.position.x += (targetX - this.camera.position.x) * 0.01;
    this.camera.position.y += (targetY - this.camera.position.y) * 0.01;
    this.camera.lookAt(0, 0, 0);

    return dt;
  }

  render(): void {
    this.renderer.renderAsync(this.scene, this.camera);
  }

  private onResize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  dispose(): void {
    window.removeEventListener('resize', this.onResize);
    this.renderer.dispose();
  }
}
