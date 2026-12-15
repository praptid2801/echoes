/** The five puzzle types, played on the solver's phone. Answers are checked on the server. */
import { useEffect, useState } from 'react';
import type { PrivateView, PublicView } from '@tides/shared';
import { send } from '../net';
import { secondsLeft, useNow } from '../ui/hooks';

const SYMBOL: Record<string, string> = { shell: '🐚', leaf: '🍃', star: '⭐', moon: '🌙', wave: '🌊', flame: '🔥' };

function Clock({ deadline, total }: { deadline: number; total?: number }) {
  const now = useNow(200);
  const left = secondsLeft(deadline, now);
  const [start] = useState(now);
  const span = total ?? Math.max(1, deadline - start);
  return (
    <div className="pz-clock">
      <div className="bar"><div style={{ width: `${Math.max(0, Math.min(100, ((deadline - now) / span) * 100))}%` }} /></div>
      <span className={left <= 5 ? 'urgent' : ''}>{left}s</span>
    </div>
  );
}

export function Puzzle({ p }: { p: NonNullable<PrivateView['puzzle']> }) {
  const answer = (a: string) => send({ type: 'puzzleAnswer', answer: a });
  const pr = p.prompt;
  return (
    <div className="puzzle col">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <strong className="display">{p.name}</strong>
      </div>
      <Clock deadline={p.deadline} />
      {pr.type === 'jumble' && <Jumble letters={pr.letters} hint={pr.hint} onAnswer={answer} />}
      {(pr.type === 'riddle' || pr.type === 'logic') && (
        <div className="col">
          <p className="pz-q">{pr.question}</p>
          {pr.options.map((o, i) => (
            <button key={i} className="btn ghost pz-opt" onClick={() => answer(String(i))}>{o}</button>
          ))}
        </div>
      )}
      {pr.type === 'memory' && <Memory sequence={pr.sequence} symbols={pr.symbols} showMs={pr.showMs} onAnswer={answer} />}
      {pr.type === 'troop' && (
        <div className="col center-text">
          <p className="pz-q">Do this at the table, out loud:</p>
          <p className="display" style={{ fontSize: '1.4rem' }}>“{pr.task}”</p>
          <p className="dim small">The other Drifters are judging on their phones.</p>
        </div>
      )}
    </div>
  );
}

function Jumble({ letters, hint, onAnswer }: { letters: string[]; hint: string; onAnswer: (a: string) => void }) {
  const [used, setUsed] = useState<number[]>([]);
  const word = used.map((i) => letters[i]).join('');
  useEffect(() => setUsed([]), [letters.join('')]);
  return (
    <div className="col">
      <p className="dim">Hint: {hint}</p>
      <div className="jumble-word" aria-live="polite">
        {letters.map((_, i) => (
          <span key={i}>{word[i] ?? ''}</span>
        ))}
      </div>
      <div className="jumble-letters">
        {letters.map((l, i) => (
          <button key={i} className="btn ghost" disabled={used.includes(i)} onClick={() => setUsed([...used, i])}>{l}</button>
        ))}
      </div>
      <div className="row">
        <button className="btn ghost small grow" onClick={() => setUsed(used.slice(0, -1))} disabled={!used.length}>Undo</button>
        <button className="btn ghost small grow" onClick={() => setUsed([])} disabled={!used.length}>Clear</button>
        <button className="btn small grow" disabled={used.length !== letters.length} onClick={() => onAnswer(word)}>Answer</button>
      </div>
    </div>
  );
}

function Memory({ sequence, symbols, showMs, onAnswer }: { sequence: string[]; symbols: string[]; showMs: number; onAnswer: (a: string) => void }) {
  const [phase, setPhase] = useState<'watch' | 'repeat'>('watch');
  const [step, setStep] = useState(0);
  const [input, setInput] = useState<string[]>([]);
  const per = showMs / sequence.length;
  useEffect(() => {
    if (phase !== 'watch') return;
    if (step >= sequence.length) {
      const t = setTimeout(() => setPhase('repeat'), 350);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setStep(step + 1), per);
    return () => clearTimeout(t);
  }, [phase, step]);
  useEffect(() => {
    if (input.length === sequence.length) onAnswer(input.join(','));
  }, [input]);
  if (phase === 'watch')
    return (
      <div className="col center-text">
        <p className="dim">Watch closely…</p>
        <div className="memory-show" key={step}>{step < sequence.length ? SYMBOL[sequence[step]] ?? sequence[step] : ''}</div>
        <p className="dim small">{Math.min(step + 1, sequence.length)} / {sequence.length}</p>
      </div>
    );
  return (
    <div className="col">
      <p className="dim">Now repeat the sequence ({input.length}/{sequence.length})</p>
      <div className="memory-input">{input.map((s, i) => <span key={i}>{SYMBOL[s]}</span>)}</div>
      <div className="memory-pad">
        {symbols.map((s) => (
          <button key={s} className="btn ghost" onClick={() => setInput([...input, s])} aria-label={s}>{SYMBOL[s] ?? s}</button>
        ))}
      </div>
      <button className="btn ghost small" onClick={() => setInput(input.slice(0, -1))} disabled={!input.length}>Undo</button>
    </div>
  );
}

export function TroopJudge({ pub, judge }: { pub: PublicView; judge: NonNullable<PrivateView['judge']> }) {
  const who = pub.players.find((p) => p.id === judge.solverId)?.name ?? 'They';
  return (
    <div className="puzzle col center-text">
      <strong className="display">Judge the Troop Task</strong>
      <Clock deadline={judge.deadline} />
      <p>{who} must:</p>
      <p className="display" style={{ fontSize: '1.3rem' }}>“{judge.task}”</p>
      {judge.voted ? (
        <p className="dim">Vote cast. Waiting for the others…</p>
      ) : (
        <div className="row">
          <button className="btn forest grow" onClick={() => send({ type: 'troopVote', yes: true })}>They did it ✓</button>
          <button className="btn danger grow" onClick={() => send({ type: 'troopVote', yes: false })}>Not quite ✗</button>
        </div>
      )}
    </div>
  );
}
