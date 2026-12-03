// The robot's brain, built the way Teachable Machine (and Winglab) do it:
// a MobileNet that is already good at seeing turns each picture into 1280 numbers,
// and a small network is trained on top of those, here on this computer, from the student's photos.
import type * as TF from '@tensorflow/tfjs';
import {rng} from '../engine/vox.ts';

let tfPromise: Promise<typeof TF> | null = null;
const getTf = () => (tfPromise ??= import('@tensorflow/tfjs').then(async tf => { await tf.ready(); return tf; }));

let vision: Promise<TF.LayersModel> | null = null;
/** Load the vision backbone (and run it once, so the first real picture is not slow). */
export function loadVision(): Promise<TF.LayersModel> {
  return (vision ??= (async () => {
    const tf = await getTf();
    const model = await tf.loadLayersModel(new URL('./model/model.json', location.href).href);
    tf.tidy(() => { (model.predict(tf.zeros([1, 224, 224, 3])) as TF.Tensor).dataSync(); });
    return model;
  })().catch(e => { vision = null; throw Error('The vision model could not load. ' + (e as Error).message); }));
}

const SIDE = 224;
/** The backbone sees a picture as a 7 x 7 grid. Pip pays most attention to the middle of it, the way a photographer frames a subject. */
const GRID = 7;
const FOCUS = (() => { const w: number[] = []; let sum = 0; for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) { const v = Math.exp(-((x - 3) ** 2 + (y - 3) ** 2) / (2 * 2.1 * 2.1)); w.push(v); sum += v; } return w.map(v => v / sum); })();
const HUES = 12, SWATCH = 28;
let swatch: CanvasRenderingContext2D | null = null;
/**
 * What colours are in the middle of the picture: twelve slices of the colour wheel plus white and grey.
 * Bright, strongly coloured pixels near the centre count most, so the dim water behind hardly counts at all.
 */
function colours(image: HTMLCanvasElement, out: Float32Array, at: number): void {
  if (!swatch) { const c = document.createElement('canvas'); c.width = c.height = SWATCH; swatch = c.getContext('2d', {willReadFrequently: true})!; }
  swatch.drawImage(image, 0, 0, SWATCH, SWATCH);
  const px = swatch.getImageData(0, 0, SWATCH, SWATCH).data, mid = (SWATCH - 1) / 2;
  let norm = 0;
  for (let y = 0, i = 0; y < SWATCH; y++) for (let x = 0; x < SWATCH; x++, i += 4) {
    const r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255, max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    const near = Math.exp(-((x - mid) ** 2 + (y - mid) ** 2) / (2 * (SWATCH * 0.24) ** 2)), sat = max ? d / max : 0;
    if (sat < 0.22) { out[at + HUES + (max > 0.72 ? 0 : 1)] += near * max * max * (1 - sat / 0.22); continue; }
    const hue = ((max === r ? (g - b) / d + 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) % 6) / 6 * HUES, lo = Math.floor(hue) % HUES, t = hue - Math.floor(hue), w = near * sat * max;
    out[at + lo] += w * (1 - t); out[at + (lo + 1) % HUES] += w * t;
  }
  for (let j = 0; j < HUES + 2; j++) norm += out[at + j] ** 2;
  norm = Math.sqrt(norm) || 1;
  for (let j = 0; j < HUES + 2; j++) out[at + j] /= norm;
}

/**
 * Turn pictures into feature vectors. Pip looks at each picture twice, once whole and once leaning in on
 * the middle of it, and also notes the colours in the middle. That is why a subject in the centre of the
 * square teaches it so much more than one at the edge, and why whatever is in the background matters less.
 */
export async function embed(images: HTMLCanvasElement[], onProgress?: (done: number) => void): Promise<Float32Array[]> {
  const tf = await getTf(), model = await loadVision(), out: Float32Array[] = [];
  for (let i = 0; i < images.length; i += 8) {
    const batch = images.slice(i, i + 8), n = batch.length;
    const features = tf.tidy(() => {
      const whole = tf.stack(batch.map(c => tf.image.resizeBilinear(tf.browser.fromPixels(c), [SIDE, SIDE]).toFloat())) as TF.Tensor4D;
      const middle = tf.image.cropAndResize(whole, batch.map(() => [0.19, 0.19, 0.81, 0.81]), batch.map((_, k) => k), [SIDE, SIDE]);
      const seen = model.predict(tf.concat([whole, middle], 0).div(127.5).sub(1)) as TF.Tensor;
      return seen.shape[1] === GRID && seen.shape[2] === GRID ? seen.mul(tf.tensor4d(FOCUS, [1, GRID, GRID, 1])).sum([1, 2]) : seen.mean([1, 2]);
    });
    const data = await features.data() as Float32Array;
    features.dispose();
    const width = data.length / (n * 2);
    for (let k = 0; k < n; k++) {
      const row = new Float32Array(width * 2 + HUES + 2);
      // each look counts the same
      for (const [from, to] of [[k, 0], [n + k, width]]) {
        let norm = 0;
        for (let j = 0; j < width; j++) norm += data[from * width + j] ** 2;
        norm = (Math.sqrt(norm) || 1) * Math.SQRT2;
        for (let j = 0; j < width; j++) row[to + j] = data[from * width + j] / norm;
      }
      colours(batch[k], row, width * 2);
      out.push(row);
    }
    onProgress?.(Math.min(1, (i + n) / images.length));
    await tf.nextFrame();
  }
  return out;
}

/** A photo and four slightly different copies of it (flipped, cropped, brighter), so a few photos go further. */
export function variants(image: HTMLCanvasElement, seed: number): HTMLCanvasElement[] {
  const r = rng(seed + 1), out: HTMLCanvasElement[] = [];
  const make = (flip: boolean, crop: number, bright: number) => {
    const c = document.createElement('canvas');
    c.width = c.height = SIDE;
    const ctx = c.getContext('2d')!, w = image.width * crop, x = (image.width - w) * r(), y = (image.height - w) * r();
    if (flip) { ctx.translate(SIDE, 0); ctx.scale(-1, 1); }
    ctx.filter = bright === 1 ? 'none' : `brightness(${bright})`;
    ctx.drawImage(image, x, y, w, w, 0, 0, SIDE, SIDE);
    return c;
  };
  out.push(make(false, 1, 1), make(true, 1, 1), make(false, 0.84, 1.08), make(true, 0.8, 0.93), make(false, 0.7, 1));
  return out;
}

export interface Sample { x: Float32Array; y: number; }
export interface Epoch { epoch: number; loss: number; accuracy: number; }

let head: TF.Sequential | null = null;
let headClasses = 0;

/** Train the small network on top: 1280 numbers in, one score per organelle out. */
export async function train(samples: Sample[], classes: number, epochs: number, onEpoch: (e: Epoch) => void | Promise<void>): Promise<void> {
  const tf = await getTf();
  head?.dispose();
  const model = head = tf.sequential();
  headClasses = classes;
  model.add(tf.layers.dense({inputShape: [samples[0].x.length], units: 64, activation: 'relu', kernelInitializer: tf.initializers.glorotUniform({seed: 42})}));
  model.add(tf.layers.dense({units: classes, activation: 'softmax', kernelInitializer: tf.initializers.glorotUniform({seed: 24})}));
  const optimizer = tf.train.adam(0.004);
  model.compile({optimizer, loss: 'categoricalCrossentropy', metrics: ['accuracy']});
  // a fixed shuffle: the same photos always teach the same robot
  const order = samples.map((_, i) => i), r = rng(7);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const width = samples[0].x.length, xs = new Float32Array(samples.length * width), ys = new Float32Array(samples.length * classes);
  order.forEach((s, i) => { xs.set(samples[s].x, i * width); ys[i * classes + samples[s].y] = 1; });
  const x = tf.tensor2d(xs, [samples.length, width]), y = tf.tensor2d(ys, [samples.length, classes]);
  try {
    await model.fit(x, y, {
      epochs, batchSize: Math.min(16, samples.length), shuffle: false,
      callbacks: {onEpochEnd: async (epoch, logs) => { await onEpoch({epoch: epoch + 1, loss: Number(logs?.loss ?? 0), accuracy: Number(logs?.acc ?? logs?.accuracy ?? 0)}); await tf.nextFrame(); }},
    });
  } finally { x.dispose(); y.dispose(); optimizer.dispose(); }
}

/** One row of scores (they add up to 1) per feature vector. With no training at all, every answer is a shrug. */
export async function classify(features: Float32Array[]): Promise<number[][]> {
  if (!head || !features.length) return features.map(() => []);
  const tf = await getTf(), width = features[0].length, flat = new Float32Array(features.length * width);
  features.forEach((f, i) => flat.set(f, i * width));
  const input = tf.tensor2d(flat, [features.length, width]), output = head.predict(input) as TF.Tensor;
  const data = await output.data();
  input.dispose(); output.dispose();
  return features.map((_, i) => Array.from(data.slice(i * headClasses, (i + 1) * headClasses)));
}
export function forget(): void { head?.dispose(); head = null; }
