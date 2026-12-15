import * as THREE from 'three';

const cache = new Map<string, THREE.Texture>();

/** A soft round glow; with `ring` (0..1) it becomes a soft ring at that radius. */
export function softDisc(colour: string, ring = 0): THREE.Texture {
  const key = `${colour}:${ring}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const s = 128;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  const col = new THREE.Color(colour);
  const rgba = (a: number) => `rgba(${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)},${a})`;
  if (ring > 0) {
    grad.addColorStop(0, rgba(0));
    grad.addColorStop(Math.max(0, ring - 0.18), rgba(0.05));
    grad.addColorStop(ring, rgba(1));
    grad.addColorStop(Math.min(1, ring + 0.16), rgba(0.15));
    grad.addColorStop(1, rgba(0));
  } else {
    grad.addColorStop(0, rgba(1));
    grad.addColorStop(0.35, rgba(0.55));
    grad.addColorStop(1, rgba(0));
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}
