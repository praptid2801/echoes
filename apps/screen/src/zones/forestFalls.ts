/**
 * Dreaming Forest, falls zone: "Enchanted Forest Bridge and Waterfalls".
 * Places and routes follow the painted path, the arched bridge and the river banks.
 */
import type { ZoneDef } from './types';

export const forestFalls: ZoneDef = {
  id: 'forest-falls',
  name: 'The Dreaming Forest',
  // 50° lens; sky disparity 0.03 = infinity; near path ≈ 4 m, bridge ≈ 15 m, falls ≈ 45 m
  optics: { fovY: 50, d0: 0.03, scale: 0.465, zMax: 400 },
  places: {
    'f.path': [650, 820],
    'f.glowcap': [405, 705],
    'f.elder': [545, 482],
    'f.bridge': [1090, 497],
    'f.rapids': [1500, 795],
    'f.falls': [1500, 462],
  },
  exits: {
    'exit:heart': [700, 941],
    'exit:heart2': [1672, 600],
    'exit:f.toadstool': [300, 560],
    'exit:f.toadstool2': [1620, 420],
    'exit:f.arches': [470, 452],
  },
  routes: [
    { a: 'f.path', b: 'exit:heart', via: [[680, 880]] },
    { a: 'f.bridge', b: 'exit:heart2', via: [[1250, 505], [1340, 548], [1460, 585], [1580, 598]] },
    { a: 'f.path', b: 'f.bridge', via: [[625, 720], [655, 620], [740, 585], [840, 565], [905, 530], [990, 500]] },
    { a: 'f.path', b: 'f.glowcap', via: [[580, 780], [500, 735], [445, 712]] },
    { a: 'f.path', b: 'f.elder', via: [[600, 735], [598, 640], [575, 560], [550, 515]] },
    { a: 'f.glowcap', b: 'f.elder', via: [[440, 640], [480, 570], [515, 515]] },
    { a: 'f.bridge', b: 'f.rapids', via: [[1250, 505], [1345, 550], [1470, 610], [1570, 670], [1560, 740]] },
    { a: 'f.rapids', b: 'f.falls', via: [[1590, 740], [1620, 650], [1600, 560], [1560, 500]] },
    { a: 'f.rapids', b: 'f.glowcap', via: [[1390, 830], [1230, 815], [1060, 840], [880, 885], [700, 870], [560, 790], [470, 735]] },
    { a: 'f.glowcap', b: 'exit:f.toadstool', via: [[360, 650], [320, 600]] },
    { a: 'f.falls', b: 'exit:f.toadstool2', via: [[1560, 445]] },
    { a: 'f.elder', b: 'exit:f.arches', via: [[505, 465]] },
  ],
  water: [
    // the river from under the bridge to the near right corner
    [[965, 610], [1060, 615], [1120, 660], [1190, 705], [1290, 760], [1410, 805], [1530, 845], [1672, 860], [1672, 941], [1210, 941], [1070, 885], [1005, 800], [975, 720]],
    // the pool under the far falls
    [[1290, 470], [1450, 470], [1460, 520], [1300, 525]],
  ],
  falls: [
    [[1330, 378], [1412, 378], [1420, 478], [1330, 478]],
    [[1336, 255], [1372, 255], [1374, 302], [1338, 302]],
    [[1018, 638], [1102, 638], [1104, 670], [1018, 670]],
  ],
  sway: [
    [[0, 560], [210, 560], [370, 810], [370, 941], [0, 941]],
    [[0, 0], [830, 0], [830, 185], [600, 205], [300, 235], [0, 210]],
    [[1390, 0], [1672, 0], [1672, 330], [1390, 300]],
  ],
  sun: [390, 120],
  crystals: [
    [120, 345],
    [632, 438],
    [1532, 540],
    [758, 540],
    [1242, 440],
  ],
  moteColor: '#ffe7a3',
  shade: '#1f3a24',
  cameraCone: { x: 0.15, y: 0.06, forward: 0 },
  drifterHeight: 1.35,
};
