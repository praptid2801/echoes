/**
 * The Heart: "Floating Crystal Heart Shrine". One place, the glowing pool at the foot of the
 * shrine stair, beneath the floating crystal heart. Four ways out: two to the forest (the left
 * arch, the path towards the viewer) and two to the Drowned Kingdom (the right arch, the steps).
 */
import type { ZoneDef } from './types';

export const heart: ZoneDef = {
  id: 'heart',
  name: 'The Heart',
  // sky ≈ 110 m, the heart ≈ 17 m, the pool ≈ 10 m, the near steps ≈ 6 m, near crystals ≈ 3 m
  optics: { fovY: 50, d0: 0.03, scale: 0.465, zMax: 400 },
  places: {
    'heart': [870, 690],
  },
  exits: {
    'exit:f.bridge': [215, 470],
    'exit:f.path': [560, 941],
    'exit:k.bridge': [1130, 520],
    'exit:k.steps': [1180, 941],
  },
  routes: [
    { a: 'heart', b: 'exit:f.bridge', via: [[600, 700], [420, 620], [280, 520]] },
    { a: 'heart', b: 'exit:f.path', via: [[760, 760], [650, 860]] },
    { a: 'heart', b: 'exit:k.bridge', via: [[1000, 670], [1080, 600]] },
    { a: 'heart', b: 'exit:k.steps', via: [[980, 780], [1100, 870]] },
  ],
  // the glowing pool
  water: [[[780, 662], [962, 662], [962, 698], [780, 698]]],
  falls: [
    [[1440, 120], [1490, 120], [1490, 250], [1440, 250]],
    [[1360, 380], [1440, 380], [1440, 560], [1360, 560]],
    [[1500, 400], [1550, 400], [1550, 520], [1500, 520]],
    [[515, 330], [540, 330], [540, 420], [515, 420]],
  ],
  sway: [
    [[150, 0], [540, 0], [540, 220], [150, 220]],
    [[90, 90], [420, 90], [420, 450], [90, 450]],
    [[1450, 170], [1672, 170], [1672, 310], [1450, 310]],
    [[0, 730], [260, 730], [260, 941], [0, 941]],
  ],
  sun: [850, 40],
  crystals: [
    [855, 320, 2.2],
    [870, 680, 1.4],
    [180, 470],
    [205, 740],
    [1560, 680],
    [470, 660],
    [715, 490],
    [1000, 500],
    [1385, 320],
    [842, 75],
    [670, 175],
    [1520, 490],
  ],
  moteColor: '#ffd9f5',
  shade: '#3a2450',
  look: { glint: 0.6, rays: 0.7, rayColour: '#ffc8f0', glow: '#ffb0ec' },
  cameraCone: { x: 0.15, y: 0.06, forward: 0 },
  drifterHeight: 1.35,
};
