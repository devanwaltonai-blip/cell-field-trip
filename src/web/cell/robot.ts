// Pip, the robot the student is teaching, and the little stage it stands on in the lab.
import * as THREE from 'three';
import {model, instance, materials, withLook} from '../engine/gfx.ts';
import * as M from './models.ts';

export type PipMood = 'idle' | 'happy' | 'think' | 'sad' | 'eat' | 'cheer';
const EYES: Record<PipMood, number> = {idle: 0x5fe3ff, happy: 0x7be36a, think: 0xffd24a, sad: 0xff6b5a, eat: 0xff9d4a, cheer: 0x7be36a};

export class Pip {
  root = new THREE.Group();
  mood: PipMood = 'idle';
  private body = new THREE.Group(); private head = new THREE.Group(); private arms: THREE.Group[] = [];
  private eye: THREE.MeshBasicMaterial; private bulb: THREE.MeshBasicMaterial; private eyeMesh: THREE.Object3D; private mouth: THREE.Object3D;
  private t = 0; private moodTime = 0; private blink = 2; private hop = 0;
  private colour = new THREE.Color(EYES.idle);

  constructor() {
    const S = 0.05;
    const lit = (hex: number) => { const m = withLook(new THREE.MeshBasicMaterial({vertexColors: true, color: hex}), {bloom: 0.9}); m.toneMapped = false; return m; };
    this.eye = lit(EYES.idle); this.bulb = lit(EYES.idle);
    const tinted = (key: string, build: () => ReturnType<typeof M.pipEye>, material: THREE.Material) => {
      const m = model(key, build), group = new THREE.Group();
      if (m.geo.glow) group.add(new THREE.Mesh(m.geo.glow, material));
      if (m.geo.opaque) group.add(new THREE.Mesh(m.geo.opaque, materials.opaque));
      return group;
    };
    // treads
    for (const x of [-7, 7]) { const tread = instance(model('pip-tread', M.pipTread)); tread.position.set(x * S, 4 * S, 0); this.root.add(tread); }
    // body
    this.body.position.y = 17 * S;
    this.body.add(instance(model('pip-body', M.pipBody)));
    for (const side of [-1, 1]) {
      const arm = new THREE.Group(), mesh = instance(model('pip-arm', M.pipArm));
      mesh.position.y = -5.5 * S;
      arm.add(mesh); arm.position.set(side * 13 * S, 6 * S, 0);
      this.arms.push(arm); this.body.add(arm);
    }
    // head
    this.head.position.y = 19.5 * S;
    this.head.add(instance(model('pip-head', M.pipHead)));
    this.eyeMesh = tinted('pip-eye', M.pipEye, this.eye);
    this.eyeMesh.position.set(0, 1 * S, 10.6 * S);
    this.mouth = tinted('pip-mouth', M.pipMouth, this.eye);
    this.mouth.position.set(0, -6.2 * S, 10.1 * S); this.mouth.scale.setScalar(0.8);
    const antenna = instance(model('pip-antenna', M.pipAntenna));
    antenna.position.y = 14.5 * S;
    const bulb = tinted('pip-bulb', M.pipBulb, this.bulb);
    bulb.position.y = 21 * S;
    this.head.add(this.eyeMesh, this.mouth, antenna, bulb);
    this.body.add(this.head);
    this.root.add(this.body);
    const stage = instance(model('lab-stage', M.labStage));
    stage.position.y = -2.5 * S;
    this.root.add(stage);
  }

  /** Change how Pip feels. `seconds` later it settles back to idle (0: stays). */
  feel(mood: PipMood, seconds = 0): void { this.mood = mood; this.moodTime = seconds; if (mood === 'happy' || mood === 'cheer' || mood === 'eat') this.hop = 1; }

  update(dt: number): void {
    const t = this.t += dt, mood = this.mood;
    if (this.moodTime > 0 && (this.moodTime -= dt) <= 0) this.mood = 'idle';
    this.hop = Math.max(0, this.hop - dt * (mood === 'cheer' ? 0 : 2.4));
    const hop = mood === 'cheer' ? Math.abs(Math.sin(t * 7)) * 0.12 : Math.sin(this.hop * Math.PI) * 0.1;
    this.body.position.y = 17 * 0.05 + Math.sin(t * 2) * 0.012 + hop;
    this.head.rotation.z = mood === 'think' ? 0.2 + Math.sin(t * 1.3) * 0.04 : mood === 'sad' ? -0.1 : Math.sin(t * 0.9) * 0.05;
    this.head.rotation.y = mood === 'think' ? Math.sin(t * 0.8) * 0.25 : Math.sin(t * 0.5) * 0.12;
    this.head.rotation.x = mood === 'sad' ? 0.22 : mood === 'eat' ? 0.15 : 0;
    const wave = mood === 'cheer' || mood === 'happy';
    this.arms[0].rotation.z = wave ? -2.4 + Math.sin(t * 9) * 0.35 : mood === 'think' ? -0.3 : -0.12 - Math.sin(t * 2) * 0.04;
    this.arms[1].rotation.z = mood === 'cheer' ? 2.4 + Math.sin(t * 9 + 1) * 0.35 : mood === 'think' ? 2.1 : 0.12 + Math.sin(t * 2) * 0.04;
    this.arms[1].rotation.x = mood === 'think' ? -0.5 : 0;
    this.colour.setHex(EYES[mood]);
    this.eye.color.lerp(this.colour, Math.min(1, dt * 8));
    const pulse = mood === 'think' ? 0.55 + 0.45 * Math.sin(t * 14) : 0.75 + 0.25 * Math.sin(t * 3);
    this.bulb.color.copy(this.eye.color).multiplyScalar(pulse);
    // blink
    this.blink -= dt;
    if (this.blink < -0.12) this.blink = 1.5 + Math.random() * 3;
    this.eyeMesh.scale.y = this.blink < 0 ? 0.12 : mood === 'happy' || mood === 'cheer' ? 0.82 : 1;
    this.mouth.rotation.z = mood === 'sad' ? Math.PI : 0;
    this.mouth.scale.x = 0.8 * (mood === 'eat' ? 0.5 + 0.4 * Math.abs(Math.sin(t * 16)) : 1);
  }
}
