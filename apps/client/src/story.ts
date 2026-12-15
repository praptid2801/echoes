/** Story text, verbatim from the zine (references/Rulebook and zine content.pdf, pages 1–8). */

export const STORY_PANELS: { title: string; lines: string[]; mood: 'balance' | 'meteor' | 'flood' | 'return' | 'paths' }[] = [
  {
    title: 'Before',
    mood: 'balance',
    lines: [
      'Once, the planet lived in balance. Ancient forests grew to the edge of the sea. Their roots reached under the water, and coral grew over old ruins. Creatures moved freely between land and sea.',
      'At the centre of it all was the Heart, the energy that kept everything alive.',
    ],
  },
  {
    title: 'The catastrophe',
    mood: 'meteor',
    lines: ["Then a meteor struck the planet's moon.", "The moon's pull changed, and the balance broke. Great tides rose and swept across the world."],
  },
  {
    title: 'The leaving',
    mood: 'flood',
    lines: [
      'Forests flooded and became the Drowned Kingdom. What stayed above water became the Dreaming Forest. Ecosystems collapsed, one after another.',
      "With nothing left to live on, the planet's people had to leave their home.",
    ],
  },
  {
    title: 'The return',
    mood: 'return',
    lines: [
      'Years later, the planet is still damaged. But its Heart still holds traces of life.',
      "Explorers called Drifters return to collect Echoes, glowing fragments of the planet's remaining energy. They hope to rebuild their home.",
    ],
  },
  {
    title: 'Two paths',
    mood: 'paths',
    lines: [
      'Not every Drifter agrees on what comes next.',
      'Take: harvest the Echoes now and rebuild civilisation.',
      'Restore: heal the planet first, so anything can grow again.',
      'Every choice has a cost. Each Echo taken weakens the Heart. Each tile restored brings it back. And the tides keep rising.',
    ],
  },
];

export const REVEAL = {
  title: 'Not just a story',
  intro: 'Our own world faces the same choice.',
  facts: [
    'Sea levels are rising.',
    'Forests are cleared faster than they can grow back.',
    'Coral reefs are losing their colour as oceans warm.',
    'Mangroves, the forests that protect our coasts, are disappearing.',
  ],
  outro: 'Like the two realms in the game, land and sea depend on each other. When one is harmed, both suffer.',
  closing: ["The question isn't how much you can collect.", "It's what will remain when you're done.", 'Will you take, or will you restore?'],
};

/** "How to win", from the rule book's inside panel 1. */
export const HOW_TO_WIN = [
  { title: 'Keep the Heart alive', text: 'The Heart starts at 6 of 12. Harvesting takes 1 away, restoring adds 1, and the rising tide takes 1 every 2 rounds. At 12 the world blooms: everyone gets 2 bonus points. At 0 the world falls silent: only the player who restored the most wins.' },
  { title: 'Score the most points', text: 'If the Heart lasts 8 rounds, the highest score wins. Each Echo is 1 point (half if the Heart ends below 4), each restore 2, each right rule guess 2.' },
  { title: 'Complete your secret mission', text: "It's worth 3 bonus points. You can lie about it, but you can't change it." },
];
