/**
 * Drowned Kingdom, ruins zone: "Enchanted Underwater Ruins".
 * Places: the kelp hollow by the old aqueduct, the coral terrace at the foot of the great stair,
 * the glowing archway at its top, the little arches of the bubble grotto, the crystal reef (front
 * right) and the kelp cave (upper left). Exits: back to the city (towards the viewer), through the
 * archway's portal to the Crystal Spire, and the cave tunnel up to the forest's Root Hollow.
 */
import type { ZoneDef } from './types';

export const kingdomRuins: ZoneDef = {
  id: 'kingdom-ruins',
  name: 'The Drowned Kingdom',
  optics: { fovY: 50, d0: 0.03, scale: 0.465, zMax: 200 },
  places: {
    'k.hollow': [740, 700],
    'k.terrace': [1100, 590],
    'k.archway': [1130, 470],
    'k.grotto': [1180, 765],
    'k.reef': [1420, 790],
    'k.cave': [330, 500],
  },
  exits: {
    'exit:k.kelp': [560, 941],
    'exit:k.jelly': [880, 941],
    'exit:k.spire': [1165, 330],
    'exit:f.roots': [285, 370],
  },
  routes: [
    { a: 'k.hollow', b: 'k.terrace', via: [[880, 640], [1000, 610]] },
    { a: 'k.terrace', b: 'k.archway', via: [[1110, 540]] },
    { a: 'k.archway', b: 'k.cave', via: [[1000, 440], [850, 420], [650, 395], [520, 420], [400, 480]] },
    { a: 'k.terrace', b: 'k.grotto', via: [[1150, 650], [1165, 715]] },
    { a: 'k.cave', b: 'k.reef', via: [[450, 640], [600, 780], [900, 860], [1200, 850]] },
    { a: 'k.grotto', b: 'k.reef', via: [[1300, 790]] },
    { a: 'k.hollow', b: 'exit:k.kelp', via: [[640, 820]] },
    { a: 'k.hollow', b: 'exit:k.jelly', via: [[820, 820]] },
    { a: 'k.archway', b: 'exit:k.spire', via: [[1150, 430], [1163, 390]] },
    { a: 'k.cave', b: 'exit:f.roots', via: [[300, 430]] },
  ],
  water: [[[480, 0], [1672, 0], [1672, 130], [480, 130]]],
  falls: [],
  sway: [
    [[0, 300], [100, 300], [100, 600], [0, 600]],
    [[220, 80], [520, 80], [520, 400], [220, 400]],
    [[380, 600], [540, 600], [540, 840], [380, 840]],
    [[1340, 500], [1470, 500], [1470, 700], [1340, 700]],
    [[1530, 0], [1672, 0], [1672, 330], [1530, 330]],
    [[0, 600], [300, 600], [300, 780], [0, 780]],
    [[1260, 660], [1430, 660], [1430, 800], [1260, 800]],
    [[700, 570], [900, 570], [900, 720], [700, 720]],
    // jellyfish drift
    [[670, 170], [760, 170], [760, 290], [670, 290]],
    [[1390, 90], [1490, 90], [1490, 220], [1390, 220]],
    [[1430, 270], [1500, 270], [1500, 360], [1430, 360]],
  ],
  sun: [700, 0],
  crystals: [
    [150, 190, 1.2],
    [150, 470, 1.3],
    [530, 590],
    [1165, 375, 1.1],
    [1490, 480, 1.2],
    [1550, 690, 1.3],
    [1075, 430],
  ],
  moteColor: '#d6f6ff',
  shade: '#071f3a',
  look: { glint: 0.35, rays: 0.9, rayColour: '#c9f2ff', flow: [0.2, 0.1], glow: '#a8c8ff', caustics: 1, bubbles: true },
  cameraCone: { x: 0.15, y: 0.06, forward: 0 },
  drifterHeight: 1.35,
};
