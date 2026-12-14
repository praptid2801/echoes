/**
 * Chapter definitions. The PDF says only that a new chapter reshuffles the map,
 * deals new missions and new Tide cards, and carries scores and the Heart over.
 * Anything else (new realms, harder puzzles) is an open design question, so the
 * hooks exist here but every chapter currently plays the same way.
 */
export interface ChapterDef {
  /** 1-based chapter number */
  number: number;
  title: string;
  /** puzzle difficulty tier to draw from (1 = base pool). Hook for future chapters. */
  puzzleTier: number;
  /** optional subset of TIDE_RULES ids for this chapter; undefined = whole pool */
  tideRulePool?: string[];
}

export const CHAPTERS: ChapterDef[] = [
  { number: 1, title: 'Chapter I: The Fading', puzzleTier: 1 },
  { number: 2, title: 'Chapter II: The Undertow', puzzleTier: 1 },
  { number: 3, title: 'Chapter III: The Long Tide', puzzleTier: 1 },
];

/** Chapters past the defined list repeat the last definition with a new number. */
export function chapterDef(n: number): ChapterDef {
  const def = CHAPTERS[Math.min(n, CHAPTERS.length) - 1];
  return n <= CHAPTERS.length ? def : { ...def, number: n, title: `Chapter ${n}` };
}
