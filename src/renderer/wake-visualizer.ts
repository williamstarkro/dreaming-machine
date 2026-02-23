import * as THREE from 'three';
import type { Scene } from './scene';
import type { MazeMemory, PatternMemory, CreativeMemory } from '../shared/types';
import { events } from '../shared/events';

/**
 * Renders task-solving visuals during the wake phase.
 * Maze as a particle grid, patterns as orbiting shapes, text as forming letters.
 */
export class WakeVisualizer {
  private scene: Scene;
  private group: THREE.Group;
  private currentVis: THREE.Object3D | null = null;

  constructor(scene: Scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.scene.add(this.group);

    events.on('task:visualize', ({ taskType, data }) => {
      this.clear();
      switch (taskType) {
        case 'maze':
          this.visualizeMaze(data as MazeMemory);
          break;
        case 'pattern':
          this.visualizePattern(data as PatternMemory);
          break;
        case 'creative':
          this.visualizeCreative(data as CreativeMemory);
          break;
      }
    });

    events.on('phase:change', ({ to }) => {
      if (to !== 'WAKE') {
        this.clear();
      }
    });
  }

  private visualizeMaze(data: MazeMemory): void {
    const { wallMap, path, size } = data;
    const group = new THREE.Group();
    const scale = 20 / size;
    const offset = -size * scale / 2;

    // Walls as small glowing cubes
    const wallGeom = new THREE.BoxGeometry(scale * 0.8, scale * 0.8, scale * 0.8);
    const wallMat = new THREE.MeshBasicMaterial({
      color: 0x1a1a44,
      transparent: true,
      opacity: 0.3,
    });

    for (let y = 0; y < wallMap.length; y++) {
      for (let x = 0; x < wallMap[y].length; x++) {
        if (wallMap[y][x]) {
          const cube = new THREE.Mesh(wallGeom, wallMat);
          cube.position.set(offset + x * scale, offset + y * scale, 0);
          group.add(cube);
        }
      }
    }

    // Path as glowing spheres
    if (path.length > 0) {
      const pathGeom = new THREE.SphereGeometry(scale * 0.3);
      const pathMat = new THREE.MeshBasicMaterial({
        color: 0x66aaff,
        transparent: true,
        opacity: 0.6,
      });

      for (const [px, py] of path) {
        const sphere = new THREE.Mesh(pathGeom, pathMat);
        sphere.position.set(offset + px * scale, offset + py * scale, 0);
        group.add(sphere);
      }
    }

    group.position.z = -15;
    this.group.add(group);
    this.currentVis = group;

    // Auto-fade after 3s
    setTimeout(() => this.fadeOut(), 3000);
  }

  private visualizePattern(data: PatternMemory): void {
    const group = new THREE.Group();
    const { sequence, prediction, correctAnswer } = data;

    const geom = new THREE.OctahedronGeometry(0.5);

    for (let i = 0; i < sequence.length; i++) {
      const angle = (i / sequence.length) * Math.PI * 2;
      const radius = 8;
      const height = (sequence[i] / Math.max(...sequence)) * 5 - 2.5;

      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color().setHSL(i / sequence.length, 0.7, 0.5),
        transparent: true,
        opacity: 0.6,
      });

      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(
        Math.cos(angle) * radius,
        height,
        Math.sin(angle) * radius - 15,
      );
      mesh.scale.setScalar(0.5 + (sequence[i] / Math.max(...sequence)) * 1.5);
      group.add(mesh);
    }

    // Prediction marker
    const predMat = new THREE.MeshBasicMaterial({
      color: prediction === correctAnswer ? 0x44ff44 : 0xff4444,
      transparent: true,
      opacity: 0.8,
    });
    const predMesh = new THREE.Mesh(new THREE.SphereGeometry(0.8), predMat);
    predMesh.position.set(0, 3, -15);
    group.add(predMesh);

    this.group.add(group);
    this.currentVis = group;

    setTimeout(() => this.fadeOut(), 3000);
  }

  private visualizeCreative(data: CreativeMemory): void {
    // Simple: just let the text particles handle this via the overlay
    // But add some ambient particles as visual reference
    const group = new THREE.Group();
    const count = 50;
    const geom = new THREE.SphereGeometry(0.1);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x9966ff,
      transparent: true,
      opacity: 0.4,
    });

    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(
        (Math.random() - 0.5) * 20,
        (Math.random() - 0.5) * 10,
        -15 + (Math.random() - 0.5) * 10,
      );
      group.add(mesh);
    }

    this.group.add(group);
    this.currentVis = group;

    setTimeout(() => this.fadeOut(), 3000);
  }

  private fadeOut(): void {
    if (!this.currentVis) return;
    const vis = this.currentVis;

    // Fade out over 2s
    let opacity = 1;
    const fade = () => {
      opacity -= 0.02;
      vis.traverse(child => {
        if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshBasicMaterial) {
          child.material.opacity = Math.max(0, child.material.opacity * 0.95);
        }
      });
      if (opacity > 0) requestAnimationFrame(fade);
      else this.clear();
    };
    fade();
  }

  clear(): void {
    if (this.currentVis) {
      this.group.remove(this.currentVis);
      this.currentVis.traverse(child => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          (child.material as THREE.Material).dispose();
        }
      });
      this.currentVis = null;
    }
  }

  update(_dt: number): void {
    // Gentle rotation of current visualization
    if (this.currentVis) {
      this.currentVis.rotation.y += 0.002;
    }
  }

  dispose(): void {
    this.clear();
    this.scene.scene.remove(this.group);
  }
}
