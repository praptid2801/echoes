/**
 * Riddle pool (traditional folk riddles, reworded). Multiple choice so answers
 * can't be lost to typos on a phone keyboard. `answer` is the correct option text.
 */
export interface ChoiceItem {
  id: string;
  question: string;
  answer: string;
  distractors: [string, string, string];
  tier: number;
}

const raw: [string, string, [string, string, string]][] = [
  ['I speak without a mouth and hear without ears. I have no body, but I come alive with the wind.', 'An echo', ['A ghost', 'A shell', 'A bell']],
  ['What has roots nobody sees, is taller than trees, and up, up it goes, yet never grows?', 'A mountain', ['A tower', 'A cloud', 'An oak']],
  ['What can run but never walks, has a mouth but never talks?', 'A river', ['A clock', 'A fox', 'The wind']],
  ['The more you take, the more you leave behind. What are they?', 'Footsteps', ['Memories', 'Echoes', 'Breaths']],
  ['What gets wetter the more it dries?', 'A towel', ['A sponge', 'The sea', 'Rain']],
  ['What has a neck but no head?', 'A bottle', ['A swan', 'A guitar', 'A shirt']],
  ['What belongs to you, but other people use it more than you do?', 'Your name', ['Your boat', 'Your voice', 'Your time']],
  ['What has hands but cannot clap?', 'A clock', ['A tree', 'A starfish', 'A glove']],
  ['What can fill a room but takes up no space?', 'Light', ['Air', 'Water', 'Smoke']],
  ['What has many teeth but cannot bite?', 'A comb', ['A shark', 'A saw', 'A zipper']],
  ['What has one eye but cannot see?', 'A needle', ['A storm', 'A potato', 'A cyclops']],
  ['What goes up but never comes down?', 'Your age', ['Smoke', 'A kite', 'The tide']],
  ['What has a head and a tail but no body?', 'A coin', ['A comet', 'A snake', 'A tadpole']],
  ['I am light as a feather, yet the strongest person cannot hold me for long.', 'Breath', ['A bubble', 'A thought', 'A shadow']],
  ['I am full of holes but still hold water.', 'A sponge', ['A net', 'A reef', 'A sieve']],
  ['What can travel around the world while staying in one corner?', 'A stamp', ['A compass', 'The moon', 'A map']],
  ['I have cities but no houses, forests but no trees, and water but no fish.', 'A map', ['A dream', 'A painting', 'A globe']],
  ['The more of me there is, the less you see.', 'Darkness', ['Fog', 'Water', 'Light']],
  ['What is always in front of you but can never be seen?', 'The future', ['The horizon', 'Your nose', 'The wind']],
  ['Feed me and I live; give me a drink and I die.', 'Fire', ['A plant', 'A sponge', 'Salt']],
  ['What gets bigger the more you take away from it?', 'A hole', ['A shadow', 'A debt', 'The sea']],
  ['I have branches, but no fruit, no trunk and no leaves.', 'A bank', ['A river', 'Coral', 'A family']],
  ['What is so fragile that saying its name breaks it?', 'Silence', ['A promise', 'Glass', 'A secret']],
  ['What runs all around the garden without ever moving?', 'A fence', ['A path', 'A stream', 'A cat']],
  ['What can you keep after giving it to someone?', 'Your word', ['A gift', 'A smile', 'An echo']],
  ['What starts with T, ends with T, and has T in it?', 'A teapot', ['A tent', 'A toast', 'A tablet']],
  ['I have an eye but cannot see. I spin across the sea.', 'A hurricane', ['A whirlpool', 'A compass', 'A needle']],
  ['I fly without wings and cry without eyes.', 'A cloud', ['The wind', 'A bat', 'A ghost']],
  ['Born in water, I vanish when I return to it.', 'Ice', ['Salt', 'A fish', 'Foam']],
  ['I carry my house on my back, but I never built it. I find a new one when I grow.', 'A hermit crab', ['A snail', 'A turtle', 'A tortoise']],
  ['I have many rings but no fingers.', 'A tree', ['A phone', 'A planet', 'A bell']],
  ['I pull the tides but never touch the sea.', 'The moon', ['The wind', 'The sun', 'A whale']],
  ['What can be cracked, made, told and played?', 'A joke', ['An egg', 'A code', 'A game']],
  ['What has legs but never walks?', 'A table', ['A jellyfish', 'A river', 'A shadow']],
  ['What has words but never speaks?', 'A book', ['A parrot', 'A sign', 'A stone']],
  ['What runs through cities and fields but never moves?', 'A road', ['A river', 'A train', 'The wind']],
  ['What appears once in a minute, twice in a moment, and never in a thousand years?', 'The letter M', ['A blink', 'A comet', 'The letter E']],
  ['What has a bed but never sleeps, and a bank but no money?', 'A river', ['A garden', 'A hotel', 'A reef']],
  ['What can you break without ever touching it?', 'A promise', ['A wave', 'A shell', 'A mirror']],
  ['I am taken from a mine and shut in a wooden case, never let out, yet used by almost everyone.', 'Pencil lead', ['Gold', 'Coal', 'A diamond']],
  ['What has a thumb and four fingers but is not alive?', 'A glove', ['A statue', 'A starfish', 'A clock']],
  ['I have a heart that never beats, and leaves that never fall from a tree.', 'An artichoke', ['A book', 'A deck of cards', 'A stone']],
  ['What comes once in a year, twice in a week, but never in a day?', 'The letter E', ['A holiday', 'Rain', 'The letter W']],
  ['I am always hungry and must always be fed. The finger I lick will soon turn red.', 'Fire', ['A wolf', 'A shark', 'A thorn']],
  ['What can you hear but never see, and only answers when spoken to?', 'An echo', ['The wind', 'A ghost', 'A shell']],
];

export const RIDDLES: ChoiceItem[] = raw.map(([question, answer, distractors], i) => ({
  id: `riddle:${i}`,
  question,
  answer,
  distractors,
  tier: 1,
}));
