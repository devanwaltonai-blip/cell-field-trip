// Small DOM helpers shared by the screens.
import {KINDS, type KindId} from '../cell/catalog.ts';

type Kid = Node | string | number | null | false | undefined;
type Props = Record<string, string | number | boolean | null | undefined | ((e: any) => void)>;

/** Make an element: h('button', {class: 'big', onclick: go}, 'Start'). */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Props | null, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props) for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (typeof value === 'function') el.addEventListener(key.replace(/^on/, ''), value as EventListener);
    else if (key === 'class') el.className = String(value);
    else if (key === 'html') el.innerHTML = String(value);
    else if (key === 'style') el.style.cssText = String(value);
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  for (const kid of kids) if (kid !== null && kid !== undefined && kid !== false) el.append(typeof kid === 'object' ? kid : String(kid));
  return el;
}

/** Set text only when it changed (HUD values are written every frame). */
export function setText(el: HTMLElement, text: string): void { if (el.textContent !== text) el.textContent = text; }

const written = new WeakMap<HTMLElement, Record<string, string>>();
/** Set one inline style only when it changed: the page then has nothing to lay out again on most frames. */
export function setStyle(el: HTMLElement, name: string, value: string): void {
  let was = written.get(el);
  if (!was) written.set(el, was = {});
  if (was[name] !== value) { was[name] = value; el.style.setProperty(name, value); }
}

/** Pip's face for caption boxes: `eye` is the colour of its camera eye. */
export function pipFace(eye = '#5fe3ff'): string {
  return `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="7" y="0" width="2" height="2" fill="${eye}"/><rect x="7.5" y="2" width="1" height="2" fill="#8a94a6"/>
    <rect x="1" y="4" width="14" height="10" fill="#f6edd9"/><rect x="0" y="7" width="1" height="4" fill="#e2672a"/><rect x="15" y="7" width="1" height="4" fill="#e2672a"/>
    <rect x="2" y="5" width="12" height="8" fill="#1e2a36"/>
    <rect x="5" y="6" width="6" height="5" fill="${eye}"/><rect x="6" y="7" width="4" height="3" fill="#0c1118"/><rect x="6" y="7" width="1" height="1" fill="#fff"/>
    <rect x="6" y="12" width="4" height="1" fill="${eye}"/><rect x="1" y="14" width="14" height="1" fill="#dccfb4"/>
  </svg>`;
}

/** A coloured square that stands for an organelle. */
export const chip = (kind: KindId): HTMLElement => h('i', {class: 'chip', style: `background:${KINDS[kind].colour}`});

/** A photo in a white instant-film frame. */
export function polaroid(url: string, caption?: Kid, extra = ''): HTMLElement {
  return h('figure', {class: `polaroid ${extra}`}, h('img', {src: url, alt: '', draggable: 'false'}), caption ? h('figcaption', null, caption) : null);
}

/** How much to enlarge the HUD and the lab's pages for this window: type that reads well on a small laptop is tiny on a classroom screen. */
export const uiScale = (): number => Math.max(0.9, Math.min(1.6, innerHeight / 790));

export const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
export const commas = (n: number) => Math.round(n).toLocaleString('en-US');
