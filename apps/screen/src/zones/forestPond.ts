/**
 * Dreaming Forest, pond zone: the still pool below the falls.
 * Places sit on the banks, the big lily pads and the stepping stones; routes hop across them.
 * The great branch leads back up to the Elder Tree; the upper falls lead back to the falls zone;
 * Root Hollow's tunnel (left edge) runs under the forest to the Kelp Cave in the Drowned Kingdom.
 */
import type { ZoneDef } from './types';

export const forestPond: ZoneDef = {
  id: 'forest-pond',
  name: 'The Dreaming Forest',
  // looking down into a pool: near rocks ≈ 2 m, front lily pads ≈ 4 m, middle ≈ 7 m, upper falls ≈ 30 m
  optics: { fovY: 50, d0: -0.029, scale: 0.581, zMax: 60 },
  places: {
    'f.toadstool': [1395, 215],
    'f.arches': [650, 262],
    'f.lily': [490, 618],
    'f.roots': [190, 540],
    'f.mushbank': [1460, 680],
    'f.fairy': [625, 850],
  },
  exits: {
    'exit:f.falls': [1290, 135],
    'exit:f.glowcap': [1080, 165],
    'exit:f.elder': [610, 25],
    'exit:k.cave': [0, 470],
  },
  routes: [
    { a: 'f.toadstool', b: 'exit:f.falls', via: [[1335, 175]] },
    { a: 'f.toadstool', b: 'exit:f.glowcap', via: [[1290, 225], [1170, 200]] },
    { a: 'f.arches', b: 'exit:f.elder', via: [[575, 190], [575, 100]] },
    { a: 'f.roots', b: 'exit:k.cave', via: [[95, 505]] },
    // across the stepping stones
    { a: 'f.toadstool', b: 'f.lily', via: [[1360, 330], [1240, 470], [1050, 510], [800, 560], [620, 600]] },
    { a: 'f.arches', b: 'f.lily', via: [[760, 345], [640, 440], [560, 540]] },
    { a: 'f.arches', b: 'f.roots', via: [[520, 330], [440, 405], [330, 470]] },
    { a: 'f.lily', b: 'f.mushbank', via: [[640, 700], [790, 722], [945, 735], [1180, 725], [1360, 700]] },
    { a: 'f.roots', b: 'f.fairy', via: [[300, 620], [400, 720], [500, 800]] },
    { a: 'f.mushbank', b: 'f.fairy', via: [[1350, 770], [1200, 800], [985, 860], [780, 865]] },
  ],
  water: [
    [[270, 305], [560, 285], [940, 280], [1250, 265], [1420, 330], [1540, 470], [1560, 560], [1420, 640], [1330, 830], [1280, 941], [620, 941], [420, 860], [330, 760], [250, 610], [260, 450]],
    // the run below the upper falls
    [[1050, 150], [1250, 120], [1290, 230], [1080, 220]],
  ],
  falls: [
    [[1258, 15], [1335, 15], [1335, 125], [1258, 125]],
    [[1205, 195], [1270, 195], [1270, 262], [1205, 262]],
  ],
  sway: [
    [[0, 0], [480, 0], [420, 230], [140, 300], [0, 330]],
    [[700, 0], [1180, 0], [1180, 70], [900, 95], [700, 60]],
    [[1420, 0], [1672, 0], [1672, 390], [1500, 340]],
    [[0, 690], [340, 720], [330, 941], [0, 941]],
    [[1540, 540], [1672, 540], [1672, 800], [1540, 800]],
  ],
  sun: [300, 10],
  // the lotus flowers glow softly instead of crystals
  crystals: [
    [358, 648],
    [1340, 390],
    [1315, 730],
    [750, 286],
    [386, 384],
  ],
  moteColor: '#e4ffc8',
  shade: '#0f2a22',
  // a still, shaded pool: faint glints, slow drift, gentle shafts
  look: { glint: 0.12, rays: 0.55, flow: [0.12, 0.08], glow: '#ffc4dc' },
  cameraCone: { x: 0.1, y: 0.04, forward: 0 },
  drifterHeight: 0.8,
};
