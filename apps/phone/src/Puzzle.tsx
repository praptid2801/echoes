/** The five puzzle kinds, played on the solver's phone (troop tasks are played at the table). */
import { MEMORY_SYMBOLS, type PrivateView } from '@echoes/rules';
import { useEffect, useState } from 'react';
import { table, useNow } from './net';

const GLYPH: Record<string, string> = { shell: '🐚', leaf: '🍃', star: '⭐', moon: '🌙', wave: '🌊', flame: '🔥' };

export function Puzzle({ puzzle }: { puzzle: NonNullable<PrivateView['puzzle']> }) {
  const now = useNow(250);
  const left = Math.max(0, Math.ceil((puzzle.deadline - now) / 1000));
  const p = puzzle.prompt;
  return (
    <section className="card puzzle">
      <header>
        <h2>{puzzle.name}</h2>
        <span className={`timer${left <= 10 ? ' low' : ''}`}>{left}s</span>
      </header>
      {p.type === 'jumble' && <Jumble letters={p.letters} hint={p.hint} />}
      {(p.type === 'riddle' || p.type === 'logic') && (
        <>
          <p className="question">{p.question}</p>
          <div className="options">
            {p.options.map((o, i) => (
              <button key={i} className="option" onClick={() => table.send({ type: 'puzzleAnswer', answer: String(i) })}>
                {o}
              </button>
            ))}
          </div>
        </>
      )}
      {p.type === 'memory' && <Memory sequence={p.sequence} showMs={p.showMs} />}
      {p.type === 'troop' && (
        <>
          <p className="question">{p.task}</p>
          <p className="muted">Do it now, out loud, at the table. The other players judge on their phones.</p>
        </>
      )}
    </section>
  );
}

function Jumble({ letters, hint }: { letters: string[]; hint: string }) {
  const [used, setUsed] = useState<number[]>([]);
  const word = used.map((i) => letters[i]).join('');
  return (
    <>
      <p className="muted">{hint}</p>
      <div className="answer">{word || ' '}</div>
      <div className="letters">
        {letters.map((l, i) => (
          <button key={i} className="letter" disabled={used.includes(i)} onClick={() => setUsed([...used, i])}>
            {l.toUpperCase()}
          </button>
        ))}
      </div>
      <div className="row">
        <button className="ghost" onClick={() => setUsed(used.slice(0, -1))} disabled={!used.length}>
          Undo
        </button>
        <button className="primary" disabled={used.length !== letters.length} onClick={() => table.send({ type: 'puzzleAnswer', answer: word })}>
          Answer
        </button>
      </div>
    </>
  );
}

function Memory({ sequence, showMs }: { sequence: string[]; showMs: number }) {
  const [showing, setShowing] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => {
    const id = setTimeout(() => setShowing(false), showMs);
    return () => clearTimeout(id);
  }, [showMs]);
  useEffect(() => {
    if (picked.length === sequence.length) table.send({ type: 'puzzleAnswer', answer: picked.join(',') });
  }, [picked, sequence.length]);
  if (showing)
    return (
      <>
        <p className="muted">Remember this order…</p>
        <div className="sequence">{sequence.map((s, i) => <span key={i}>{GLYPH[s] ?? s}</span>)}</div>
      </>
    );
  return (
    <>
      <p className="muted">Now tap them in the same order.</p>
      <div className="sequence">{sequence.map((_, i) => <span key={i}>{picked[i] ? GLYPH[picked[i]] : '·'}</span>)}</div>
      <div className="letters">
        {MEMORY_SYMBOLS.map((s) => (
          <button key={s} className="letter glyph" onClick={() => setPicked((p) => (p.length < sequence.length ? [...p, s] : p))}>
            {GLYPH[s]}
          </button>
        ))}
      </div>
      <button className="ghost" onClick={() => setPicked(picked.slice(0, -1))} disabled={!picked.length}>
        Undo
      </button>
    </>
  );
}
