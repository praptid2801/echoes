/** The phone: join → pick a Drifter → play (walk, act, solve, judge, shift) → results. */
import { CHARACTERS, PUZZLE_INFO, type CharacterId, type PrivateView, type PublicView, type PuzzleType } from '@echoes/rules';
import { placeDef } from '@echoes/world';
import { useCallback, useEffect, useState } from 'react';
import { DPad } from './DPad';
import { Puzzle } from './Puzzle';
import { Chat, Tides, Trade } from './Social';
import { Guide } from './Guide';
import { echoes, puzzleName, screenOrigin, seats, table, toScreen, useNow, useTable } from './net';

/** The owner's five Drifters (SVG), served by the screen app. */
const ART_ORIGIN = import.meta.env.DEV ? `//${location.hostname}:5320` : '';
const drifterArt = (c: string) => `${ART_ORIGIN}/realms/elements/characters/${c}.svg`;
const placeName = (id: string) => placeDef(id)?.name ?? id;
const EMBED = new URLSearchParams(location.search).has('embed');
const codeFromUrl = () => new URLSearchParams(location.search).get('code')?.toUpperCase() ?? '';

export function App() {
  const t = useTable();
  // a reload: take the seat back without asking again
  useEffect(() => {
    const code = codeFromUrl() || localStorage.getItem('echoes:lastCode') || '';
    const name = new URLSearchParams(location.search).get('name');
    if (code && seats.getItem(`echoes:seat:${code}`)) void table.join(code);
    // playing on one computer: the big screen opens us with your name, so join straight away
    else if (code && name) void table.join(code, name);
  }, []);
  // back from a locked screen or another app (the camera, a message): reconnect at once
  useEffect(() => {
    const wake = () => document.visibilityState === 'visible' && table.wake();
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    window.addEventListener('focus', wake);
    return () => {
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
      window.removeEventListener('focus', wake);
    };
  }, []);
  // the big screen asks "go there" when you click a glowing place in the world
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== screenOrigin() || e.source !== window.parent) return;
      const m = e.data as { type?: string; to?: unknown; act?: unknown };
      if (m?.type === 'echoes:move' && typeof m.to === 'string') table.send({ type: 'move', to: m.to });
      // a key pressed on the big screen: press the same button here (only if it is allowed)
      if (m?.type === 'echoes:act' && typeof m.act === 'string' && /^[a-z]+$/.test(m.act))
        (document.querySelector(`[data-act="${m.act}"]:not(:disabled)`) as HTMLButtonElement | null)?.click();
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  const me = t.pub?.players.find((p) => p.id === t.playerId);
  const accent = me?.character ? CHARACTERS[me.character as CharacterId].color : '#b9a7ff';
  return (
    <div className={`app${EMBED ? ' embed' : ''}`} style={{ '--accent': accent } as React.CSSProperties}>
      {(t.status === 'in' || t.status === 'reconnecting') && t.pub && t.priv ? (
        <div className={t.status === 'reconnecting' ? 'offline' : undefined}>
          <Table pub={t.pub} priv={t.priv} standing={t.standing} />
        </div>
      ) : (
        <Join />
      )}
      {t.status === 'reconnecting' && (
        <button className="banner" onClick={() => table.wake()}>
          Reconnecting to the table… tap to retry
        </button>
      )}
      <div className="notes">
        {t.notes.map((n) => (
          <div key={n.id} className={`note ${n.tone}`}>
            {n.text}
          </div>
        ))}
      </div>
    </div>
  );
}

function Join() {
  const t = useTable();
  const [code, setCode] = useState(codeFromUrl());
  const [name, setName] = useState(localStorage.getItem('echoes:name') ?? '');
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem('echoes:name', name.trim());
    void table.join(code, name);
  };
  return (
    <form className="join" onSubmit={go}>
      <h1>Echoes</h1>
      <p className="tag">The future is yours to restore</p>
      <label>
        Table code
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4))} placeholder="ABCD" autoCapitalize="characters" inputMode="text" required minLength={4} />
      </label>
      <label>
        Your name
        <input value={name} onChange={(e) => setName(e.target.value.slice(0, 16))} placeholder="Name" required autoComplete="nickname" />
      </label>
      <button className="primary" disabled={t.status === 'joining' || code.length !== 4 || !name.trim()}>
        {t.status === 'joining' ? 'Joining…' : 'Join the table'}
      </button>
      {t.error && <p className="error">{t.error}</p>}
    </form>
  );
}

type Tab = 'play' | 'trade' | 'tides' | 'chat';

function Table({ pub, priv, standing }: { pub: PublicView; priv: PrivateView; standing: string | null }) {
  const [tab, setTab] = useState<Tab>('play');
  const [seenChat, setSeenChat] = useState(pub.chat.length);
  // your turn (or your Tide choice) always brings you back to Play
  const needsYou = priv.legal.isMyTurn || !!priv.puzzle || (!!priv.judge && !priv.judge.voted) || (!!priv.shifting && !priv.shifting.chosen);
  // things only these controls can do: the big screen opens its side panel for them
  const attention =
    !!priv.puzzle ||
    (!!priv.judge && !priv.judge.voted) ||
    (!!priv.shifting && !priv.shifting.chosen) ||
    pub.phase === 'tideShift' ||
    priv.tradesIn.length > 0;
  useEffect(() => toScreen({ type: 'echoes:attention', on: attention, source: 'table' }), [attention]);
  useEffect(() => {
    if (needsYou) setTab('play');
  }, [needsYou]);
  useEffect(() => {
    if (tab === 'chat') setSeenChat(pub.chat.length);
  }, [tab, pub.chat.length]);
  if (pub.phase === 'lobby')
    return (
      <>
        <Guide pub={pub} priv={priv} />
        <Lobby pub={pub} priv={priv} />
      </>
    );
  const badges: Record<Tab, number> = {
    play: needsYou && tab !== 'play' ? 1 : 0,
    trade: priv.tradesIn.length,
    tides: priv.guessableShifts.length,
    chat: Math.max(0, pub.chat.length - seenChat),
  };
  return (
    <>
      <Status pub={pub} priv={priv} />
      <main className="play">
        {tab === 'play' && (
          <>
            {/* on a phone the pad comes first; the explanation sits under it */}
            {EMBED && <Guide pub={pub} priv={priv} />}
            {pub.phase === 'playing' && <Playing pub={pub} priv={priv} standing={standing} />}
            {!EMBED && <Guide pub={pub} priv={priv} />}
            {pub.phase === 'tideShift' && <Shift pub={pub} priv={priv} onTrade={() => setTab('trade')} />}
            {(pub.phase === 'chapterEnd' || pub.phase === 'gameOver') && <Results pub={pub} priv={priv} />}
            <Mission priv={priv} />
          </>
        )}
        {tab === 'trade' && <Trade pub={pub} priv={priv} />}
        {tab === 'tides' && <Tides pub={pub} priv={priv} />}
        {tab === 'chat' && <Chat pub={pub} priv={priv} />}
      </main>
      <nav className="tabs">
        {(['play', 'trade', 'tides', 'chat'] as Tab[]).map((t) => (
          <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            {{ play: 'Play', trade: 'Trade', tides: 'Tides', chat: 'Chat' }[t]}
            {badges[t] > 0 && <i>{badges[t]}</i>}
          </button>
        ))}
      </nav>
    </>
  );
}

function Lobby({ pub, priv }: { pub: PublicView; priv: PrivateView }) {
  const takenBy = (c: string) => pub.players.find((p) => p.character === c);
  const ready = pub.players.length >= 3 && pub.players.every((p) => p.character);
  return (
    <main className="lobby">
      <h1>Choose your Drifter</h1>
      <p className="muted">
        Table {pub.roomCode} · {pub.players.length} {pub.players.length === 1 ? 'player' : 'players'}
      </p>
      <div className="characters">
        {Object.values(CHARACTERS).map((c) => {
          const who = takenBy(c.id);
          const mine = priv.character === c.id;
          return (
            <button
              key={c.id}
              className={`character${mine ? ' mine' : ''}`}
              style={{ '--c': c.color } as React.CSSProperties}
              disabled={!!who && !mine}
              onClick={() => table.pick(mine ? null : c.id)}
            >
              <img src={drifterArt(c.id)} alt="" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
              <span className="name">{c.name}</span>
              <span className="ability">{c.ability}</span>
              {who && <span className="who">{mine ? 'You' : who.name}</span>}
            </button>
          );
        })}
      </div>
      <button className="primary" disabled={!ready} onClick={() => table.start()}>
        {ready ? 'Start the chapter' : pub.players.length < 3 ? 'Waiting for at least 3 players' : 'Waiting for everyone to choose'}
      </button>
    </main>
  );
}

function Status({ pub, priv }: { pub: PublicView; priv: PrivateView }) {
  return (
    <header className="status">
      <div className="who">
        <strong>{priv.name}</strong>
        <span>{priv.character ? CHARACTERS[priv.character as CharacterId].name : ''}</span>
      </div>
      <div className="heart" title="The Heart">
        <span>Heart</span>
        <div className="bar">
          <i style={{ width: `${(pub.heart / pub.heartMax) * 100}%` }} className={pub.heart <= pub.heartLowThreshold ? 'low' : ''} />
        </div>
        <b>{pub.heart}</b>
      </div>
      <div className="echoes" title="Your Echoes">
        <b>{priv.echoes}</b>
        <span>Echoes</span>
      </div>
      <div className="round">
        Round {pub.round}/{pub.rounds}
      </div>
    </header>
  );
}

function Countdown({ until }: { until: number }) {
  const now = useNow();
  const s = Math.max(0, Math.ceil((until - now) / 1000));
  return <span className={`timer${s <= 15 ? ' low' : ''}`}>{s}s</span>;
}

function Playing({ pub, priv, standing }: { pub: PublicView; priv: PrivateView; standing: string | null }) {
  const turn = pub.turn;
  const legal = priv.legal;
  const [acting, setActing] = useState(false);
  const turnKey = `${turn?.playerId}:${turn?.startedAt}`;
  useEffect(() => setActing(false), [turnKey]);
  const steer = useCallback((x: number, y: number) => table.steer(x, y), []);

  if (priv.puzzle) return <Puzzle puzzle={priv.puzzle} />;
  if (priv.judge && !priv.judge.voted) return <Judge pub={pub} judge={priv.judge} />;
  if (!turn) return null;
  const active = pub.players.find((p) => p.id === turn.playerId);
  // a phone is a game controller: the big screen shows the world, this is the pad
  if (!EMBED) return <Controller pub={pub} priv={priv} standing={standing} acting={acting} setActing={setActing} steer={steer} />;
  if (!legal.isMyTurn)
    return (
      <section className="card waiting">
        <h2>{active?.name ?? 'Someone'} is playing</h2>
        {turn.puzzle ? <p className="muted">Solving {puzzleName(turn.puzzle.name)}{turn.puzzle.task ? `: “${turn.puzzle.task}”` : ''}</p> : <p className="muted">Watch the big screen.</p>}
        <Countdown until={turn.deadline} />
      </section>
    );

  const me = pub.players.find((p) => p.id === priv.playerId)!;
  if (legal.canMove && !acting) {
    const canStop = standing && legal.reachable.includes(standing);
    return (
      <section className="card turn">
        <header>
          <h2>Your turn: walk</h2>
          <Countdown until={turn.deadline} />
        </header>
        <p className="muted">
          You are at <b>{placeName(me.at)}</b>. Walk to a glowing place (up to {priv.abilities.moveRange} steps), then stop there.
        </p>
        <p className="go-label">Go straight to:</p>
        <div className="chips go">
          {legal.reachable.map((id) => (
            <button key={id} className="chip" onClick={() => table.send({ type: 'move', to: id })}>
              {placeName(id)}
            </button>
          ))}
        </div>
        <details className="shortcut" open={!EMBED}>
          <summary>Or walk there yourself (arrows)</summary>
          <DPad onSteer={steer} />
          <ArrowKeys onSteer={steer} />
          <button className="primary stop" disabled={!canStop} onClick={() => standing && table.send({ type: 'move', to: standing })}>
            {canStop ? `Stop at ${placeName(standing!)}` : standing && standing !== me.at ? `${placeName(standing)} is out of reach` : 'Walk onto a glowing place'}
          </button>
        </details>
        <button className="ghost" onClick={() => setActing(true)}>
          Stay at {placeName(me.at)}
        </button>
      </section>
    );
  }
  return <Actions pub={pub} priv={priv} />;
}

/** The arrow keys walk the Drifter too (and Enter stops on a glowing place). */
function ArrowKeys({ onSteer }: { onSteer: (x: number, y: number) => void }) {
  useEffect(() => {
    const keys = new Set<string>();
    const vec = () => {
      const x = (keys.has('arrowright') ? 1 : 0) - (keys.has('arrowleft') ? 1 : 0);
      const y = (keys.has('arrowup') ? 1 : 0) - (keys.has('arrowdown') ? 1 : 0);
      const l = Math.hypot(x, y) || 1;
      return [x / l, y / l] as const;
    };
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        keys.add(k);
        e.preventDefault();
      }
      if (k === 'enter') (document.querySelector('.stop:not(:disabled)') as HTMLButtonElement | null)?.click();
    };
    const up = (e: KeyboardEvent) => {
      keys.delete(e.key.toLowerCase());
      if (!keys.size) onSteer(0, 0);
    };
    const id = setInterval(() => keys.size && onSteer(...vec()), 50);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      clearInterval(id);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [onSteer]);
  return null;
}

const buzz = (ms: number | number[] = 18) => navigator.vibrate?.(ms);

/** The phone as a controller: a stick on the left, buttons on the right, one line of what to do. */
function Controller({
  pub,
  priv,
  standing,
  acting,
  setActing,
  steer,
}: {
  pub: PublicView;
  priv: PrivateView;
  standing: string | null;
  acting: boolean;
  setActing: (on: boolean) => void;
  steer: (x: number, y: number) => void;
}) {
  const turn = pub.turn!;
  const legal = priv.legal;
  const mine = legal.isMyTurn;
  const active = pub.players.find((p) => p.id === turn.playerId);
  const me = pub.players.find((p) => p.id === priv.playerId)!;
  const walking = mine && legal.canMove && !acting;
  const canStop = walking && !!standing && legal.reachable.includes(standing);
  // arriving on a glowing place: a buzz you can feel, and the whole pad turns gold
  useEffect(() => {
    if (canStop) buzz([40, 60, 40]);
  }, [canStop, standing]);
  if (mine && !walking) return <Actions pub={pub} priv={priv} pad />;
  return (
    <section className={`controller${canStop ? ' here' : ''}`}>
      <p className={`ctl-say${mine ? ' mine' : ''}${canStop ? ' here' : ''}`}>
        {canStop ? (
          <span>
            ★ <b>You're on {placeName(standing!)}.</b> Press <b>STOP</b> to play here.
          </span>
        ) : mine ? (
          <span>
            <b>Your turn.</b> Hold the arrows to walk to a <b>gold ring</b>. You stop on it by yourself.
          </span>
        ) : (
          <span>
            <b>{active?.name ?? 'Someone'}</b> is playing. Watch the big screen.
          </span>
        )}
        <Countdown until={turn.deadline} />
      </p>
      <div className="ctl-row">
        <div className="ctl-stick">
          <DPad onSteer={steer} disabled={!walking} />
        </div>
        <div className="ctl-buttons walk">
          <button
            className="face go"
            disabled={!canStop}
            onClick={() => {
              buzz(30);
              if (standing) table.send({ type: 'move', to: standing });
            }}
          >
            <b>{canStop ? 'STOP' : 'Stop'}</b>
            <small>{canStop ? `play at ${placeName(standing!)}` : walking && standing && standing !== me.at ? `${placeName(standing)} is too far` : walking ? 'lights up on a gold ring' : ''}</small>
          </button>
          <button
            className="face"
            disabled={!walking}
            onClick={() => {
              buzz();
              setActing(true);
            }}
          >
            <b>Stay</b>
            <small>{walking ? `act at ${placeName(me.at)}` : ''}</small>
          </button>
        </div>
      </div>
      <ArrowKeys onSteer={steer} />
      {walking && (
        <div className="shortcut ctl-quick">
          <p className="go-label">Or go straight to:</p>
          <div className="chips go">
            {legal.reachable.map((id) => (
              <button key={id} className="chip" onClick={() => table.send({ type: 'move', to: id })}>
                {placeName(id)}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

type Pick = null | 'solve' | 'restore' | 'steal' | 'block';

function Actions({ pub, priv, pad }: { pub: PublicView; priv: PrivateView; pad?: boolean }) {
  const l = priv.legal;
  const [pick, setPick] = useState<Pick>(null);
  const me = pub.players.find((p) => p.id === priv.playerId)!;
  const who = (id: string) => pub.players.find((p) => p.id === id)?.name ?? id;
  // the big screen shows these as an action bar, and opens this panel while a choice is open
  const summary = [
    { act: 'harvest', label: 'Harvest', hint: `+${echoes(priv.abilities.harvestEchoes)} · Heart −1`, a: l.harvest },
    { act: 'solve', label: 'Solve', hint: `A puzzle for ${echoes(priv.abilities.solveEchoes + priv.perks.solveBonus)}`, a: l.solve },
    { act: 'restore', label: 'Restore', hint: `${echoes(l.restore.cost)} · Heart +1 · 2 points`, a: l.restore },
    { act: 'steal', label: 'Steal', hint: `Take ${echoes(priv.abilities.stealAmount)}`, a: l.steal },
    { act: 'block', label: 'Block', hint: 'Thorns for a round', a: l.block.ok ? l.block : { ok: false, reason: 'Nowhere to block' } },
  ].map(({ a, ...x }) => ({ ...x, ok: a.ok, hint: a.ok ? x.hint : (a.reason ?? '') }));
  const summaryKey = JSON.stringify(summary);
  useEffect(() => {
    toScreen({ type: 'echoes:actions', actions: JSON.parse(summaryKey) });
    return () => toScreen({ type: 'echoes:actions', actions: null });
  }, [summaryKey]);
  useEffect(() => toScreen({ type: 'echoes:attention', on: !!pick, source: 'pick' }), [pick]);
  if (pick)
    return (
      <section className="card">
        <header>
          <h2>{{ solve: 'Choose a puzzle', restore: `Restore (${echoes(l.restore.cost)})`, steal: 'Steal from…', block: 'Block a place' }[pick]}</h2>
          <button className="ghost small" onClick={() => setPick(null)}>
            Back
          </button>
        </header>
        <div className="options">
          {pick === 'solve' &&
            (Object.keys(PUZZLE_INFO) as PuzzleType[]).map((k) => (
              <button key={k} className="option" onClick={() => table.send({ type: 'solve', puzzleType: k })}>
                <b>{PUZZLE_INFO[k].name}</b>
                <small>{PUZZLE_INFO[k].blurb}</small>
              </button>
            ))}
          {pick === 'restore' && l.restore.targets.map((id) => <Target key={id} label={placeName(id)} onClick={() => table.send({ type: 'restore', at: id })} />)}
          {pick === 'steal' && l.steal.targets.map((id) => <Target key={id} label={who(id)} onClick={() => table.send({ type: 'steal', targetId: id })} />)}
          {pick === 'block' && l.block.targets.map((id) => <Target key={id} label={placeName(id)} onClick={() => table.send({ type: 'block', at: id })} />)}
        </div>
      </section>
    );
  const act = (label: string, hint: string, a: { ok: boolean; reason?: string }, go: () => void, tone = '') => (
    <button
      className={`${pad ? 'face' : 'action'} ${tone}`}
      data-act={label.toLowerCase()}
      disabled={!a.ok}
      onClick={() => {
        if (pad) buzz();
        go();
      }}
    >
      <b>{label}</b>
      <small>{a.ok ? hint : a.reason}</small>
    </button>
  );
  if (pad)
    return (
      <section className="controller">
        <p className="ctl-say mine">
          <span>
            <b>Choose one action</b> at {placeName(me.at)}.
          </span>
          <Countdown until={pub.turn!.deadline} />
        </p>
        <div className="ctl-row">
          <div className="ctl-stick">
            <DPad onSteer={() => {}} disabled />
            <small>Walked</small>
          </div>
          <div className="ctl-buttons acts">
            {act('Harvest', `+${echoes(priv.abilities.harvestEchoes)} · Heart −1`, l.harvest, () => table.send({ type: 'harvest' }), 'warm')}
            {act('Solve', `puzzle · +${echoes(priv.abilities.solveEchoes + priv.perks.solveBonus)}`, l.solve, () => setPick('solve'))}
            {act('Restore', `${echoes(l.restore.cost)} · Heart +1`, l.restore, () =>
              l.restore.targets.length === 1 ? table.send({ type: 'restore', at: l.restore.targets[0] }) : setPick('restore'), 'good')}
            {act('Steal', `take ${echoes(priv.abilities.stealAmount)}`, l.steal, () => setPick('steal'), 'sly')}
            {act('Block', 'thorns, 1 round', l.block.ok ? l.block : { ok: false, reason: 'nowhere' }, () => setPick('block'))}
            <button className="face end" data-act="pass" onClick={() => (buzz(), table.send({ type: 'pass' }))}>
              <b>End</b>
              <small>no action</small>
            </button>
          </div>
        </div>
      </section>
    );
  return (
    <section className="card">
      <header>
        <h2>Your turn: act</h2>
        <Countdown until={pub.turn!.deadline} />
      </header>
      <p className="muted">
        At <b>{placeName(me.at)}</b>
      </p>
      <div className="actions">
        {act('Harvest', `+${echoes(priv.abilities.harvestEchoes)} · Heart −1`, l.harvest, () => table.send({ type: 'harvest' }), 'warm')}
        {act('Solve', `A puzzle for ${echoes(priv.abilities.solveEchoes + priv.perks.solveBonus)}`, l.solve, () => setPick('solve'))}
        {act('Restore', `${echoes(l.restore.cost)} · Heart +1 · 2 points`, l.restore, () =>
          l.restore.targets.length === 1 ? table.send({ type: 'restore', at: l.restore.targets[0] }) : setPick('restore'), 'good')}
        {act('Steal', `Take ${echoes(priv.abilities.stealAmount)}`, l.steal, () => setPick('steal'), 'sly')}
        {act('Block', 'Grow thorns for a round', l.block.ok ? l.block : { ok: false, reason: 'Nowhere to block' }, () => setPick('block'))}
      </div>
      <button className="ghost" data-act="pass" onClick={() => table.send({ type: 'pass' })}>
        End turn without acting
      </button>
    </section>
  );
}

const Target = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button className="option" onClick={onClick}>
    {label}
  </button>
);

function Judge({ pub, judge }: { pub: PublicView; judge: NonNullable<PrivateView['judge']> }) {
  const solver = pub.players.find((p) => p.id === judge.solverId)?.name ?? 'They';
  return (
    <section className="card judge">
      <header>
        <h2>Judge {solver}</h2>
        <Countdown until={judge.deadline} />
      </header>
      <p className="question">“{judge.task}”</p>
      <div className="row">
        <button className="ghost" onClick={() => table.send({ type: 'troopVote', yes: false })}>
          Not quite
        </button>
        <button className="primary" onClick={() => table.send({ type: 'troopVote', yes: true })}>
          They did it
        </button>
      </div>
    </section>
  );
}

function Shift({ pub, priv, onTrade }: { pub: PublicView; priv: PrivateView; onTrade: () => void }) {
  const sh = priv.shifting;
  const shifter = pub.players.find((p) => p.id === pub.shift?.shifterId)?.name ?? 'Someone';
  if (sh && !sh.chosen)
    return (
      <section className="card shift">
        <header>
          <h2>You shift the Tide</h2>
          <Countdown until={Math.max(sh.bargainUntil, sh.pickDeadline)} />
        </header>
        <p className="muted">Choose in secret. The others may try to bargain with you first.</p>
        <div className="options">
          {sh.options.map((c) => (
            <button key={c.id} className="option" onClick={() => table.send({ type: 'chooseTide', ruleId: c.id })}>
              <b>{c.name}</b>
              <small>{c.ruleText}</small>
            </button>
          ))}
        </div>
      </section>
    );
  return (
    <section className="card shift">
      <h2>The Tide is shifting</h2>
      <p className="muted">{sh ? 'Your choice is made. Keep it secret!' : `${shifter} is choosing a new rule in secret. Bargain with them now!`}</p>
      {pub.shift && <Countdown until={pub.shift.bargainUntil} />}
      {!sh && (
        <button className="primary" onClick={onTrade}>
          Offer {shifter} a trade
        </button>
      )}
    </section>
  );
}

function Results({ pub, priv }: { pub: PublicView; priv: PrivateView }) {
  const r = pub.result;
  if (!r) return null;
  const mine = r.scores.find((s) => s.playerId === priv.playerId);
  const rank = r.scores.findIndex((s) => s.playerId === priv.playerId) + 1;
  const won = r.winners.includes(priv.playerId);
  return (
    <section className="card results">
      <h2>{won ? 'You restored the most!' : `Chapter ${r.chapter} is over`}</h2>
      <p className="muted">{r.bloomed ? 'The world bloomed.' : r.reason === 'heartZero' ? 'The world fell silent.' : `The Heart ends at ${r.heart}.`}</p>
      {mine && (
        <dl className="score">
          <dt>Place</dt>
          <dd>#{rank}</dd>
          <dt>Echoes</dt>
          <dd>{mine.echoPoints}</dd>
          <dt>Restoring</dt>
          <dd>{mine.restorePoints}</dd>
          <dt>Mission</dt>
          <dd>{mine.missionPoints}</dd>
          <dt>Guesses</dt>
          <dd>{mine.guessPoints}</dd>
          <dt>Total</dt>
          <dd>
            <b>{mine.total}</b>
          </dd>
        </dl>
      )}
      <p className="muted">The big screen shows everyone's scores.</p>
    </section>
  );
}

function Mission({ priv }: { priv: PrivateView }) {
  const m = priv.mission;
  if (!m) return null;
  return (
    <details className="card mission">
      <summary>
        Secret mission{m.done ? ' ✓' : ''} <small>(only you can see this)</small>
      </summary>
      <b>{m.name}</b>
      <p>{m.text}</p>
      {m.progress && <p className="muted">{m.progress.label}{m.judgedAtEnd && !m.done ? (m.progress.onTrack ? ' · on track' : ' · not yet') : ''}</p>}
    </details>
  );
}
