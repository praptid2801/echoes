/**
 * Copies the owner's five Drifter SVGs from the private references/ folders into the screen's
 * gitignored art folder (apps/screen/public/realms/elements/characters). The realm element SVGs
 * are deliberately not used: the owner chose to keep the realms as painted.
 *
 *   node tools/art/copy_elements.mjs
 */
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const src = path.join(root, 'references');
const out = path.join(root, 'apps/screen/public/realms/elements');
/** "Object-3" is stored as "Object [Vectorized]-3.svg" */
const V = (n) => { const m = /^(.*?)(-\d+)?$/.exec(n); return `${m[1]} [Vectorized]${m[2] ?? ""}.svg`; };

/** [source folder, source file, destination folder, new name] */
const MAP = [
  // the owner's five Drifters (references/game characters), and nothing else
  ['game characters', V('image 83'), 'characters', 'wanderer'],
  ['game characters', V('image 84'), 'characters', 'archivist'],
  ['game characters', V('image 86'), 'characters', 'trickster'],
  ['game characters', V('image 88'), 'characters', 'keeper'],
  ['game characters', V('image 89'), 'characters', 'collector'],
];

let bytes = 0;
const missing = [];
for (const [dir, file, dest, name] of MAP) {
  const from = path.join(src, dir, file);
  if (!existsSync(from)) {
    missing.push(`${dir}/${file}`);
    continue;
  }
  mkdirSync(path.join(out, dest), { recursive: true });
  copyFileSync(from, path.join(out, dest, `${name}.svg`));
  bytes += statSync(from).size;
}
console.log(`copied ${MAP.length - missing.length} elements (${(bytes / 1e6).toFixed(1)} MB) to ${path.relative(root, out)}`);
if (missing.length) {
  console.error('missing:', missing.join(', '));
  process.exit(1);
}
