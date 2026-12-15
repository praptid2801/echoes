import { useEffect, useMemo, useRef, useState } from 'react';
import {
  C2S,
  CHARACTER_IDS,
  CHARACTERS,
  kindName,
  PUZZLE_INFO,
  type CharacterId,
  type PrivateView,
  type PublicView,
  type PuzzleType,
} from '@tides/shared';
import { joinGame, lastRoom, leave, resumePlayer, send, sendRaw, toast, useGame } from '../net';
import { Avatar, Emblem } from '../ui/Emblem';
import { fmt, secondsLeft, useNow } from '../ui/hooks';
import { narrate } from '../ui/narrate';
import { Puzzle, TroopJudge } from './Puzzles';
import './phone.css';

export default function PhoneApp() {
  const { pub, priv, conn } = useGame();
  const [tried, setTried] = useState(false);
  useEffect(() => {
    resumePlayer().finally(() => setTried(true));
  }, []);
  usePrivateToasts();

  if (!pub || !priv) return tried ? <Join /> : <div className="ph-center"><p className="display dim">Finding your way back…</p></div>;
  return (
    <div className="phone" style={{ ['--me' as any]: priv.character ? CHARACTERS[priv.character as CharacterId].color : '#b98cff' }}>
      {conn === 'reconnecting' && <div className="banner-conn">Reconnecting…</div>}
      {conn === 'lost' && (
        <div className="banner-conn" onClick={() => location.reload()}>Connection lost. Tap to rejoin</div>
      )}
      {pub.phase === 'lobby' ? <PickCharacter pub={pub} priv={priv} /> : <InGame pub={pub} priv={priv} />}
    </div>
  );
}

/** Private events become toasts on this phone only. */
function usePrivateToasts() {
  const events = useGame((s) => s.events);
  const last = useRef(0);
  useEffect(() => {
    const { pub, seat } = useGame.getState();
    const fresh = events.filter((e) => e.seq > last.current);
    if (!fresh.length) return;
    last.current = fresh[fresh.length - 1].seq;
    for (const e of fresh) {
      const mine = e.audience?.includes(seat?.playerId ?? '');
      const relevant = mine || ['stole', 'tradeResolved'].includes(e.kind);
      if (!relevant) continue;
      if (e.kind === 'stole' && e.targetId !== seat?.playerId) continue;
      const text = narrate(e, pub, seat?.playerId);
      if (text) toast(text, e.kind === 'missionComplete' || (e.kind === 'guessResult' && e.correct) ? 'good' : 'private');
      if (navigator.vibrate && (e.kind === 'stole' || e.kind === 'tradeOffered')) navigator.vibrate(80);
    }
  }, [events]);
}

// ───────────────────────────── join ─────────────────────────────

function Join() {
  const { conn, error } = useGame();
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get('code') ?? lastRoom());
  const [name, setName] = useState(() => localStorage.getItem('tides:name') ?? '');
  const busy = conn === 'connecting';
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem('tides:name', name.trim());
    joinGame(code, name.trim());
  };
  return (
    <form className="ph-join" onSubmit={submit}>
      <div className="ph-join-glow" aria-hidden />
      <h1 className="display">The World Between Tides</h1>
      <p className="dim">Your phone is your private controller. Keep it to yourself.</p>
      <label className="col">
        <span className="small dim">Room code (on the shared screen)</span>
        <input className="input code" value={code} maxLength={4} autoCapitalize="characters" autoComplete="off" inputMode="text"
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))} required aria-label="Room code" />
      </label>
      <label className="col">
        <span className="small dim">Your name</span>
        <input className="input" value={name} maxLength={16} onChange={(e) => setName(e.target.value)} required autoComplete="nickname" aria-label="Your name" />
      </label>
      {error && <p className="ph-error" role="alert">{error}</p>}
      <button className="btn block" disabled={busy || code.length !== 4 || !name.trim()}>
        {busy ? 'Joining…' : 'Join the game'}
      </button>
    </form>
  );
}

// ───────────────────────────── lobby ─────────────────────────────

function PickCharacter({ pub, priv }: { pub: PublicView; priv: PrivateView }) {
  const taken = new Map(pub.players.filter((p) => p.character && p.id !== priv.playerId).map((p) => [p.character, p.name]));
  return (
    <div className="ph-page">
      <header className="ph-lobby-head">
        <div>
          <div className="dim small">Room {pub.roomCode}</div>
          <h2>Hello, {priv.name}</h2>
        </div>
        <button className="btn ghost small" onClick={leave}>Leave</button>
      </header>
      <p className="dim">Choose your Drifter. Each has one strength.</p>
      <div className="chars">
        {CHARACTER_IDS.map((id) => {
          const c = CHARACTERS[id];
          const mine = priv.character === id;
          const by = taken.get(id);
          return (
            <button
              key={id}
              className={`char ${mine ? 'mine' : ''}`}
              disabled={!!by}
              style={{ ['--c' as any]: c.color }}
              onClick={() => sendRaw(C2S.chooseCharacter, { character: mine ? null : id })}
              aria-pressed={mine}
            >
              <Avatar id={id} size={54} />
              <div className="char-text">
                <strong>{c.name}</strong>
                <span className="char-ability">{c.ability}</span>
                <span className="dim small">{by ? `Chosen by ${by}` : c.lore}</span>
              </div>
            </button>
          );
        })}
      </div>
      <p className="dim small center-text">
        {priv.character ? 'Waiting for the shared screen to begin…' : 'Tap a Drifter to choose.'} ({pub.players.length} at the table, 3–5 needed)
      </p>
    </div>
  );
}

// ───────────────────────────── game ─────────────────────────────

type Tab = 'turn' | 'mission' | 'trade' | 'tides' | 'chat';

function InGame({ pub, priv }: { pub: PublicView; priv: PrivateView }) {
  const [tab, setTab] = useState<Tab>('turn');
  const myTurn = pub.turn?.playerId === priv.playerId;
  useEffect(() => {
    if (myTurn) {
      setTab('turn');
      navigator.vibrate?.([60, 40, 60]);
    }
  }, [myTurn, pub.round]);
  const incoming = priv.tradesIn.length;

  if ((pub.phase === 'chapterEnd' || pub.phase === 'gameOver') && pub.result) return <MyResult pub={pub} priv={priv} />;

  return (
    <div className="ph-game">
      <Header pub={pub} priv={priv} />
      {priv.shifting && <ShifterCards priv={priv} />}
      <main className="ph-main">
        {tab === 'turn' && <TurnTab pub={pub} priv={priv} />}
        {tab === 'mission' && <MissionTab priv={priv} />}
        {tab === 'trade' && <TradeTab pub={pub} priv={priv} />}
        {tab === 'tides' && <TidesTab pub={pub} priv={priv} />}
        {tab === 'chat' && <ChatTab pub={pub} priv={priv} />}
      </main>
      <nav className="ph-tabs">
        {(
          [
            ['turn', myTurn ? '⭐ Turn' : 'World'],
            ['mission', 'Mission'],
            ['trade', `Trade${incoming ? ` (${incoming})` : ''}`],
            ['tides', 'Tides'],
            ['chat', 'Chat'],
          ] as [Tab, string][]
        ).map(([k, label]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
            {label}
            {k === 'trade' && incoming > 0 && <i className="badge" />}
          </button>
        ))}
      </nav>
    </div>
  );
}

function Header({ pub, priv }: { pub: PublicView; priv: PrivateView }) {
  const c = priv.character ? CHARACTERS[priv.character as CharacterId] : null;
  return (
    <header className="ph-head">
      <Avatar id={priv.character as CharacterId | null} size={42} />
      <div className="grow">
        <strong>{priv.name}</strong>
        <div className="dim small">{c?.name} · {c?.ability}</div>
      </div>
      <div className="ph-echoes" aria-label={`${priv.echoes} Echoes`}>
        <i className="echo-dot" /> <strong>{priv.echoes}</strong>
      </div>
      <div className="ph-heart" aria-label={`Heart ${pub.heart} of ${pub.heartMax}`} title="The Heart">
        ♥ {pub.heart}
      </div>
    </header>
  );
}

// ── turn ──

type Mode = 'move' | 'restore' | 'block' | null;

function TurnTab({ pub, priv }: { pub: PublicView; priv: PrivateView }) {
  const now = useNow();
  const [mode, setMode] = useState<Mode>(null);
  const [solving, setSolving] = useState(false);
  const pending = useGame((s) => s.pending.size > 0);
  const t = pub.turn;
  const myTurn = t?.playerId === priv.playerId;
  const la = priv.legal;
  useEffect(() => {
    setMode(myTurn && la.canMove ? 'move' : null);
    setSolving(false);
  }, [myTurn, la.canMove, t?.startedAt]);

  if (pub.phase === 'tideShift') return <ShiftWaiting pub={pub} priv={priv} />;
  if (priv.puzzle) return <Puzzle p={priv.puzzle} />;
  if (priv.judge) return <TroopJudge pub={pub} judge={priv.judge} />;

  const current = pub.players.find((p) => p.id === t?.playerId);
  const left = t ? secondsLeft(t.deadline, now) : 0;
  const targets = mode === 'move' ? la.reachable : mode === 'restore' ? la.restore.targets : mode === 'block' ? la.block.targets : [];

  const tap = (x: number, y: number) => {
    if (!myTurn || !mode || !targets.some((q) => q.x === x && q.y === y)) return;
    if (mode === 'move') send({ type: 'move', to: { x, y } });
    if (mode === 'restore') send({ type: 'restore', at: { x, y } });
    if (mode === 'block') send({ type: 'block', at: { x, y } });
    setMode(null);
  };

  const here = pub.board.find((b) => b.x === pub.players.find((p) => p.id === priv.playerId)?.x && b.y === pub.players.find((p) => p.id === priv.playerId)?.y);

  return (
    <div className="col">
      {myTurn ? (
        <div className="ph-turn-head">
          <strong>Your turn</strong>
          <span className={`pill ${left <= 15 ? 'urgent' : ''}`}>{fmt(left)}</span>
        </div>
      ) : (
        <div className="ph-turn-head dim">
          <span>{current ? `${current.name} is taking their turn` : 'Waiting…'}</span>
          {t && <span className="pill">{fmt(left)}</span>}
        </div>
      )}
      {myTurn && <Coach priv={priv} mode={mode} />}
      <MiniMap pub={pub} me={priv.playerId} targets={targets} mode={mode} onTap={tap} />
      {here && (
        <p className="dim small center-text">
          You are on {here.realm === 'heart' ? 'the Heart' : kindName(here.realm, here.kind)}
          {here.grey ? ' (grey)' : here.echo ? ' · an Echo glows here' : ''}
        </p>
      )}
      {myTurn && !solving && (
        <div className="actions">
          {la.canMove && (
            <button className={`btn small ${mode === 'move' ? '' : 'ghost'}`} onClick={() => setMode(mode === 'move' ? null : 'move')}>
              {mode === 'move' ? 'Tap a glowing tile…' : `Move (up to ${priv.abilities.moveRange})`}
            </button>
          )}
          <Action label={`Harvest  +${priv.abilities.harvestEchoes}`} hint="Heart −1, tile turns grey" a={la.harvest} cls="forest" onClick={() => send({ type: 'harvest' })} busy={pending} />
          <Action label={`Solve  +${priv.abilities.solveEchoes + priv.perks.solveBonus}`} hint="A quick puzzle" a={la.solve} onClick={() => setSolving(true)} busy={pending} />
          <Action label={`Restore  −${la.restore.cost}`} hint="Heart +1, +2 points" a={la.restore} cls="sea" onClick={() => (la.restore.targets.length === 1 ? send({ type: 'restore', at: la.restore.targets[0] }) : setMode('restore'))} busy={pending} />
          <Action label={`Steal  ${priv.abilities.stealAmount}`} hint="From someone on your tile" a={la.steal} cls="danger" onClick={() => null} busy={pending}>
            {la.steal.ok && (
              <div className="row wrap">
                {la.steal.targets.map((id) => (
                  <button key={id} className="btn small danger" onClick={() => send({ type: 'steal', targetId: id })}>
                    from {pub.players.find((p) => p.id === id)?.name}
                  </button>
                ))}
              </div>
            )}
          </Action>
          <Action label="Block" hint="Thorn wall for a round" a={la.block} cls="ghost" onClick={() => setMode('block')} busy={pending} />
          <button className="btn small ghost" onClick={() => send({ type: 'pass' })} disabled={pending}>Rest (end turn)</button>
        </div>
      )}
      {myTurn && solving && (
        <div className="col">
          <strong>Choose a puzzle</strong>
          <div className="puzzle-pick">
            {(['jumble', 'riddle', 'logic', 'memory', 'troop'] as PuzzleType[]).map((p) => (
              <button key={p} className="btn small ghost" onClick={() => send({ type: 'solve', puzzleType: p })}>
                <strong>{PUZZLE_INFO[p].name}</strong>
                <span className="dim small">{PUZZLE_INFO[p].blurb}</span>
              </button>
            ))}
          </div>
          <button className="btn small ghost" onClick={() => setSolving(false)}>Back</button>
        </div>
      )}
      {!myTurn && <RecentLines pub={pub} me={priv.playerId} />}
    </div>
  );
}

function Action({ label, hint, a, onClick, cls = '', busy, children }: { label: string; hint: string; a: { ok: boolean; reason?: string }; onClick: () => void; cls?: string; busy: boolean; children?: React.ReactNode }) {
  if (children && a.ok) return <div className="action-group"><span className="small">{label}</span>{children}</div>;
  return (
    <button className={`btn small ${cls} action`} disabled={!a.ok || busy} onClick={onClick} title={a.ok ? hint : a.reason}>
      <span>{label.replace(/\s+/g, ' ')}</span>
      <span className="action-hint">{a.ok ? hint : a.reason}</span>
    </button>
  );
}

/** Guided first turn: short hints until the player has finished one turn. */
function Coach({ priv, mode }: { priv: PrivateView; mode: Mode }) {
  const [done, setDone] = useState(() => localStorage.getItem('tides:coached') === '1');
  useEffect(() => {
    return () => {
      if (!done) localStorage.setItem('tides:coached', '1');
    };
  }, [done]);
  if (done) return null;
  const text = priv.legal.canMove
    ? mode === 'move'
      ? '1 · Moving is optional. Glowing tiles are in reach: tap one to walk there, or skip straight to an action below.'
      : '1 · Tap "Move" to see where you can go.'
    : '2 · Now choose ONE action. Harvest gives Echoes but hurts the Heart. Restore heals it. Solve is safe.';
  return (
    <div className="coach" role="note">
      <span>{text}</span>
      <button className="btn small ghost" onClick={() => (localStorage.setItem('tides:coached', '1'), setDone(true))}>Got it</button>
    </div>
  );
}

const REALM_BG: Record<string, string> = { forest: '#2f8f5b', drowned: '#1f7fa0', heart: '#cbb6ff' };

function MiniMap({ pub, me, targets, mode, onTap }: { pub: PublicView; me: string; targets: { x: number; y: number }[]; mode: Mode; onTap: (x: number, y: number) => void }) {
  const tset = new Set(targets.map((q) => `${q.x},${q.y}`));
  const n = pub.boardSize;
  return (
    <div className={`minimap mode-${mode ?? 'none'}`} style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }} role="grid" aria-label="Map">
      {Array.from({ length: n * n }, (_, i) => {
        const x = i % n;
        const y = Math.floor(i / n);
        const t = pub.board.find((b) => b.x === x && b.y === y)!;
        const here = pub.players.filter((p) => p.x === x && p.y === y);
        const isTarget = tset.has(`${x},${y}`);
        return (
          <button
            key={i}
            className={`cell ${t.grey ? 'grey' : ''} ${isTarget ? 'target' : ''} ${t.realm}`}
            style={{ background: t.grey ? '#4b4a58' : REALM_BG[t.realm] }}
            onClick={() => onTap(x, y)}
            disabled={!isTarget}
            aria-label={`${t.realm === 'heart' ? 'The Heart' : kindName(t.realm, t.kind)}${t.grey ? ', grey' : ''}${t.echo ? ', Echo' : ''}${t.thorn ? ', thorns' : ''}`}
          >
            {t.realm === 'heart' && <span className="cell-heart">♥</span>}
            {t.echo && !t.grey && <i className="cell-echo" />}
            {t.thorn && <span className="cell-thorn">✶</span>}
            <span className="cell-players">
              {here.map((p) => (
                <i key={p.id} className={p.id === me ? 'me' : ''} style={{ background: p.character ? CHARACTERS[p.character as CharacterId].color : '#fff' }} />
              ))}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function RecentLines({ pub, me }: { pub: PublicView; me: string }) {
  const events = useGame((s) => s.events);
  const lines = events.map((e) => ({ seq: e.seq, text: narrate(e, pub, me) })).filter((l) => l.text).slice(-4).reverse();
  return (
    <div className="recent">
      {lines.map((l) => (
        <div key={l.seq}>{l.text}</div>
      ))}
    </div>
  );
}

// ── tide shift ──

function ShifterCards({ priv }: { priv: PrivateView }) {
  const now = useNow();
  const s = priv.shifting!;
  if (s.chosen) {
    return (
      <div className="shifter done">
        <strong>You chose: {s.chosen === 'calm' ? 'Calm Tide' : s.options.find((o) => o.id === s.chosen)?.name}</strong>
        <span className="dim small">{now < s.bargainUntil ? `It takes effect in ${secondsLeft(s.bargainUntil, now)}s. You can still change your mind.` : 'The tide is shifting…'}</span>
        {now < s.bargainUntil && <CardList priv={priv} />}
      </div>
    );
  }
  return (
    <div className="shifter">
      <h3>You are the Tide Shifter</h3>
      <p className="small">Pick one card in secret, or Calm Tide to change nothing. The others are bargaining with you: check Trade and Chat.</p>
      <p className="small dim">
        {now < s.bargainUntil ? `Bargaining ends in ${secondsLeft(s.bargainUntil, now)}s` : `Choose now: ${secondsLeft(s.pickDeadline, now)}s left before the tide stays calm`}
      </p>
      <CardList priv={priv} />
    </div>
  );
}

function CardList({ priv }: { priv: PrivateView }) {
  const s = priv.shifting!;
  return (
    <div className="tide-cards">
      {s.options.map((o) => (
        <button key={o.id} className={`tide-card ${s.chosen === o.id ? 'on' : ''}`} onClick={() => send({ type: 'chooseTide', ruleId: o.id })}>
          <strong>{o.name}</strong>
          <span>{o.ruleText}</span>
        </button>
      ))}
      <button className={`tide-card calm ${s.chosen === 'calm' ? 'on' : ''}`} onClick={() => send({ type: 'chooseTide', ruleId: 'calm' })}>
        <strong>Calm Tide</strong>
        <span>Nothing changes.</span>
      </button>
    </div>
  );
}

function ShiftWaiting({ pub, priv }: { pub: PublicView; priv: PrivateView }) {
  const now = useNow();
  const s = pub.shift!;
  const shifter = pub.players.find((p) => p.id === s.shifterId);
  if (s.shifterId === priv.playerId) return <p className="dim center-text">Make your choice above.</p>;
  return (
    <div className="col center-text">
      <h3 className="display">The tide is shifting</h3>
      <p><strong>{shifter?.name}</strong> holds 3 secret Tide cards.</p>
      {now < s.bargainUntil ? (
        <>
          <div className="big-timer">{secondsLeft(s.bargainUntil, now)}</div>
          <p className="dim">Bribe, beg or bargain! Offer Echoes in Trade, or plead in Chat.</p>
          <QuickBribe to={s.shifterId} priv={priv} />
        </>
      ) : (
        <p className="dim">They are choosing…</p>
      )}
    </div>
  );
}

function QuickBribe({ to, priv }: { to: string; priv: PrivateView }) {
  const sent = priv.tradesOut.find((t) => t.to === to);
  if (sent) return <p className="small">You offered {sent.give} Echo{sent.give === 1 ? '' : 'es'}{sent.note ? `: “${sent.note}”` : ''}</p>;
  return (
    <div className="row wrap" style={{ justifyContent: 'center' }}>
      {[1, 2, 3].filter((n) => n <= priv.echoes).map((n) => (
        <button key={n} className="btn small sea" onClick={() => send({ type: 'offerTrade', to, give: n, want: 0, note: 'Choose kindly 🙏' })}>
          Offer {n} Echo{n > 1 ? 'es' : ''}
        </button>
      ))}
    </div>
  );
}

// ── mission ──

function MissionTab({ priv }: { priv: PrivateView }) {
  const m = priv.mission;
  const [hidden, setHidden] = useState(true);
  if (!m) return null;
  const pct = m.progress ? Math.min(100, (m.progress.current / m.progress.target) * 100) : 0;
  return (
    <div className="col">
      <div className={`mission glass ${hidden ? 'hidden' : ''}`} onClick={() => setHidden(!hidden)}>
        <div className="dim small">Secret mission · tap to {hidden ? 'reveal' : 'hide'}</div>
        <h2 className="display">{hidden ? '• • • • • •' : m.name}</h2>
        {!hidden && (
          <>
            <p>{m.text}</p>
            {m.progress && (
              <>
                <div className="bar"><div style={{ width: `${pct}%` }} /></div>
                <p className="small">{m.progress.label}{m.done ? ' · complete ✓' : m.judgedAtEnd && m.progress.onTrack ? ' · on track (judged at the end)' : ''}</p>
              </>
            )}
            <p className="dim small">Worth 3 points. You can lie about it, but you can't change it.</p>
          </>
        )}
      </div>
      <div className="glass" style={{ padding: 14 }}>
        <strong>Your numbers</strong>
        <ul className="small stats">
          <li>Move up to {priv.abilities.moveRange} tiles</li>
          <li>Harvest +{priv.abilities.harvestEchoes} Echoes</li>
          <li>Solve +{priv.abilities.solveEchoes}{priv.perks.solveBonus ? ` (+${priv.perks.solveBonus} next time)` : ''}</li>
          <li>Restore costs {priv.abilities.restoreCost}{priv.perks.restoreDiscount ? ` (−${priv.perks.restoreDiscount} next time)` : ''}</li>
          <li>Steal {priv.abilities.stealAmount}</li>
        </ul>
        <p className="dim small">Hidden Tide cards may change these. Watch closely.</p>
      </div>
    </div>
  );
}

// ── trade ──

function TradeTab({ pub, priv }: { pub: PublicView; priv: PrivateView }) {
  const others = pub.players.filter((p) => p.id !== priv.playerId);
  const [to, setTo] = useState(others[0]?.id ?? '');
  const [give, setGive] = useState(1);
  const [want, setWant] = useState(0);
  const [note, setNote] = useState('');
  const name = (id: string) => pub.players.find((p) => p.id === id)?.name ?? '?';
  return (
    <div className="col">
      {priv.tradesIn.map((t) => (
        <div key={t.id} className="trade in glass">
          <div><strong>{name(t.from)}</strong> offers you <b>{t.give}</b> Echo{t.give === 1 ? '' : 'es'}{t.want ? <> for <b>{t.want}</b> of yours</> : ' as a gift'}</div>
          {t.note && <div className="note">“{t.note}”</div>}
          <div className="row">
            <button className="btn small forest grow" onClick={() => send({ type: 'respondTrade', tradeId: t.id, accept: true })}>Accept</button>
            <button className="btn small ghost grow" onClick={() => send({ type: 'respondTrade', tradeId: t.id, accept: false })}>Reject</button>
          </div>
        </div>
      ))}
      {priv.tradesOut.map((t) => (
        <div key={t.id} className="trade out glass">
          <div>Waiting for <strong>{name(t.to)}</strong>: you give {t.give}, you ask {t.want}</div>
          <button className="btn small ghost" onClick={() => send({ type: 'cancelTrade', tradeId: t.id })}>Withdraw</button>
        </div>
      ))}
      {priv.tradesOut.length === 0 && (
        <form className="glass trade-form" onSubmit={(e) => (e.preventDefault(), send({ type: 'offerTrade', to, give, want, note: note.trim() || undefined }), setNote(''))}>
          <strong>Make an offer</strong>
          <p className="dim small">Only you and they will see it. Promises are not binding.</p>
          <div className="chip-row">
            {others.map((p) => (
              <button type="button" key={p.id} className={`chip ${to === p.id ? 'on' : ''}`} onClick={() => setTo(p.id)}>
                <Emblem id={(p.character ?? 'collector') as CharacterId} size={16} /> {p.name}
              </button>
            ))}
          </div>
          <Stepper label="You give" value={give} set={setGive} max={priv.echoes} />
          <Stepper label="You ask for" value={want} set={setWant} max={20} />
          <input className="input" placeholder="Add a note (optional)" maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="btn block sea" disabled={!to || (give === 0 && want === 0) || give > priv.echoes}>Send offer</button>
        </form>
      )}
    </div>
  );
}

function Stepper({ label, value, set, max }: { label: string; value: number; set: (n: number) => void; max: number }) {
  return (
    <div className="stepper">
      <span>{label}</span>
      <button type="button" className="btn small ghost" onClick={() => set(Math.max(0, value - 1))} aria-label={`less ${label}`}>−</button>
      <strong>{value}</strong>
      <button type="button" className="btn small ghost" onClick={() => set(Math.min(max, value + 1))} aria-label={`more ${label}`}>+</button>
    </div>
  );
}

// ── tides ──

function TidesTab({ pub, priv }: { pub: PublicView; priv: PrivateView }) {
  const [pick, setPick] = useState<string | null>(null);
  const shift = priv.guessableShifts[0];
  return (
    <div className="col">
      <div className="glass" style={{ padding: 14 }}>
        <strong>Rules you know are in force</strong>
        {priv.knownRules.length === 0 ? (
          <p className="dim small">None yet. {pub.shiftsHappened ? 'Something has changed… can you work out what?' : 'The tide shifts after rounds 3 and 6.'}</p>
        ) : (
          priv.knownRules.map((r) => (
            <div key={r.id} className="known"><b>{r.name}</b> · {r.ruleText}</div>
          ))
        )}
      </div>
      {priv.guesses.map((g, i) =>
        g ? (
          <p key={i} className="small">Shift {i + 1}: you guessed <b>{g.name}</b> {g.correct ? '✓ right (+2)' : '✗ wrong'}</p>
        ) : null,
      )}
      {shift !== undefined ? (
        <div className="glass" style={{ padding: 14 }}>
          <strong>Guess Tide Shift {shift + 1}</strong>
          <p className="dim small">Costs {priv.guessCost} Echo. Right = 2 points, and the rule is revealed to you only. One guess per shift.</p>
          <div className="guess-list">
            {priv.guessOptions.map((o) => (
              <button key={o.id} className={`tide-card small ${pick === o.id ? 'on' : ''}`} onClick={() => setPick(o.id)}>
                <strong>{o.name}</strong>
                <span>{o.ruleText}</span>
              </button>
            ))}
          </div>
          <button className="btn block" disabled={!pick || priv.echoes < priv.guessCost} onClick={() => (send({ type: 'guessRule', shift, ruleId: pick! }), setPick(null))}>
            {priv.echoes < priv.guessCost ? 'You need an Echo to guess' : 'Spend 1 Echo and guess'}
          </button>
        </div>
      ) : (
        <p className="dim small center-text">{priv.shiftedByYou.length ? 'You cannot guess a shift you chose.' : 'Nothing to guess right now.'}</p>
      )}
    </div>
  );
}

// ── chat ──

const QUICK = ['🙏', '🤝', '🌊', '🌱', '💜', '😈', '👀', '❓', '✋', '😂'];

function ChatTab({ pub, priv }: { pub: PublicView; priv: PrivateView }) {
  const [text, setText] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.scrollTo(0, 1e6), [pub.chat.length]);
  const name = (id: string) => (id === priv.playerId ? 'You' : pub.players.find((p) => p.id === id)?.name ?? '?');
  return (
    <div className="col chat-tab">
      <div className="chat-log glass" ref={box}>
        {pub.chat.length === 0 && <p className="dim small">Table talk shows on the shared screen. Anyone can read it.</p>}
        {pub.chat.map((m) => (
          <div key={m.id}><b>{name(m.from)}:</b> {m.text}</div>
        ))}
      </div>
      <div className="chip-row">
        {QUICK.map((q) => (
          <button key={q} className="chip" onClick={() => send({ type: 'chat', text: q })}>{q}</button>
        ))}
      </div>
      <form className="row" onSubmit={(e) => (e.preventDefault(), text.trim() && send({ type: 'chat', text: text.trim() }), setText(''))}>
        <input className="input" value={text} maxLength={80} onChange={(e) => setText(e.target.value)} placeholder="Say something to the table" />
        <button className="btn small">Send</button>
      </form>
    </div>
  );
}

// ── result ──

function MyResult({ pub, priv }: { pub: PublicView; priv: PrivateView }) {
  const r = pub.result!;
  const mine = r.scores.find((s) => s.playerId === priv.playerId);
  const won = r.winners.includes(priv.playerId);
  const place = useMemo(() => [...r.scores].sort((a, b) => b.total - a.total).findIndex((s) => s.playerId === priv.playerId) + 1, [r]);
  return (
    <div className="ph-page center-text col">
      <h1 className="display">{won ? 'You win! ✨' : r.reason === 'heartZero' ? 'The world fell silent' : `You placed #${place}`}</h1>
      {mine && (
        <div className="glass" style={{ padding: 16, textAlign: 'left' }}>
          <div>Echoes: {mine.echoPoints}{mine.echoesHalved ? ' (halved)' : ''}</div>
          <div>Restored: {mine.restorePoints} ({mine.restored} tiles)</div>
          <div>Mission{priv.mission ? ` (${priv.mission.name})` : ''}: {mine.missionDone ? `+${mine.missionPoints}` : 'not completed'}</div>
          <div>Rule guesses: +{mine.guessPoints}</div>
          {mine.bloomPoints > 0 && <div>Bloom: +{mine.bloomPoints}</div>}
          {mine.penaltyPoints > 0 && <div>Greedy Roots: −{mine.penaltyPoints}</div>}
          <hr />
          <strong>This chapter: {mine.chapterTotal}{r.chapter > 1 ? ` · total ${mine.total}` : ''}</strong>
        </div>
      )}
      <p className="dim">Look at the shared screen for the full story.</p>
      {pub.phase === 'gameOver' && <button className="btn ghost" onClick={leave}>Leave the game</button>}
    </div>
  );
}
