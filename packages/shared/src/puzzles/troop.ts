/**
 * Troop tasks: short real-world challenges done at the table and judged by the
 * other players on their phones (majority yes = solved).
 *
 * The PDF and board name "the troop task" (testers enjoyed it) but don't define it.
 * This interpretation is documented in GAME_BALANCE.md and awaits confirmation.
 */
export interface TroopItem {
  id: string;
  task: string;
  tier: number;
}

const raw: string[] = [
  'Name 6 sea creatures in 20 seconds. The table counts.',
  'Get two other players to hum the same note with you for 5 seconds.',
  'Without words, act out a waterfall until someone guesses it.',
  'Tell a 3-sentence legend about the Heart. Everyone must hear the word "tide".',
  'Name a tree for each letter: O, P, M, W. You have 20 seconds.',
  'Balance on one foot and recite the five Drifters’ names.',
  'Make the sound of the ocean so well that someone else joins in.',
  'Get every player to say one word, building a sentence about the forest.',
  'Count backwards from 20 in twos without a mistake.',
  'Name 5 things that glow in the dark in 15 seconds.',
  'Lead the table in a slow "wave" that passes around everyone twice.',
  'Whisper a word to the player on your left; it must travel round and come back unchanged.',
  'Without speaking, get everyone to stand up.',
  'Name a colour for each realm and explain why in one sentence each.',
  'Name 4 things you would find in a rock pool in 15 seconds.',
  'Spell ECHOES backwards out loud, without writing it down.',
  'Draw a turtle in the air with your finger. Someone must guess it in 15 seconds.',
  'Get the player opposite you to laugh within 20 seconds, without touching them.',
  'Name 5 words that rhyme with "tide" in 20 seconds.',
  'Tap out a rhythm. The player on your right must copy it exactly.',
  'Describe a mushroom without saying "mushroom", "fungi" or "toadstool" until it is guessed.',
  'Everyone closes their eyes. Point to the person with the most Echoes. Majority judges if you were right.',
  'Name 3 birds, 3 fish and 3 flowers in 25 seconds.',
  'Invent a name for a new realm and sell it to the table in 15 seconds.',
  'Recite the three winning conditions, in order.',
  'Get two players to swap seats using only gestures.',
  'Say "the tide is turning" five times fast.',
  'Hum a tune. Someone at the table must name it in 20 seconds.',
  'Name 6 things that are blue in 15 seconds.',
  'Tell the table one true thing and one false thing. They must guess which is the lie, and fail.',
  'Make a sculpture of a coral reef using only your hands and one other player’s.',
  'Name a word for every letter of HEART, each about water.',
  'Copy the pose of the player on your left so well the table approves.',
  'Get everyone at the table to clap exactly in sync, three times.',
  'List the Drifters by their abilities, without looking.',
  'Explain how to harvest to an imaginary new player in under 10 seconds.',
  'Name 5 islands in 20 seconds.',
  'Recreate the sound of rain with the whole table, using fingers on the table.',
  'Count the number of shoes in the room within 15 seconds. The table checks.',
  'Make up a two-line poem about a firefly.',
  'Name 4 things a Keeper might carry, and why, in 20 seconds.',
  'Get a player who is not your ally to give you a high five.',
];

export const TROOP_TASKS: TroopItem[] = raw.map((task, i) => ({ id: `troop:${i}`, task, tier: 1 }));
