/**
 * Secret missions [PDF p.4]. Targets are configurable; the wording on phones is
 * generated from the target so text and logic never disagree.
 */
export type MissionId =
  | 'collectorsPath'
  | 'deepDiver'
  | 'restorer'
  | 'explorer'
  | 'thief'
  | 'gatekeeper'
  | 'merchant'
  | 'tideReader';

export interface MissionDef {
  id: MissionId;
  name: string;
  target: number;
  describe: (target: number) => string;
  /** true when the condition is only judged at the end (it can be lost again) */
  judgedAtEnd: boolean;
}

export const MISSIONS: Record<MissionId, MissionDef> = {
  collectorsPath: {
    id: 'collectorsPath',
    name: "The Collector's Path",
    target: 6,
    describe: (t) => `End the chapter holding at least ${t} Echoes.`,
    judgedAtEnd: true,
  },
  deepDiver: {
    id: 'deepDiver',
    name: 'The Deep Diver',
    // PDF: "harvest 2 Echoes in the Drowned Kingdom". One Harvest gives 2 Echoes,
    // so this is met by a single Harvest there. Kept literal; flagged in GAME_BALANCE.md.
    target: 2,
    describe: (t) => `Harvest ${t} Echoes in the Drowned Kingdom.`,
    judgedAtEnd: false,
  },
  restorer: {
    id: 'restorer',
    name: 'The Restorer',
    target: 3,
    describe: (t) => `Restore ${t} places.`,
    judgedAtEnd: false,
  },
  explorer: {
    id: 'explorer',
    name: 'The Explorer',
    target: 3,
    describe: (t) => `Visit ${t} kinds of space in each realm.`,
    judgedAtEnd: false,
  },
  thief: {
    id: 'thief',
    name: 'The Thief',
    target: 3,
    describe: (t) => `Steal ${t} times.`,
    judgedAtEnd: false,
  },
  gatekeeper: {
    id: 'gatekeeper',
    name: 'The Gatekeeper',
    target: 2,
    describe: (t) => `Block another player ${t} times.`,
    judgedAtEnd: false,
  },
  merchant: {
    id: 'merchant',
    name: 'The Merchant',
    target: 3,
    describe: (t) => `Complete ${t} trades.`,
    judgedAtEnd: false,
  },
  tideReader: {
    id: 'tideReader',
    name: 'The Tide Reader',
    target: 2,
    describe: () => 'Guess both hidden rules correctly.',
    // [RB] a right guess is revealed to the guesser at once, so this completes when met.
    judgedAtEnd: false,
  },
};

export const MISSION_IDS = Object.keys(MISSIONS) as MissionId[];
