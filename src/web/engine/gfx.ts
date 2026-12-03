// Renderer, shared voxel materials, backdrop, and the two off-screen passes the camera game needs:
// a finished small picture (the photo) and a flat "which organelle is each pixel" picture (the ids).
// Adapted from the Ember Grove rev2 engine: same voxel grain, bloom and grade, no baked light or shadows.
import * as THREE from 'three';
import {VoxGrid, meshRegion, coarser, type MeshedGeometry} from './vox.ts';

/** Layer that only the id pass draws. */
export const ID_LAYER = 1;

/**
 * Smooth noise in a small 3D texture that repeats every 16 units. Looking it up costs one texture read,
 * where working it out in the shader costs eight hashes: on a laptop's graphics chip that is most of a pixel.
 */
function noiseTexture(): THREE.Data3DTexture {
  const N = 64, CELL = 4, L = N / CELL, lattice = new Float32Array(L * L * L), data = new Uint8Array(N * N * N);
  let s = 12345;
  for (let i = 0; i < lattice.length; i++) { s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 | 0; s ^= s >>> 13; lattice[i] = (s >>> 0) / 4294967296; }
  const at = (x: number, y: number, z: number) => lattice[((z % L) * L + (y % L)) * L + (x % L)], ease = (t: number) => t * t * (3 - 2 * t);
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    // texel centres sit half a texel in, so the lookup in the shader needs no offset
    const fx = (x + 0.5) / CELL, fy = (y + 0.5) / CELL, fz = (z + 0.5) / CELL, ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz), tx = ease(fx - ix), ty = ease(fy - iy), tz = ease(fz - iz);
    const mix = (a: number, b: number, t: number) => a + (b - a) * t;
    const v = mix(mix(mix(at(ix, iy, iz), at(ix + 1, iy, iz), tx), mix(at(ix, iy + 1, iz), at(ix + 1, iy + 1, iz), tx), ty),
      mix(mix(at(ix, iy, iz + 1), at(ix + 1, iy, iz + 1), tx), mix(at(ix, iy + 1, iz + 1), at(ix + 1, iy + 1, iz + 1), tx), ty), tz);
    data[(z * N + y) * N + x] = Math.round(v * 255);
  }
  const texture = new THREE.Data3DTexture(data, N, N, N);
  texture.format = THREE.RedFormat; texture.type = THREE.UnsignedByteType;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.unpackAlignment = 1; texture.needsUpdate = true;
  return texture;
}

export const shared = {
  uNoise: {value: noiseTexture()},
  /** x: per-cube tint, y: crease darkness, z: slow blotchy variation, w: crease width in voxels. */
  uGrain: {value: new THREE.Vector4(0.07, 0.12, 0.05, 0.055)},
  uFogSun: {value: new THREE.Color(1, 1, 1)},
  uFogSunDir: {value: new THREE.Vector3(0, 1, 0)},
  uFogGlow: {value: 0},
  /** 1 while drawing into the post-processing buffer (alpha then carries the bloom mask). */
  uBloomMask: {value: 0},
  uTime: {value: 0},
  /** How brightly the cell's skin glows: turned down for photographs, so the robot learns the organelle and not the wallpaper behind it. */
  uSkin: {value: 1},
};

/** `reach`: how far this material sees through the haze, next to everything else (the cell's skin shows from further off). */
const fogGlsl = (reach: number) => `
  #ifdef USE_FOG
    float egFar = vFogDepth * ${(1 / reach).toFixed(3)};
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * egFar * egFar );
    float egSunward = pow(max(dot(normalize(vEgWorld - cameraPosition), uFogSunDir), 0.0), 4.0) * uFogGlow;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(fogColor, uFogSun, egSunward), fogFactor);
    float egFog = fogFactor;
  #else
    float egFog = 0.0;
  #endif`;

export interface LookOptions {
  /** Lit material: gets the voxel grain. */
  lit?: boolean;
  /** How strongly this material feeds the bloom: 0 none, 1 full, 'auto' = coloured or very bright pixels only. */
  bloom?: number | 'auto';
  /** Instanced specks that bob about on their own (metres). */
  drift?: number;
  /** How strongly each cube is picked out (tint and crease), 1 by default. Less for huge voxels seen from far away. */
  grain?: number;
  /** Glowing voxels flicker, each to its own beat. */
  twinkle?: boolean;
  /** A soft sheen where a surface turns away from the eye, as wet things have (0 = none). */
  sheen?: number;
  /** The inside of the cell's skin: light from outside comes through it, rippling like the bottom of a pool, and it shows through the haze from further away. */
  skin?: boolean;
}
/** Patch a built-in three.js material with the shared look. */
export function withLook<T extends THREE.Material>(material: T, o: LookOptions = {}): T {
  const lit = !!o.lit, bloom = o.bloom ?? 0, drift = o.drift ?? 0, grain = (o.grain ?? 1).toFixed(3), twinkle = !!o.twinkle;
  const sheen = lit && (material as unknown as {isMeshLambertMaterial?: boolean}).isMeshLambertMaterial ? o.sheen ?? 0.5 : 0;
  const skin = lit && !!o.skin;
  material.customProgramCacheKey = () => `cft-${lit ? 'lit' : 'flat'}-${bloom}-${drift}-${grain}-${twinkle}-${sheen}-${skin}-${material.transparent ? 'blend' : 'solid'}`;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 voxel;
        uniform float uTime;
        varying vec4 vVox; varying vec3 vVoxN; varying vec3 vEgWorld;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 egWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          egWorld = instanceMatrix * egWorld;
        #endif
        egWorld = modelMatrix * egWorld;
        ${drift > 0 ? `#ifdef USE_INSTANCING
          vec3 egSeed = instanceMatrix[3].xyz;
          float egPhase = dot(egSeed, vec3(0.37, 0.71, 0.53));
          float egTurn = uTime * (0.016 + 0.012 * fract(egPhase)), egCos = cos(egTurn), egSin = sin(egTurn);
          egWorld.xz = vec2(egCos * egWorld.x - egSin * egWorld.z, egSin * egWorld.x + egCos * egWorld.z);
          egWorld.xyz += vec3(sin(uTime * 0.31 + egPhase), sin(uTime * 0.23 + egPhase * 1.7), cos(uTime * 0.27 + egPhase * 0.6)) * ${drift.toFixed(3)};
          vec3 egAway = egWorld.xyz - cameraPosition; float egNear = length(egAway);
          egWorld.xyz += egAway / max(egNear, 0.001) * max(0.0, 7.0 - egNear);
          mvPosition = viewMatrix * egWorld;
          gl_Position = projectionMatrix * mvPosition;
        #endif` : ''}
        vEgWorld = egWorld.xyz;
        vVox = voxel; vVoxN = normal;`);
    const bloomGlsl = bloom === 'auto'
      ? `float egMax = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)), egMin = min(gl_FragColor.r, min(gl_FragColor.g, gl_FragColor.b));
        float egBloom = max(smoothstep(0.12, 0.34, egMax - egMin), smoothstep(0.55, 0.9, egMin));`
      : `float egBloom = ${Number(bloom).toFixed(3)};`;
    let fragment = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec4 uGrain; uniform vec3 uFogSun; uniform vec3 uFogSunDir; uniform float uFogGlow; uniform float uBloomMask; uniform float uTime; uniform float uSkin;
        uniform mediump sampler3D uNoise;
        varying vec4 vVox; varying vec3 vVoxN; varying vec3 vEgWorld;
        float egHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        float egNoise(vec3 p) { return texture(uNoise, p * 0.0625).r; }`)
      .replace('#include <fog_fragment>', `${twinkle ? 'if (vVox.w < 0.5) { vec3 egGlowCell = floor(vVox.xyz - vVoxN * 0.5); gl_FragColor.rgb *= 0.74 + 0.4 * sin(uTime * (1.2 + egHash(egGlowCell) * 2.6) + egHash(egGlowCell + 7.0) * 6.2832); }' : ''}
        ${fogGlsl(skin ? 1.55 : 1)}
        ${bloomGlsl}
        ${skin ? 'egBloom = max(egBloom, egShine);' : ''}
        ${material.transparent ? '' : 'gl_FragColor.a = mix(gl_FragColor.a, 1.0 - egBloom * (1.0 - egFog), uBloomMask);'}`);
    if (lit) fragment = fragment
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float egK = 1.0 + (egNoise(vEgWorld * 0.16) * 0.65 + egNoise(vEgWorld * 0.6 + 7.3) * 0.35 - 0.5) * 2.0 * uGrain.z;
          egK *= 0.93 + 0.2 * egNoise(vec3(vEgWorld.x * 0.085 + uTime * 0.06, vEgWorld.z * 0.085 - uTime * 0.045, vEgWorld.y * 0.06 + uTime * 0.2));
          if (vVox.w < 0.5) {
            vec3 egAxis = step(0.5, abs(vVoxN)), egFw = fwidth(vVox.xyz);
            float egPx = max(egFw.x, max(egFw.y, egFw.z));
            float egDetail = 1.0 - smoothstep(0.16, 0.5, egPx);
            vec3 egCell = floor(vVox.xyz - vVoxN * 0.5);
            float egTint = egHash(egCell) * 0.7 + egHash(floor(egCell / 3.0) + 11.0) * 0.3;
            egK *= 1.0 + (egTint - 0.5) * 2.0 * uGrain.x * egDetail * ${grain};
            vec3 egEdge = 0.5 - abs(fract(vVox.xyz) - 0.5);
            vec3 egWide = max(vec3(uGrain.w), egFw * 1.15);
            vec3 egLine = (1.0 - smoothstep(vec3(0.0), egWide, egEdge)) * (uGrain.w / egWide) * (1.0 - egAxis);
            egK *= 1.0 - max(egLine.x, max(egLine.y, egLine.z)) * uGrain.y * ${grain};
          }
          diffuseColor.rgb *= egK;
        }`);
    if (sheen > 0) fragment = fragment.replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.4) * ${sheen.toFixed(3)};
        #include <opaque_fragment>`);
    if (skin) fragment = fragment.replace('#include <opaque_fragment>', `
        // light from outside comes through the skin: most on the side that faces it, in a web of bright ripples that drifts
        float egSide = smoothstep(-0.6, 0.85, dot(normalize(vEgWorld), uFogSunDir));
        vec3 egAt = vEgWorld * 0.085;
        float egRipple = egNoise(egAt + vec3(uTime * 0.045, uTime * 0.02, -uTime * 0.03)) - egNoise(egAt * 1.6 + vec3(-uTime * 0.035, 4.3 + uTime * 0.03, uTime * 0.04));
        float egWeb = pow(max(0.0, 1.0 - abs(egRipple) * 2.0), 5.0);
        // up close the ripples are faint (they must not fight with whatever is being photographed in front of them); across the cell they are what the far wall is made of
        float egAway = smoothstep(25.0, 150.0, vFogDepth);
        float egShine = egWeb * (0.25 + 0.75 * egSide) * 0.3 * egAway * uSkin;
        // faces that look inward glow cool, with the light that has come through; the outside of the cell only catches a warm glint
        float egInner = step(dot(vVoxN, vEgWorld), 0.0);
        outgoingLight += mix(vec3(0.55, 0.36, 0.12) * egWeb * 0.5, mix(vec3(0.20, 0.13, 0.50), vec3(0.20, 0.60, 0.76), egSide) * ((0.05 + 0.17 * egSide) + egWeb * (0.2 + 0.55 * egSide) * (0.35 + 0.65 * egAway)), egInner) * uSkin;
        egShine *= egInner;
        #include <opaque_fragment>`);
    shader.fragmentShader = fragment;
  };
  return material;
}

/** The three shared materials every voxel mesh uses. */
export const materials = {
  opaque: withLook(new THREE.MeshLambertMaterial({vertexColors: true}), {lit: true}),
  /** For the cell's skin: its voxels are metres across, and a grid of dark lines would turn it into bathroom tiles. */
  smooth: withLook(new THREE.MeshLambertMaterial({vertexColors: true}), {lit: true, grain: 0.22, sheen: 0, skin: true}),
  glow: withLook(new THREE.MeshBasicMaterial({vertexColors: true, fog: true}), {bloom: 'auto', twinkle: true}),
  // Alpha in the picture buffer is the bloom mask (1: no glow). Glass adds to it rather than blending it, so a bubble in front of something that glows does not start glowing itself.
  glass: new THREE.MeshBasicMaterial({vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor}),
};
materials.glow.toneMapped = false;

/** Turn baked geometry into meshes under one group. */
export function meshesFrom(geo: MeshedGeometry): THREE.Group {
  const group = new THREE.Group();
  if (geo.opaque) group.add(new THREE.Mesh(geo.opaque, materials.opaque));
  if (geo.glow) group.add(new THREE.Mesh(geo.glow, materials.glow));
  if (geo.glass) { const m = new THREE.Mesh(geo.glass, materials.glass); m.renderOrder = 2; group.add(m); }
  return group;
}

/** A voxel grid meshed once, with its pivot at the centre of the grid. */
export interface Model {
  geo: MeshedGeometry; grid: VoxGrid; triangles: number;
  /** Middle of the filled part, metres from the pivot, and a radius that roughly wraps it. */
  centre: THREE.Vector3; radius: number;
  /** Coarser copies, made the first time they are asked for (coarseOf). */
  coarse?: MeshedGeometry[];
}
export function modelOf(grid: VoxGrid): Model {
  const b = grid.bounds();
  if (!b) return {geo: {opaque: null, glow: null, glass: null}, radius: 0, centre: new THREE.Vector3(), grid, triangles: 0};
  const geo = meshRegion(grid, b[0], b[1], b[2], b[3], b[4], b[5], grid.nx / 2, grid.ny / 2, grid.nz / 2), s = grid.size;
  const centre = new THREE.Vector3(((b[0] + b[3]) / 2 - grid.nx / 2) * s, ((b[1] + b[4]) / 2 - grid.ny / 2) * s, ((b[2] + b[5]) / 2 - grid.nz / 2) * s);
  // half the diagonal, eased in: most shapes are rounder than their box
  const radius = Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) * s * 0.5 * 0.74;
  let triangles = 0;
  for (const g of [geo.opaque, geo.glow, geo.glass]) if (g?.index) triangles += g.index.count / 3;
  return {geo, radius, centre, grid, triangles};
}
const modelCache = new Map<string, Model>();
/** Build (once) and cache a model. */
export function model(key: string, build: () => VoxGrid): Model {
  let m = modelCache.get(key);
  if (!m) { m = modelOf(build()); modelCache.set(key, m); }
  return m;
}
export const instance = (m: Model): THREE.Group => meshesFrom(m.geo);
const NO_GEOMETRY: MeshedGeometry = {opaque: null, glow: null, glass: null};
/**
 * Two coarser copies of a model, with voxels twice and four times the size, for when it is small on screen.
 * Their voxel coordinates are kept in the fine grid's units, so the grain the shader draws does not change.
 */
export function coarseOf(m: Model): MeshedGeometry[] {
  if (m.coarse) return m.coarse;
  const out: MeshedGeometry[] = [];
  let grid = m.grid;
  for (let times = 2; times <= 4; times *= 2) {
    grid = coarser(grid);
    const b = grid.bounds();
    const geo = b ? meshRegion(grid, b[0], b[1], b[2], b[3], b[4], b[5], m.grid.nx / 2 / times, m.grid.ny / 2 / times, m.grid.nz / 2 / times) : NO_GEOMETRY;
    for (const part of [geo.opaque, geo.glow, geo.glass]) {
      if (!part) continue;
      const v = part.attributes.voxel.array as Int16Array;
      for (let i = 0; i < v.length; i++) v[i] *= times;
    }
    out.push(geo);
  }
  return m.coarse = out;
}

/** Draws one big VoxGrid as chunk meshes, so the parts behind the camera are skipped. */
export class GridView {
  group = new THREE.Group();
  triangles = 0;
  constructor(public grid: VoxGrid) {
    this.group.position.copy(grid.origin);
    this.group.name = grid.name;
  }
  /** Mesh chunk by chunk without freezing the page; `progress` gets 0..1. */
  async build(progress?: (done: number) => void): Promise<this> {
    const g = this.grid, c = g.chunk, cx = Math.ceil(g.nx / c), cy = Math.ceil(g.ny / c), cz = Math.ceil(g.nz / c), total = cx * cy * cz;
    let last = performance.now(), done = 0;
    for (let y = 0; y < cy; y++) for (let z = 0; z < cz; z++) for (let x = 0; x < cx; x++) {
      const geo = meshRegion(g, x * c, y * c, z * c, Math.min(g.nx, (x + 1) * c), Math.min(g.ny, (y + 1) * c), Math.min(g.nz, (z + 1) * c));
      const chunk = meshesFrom(geo);
      chunk.traverse(o => { const m = o as THREE.Mesh; if (m.geometry?.index) this.triangles += m.geometry.index.count / 3; });
      if (chunk.children.length) this.group.add(chunk);
      done++;
      if (performance.now() - last > 24) { progress?.(done / total); await new Promise(r => setTimeout(r)); last = performance.now(); }
    }
    progress?.(1);
    return this;
  }
}

// ---------------------------------------------------------------------------------------------
// Backdrop: the cytoplasm seen far away. A soft gradient with slow blocky murk, brighter toward the light.

export interface BackdropLook { high: number; low: number; murk: number; murkAmount: number; light: number; lightDir: THREE.Vector3; }
export class Backdrop {
  mesh: THREE.Mesh;
  uniforms = {
    uHigh: {value: new THREE.Color()}, uLow: {value: new THREE.Color()}, uMurk: {value: new THREE.Color()}, uMurkAmount: {value: 0.3},
    uLight: {value: new THREE.Color()}, uLightDir: {value: new THREE.Vector3(0, 1, 0)}, uTime: shared.uTime, uBloomMask: shared.uBloomMask,
  };
  constructor() {
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = modelViewMatrix * vec4(position, 0.0); gl_Position = projectionMatrix * vec4(p.xyz, 1.0); gl_Position.z = gl_Position.w; }',
      fragmentShader: `uniform vec3 uHigh, uLow, uMurk, uLight, uLightDir; uniform float uMurkAmount, uTime, uBloomMask; varying vec3 vDir;
        float h3(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
                     mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
        void main(){
          vec3 d = normalize(vDir);
          vec3 c = mix(uLow, uHigh, smoothstep(-0.7, 0.8, d.y));
          // far-off shapes drifting in the jelly: the distance is made of blocks too
          vec3 cell = floor(d * 9.0) / 9.0;
          float n = n3(cell * 3.1 + vec3(uTime * 0.01, 0.0, uTime * 0.006)) * 0.6 + n3(cell * 1.3 + 9.0) * 0.4;
          c = mix(c, uMurk, smoothstep(0.52, 0.7, n) * uMurkAmount);
          float s = max(dot(d, normalize(uLightDir)), 0.0);
          c = mix(c, uLight, pow(s, 5.0) * 0.5 + pow(s, 40.0) * 0.3);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), material);
    // drawn after everything solid, at the far end of the depth range: inside the cell its skin hides all of it, and then it costs nothing
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 10;
  }
  set(look: BackdropLook): void {
    this.uniforms.uHigh.value.setHex(look.high); this.uniforms.uLow.value.setHex(look.low); this.uniforms.uMurk.value.setHex(look.murk);
    this.uniforms.uMurkAmount.value = look.murkAmount; this.uniforms.uLight.value.setHex(look.light); this.uniforms.uLightDir.value.copy(look.lightDir).normalize();
  }
}

// ---------------------------------------------------------------------------------------------
// Post-processing: soft contact shading, bloom from glowing voxels, and a colour grade.

export interface Grade {
  exposure: number; contrast: number; saturation: number; vignette: number;
  bloom: number;
  /** Contact shading: strength 0..1.5 and reach in metres. */
  ao: number; aoRadius: number;
  /** Colours pushed into the darks and the lights, and how strongly (0..0.3). */
  shadowTint: number; highTint: number; tint: number;
}
const GRADE: Grade = {exposure: 1, contrast: 0.22, saturation: 1.08, vignette: 0.26, bloom: 0.55, ao: 0.9, aoRadius: 2.2, shadowTint: 0x1b2f55, highTint: 0xfff0c8, tint: 0.07};

const FULL_VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DEPTH_GLSL = `uniform sampler2D tDepth; uniform vec4 uProj; // P00, P11, near, far
  float egDepth(vec2 uv){ return textureLod(tDepth, uv, 0.0).x; }
  float egViewZ(float d){ return (uProj.z * uProj.w) / ((uProj.w - uProj.z) * d - uProj.w); }
  vec3 egViewPos(vec2 uv){ float z = egViewZ(egDepth(uv)); return vec3((uv * 2.0 - 1.0) * -z / uProj.xy, z); }`;

/** What the lens is doing this frame (the screen only: photos are always plain). */
export interface Lens {
  /** 0..1: how hard the submarine is being swept along. The edges of the view smear toward the middle. */
  rush: number;
  /** Colours come apart a little toward the corners, as in a real lens (fraction of the screen). */
  fringe: number;
  /** Soft focus in the distance, as through a microscope: how strong (0 = off), where it starts (metres) and how far until it is full. */
  soft: number; focus: number; range: number;
}
const NO_LENS: Lens = {rush: 0, fringe: 0, soft: 0, focus: 60, range: 120};

class Post {
  scene: THREE.WebGLRenderTarget;
  private softs: THREE.WebGLRenderTarget[] = []; private softDown: THREE.ShaderMaterial; private softBlur: THREE.ShaderMaterial;
  private mips: THREE.WebGLRenderTarget[] = [];
  private aoA: THREE.WebGLRenderTarget; private aoB: THREE.WebGLRenderTarget;
  private quadScene = new THREE.Scene(); private quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private quad: THREE.Mesh;
  private down: THREE.ShaderMaterial; private up: THREE.ShaderMaterial; private aoPass: THREE.ShaderMaterial; private blur: THREE.ShaderMaterial; private final: THREE.ShaderMaterial;
  width = 1; height = 1;
  constructor(private renderer: THREE.WebGLRenderer, public samples: number, public withAo: boolean) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(geometry); this.quad.frustumCulled = false; this.quadScene.add(this.quad);
    const half = {type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter} as const;
    this.scene = new THREE.WebGLRenderTarget(1, 1, {type: THREE.HalfFloatType, samples, depthBuffer: true, depthTexture: new THREE.DepthTexture(1, 1), magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter});
    for (let i = 0; i < 5; i++) this.mips.push(new THREE.WebGLRenderTarget(1, 1, half));
    // out-of-focus copy of the far part of the picture: half, quarter and eighth size, then back up to a quarter
    for (let i = 0; i < 4; i++) this.softs.push(new THREE.WebGLRenderTarget(1, 1, half));
    const one = {type: THREE.UnsignedByteType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter} as const;
    this.aoA = new THREE.WebGLRenderTarget(1, 1, one); this.aoB = new THREE.WebGLRenderTarget(1, 1, one);
    const mat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({vertexShader: FULL_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra});
    // Bright pass + downsample. `uFirst` 1: read the scene buffer and keep only what should glow.
    this.down = mat(`uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uFirst; varying vec2 vUv;
      vec3 tap(vec2 o){ vec4 c = texture2D(tSrc, vUv + o * uTexel); return uFirst > 0.5 ? min(c.rgb * max(1.0 - c.a, 0.0) + max(c.rgb - 1.0, 0.0), vec3(8.0)) : c.rgb; }
      void main(){ gl_FragColor = vec4((tap(vec2(-1, -1)) + tap(vec2(1, -1)) + tap(vec2(-1, 1)) + tap(vec2(1, 1))) * 0.25, 1.0); }`,
      {tSrc: {value: null}, uTexel: {value: new THREE.Vector2()}, uFirst: {value: 0}});
    // Tent-filter upsample, added onto the next larger level.
    this.up = mat(`uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
      void main(){ vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
        c += (texture2D(tSrc, vUv + vec2(uTexel.x, 0)).rgb + texture2D(tSrc, vUv - vec2(uTexel.x, 0)).rgb + texture2D(tSrc, vUv + vec2(0, uTexel.y)).rgb + texture2D(tSrc, vUv - vec2(0, uTexel.y)).rgb) * 2.0;
        c += texture2D(tSrc, vUv + uTexel).rgb + texture2D(tSrc, vUv - uTexel).rgb + texture2D(tSrc, vUv + vec2(uTexel.x, -uTexel.y)).rgb + texture2D(tSrc, vUv + vec2(-uTexel.x, uTexel.y)).rgb;
        gl_FragColor = vec4(c / 16.0, 1.0); }`,
      {tSrc: {value: null}, uTexel: {value: new THREE.Vector2()}}, {blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true});
    // Only what is beyond the focus goes into the blurred copy (weighted by how far out of focus it is, kept in alpha),
    // so sharp things in front do not smear into the background around them.
    this.softDown = mat(`${DEPTH_GLSL} uniform sampler2D tSrc; uniform vec2 uTexel; uniform vec2 uFocus; varying vec2 vUv;
      vec4 tap(vec2 o){ vec2 uv = vUv + o * uTexel; float far = smoothstep(uFocus.x, uFocus.x + uFocus.y, -egViewZ(egDepth(uv))); return vec4(min(texture2D(tSrc, uv).rgb, vec3(6.0)) * far, far); }
      void main(){ gl_FragColor = (tap(vec2(-1, -1)) + tap(vec2(1, -1)) + tap(vec2(-1, 1)) + tap(vec2(1, 1))) * 0.25; }`,
      {tDepth: {value: null}, uProj: {value: new THREE.Vector4()}, tSrc: {value: null}, uTexel: {value: new THREE.Vector2()}, uFocus: {value: new THREE.Vector2()}});
    this.softBlur = mat(`uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
      void main(){ gl_FragColor = (texture2D(tSrc, vUv + uTexel) + texture2D(tSrc, vUv - uTexel) + texture2D(tSrc, vUv + vec2(uTexel.x, -uTexel.y)) + texture2D(tSrc, vUv + vec2(-uTexel.x, uTexel.y))) * 0.25; }`,
      {tSrc: {value: null}, uTexel: {value: new THREE.Vector2()}});
    // Ambient occlusion from depth alone (after "Scalable Ambient Obscurance", McGuire et al. 2012).
    this.aoPass = mat(`${DEPTH_GLSL} uniform vec2 uTexel; uniform float uRadius; uniform float uPixels; varying vec2 vUv;
      void main(){
        float d = texture2D(tDepth, vUv).x;
        if (d > 0.99995) { gl_FragColor = vec4(1.0); return; }
        vec3 p = egViewPos(vUv);
        vec3 px1 = egViewPos(vUv + vec2(uTexel.x, 0.0)) - p, px0 = p - egViewPos(vUv - vec2(uTexel.x, 0.0));
        vec3 py1 = egViewPos(vUv + vec2(0.0, uTexel.y)) - p, py0 = p - egViewPos(vUv - vec2(0.0, uTexel.y));
        vec3 n = normalize(cross(abs(px1.z) < abs(px0.z) ? px1 : px0, abs(py1.z) < abs(py0.z) ? py1 : py0));
        float reach = clamp(uRadius * uPixels / -p.z, 2.0, 64.0);
        float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
        float r2 = uRadius * uRadius, sum = 0.0;
        for (int i = 0; i < 10; i++) {
          float k = (float(i) + 0.5) / 10.0, a = float(i) * 2.3999632 + spin;
          vec3 v = egViewPos(vUv + vec2(cos(a), sin(a)) * k * reach * uTexel) - p;
          float vv = dot(v, v), f = max(r2 - vv, 0.0);
          sum += f * f * f * max((dot(v, n) - 0.012 * -p.z - 0.01) / (vv + 0.0005), 0.0);
        }
        float ao = max(0.0, 1.0 - sum * 5.0 / (r2 * r2 * r2 * 10.0));
        gl_FragColor = vec4(ao, ao, ao, 1.0);
      }`, {tDepth: {value: null}, uProj: {value: new THREE.Vector4()}, uTexel: {value: new THREE.Vector2()}, uRadius: {value: 0.7}, uPixels: {value: 1}});
    // Blur that does not smear across depth edges.
    this.blur = mat(`${DEPTH_GLSL} uniform sampler2D tSrc; uniform vec2 uStep; varying vec2 vUv;
      void main(){
        float z0 = egViewZ(texture2D(tDepth, vUv).x), sum = 0.0, total = 0.0;
        for (int i = -3; i <= 3; i++) {
          vec2 uv = vUv + uStep * float(i);
          float w = (4.0 - abs(float(i))) * max(0.0, 1.0 - abs(egViewZ(egDepth(uv)) - z0) * 6.0 / -z0);
          sum += textureLod(tSrc, uv, 0.0).r * w; total += w;
        }
        float ao = sum / max(total, 0.0001);
        gl_FragColor = vec4(ao, ao, ao, 1.0);
      }`, {tDepth: {value: null}, uProj: {value: new THREE.Vector4()}, tSrc: {value: null}, uStep: {value: new THREE.Vector2()}});
    this.final = mat(`${DEPTH_GLSL} uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tAo; uniform sampler2D tSoft;
      uniform float uBloom, uAo, uExposure, uContrast, uSaturation, uVignette, uTint, uFogDensity, uRush, uFringe; uniform vec3 uShadowTint, uHighTint, uAoTint, uFocus; varying vec2 vUv;
      vec3 egTone(vec3 c){ float peak = max(c.r, max(c.g, c.b)); const float s = 0.86; if (peak < s) return c; float d = 1.0 - s, np = 1.0 - d * d / (peak + d - s); c *= np / peak; return mix(c, vec3(np), 1.0 - 1.0 / (0.15 * (peak - np) + 1.0)); }
      vec3 egSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
      void main(){
        vec4 src = texture2D(tScene, vUv);
        vec3 c = src.rgb;
        vec2 q = vUv - 0.5; float edge = dot(q, q);
        float grainy = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        if (uFringe > 0.0) {
          // red and blue land a touch apart toward the corners
          vec2 apart = q * edge * uFringe * 4.0;
          c.r = texture2D(tScene, vUv - apart).r; c.b = texture2D(tScene, vUv + apart).b;
        }
        if (uRush > 0.0) {
          // speed: everything but the middle streaks outward
          vec2 pull = q * uRush * smoothstep(0.04, 0.45, edge) * 0.02;
          vec3 sum = c;
          for (int i = 1; i <= 8; i++) sum += texture2D(tScene, vUv - pull * (float(i) - grainy) * 0.625).rgb;
          c = sum / 9.0;
        }
        float z = (uAo > 0.0 || uFocus.z > 0.0) ? egViewZ(texture2D(tDepth, vUv).x) : 0.0;
        if (uFocus.z > 0.0) {
          vec4 soft = texture2D(tSoft, vUv);
          c = mix(c, soft.rgb / max(soft.a, 0.0001), smoothstep(uFocus.x, uFocus.x + uFocus.y, -z) * uFocus.z * smoothstep(0.0, 0.2, soft.a));
        }
        if (uAo > 0.0) {
          float haze = uFogDensity * z;
          float ao = mix(1.0, texture2D(tAo, vUv).r, uAo * min(src.a, 1.0) * exp(-haze * haze));
          c *= mix(uAoTint, vec3(1.0), ao);
        }
        c += texture2D(tBloom, vUv).rgb * uBloom;
        c = egSRGB(egTone(c * uExposure));
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        c = mix(vec3(l), c, uSaturation);
        c = mix(c, c * c * (3.0 - 2.0 * c), uContrast);
        c += (uShadowTint - 0.5) * uTint * (1.0 - smoothstep(0.0, 0.55, l)) + (uHighTint - 0.5) * uTint * smoothstep(0.45, 1.0, l);
        c *= 1.0 - (uVignette + uRush * 0.12) * smoothstep(0.25, 0.95, edge * 2.0);
        c += (grainy - 0.5) / 255.0;
        gl_FragColor = vec4(c, 1.0);
      }`, {tDepth: {value: null}, uProj: {value: new THREE.Vector4()}, tScene: {value: null}, tBloom: {value: null}, tAo: {value: null}, uBloom: {value: 0.7}, uAo: {value: 0}, uExposure: {value: 1}, uContrast: {value: 0.2}, uSaturation: {value: 1},
      tSoft: {value: null}, uRush: {value: 0}, uFringe: {value: 0}, uFocus: {value: new THREE.Vector3()},
      uVignette: {value: 0.25}, uTint: {value: 0.06}, uFogDensity: {value: 0}, uShadowTint: {value: new THREE.Color()}, uHighTint: {value: new THREE.Color()}, uAoTint: {value: new THREE.Color(0.22, 0.24, 0.42)}});
  }
  resize(w: number, h: number): void {
    this.width = w; this.height = h;
    this.scene.setSize(w, h);
    let mw = w, mh = h;
    for (const m of this.mips) { mw = Math.max(2, Math.round(mw / 2)); mh = Math.max(2, Math.round(mh / 2)); m.setSize(mw, mh); }
    this.aoA.setSize(Math.max(2, Math.round(w / 2)), Math.max(2, Math.round(h / 2))); this.aoB.setSize(this.aoA.width, this.aoA.height);
    [2, 4, 8, 4].forEach((by, i) => this.softs[i].setSize(Math.max(2, Math.round(w / by)), Math.max(2, Math.round(h / by))));
  }
  private pass(material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null): void {
    this.quad.material = material; this.renderer.setRenderTarget(target); this.renderer.render(this.quadScene, this.quadCamera);
  }
  /** Turn the scene buffer into the finished picture, on screen or in `target`. */
  private proj = new THREE.Vector4();
  finish(camera: THREE.PerspectiveCamera, grade: Grade, fogDensity: number, target: THREE.WebGLRenderTarget | null = null, lens: Lens = NO_LENS): void {
    const {mips, softs} = this, e = camera.projectionMatrix.elements;
    const proj = this.proj.set(e[0], e[5], camera.near, camera.far);
    if (lens.soft > 0) {
      const s = this.softDown.uniforms, b = this.softBlur.uniforms;
      s.tDepth.value = this.scene.depthTexture; s.uProj.value.copy(proj); s.tSrc.value = this.scene.texture; s.uTexel.value.set(1 / this.width, 1 / this.height); s.uFocus.value.set(lens.focus, lens.range);
      this.pass(this.softDown, softs[0]);
      for (let i = 1; i < softs.length; i++) { b.tSrc.value = softs[i - 1].texture; b.uTexel.value.set(1 / softs[i - 1].width, 1 / softs[i - 1].height); this.pass(this.softBlur, softs[i]); }
    }
    const useAo = this.withAo && grade.ao > 0;
    if (useAo) {
      const a = this.aoPass.uniforms; a.tDepth.value = this.scene.depthTexture; a.uProj.value.copy(proj); a.uTexel.value.set(1 / this.aoA.width, 1 / this.aoA.height); a.uRadius.value = grade.aoRadius; a.uPixels.value = 0.5 * this.aoA.height * e[5];
      this.pass(this.aoPass, this.aoA);
      const b = this.blur.uniforms; b.tDepth.value = this.scene.depthTexture; b.uProj.value.copy(proj);
      b.tSrc.value = this.aoA.texture; b.uStep.value.set(1 / this.aoA.width, 0); this.pass(this.blur, this.aoB);
      b.tSrc.value = this.aoB.texture; b.uStep.value.set(0, 1 / this.aoA.height); this.pass(this.blur, this.aoA);
    }
    const d = this.down.uniforms;
    d.tSrc.value = this.scene.texture; d.uTexel.value.set(1 / this.width, 1 / this.height); d.uFirst.value = 1; this.pass(this.down, mips[0]);
    d.uFirst.value = 0;
    for (let i = 1; i < mips.length; i++) { d.tSrc.value = mips[i - 1].texture; d.uTexel.value.set(1 / mips[i - 1].width, 1 / mips[i - 1].height); this.pass(this.down, mips[i]); }
    const u = this.up.uniforms;
    for (let i = mips.length - 2; i >= 0; i--) { u.tSrc.value = mips[i + 1].texture; u.uTexel.value.set(1 / mips[i + 1].width, 1 / mips[i + 1].height); this.pass(this.up, mips[i]); }
    const f = this.final.uniforms;
    f.tDepth.value = this.scene.depthTexture; f.uProj.value.copy(proj); f.tScene.value = this.scene.texture; f.tBloom.value = mips[0].texture; f.tAo.value = this.aoA.texture;
    f.uBloom.value = grade.bloom / mips.length * 2.2; f.uAo.value = useAo ? grade.ao : 0; f.uExposure.value = grade.exposure; f.uContrast.value = grade.contrast; f.uSaturation.value = grade.saturation;
    f.uVignette.value = grade.vignette; f.uTint.value = grade.tint; f.uFogDensity.value = fogDensity;
    f.tSoft.value = softs[3].texture; f.uRush.value = lens.rush; f.uFringe.value = lens.fringe; f.uFocus.value.set(lens.focus, lens.range, lens.soft);
    // tints are applied in display space, so take the hex values as they are written
    f.uShadowTint.value.setHex(grade.shadowTint, THREE.LinearSRGBColorSpace); f.uHighTint.value.setHex(grade.highTint, THREE.LinearSRGBColorSpace);
    this.pass(this.final, target);
  }
  dispose(): void { this.scene.depthTexture?.dispose(); this.scene.dispose(); for (const m of this.mips) m.dispose(); for (const m of this.softs) m.dispose(); this.softDown.dispose(); this.softBlur.dispose(); this.aoA.dispose(); this.aoB.dispose(); this.quad.geometry.dispose(); for (const m of [this.down, this.up, this.aoPass, this.blur, this.final]) m.dispose(); }
}

// ---------------------------------------------------------------------------------------------
// Renderer

export type Quality = 'high' | 'medium' | 'low';
export interface Mood extends BackdropLook {
  key: number; keyIntensity: number; fill: number; fillIntensity: number;
  skyLight: number; groundLight: number; hemiIntensity: number;
  fog: number; fogDensity: number; fogGlow?: number; grade?: Partial<Grade>;
}

const SRGB = new Uint8Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; SRGB[i] = Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)); }

export class Gfx {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(70, 1, 0.3, 900);
  backdrop = new Backdrop();
  key = new THREE.DirectionalLight(0xffffff, 2);
  fill = new THREE.DirectionalLight(0xffffff, 0.6);
  hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  fog = new THREE.FogExp2(0xffffff, 0.01);
  /** high: everything. medium: no contact shading or multisampling. low: no post-processing. */
  quality: Quality = 'high';
  /** Step down by itself when the frame rate stays low (off when the player has picked a tier). */
  auto = true;
  grade: Grade = {...GRADE};
  /** What the lens is doing: each screen sets it, and it only ever touches the picture on the screen. */
  lensFx: Lens = {...NO_LENS};
  fps = 60;
  private post: Post | null = null;
  private photoPost: Post | null = null;
  private photoTarget: THREE.WebGLRenderTarget | null = null;
  private idTarget: THREE.WebGLRenderTarget | null = null;
  private idCamera = new THREE.PerspectiveCamera();
  private canPost: boolean;
  private slow = 0; private frames = 0; private clock = 0;
  private fogSun = new THREE.Color();
  time = 0;
  /** For measuring: draw at this many pixels per screen pixel, whatever the budget says (0 = off). */
  forceRatio = 0;
  constructor(public canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'});
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.autoClear = false;
    this.canPost = this.renderer.capabilities.isWebGL2 !== false && (this.renderer.extensions.has('EXT_color_buffer_float') || this.renderer.extensions.has('EXT_color_buffer_half_float'));
    const params = new URLSearchParams(location.search), asked = params.get('quality');
    if (asked === 'low' || asked === 'medium' || asked === 'high') { this.quality = asked; this.auto = false; }
    if (params.has('driven')) this.auto = false;
    this.scene.fog = this.fog;
    this.idCamera.layers.set(ID_LAYER);
    this.scene.add(this.backdrop.mesh, this.key, this.key.target, this.fill, this.fill.target, this.hemi);
    this.setQuality(this.quality);
    addEventListener('resize', () => this.resize());
  }
  resize(): void {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    // Sharp on small and medium screens, but never more pixels than a school laptop can fill.
    const ratio = Math.min(devicePixelRatio, this.quality === 'low' ? 1 : 1.5, Math.max(0.6, Math.sqrt((this.quality === 'high' ? 2.6e6 : this.quality === 'medium' ? 2e6 : 1.5e6) / (w * h))));
    this.renderer.setPixelRatio(this.forceRatio || ratio);
    this.renderer.setSize(w, h, false);
    this.post?.resize(Math.round(w * (this.forceRatio || ratio)), Math.round(h * (this.forceRatio || ratio)));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  /** Screen pixels that one metre covers at a distance of one metre, with the lens as it is now. */
  get lens(): number { return this.renderer.domElement.height / 2 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2); }
  setQuality(q: Quality): void {
    this.quality = q;
    const wantPost = q !== 'low' && this.canPost, samples = q === 'high' ? 4 : 0;
    if (this.post && (!wantPost || this.post.samples !== samples)) { this.post.dispose(); this.post = null; }
    if (wantPost && !this.post) {
      try { this.post = new Post(this.renderer, samples, q === 'high'); } catch (e) { console.warn('[gfx] post-processing unavailable', e); this.canPost = false; this.post = null; }
    }
    this.resize();
  }
  /** Lights, haze, backdrop and grade in one go. */
  mood(m: Mood): void {
    this.backdrop.set(m);
    this.key.color.setHex(m.key); this.key.intensity = m.keyIntensity; this.key.position.copy(m.lightDir).normalize().multiplyScalar(50);
    this.fill.color.setHex(m.fill); this.fill.intensity = m.fillIntensity; this.fill.position.copy(m.lightDir).normalize().multiplyScalar(-50).setY(-20);
    this.hemi.color.setHex(m.skyLight); this.hemi.groundColor.setHex(m.groundLight); this.hemi.intensity = m.hemiIntensity;
    this.fog.color.setHex(m.fog); this.fog.density = m.fogDensity;
    this.fogSun.setHex(m.light); shared.uFogGlow.value = m.fogGlow ?? 0.5; shared.uFogSunDir.value.copy(m.lightDir).normalize();
    this.grade = {...GRADE, ...m.grade};
  }
  private draw(camera: THREE.PerspectiveCamera, post: Post | null, target: THREE.WebGLRenderTarget | null, lens?: Lens): void {
    const renderer = this.renderer;
    this.backdrop.mesh.position.copy(camera.position); this.backdrop.mesh.scale.setScalar(camera.far * 0.6);
    // Fog is mixed in the buffer's colour space: linear with post-processing, display colours without.
    if (post) shared.uFogSun.value.copy(this.fogSun); else shared.uFogSun.value.copy(this.fogSun).convertLinearToSRGB();
    shared.uBloomMask.value = post ? 1 : 0;
    renderer.setRenderTarget(post ? post.scene : target);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(this.scene, camera);
    shared.uBloomMask.value = 0;
    if (post) post.finish(camera, this.grade, this.fog.density, target, lens);
    renderer.setRenderTarget(null);
  }
  render(dt: number): void {
    this.time += dt; shared.uTime.value = this.time;
    this.draw(this.camera, this.post, null, this.lensFx);
    // Step down one quality level at a time if the machine cannot keep up.
    this.frames++; this.clock += dt;
    if (this.clock >= 1) {
      this.fps = this.frames / this.clock; this.frames = 0; this.clock = 0;
      this.slow = this.fps < 28 ? this.slow + 1 : 0;
      if (this.auto && this.slow >= 4 && this.quality !== 'low') { this.slow = 0; this.setQuality(this.quality === 'high' ? 'medium' : 'low'); }
    }
  }
  /** A finished square picture from `view`, the same on every quality tier (the robot learns from these). */
  photo(view: THREE.PerspectiveCamera, size = 320): ImageData {
    if (!this.photoTarget || this.photoTarget.width !== size) {
      this.photoTarget?.dispose(); this.photoPost?.dispose();
      this.photoTarget = new THREE.WebGLRenderTarget(size, size, {type: THREE.UnsignedByteType, depthBuffer: !this.canPost, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter});
      this.photoPost = null;
      if (this.canPost) { try { this.photoPost = new Post(this.renderer, 0, true); this.photoPost.resize(size, size); } catch { this.photoPost = null; } }
    }
    view.updateMatrixWorld();
    shared.uSkin.value = 0.12;
    this.draw(view, this.photoPost, this.photoTarget);
    shared.uSkin.value = 1;
    const raw = new Uint8Array(size * size * 4);
    this.renderer.readRenderTargetPixels(this.photoTarget, 0, 0, size, size, raw);
    const out = new ImageData(size, size), data = out.data, row = size * 4, encode = !this.photoPost;
    for (let y = 0; y < size; y++) {
      const from = (size - 1 - y) * row, to = y * row;
      for (let i = 0; i < row; i += 4) {
        data[to + i] = encode ? SRGB[raw[from + i]] : raw[from + i]; data[to + i + 1] = encode ? SRGB[raw[from + i + 1]] : raw[from + i + 1];
        data[to + i + 2] = encode ? SRGB[raw[from + i + 2]] : raw[from + i + 2]; data[to + i + 3] = 255;
      }
    }
    return out;
  }
  /** Which organelle covers each pixel of a `size` x `size` view (0 = none), top row first. */
  ids(view: THREE.PerspectiveCamera, size = 64): Uint8Array {
    if (!this.idTarget || this.idTarget.width !== size) {
      this.idTarget?.dispose();
      this.idTarget = new THREE.WebGLRenderTarget(size, size, {type: THREE.UnsignedByteType, depthBuffer: true, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, colorSpace: THREE.NoColorSpace});
    }
    view.updateMatrixWorld();
    const c = this.idCamera;
    c.fov = view.fov; c.aspect = view.aspect; c.near = view.near; c.far = view.far; c.updateProjectionMatrix();
    c.position.copy(view.position); c.quaternion.copy(view.quaternion); c.updateMatrixWorld();
    const renderer = this.renderer;
    renderer.setRenderTarget(this.idTarget);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(this.scene, c);
    const raw = new Uint8Array(size * size * 4);
    renderer.readRenderTargetPixels(this.idTarget, 0, 0, size, size, raw);
    renderer.setRenderTarget(null);
    const out = new Uint8Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) out[y * size + x] = raw[((size - 1 - y) * size + x) * 4];
    return out;
  }
}

/** Flat material that writes one id (1..255) into the red channel, for the id pass. */
export function idMaterial(id: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {uId: {value: id / 255}}, fog: false, toneMapped: false,
    vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uId; void main(){ gl_FragColor = vec4(uId, 0.0, 0.0, 1.0); }',
  });
}
/** Give every mesh under `root` an invisible twin that only the id pass sees. */
export function tagIds(root: THREE.Object3D, material: THREE.Material): void {
  const meshes: THREE.Mesh[] = [];
  root.traverse(o => { if ((o as THREE.Mesh).isMesh && o.layers.mask === 1) meshes.push(o as THREE.Mesh); });
  for (const m of meshes) {
    const twin = new THREE.Mesh(m.geometry, material);
    twin.layers.set(ID_LAYER);
    twin.matrixAutoUpdate = false;   // rides on its sibling's parent; kept as an identity child of the mesh itself
    m.add(twin);
  }
}
