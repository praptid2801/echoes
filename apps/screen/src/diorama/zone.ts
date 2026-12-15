/**
 * A painted zone: one realm painting turned into 3D from the painter's own viewpoint.
 *
 * The painter's camera sits at the origin looking down −Z with +Y up. A pixel (px, py)
 * of the painting lies on the ray through it; its distance comes from the painting's
 * depth map (relative disparity from Depth Anything V2, built by tools/art).
 * Seen from the origin, the meshes reproduce the painting exactly.
 */
import * as THREE from 'three';

export interface ZoneOptics {
  /** vertical field of view of the painter's camera, degrees */
  fovY: number;
  /** disparity of "infinitely far" (the sky); disparity → distance: z = 1 / (scale·(d − d0)) */
  d0: number;
  scale: number;
  /** distance cap for the sky and far haze, metres */
  zMax: number;
}

export interface ZoneData {
  id: string;
  width: number;
  height: number;
  optics: ZoneOptics;
  /** disparity per pixel, 0..1 (1 = near) */
  depth: Float32Array;
  backDepth: Float32Array;
  main: THREE.Texture;
  back: THREE.Texture;
  painting: THREE.Texture;
}

const texLoader = new THREE.TextureLoader();

function loadTexture(url: string): Promise<THREE.Texture> {
  return new Promise((resolve, reject) =>
    texLoader.load(
      url,
      (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.anisotropy = 8;
        resolve(t);
      },
      undefined,
      reject,
    ),
  );
}

async function loadDisparity(url: string): Promise<Float32Array> {
  const buf = await (await fetch(url)).arrayBuffer();
  const raw = new Uint16Array(buf);
  const out = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw[i] / 65535;
  return out;
}

export async function loadZone(id: string, optics: ZoneOptics): Promise<ZoneData> {
  const base = `/realms/${id}`;
  const meta = await (await fetch(`${base}/meta.json`)).json();
  const [depth, backDepth, main, back, painting] = await Promise.all([
    loadDisparity(`${base}/depth.bin`),
    loadDisparity(`${base}/back_d.bin`),
    loadTexture(`${base}/main.png`),
    loadTexture(`${base}/back.png`),
    loadTexture(`${base}/painting.jpg`),
  ]);
  return { id, width: meta.width, height: meta.height, optics, depth, backDepth, main, back, painting };
}

/** Distance along −Z for a disparity. */
export function distanceFor(o: ZoneOptics, d: number): number {
  const v = o.scale * (d - o.d0);
  return v <= 1 / o.zMax ? o.zMax : Math.min(o.zMax, 1 / v);
}

/** Bilinear disparity at a (fractional) pixel. */
export function sampleDisparity(z: ZoneData, px: number, py: number, back = false): number {
  const src = back ? z.backDepth : z.depth;
  const x = Math.max(0, Math.min(z.width - 1.001, px));
  const y = Math.max(0, Math.min(z.height - 1.001, py));
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const i = y0 * z.width + x0;
  const a = src[i], b = src[i + 1], c = src[i + z.width], d = src[i + z.width + 1];
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}

/** The ray direction (z = −1) through a pixel. */
function rayFor(z: ZoneData, px: number, py: number, out: THREE.Vector3): THREE.Vector3 {
  const ty = Math.tan(THREE.MathUtils.degToRad(z.optics.fovY) / 2);
  const tx = ty * (z.width / z.height);
  return out.set(((px / z.width) * 2 - 1) * tx, (1 - (py / z.height) * 2) * ty, -1);
}

/** The 3D point of the painted surface at a pixel. */
export function unproject(z: ZoneData, px: number, py: number, out = new THREE.Vector3(), back = false): THREE.Vector3 {
  const dist = distanceFor(z.optics, sampleDisparity(z, px, py, back));
  return rayFor(z, px, py, out).multiplyScalar(dist);
}

/** The pixel a 3D point falls on, seen from the painter's camera. */
export function project(z: ZoneData, p: THREE.Vector3): { px: number; py: number } {
  const ty = Math.tan(THREE.MathUtils.degToRad(z.optics.fovY) / 2);
  const tx = ty * (z.width / z.height);
  const d = -p.z;
  return { px: ((p.x / d / tx + 1) / 2) * z.width, py: ((1 - p.y / d / ty) / 2) * z.height };
}

/**
 * A grid mesh of the painted surface, `step` pixels apart. Triangles that span a depth
 * jump larger than `tear` (in disparity) are left out: that is where the painting tears
 * and the back layer shows through.
 */
/** How far past the frame the surface runs, as a share of its half-size (matches CameraRig's SKIRT). */
export const SKIRT_SHARE = 0.25;

export function buildSurface(z: ZoneData, step: number, back: boolean, tear = 0.05): THREE.BufferGeometry {
  // a skirt: the surface runs on past the frame (repeating the edge pixels), so a camera that
  // turns a little never looks off the edge of the painting
  const mx = Math.ceil((SKIRT_SHARE * z.width) / 2 / step) * step;
  const my = Math.ceil((SKIRT_SHARE * z.height) / 2 / step) * step;
  const cols = Math.floor((z.width - 1 + 2 * mx) / step) + 1;
  const rows = Math.floor((z.height - 1 + 2 * my) / step) + 1;
  const pos = new Float32Array(cols * rows * 3);
  const uv = new Float32Array(cols * rows * 2);
  const disp = new Float32Array(cols * rows);
  const v = new THREE.Vector3();
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const px = Math.min(c * step - mx, z.width - 1 + mx);
      const py = Math.min(r * step - my, z.height - 1 + my);
      const cx = Math.max(0, Math.min(z.width - 1, px));
      const cy = Math.max(0, Math.min(z.height - 1, py));
      const i = r * cols + c;
      // sample at pixel centres so the mesh lines up with the texture exactly
      unproject(z, px + 0.5, py + 0.5, v, back);
      // the back layer sits a hair farther away: invisible from the painter's viewpoint,
      // and it never fights the main layer where both exist
      if (back) v.multiplyScalar(1.004);
      pos.set([v.x, v.y, v.z], i * 3);
      uv.set([(cx + 0.5) / z.width, 1 - (cy + 0.5) / z.height], i * 2);
      disp[i] = sampleDisparity(z, cx + 0.5, cy + 0.5, back);
    }
  const index: number[] = [];
  const ok = (a: number, b: number, c: number) =>
    back || Math.max(disp[a], disp[b], disp[c]) - Math.min(disp[a], disp[b], disp[c]) < tear;
  for (let r = 0; r < rows - 1; r++)
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
      if (ok(a, d, b)) index.push(a, d, b);
      if (ok(b, d, e)) index.push(b, d, e);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

/** Surface normal at a pixel, from neighbouring surface points. */
export function normalAt(z: ZoneData, px: number, py: number, r = 6): THREE.Vector3 {
  const c = unproject(z, px, py);
  const a = unproject(z, px + r, py).sub(c);
  const b = unproject(z, px, py - r).sub(c);
  return new THREE.Vector3().crossVectors(a, b).normalize();
}
