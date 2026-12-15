/**
 * The rulebook, one step at a time: a short card saying what you can do right now and why,
 * with your own character's numbers. Everything here is read from the rules engine's views, so
 * it never disagrees with what the game will actually allow.
 */
import { CHARACTERS, type CharacterId, type PrivateView, type PublicView } from '@echoes/rules';
import { useEffect, useState } from 'react';
import { echoes, toScreen } from './net';

const EMBED = new URLSearchParams(location.search).has('embed');

interface Tip {
  title: string;
  lines: string[];
}

function tipFor(pub: PublicView, priv: PrivateView): Tip | null {
  const a = priv.abilities;
  const l = priv.legal;
  const t = pub.turn;
  const ch = priv.character ? CHARACTERS[priv.character as CharacterId] : null;
  const heartLow = pub.heart < pub.heartLowThreshold;

  if (pub.phase === 'lobby')
    return {
      title: 'Choose your Drifter',
      lines: [
        'Each Drifter bends one rule: more Echoes to start, a longer walk, cheaper restoring, better puzzles or bigger steals.',
        'You need at least 3 players. Computer players can fill the empty seats.',
      ],
    };
  if (pub.phase === 'tideShift') {
    if (priv.shifting && !priv.shifting.chosen)
      return {
        title: 'You are the Tide Shifter',
        lines: [
          'Choose one card in secret. Its rule changes the world for everyone, and only you will know which it is.',
          'The others may offer you trades to sway you. You decide whether to keep your word.',
          'Calm Tide changes nothing, and nobody can tell from the outside.',
        ],
      };
    return {
      title: 'The Tide is shifting',
      lines: [
        'Someone is secretly choosing a new rule for the world. Bargain with them now: offer a trade from the Trade tab.',
        `Afterwards, watch what changes. In the Tides tab you can guess the rule: it costs ${echoes(priv.guessCost)}, and a right guess scores points.`,
      ],
    };
  }
  if (pub.phase === 'chapterEnd' || pub.phase === 'gameOver')
    return {
      title: 'How the chapter was scored',
      lines: [
        `Every Echo you hold is a point${heartLow ? ', but halved because the Heart ended low' : ''}.`,
        'Each place you restored, a finished secret mission and right Tide guesses all add points.',
      ],
    };
  if (priv.puzzle)
    return {
      title: `Solve the ${priv.puzzle.name}`,
      lines: [`Solve it before the timer runs out to earn ${echoes(a.solveEchoes + priv.perks.solveBonus)}. A wrong answer ends your turn.`],
    };
  if (priv.judge && !priv.judge.voted)
    return { title: 'Be the judge', lines: ['Did they really do the Troop Task at the table? Vote honestly; the table decides together.'] };
  if (!t || !l.isMyTurn) {
    const who = pub.players.find((p) => p.id === t?.playerId)?.name ?? 'Someone';
    return {
      title: `${who}'s turn`,
      lines: [
        'Watch where they go and what they do: every harvest dims the Heart, every restore feeds it.',
        `Every ${pub.tideEveryRounds} rounds the rising tide takes 1 from the Heart. If it reaches 0, the world falls silent and the chapter ends.`,
        'You can trade or chat any time from the tabs below.',
      ],
    };
  }
  if (l.canMove)
    return {
      title: 'Step 1 of 2: walk',
      lines: [
        `You may walk up to ${a.moveRange} steps along the paths${ch?.id === 'wanderer' ? ' (the Wanderer goes one further)' : ''}. The glowing places are in reach.`,
        EMBED
          ? 'Hold the arrow keys to walk (Shift runs) and press Enter on a glowing pool of light, or click a glowing name to go straight there. A glowing “To …” sign leads into another realm.'
          : 'Walk with the joystick or the arrow keys and stop on a glowing place, or tap a place below to go straight there.',
        'Thorns block the way. Some places hide a Discovery the first time someone arrives.',
      ],
    };
  return {
    title: 'Step 2 of 2: one action',
    lines: [
      `Harvest (${EMBED ? 'H' : 'tap'}): take ${echoes(a.harvestEchoes)} where a glowing Echo orb floats. The place turns grey and the Heart loses 1.`,
      `Restore: spend ${echoes(l.restore.cost)} on the grey place you stand on. The Heart gains 1 and you score 2 points.`,
      `Solve a quick puzzle for ${echoes(a.solveEchoes + priv.perks.solveBonus)}, steal ${echoes(a.stealAmount)} from a player on your place, or put a thorn wall on a place within 2 steps for 1 round.`,
      heartLow ? 'The Heart is below 4! If the chapter ends like this, everyone’s Echoes count half.' : 'Greedy harvests win Echoes but hurt the Heart, and everyone loses if it dies.',
    ],
  };
}

export function Guide({ pub, priv }: { pub: PublicView; priv: PrivateView }) {
  const [open, setOpen] = useState(() => localStorage.getItem('echoes:guide') !== 'off');
  const tip = tipFor(pub, priv);
  // the big screen shows the same help in the world, so the side panel can stay closed
  const key = tip ? tip.title + tip.lines.join('|') : '';
  useEffect(() => toScreen({ type: 'echoes:tip', tip }), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!tip) return null;
  const toggle = () => {
    localStorage.setItem('echoes:guide', open ? 'off' : 'on');
    setOpen(!open);
  };
  if (!open)
    return (
      <button className="guide-open" onClick={toggle}>
        Rulebook help
      </button>
    );
  return (
    <aside className="guide">
      <header>
        <b>{tip.title}</b>
        <button className="ghost small" onClick={toggle} aria-label="Hide the rulebook help">
          Hide
        </button>
      </header>
      <ul>
        {tip.lines.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    </aside>
  );
}
