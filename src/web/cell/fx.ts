// Glowing cubes that fly, fade and vanish: sparks of energy, bubbles, the ring of a sonar ping.
// One instanced mesh for all of them, so a few hundred cost a single draw call.
import * as THREE from 'three';
import {withLook} from '../engine/gfx.ts';

export class Sparks {
  mesh: THREE.InstancedMesh;
  private n = 0;
  private pos: Float32Array; private vel: Float32Array; private life: Float32Array; private span: Float32Array; private size: Float32Array; private lift: Float32Array;
  private colour = new THREE.Color();
  constructor(private max = 1500) {
    const material = withLook(new THREE.MeshBasicMaterial({fog: true}), {bloom: 1});
    material.toneMapped = false;
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.count = 0;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max); this.span = new Float32Array(max); this.size = new Float32Array(max); this.lift = new Float32Array(max);
  }
  /** One spark. `lift` is how fast it floats up (negative sinks). */
  emit(p: THREE.Vector3, v: THREE.Vector3, hex: number, life: number, size: number, lift = 0): void {
    if (this.n >= this.max) return;
    const i = this.n++, c = this.colour.setHex(hex);
    const o = i * 3;
    this.pos[o] = p.x; this.pos[o + 1] = p.y; this.pos[o + 2] = p.z; this.vel[o] = v.x; this.vel[o + 1] = v.y; this.vel[o + 2] = v.z;
    this.life[i] = this.span[i] = life; this.size[i] = size; this.lift[i] = lift;
    this.mesh.instanceColor!.setXYZ(i, c.r, c.g, c.b);
    this.mesh.instanceColor!.needsUpdate = true;
  }
  clear(): void { this.n = 0; this.mesh.count = 0; }
  update(dt: number): void {
    const {pos, vel, life, span, size, lift} = this, m = this.mesh.instanceMatrix.array as Float32Array, col = this.mesh.instanceColor!.array as Float32Array;
    if (!this.n && !this.mesh.count) return;
    const slow = Math.exp(-dt * 1.4);
    for (let i = 0; i < this.n; i++) {
      life[i] -= dt;
      if (life[i] <= 0) {
        // fill the gap with the last one
        const j = --this.n;
        if (i !== j) {
          for (let k = 0; k < 3; k++) { pos[i * 3 + k] = pos[j * 3 + k]; vel[i * 3 + k] = vel[j * 3 + k]; col[i * 3 + k] = col[j * 3 + k]; }
          life[i] = life[j]; span[i] = span[j]; size[i] = size[j]; lift[i] = lift[j];
          this.mesh.instanceColor!.needsUpdate = true;
        }
        i--; continue;
      }
      vel[i * 3] *= slow; vel[i * 3 + 1] = vel[i * 3 + 1] * slow + lift[i] * dt; vel[i * 3 + 2] *= slow;
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      const k = life[i] / span[i], s = size[i] * Math.min(1, k * 2.2) * Math.min(1, (1 - k) * 9 + 0.3), o = i * 16;
      m[o] = s; m[o + 1] = 0; m[o + 2] = 0; m[o + 3] = 0; m[o + 4] = 0; m[o + 5] = s; m[o + 6] = 0; m[o + 7] = 0; m[o + 8] = 0; m[o + 9] = 0; m[o + 10] = s; m[o + 11] = 0;
      m[o + 12] = pos[i * 3]; m[o + 13] = pos[i * 3 + 1]; m[o + 14] = pos[i * 3 + 2]; m[o + 15] = 1;
    }
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** A few coloured boxes as one small mesh: [width, height, depth, x, y, z, grey 0..1]. For things drawn by the thousand. */
export function blocks(list: number[][]): THREE.BufferGeometry {
  const position: number[] = [], normal: number[] = [], color: number[] = [], index: number[] = [];
  for (const [w, h, d, x, y, z, grey] of list) {
    const box = new THREE.BoxGeometry(w, h, d).translate(x, y, z), base = position.length / 3;
    position.push(...box.attributes.position.array); normal.push(...box.attributes.normal.array);
    for (let i = 0; i < box.attributes.position.count; i++) color.push(grey, grey, grey);
    for (const i of box.index!.array) index.push(base + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  return g;
}
export const RIBOSOME = [[0.66, 0.5, 0.66, 0, -0.14, 0, 0.62], [0.44, 0.34, 0.44, 0.04, 0.28, 0, 1]];
export const BUBBLE = [[0.56, 0.8, 0.56, 0, 0, 0, 0.9], [0.8, 0.56, 0.56, 0, 0, 0, 0.9], [0.56, 0.56, 0.8, 0, 0, 0, 0.9], [0.22, 0.22, 0.22, 0.2, 0.3, 0.2, 1.6]];
export const PROTEIN = [[0.6, 0.3, 0.3, -0.15, -0.25, 0, 0.9], [0.3, 0.62, 0.3, 0.15, 0, 0, 1], [0.3, 0.3, 0.6, 0.15, 0.3, 0.2, 0.8]];
