/**
 * The owner's art: the five Drifters (references/game characters) and the glowing Echo.
 * Files are copied by tools/art/copy_elements.mjs and tools/art/echo_orb.mjs into
 * public/realms/elements (gitignored).
 */
import * as THREE from 'three';

export const ELEMENTS = '/realms/elements';

/** Every Drifter is drawn from the owner's five SVGs (references/game characters). */
export const drifterArt = (character: string) => `${ELEMENTS}/characters/${character}.svg`;

/** The owner's glowing Echo, cut from its background by tools/art/echo_orb.mjs. */
export const ECHO_ORB = `${ELEMENTS}/echo.png`;

// ───────────────────────────── crisp SVG textures ─────────────────────────────

const cache = new Map<string, Promise<THREE.Texture>>();

/**
 * Loads an SVG and rasterises it at `px` pixels tall, so it stays sharp on a big screen
 * (an <img> of an SVG would otherwise be drawn at its small intrinsic size).
 */
export function svgTexture(url: string, px = 768): Promise<THREE.Texture> {
  const key = `${url}@${px}`;
  let p = cache.get(key);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        const aspect = (img.naturalWidth || 1) / (img.naturalHeight || 1);
        const canvas = document.createElement('canvas');
        canvas.height = px;
        canvas.width = Math.max(1, Math.round(px * aspect));
        canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        resolve(tex);
      };
      img.onerror = () => reject(new Error(`could not load ${url}`));
      img.src = url;
    });
    cache.set(key, p);
  }
  return p;
}

/** A Drifter's art as a texture: SVGs rasterised crisply, PNGs as they are. Cached. */
export function artTexture(url: string): Promise<THREE.Texture> {
  if (url.endsWith('.svg')) return svgTexture(url, 1024);
  let p = cache.get(url);
  if (!p) {
    p = new THREE.TextureLoader().loadAsync(url).then((t) => ((t.colorSpace = THREE.SRGBColorSpace), t));
    cache.set(url, p);
  }
  return p;
}

/** Texture aspect (width / height). */
export const aspectOf = (t: THREE.Texture) => {
  const im = t.image as { width: number; height: number } | undefined;
  return im ? im.width / im.height : 1;
};
