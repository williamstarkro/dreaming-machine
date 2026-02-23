import * as THREE from 'three';
import type { Scene } from './scene';

interface ImageInstance {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  phase: 'appearing' | 'visible' | 'dissolving';
}

/**
 * AI-generated dream images displayed as floating planes
 * that slowly materialize and dissolve into the particle field.
 */
export class ImageMesh {
  private scene: Scene;
  private instances: ImageInstance[] = [];
  private group: THREE.Group;
  private loader = new THREE.TextureLoader();

  constructor(scene: Scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.scene.add(this.group);
  }

  async addImage(url: string): Promise<void> {
    try {
      const texture = await this.loader.loadAsync(url);
      texture.colorSpace = THREE.SRGBColorSpace;

      const aspect = texture.image.width / texture.image.height;
      const height = 30;
      const width = height * aspect;

      const geometry = new THREE.PlaneGeometry(width, height, 32, 32);
      const material = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false, // Don't let fog darken dream images
      });

      const mesh = new THREE.Mesh(geometry, material);

      // Position: within the particle field, visible from camera at z=80
      mesh.position.set(
        (Math.random() - 0.5) * 15,
        (Math.random() - 0.5) * 8,
        5 + Math.random() * 20, // z=5..25, well within view of camera at z=80
      );
      mesh.rotation.y = (Math.random() - 0.5) * 0.3;

      this.group.add(mesh);
      this.instances.push({
        mesh,
        life: 0,
        maxLife: 12, // 12 seconds total
        phase: 'appearing',
      });
    } catch (e) {
      console.error('[ImageMesh] Failed to load image:', e);
    }
  }

  update(dt: number): void {
    const toRemove: number[] = [];

    for (let i = 0; i < this.instances.length; i++) {
      const inst = this.instances[i];
      inst.life += dt;

      const t = inst.life / inst.maxLife;
      const material = inst.mesh.material as THREE.MeshBasicMaterial;

      // Appearing: fade in over 3s
      if (t < 0.25) {
        inst.phase = 'appearing';
        material.opacity = (t / 0.25) * 0.85;
      }
      // Visible: hold
      else if (t < 0.65) {
        inst.phase = 'visible';
        material.opacity = 0.85;
      }
      // Dissolving: fade out over remaining time
      else {
        inst.phase = 'dissolving';
        const fadeT = (t - 0.65) / 0.35;
        material.opacity = 0.85 * (1 - fadeT);

        // Dissolve effect: displace vertices
        const positions = inst.mesh.geometry.attributes.position;
        for (let j = 0; j < positions.count; j++) {
          const ox = positions.getX(j);
          const oy = positions.getY(j);
          positions.setX(j, ox + (Math.random() - 0.5) * fadeT * 0.5);
          positions.setY(j, oy + (Math.random() - 0.5) * fadeT * 0.5 + fadeT * 0.1);
        }
        positions.needsUpdate = true;
      }

      // Slow drift
      inst.mesh.position.y += 0.003;
      inst.mesh.rotation.y += 0.0005;

      if (inst.life > inst.maxLife) {
        toRemove.push(i);
      }
    }

    for (let i = toRemove.length - 1; i >= 0; i--) {
      const idx = toRemove[i];
      const inst = this.instances[idx];
      this.group.remove(inst.mesh);
      (inst.mesh.material as THREE.Material).dispose();
      inst.mesh.geometry.dispose();
      this.instances.splice(idx, 1);
    }
  }

  clear(): void {
    for (const inst of this.instances) {
      this.group.remove(inst.mesh);
      (inst.mesh.material as THREE.Material).dispose();
      inst.mesh.geometry.dispose();
    }
    this.instances = [];
  }

  dispose(): void {
    this.clear();
    this.scene.scene.remove(this.group);
  }
}
