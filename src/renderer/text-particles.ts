import * as THREE from 'three';
import type { Scene } from './scene';

interface TextInstance {
  text: string;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  opacity: number;
  scale: number;
  life: number;
  maxLife: number;
  sprite: THREE.Sprite;
}

/**
 * Dream narrative text rendered as floating sprites that drift and fade.
 * Words materialize from void, hold briefly, dissolve back.
 */
export class TextParticles {
  private scene: Scene;
  private instances: TextInstance[] = [];
  private group: THREE.Group;
  private canvas: OffscreenCanvas;
  private ctx: OffscreenCanvasRenderingContext2D;

  constructor(scene: Scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.scene.add(this.group);
    this.canvas = new OffscreenCanvas(256, 64);
    this.ctx = this.canvas.getContext('2d')!;
  }

  addWord(word: string, position?: THREE.Vector3): void {
    const pos = position ?? new THREE.Vector3(
      (Math.random() - 0.5) * 30,
      (Math.random() - 0.5) * 15,
      (Math.random() - 0.5) * 20 - 10,
    );

    const texture = this.createTextTexture(word);
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const sprite = new THREE.Sprite(material);
    sprite.position.copy(pos);
    const baseScale = 2 + word.length * 0.3;
    sprite.scale.set(baseScale, baseScale * 0.25, 1);

    this.group.add(sprite);

    this.instances.push({
      text: word,
      position: pos.clone(),
      velocity: new THREE.Vector3(
        (Math.random() - 0.5) * 0.02,
        0.005 + Math.random() * 0.01,
        (Math.random() - 0.5) * 0.01,
      ),
      opacity: 0,
      scale: baseScale,
      life: 0,
      maxLife: 5 + Math.random() * 5, // 5-10 seconds
      sprite,
    });
  }

  addSentence(sentence: string, staggerMs = 200): void {
    const words = sentence.split(/\s+/).filter(Boolean);
    words.forEach((word, i) => {
      setTimeout(() => {
        // Position words in a gentle arc
        const x = (i / words.length - 0.5) * 25;
        const y = Math.sin(i / words.length * Math.PI) * 5;
        const z = -15 + Math.random() * 5;
        this.addWord(word, new THREE.Vector3(x, y, z));
      }, i * staggerMs);
    });
  }

  update(dt: number): void {
    const toRemove: number[] = [];

    for (let i = 0; i < this.instances.length; i++) {
      const inst = this.instances[i];
      inst.life += dt;

      // Phase: fade in (0-1s), hold (1-N-1s), fade out (N-1 to N)
      const t = inst.life / inst.maxLife;
      if (t < 0.15) {
        inst.opacity = t / 0.15;
      } else if (t > 0.75) {
        inst.opacity = (1 - t) / 0.25;
      } else {
        inst.opacity = 1;
      }

      inst.opacity = Math.max(0, Math.min(0.7, inst.opacity));

      // Drift
      inst.sprite.position.add(inst.velocity);
      inst.sprite.position.y += Math.sin(inst.life * 0.5) * 0.002;

      // Update material
      (inst.sprite.material as THREE.SpriteMaterial).opacity = inst.opacity;

      if (inst.life > inst.maxLife) {
        toRemove.push(i);
      }
    }

    // Remove dead instances
    for (let i = toRemove.length - 1; i >= 0; i--) {
      const idx = toRemove[i];
      const inst = this.instances[idx];
      this.group.remove(inst.sprite);
      (inst.sprite.material as THREE.SpriteMaterial).map?.dispose();
      (inst.sprite.material as THREE.SpriteMaterial).dispose();
      this.instances.splice(idx, 1);
    }
  }

  clear(): void {
    for (const inst of this.instances) {
      this.group.remove(inst.sprite);
      (inst.sprite.material as THREE.SpriteMaterial).map?.dispose();
      (inst.sprite.material as THREE.SpriteMaterial).dispose();
    }
    this.instances = [];
  }

  private createTextTexture(text: string): THREE.CanvasTexture {
    const canvas = new OffscreenCanvas(512, 128);
    const ctx = canvas.getContext('2d')!;

    ctx.clearRect(0, 0, 512, 128);
    ctx.font = '32px "SF Mono", "Fira Code", "Cascadia Code", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Glow effect
    ctx.shadowColor = 'rgba(150, 130, 255, 0.8)';
    ctx.shadowBlur = 15;
    ctx.fillStyle = 'rgba(220, 210, 255, 0.9)';
    ctx.fillText(text, 256, 64);

    // Second pass for sharper core
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fillText(text, 256, 64);

    const texture = new THREE.CanvasTexture(canvas as unknown as HTMLCanvasElement);
    texture.needsUpdate = true;
    return texture;
  }

  dispose(): void {
    this.clear();
    this.scene.scene.remove(this.group);
  }
}
