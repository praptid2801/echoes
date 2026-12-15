/**
 * How to play, the first time you play on this computer: three short cards from the rulebook,
 * then the help card and key hints take over during play. Shown once (Enter or click to go on);
 * "How to play" in the corner brings it back.
 */
import { useEffect, useState } from 'react';

const CARDS: { title: string; body: string[]; keys?: [string, string][] }[] = [
  {
    title: 'Keep the Heart alive',
    body: [
      'The Heart is the planet’s life. It starts at 6 out of 12.',
      'Harvesting an Echo takes 1 from the Heart, restoring a grey place gives 1 back, and the rising tide takes 1 every 2 rounds.',
      'If the Heart reaches 0, the world falls silent: only whoever restored the most wins.',
    ],
  },
  {
    title: 'Your turn: walk, then one action',
    body: [
      'Glowing pools of light show where you can walk this turn (up to 2 steps; the Wanderer goes 3).',
      'Then choose one action: Harvest an Echo (the floating orbs), Solve a puzzle, Restore a grey place, Steal, or Block with thorns.',
      'Echoes are your points and what you spend to heal the world. Most points after 8 rounds wins.',
    ],
  },
  {
    title: 'Controls',
    body: ['The card at the top always says what to do next. Your panel (top right) holds your secret mission, trades, Tide guesses and chat.'],
    keys: [
      ['↑ ↓ ← →', 'Walk'],
      ['Shift', 'Run'],
      ['Enter', 'Stop on a glowing place'],
      ['Click', 'Go straight to a glowing place'],
      ['H P R T B', 'Harvest · Puzzle · Restore · Steal · Block'],
      ['E', 'End your turn'],
    ],
  },
];

export function Intro() {
  const [step, setStep] = useState(() => (localStorage.getItem('echoes:intro') === 'done' ? -1 : 0));
  const next = () =>
    setStep((s) => {
      if (s + 1 >= CARDS.length) {
        localStorage.setItem('echoes:intro', 'done');
        return -1;
      }
      return s + 1;
    });
  useEffect(() => {
    if (step < 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.key === 'Escape') {
          localStorage.setItem('echoes:intro', 'done');
          setStep(-1);
        } else next();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [step]);

  if (step < 0)
    return (
      <button className="howto-open" onClick={() => setStep(0)}>
        How to play
      </button>
    );
  const c = CARDS[step];
  return (
    <div className="intro" onClick={next}>
      <div className="intro-card" onClick={(e) => e.stopPropagation()}>
        <span className="intro-step">
          {step + 1} / {CARDS.length}
        </span>
        <h2>{c.title}</h2>
        {c.body.map((b, i) => (
          <p key={i}>{b}</p>
        ))}
        {c.keys && (
          <dl>
            {c.keys.map(([k, what]) => (
              <div key={k}>
                <dt>
                  {k.split(' ').map((x) => (
                    <kbd key={x}>{x}</kbd>
                  ))}
                </dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
        )}
        <button className="start" onClick={next}>
          {step + 1 < CARDS.length ? 'Next  ⏎' : 'Let’s play  ⏎'}
        </button>
      </div>
    </div>
  );
}
