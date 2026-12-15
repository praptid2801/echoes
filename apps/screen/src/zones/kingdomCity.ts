/**
 * Drowned Kingdom, city zone: "Enchanted Underwater Crystal City".
 * Places: the sunken bridge, the stair up to the crystal cathedral, its glowing door, the kelp
 * ledge (left), the coral terrace (right) and the jellyfish ledge above it. Drifters swim, so a few
 * routes rise through open water. Exits: back to the Heart (down below the bridge), into the
 * cathedral (the Sunken Archway beyond), and off both sides to the ruins.
 */
import type { ZoneDef } from './types';

export const kingdomCity: ZoneDef = {
  id: 'kingdom-city',
  name: 'The Drowned Kingdom',
  // like the falls: near rocks ≈ 2.5 m, kelp ledge ≈ 5 m, stair ≈ 14 m, cathedral ≈ 27 m, surface ≈ 55 m
  optics: { fovY: 50, d0: 0.03, scale: 0.465, zMax: 200 },
  places: {
    'k.bridge': [960, 572],
    'k.steps': [625, 655],
    'k.spire': [748, 560],
    'k.kelp': [235, 505],
    'k.coral': [1480, 770],
    'k.jelly': [1600, 575],
  },
  exits: {
    'exit:heart': [1000, 941],
    'exit:heart2': [560, 941],
    'exit:k.hollow': [0, 430],
    'exit:k.hollow2': [1672, 330],
    'exit:k.archway': [700, 440],
  },
  routes: [
    { a: 'k.bridge', b: 'k.steps', via: [[860, 580], [760, 600], [690, 625]] },
    { a: 'k.bridge', b: 'k.coral', via: [[1110, 568], [1330, 650], [1390, 730]] },
    { a: 'k.steps', b: 'k.kelp', via: [[540, 600], [420, 560], [320, 520]] },
    { a: 'k.steps', b: 'k.spire', via: [[675, 610], [715, 585]] },
    { a: 'k.coral', b: 'k.jelly', via: [[1560, 700], [1590, 630]] },
    { a: 'k.coral', b: 'k.kelp', via: [[1300, 830], [1000, 780], [700, 770], [420, 660], [300, 560]] },
    { a: 'k.kelp', b: 'k.spire', via: [[380, 470], [560, 500], [680, 540]] },
    { a: 'k.bridge', b: 'exit:heart', via: [[990, 700], [1000, 850]] },
    { a: 'k.steps', b: 'exit:heart2', via: [[600, 760], [575, 870]] },
    { a: 'k.kelp', b: 'exit:k.hollow', via: [[120, 470]] },
    { a: 'k.jelly', b: 'exit:k.hollow2', via: [[1630, 470], [1650, 390]] },
    { a: 'k.spire', b: 'exit:k.archway', via: [[735, 500]] },
  ],
  // the sunlit surface far above ripples
  water: [[[0, 0], [1672, 0], [1672, 150], [0, 170]]],
  falls: [],
  sway: [
    [[0, 500], [120, 500], [120, 941], [0, 941]],
    [[90, 0], [420, 0], [420, 250], [90, 250]],
    [[170, 480], [560, 480], [560, 760], [170, 760]],
    [[0, 290], [270, 290], [270, 470], [0, 470]],
    [[160, 670], [400, 670], [400, 941], [160, 941]],
    [[920, 760], [1110, 760], [1110, 941], [920, 941]],
    [[1480, 520], [1672, 520], [1672, 760], [1480, 760]],
    [[1520, 80], [1672, 80], [1672, 240], [1520, 240]],
    // jellyfish drift
    [[1320, 170], [1480, 170], [1480, 340], [1320, 340]],
    [[870, 320], [950, 320], [950, 420], [870, 420]],
    [[1415, 425], [1500, 425], [1500, 520], [1415, 520]],
  ],
  sun: [900, 0],
  crystals: [
    [465, 500, 1.2],
    [180, 300, 1.3],
    [1262, 385, 1.3],
    [1435, 605],
    [460, 270],
    [1340, 560],
    [540, 860],
    [1030, 510],
    [745, 530],
  ],
  moteColor: '#d6f6ff',
  shade: '#06243a',
  look: { glint: 0.35, rays: 0.9, rayColour: '#c9f2ff', flow: [0.2, 0.1], glow: '#9ff3ff', caustics: 1, bubbles: true },
  cameraCone: { x: 0.15, y: 0.06, forward: 0 },
  drifterHeight: 1.35,
};
