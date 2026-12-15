import { useEffect, useMemo, useRef, useState } from 'react';
import {
  C2S,
  CHARACTERS,
  MISSIONS,
  type CharacterId,
  type MissionId,
  type PublicView,
} from '@tides/shared';
import { hostGame, rehost, sendRaw, useGame } from '../net';
import { Avatar } from '../ui/Emblem';
import { fmt, secondsLeft, useNow } from '../ui/hooks';
import { narrate } from '../ui/narrate';
import { HOW_TO_WIN, REVEAL, STORY_PANELS } from '../story';
import { Board3D } from './Board3D';
import './host.css';

export default function HostScreen() {
  const { pub, conn, error } = useGame();
  const [introDone, setIntroDone] = useState(() => sessionStorage.getItem('tides:intro') === 'seen');
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const code = new URLSearchParams(location.search).get('room') ?? sessionStorage.getItem('tides:hosting');
    (async () => {
      if (code && (await rehost(code))) return;
      await hostGame();
    })();
  }, []);
  useEffect(() => {
    if (pub?.roomCode) {
      sessionStorage.setItem('tides:hosting', pub.roomCode);
      history.replaceState(null, '', `/host?room=${pub.roomCode}`);
    }
  }, [pub?.roomCode]);

  if (!introDone)
    return (
      <Intro
        onDone={() => {
          sessionStorage.setItem('tides:intro', 'seen');
          setIntroDone(true);
        }}
      />
    );
  if (error)
    return (
      <div className="host-center">
        <div className="glass" style={{ padding: 32, maxWidth: 520, textAlign: 'center' }}>
          <h2>The tide pulled the connection away</h2>
          <p className="dim">{error}</p>
          <button className="btn" onClick={() => location.reload()}>Try again</button>
        </div>
      </div>
    );
  if (!pub) return <div className="host-center"><p className="display dim">Opening a room…</p></div>;

  return (
    <div className="host">
      {conn === 'reconnecting' && <div className="banner-conn">Reconnecting to the server…</div>}
      {conn === 'lost' && (
        <div className="banner-conn">
          Connection lost. <button className="btn small ghost" onClick={() => location.reload()}>Reconnect</button>
        </div>
      )}
      {pub.phase === 'lobby' ? <Lobby pub={pub} /> : <Game pub={pub} />}
    </div>
  );
}

// ───────────────────────────── intro ─────────────────────────────

function Intro({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const panel = STORY_PANELS[i];
  useEffect(() => {
    const t = setTimeout(() => (i < STORY_PANELS.length - 1 ? setI(i + 1) : onDone()), 9000 + panel.lines.join(' ').length * 25);
    return () => clearTimeout(t);
  }, [i]);
  return (
    <div className={`intro mood-${panel.mood}`} onClick={() => (i < STORY_PANELS.length - 1 ? setI(i + 1) : onDone())}>
      <div className="intro-art" aria-hidden>
        <div className="intro-moon" />
        <div className="intro-meteor" />
        <div className="intro-sea" />
        <div className="intro-forest" />
      </div>
      <div className="intro-text" key={i}>
        <p className="intro-kicker">{i + 1} / {STORY_PANELS.length}</p>
        <h1>{panel.title}</h1>
        {panel.lines.map((l) => (
          <p key={l}>{l}</p>
        ))}
      </div>
      <div className="intro-controls">
        <button className="btn ghost small" onClick={(e) => (e.stopPropagation(), onDone())}>Skip story</button>
        <span className="dim small">Click to continue</span>
      </div>
    </div>
  );
}

// ───────────────────────────── lobby ─────────────────────────────

function Lobby({ pub }: { pub: PublicView }) {
  const joinUrl = `${location.host}/play`;
  const ready = pub.players.length >= 3 && pub.players.every((p) => p.character);
  const why =
    pub.players.length < 3
      ? `Waiting for ${3 - pub.players.length} more Drifter${3 - pub.players.length === 1 ? '' : 's'} (3–5 players)`
      : !pub.players.every((p) => p.character)
        ? 'Waiting for everyone to choose a Drifter'
        : 'Everyone is ready';
  return (
    <div className="lobby">
      <section className="lobby-join glass">
        <p className="dim">On your phone, go to</p>
        <p className="lobby-url">{joinUrl}</p>
        <p className="dim">and enter the room code</p>
        <div className="lobby-code" aria-label={`Room code ${pub.roomCode.split('').join(' ')}`}>
          {pub.roomCode.split('').map((c, i) => (
            <span key={i}>{c}</span>
          ))}
        </div>
      </section>

      <section className="lobby-players glass">
        <h2>Drifters at the table</h2>
        <div className="lobby-list">
          {Array.from({ length: 5 }, (_, i) => pub.players[i]).map((p, i) =>
            p ? (
              <div key={p.id} className="lobby-player" style={{ borderColor: p.character ? CHARACTERS[p.character as CharacterId].color : undefined }}>
                <Avatar id={p.character as CharacterId | null} size={52} />
                <div>
                  <strong>{p.name}</strong>
                  <div className="dim small">{p.character ? `${CHARACTERS[p.character as CharacterId].name}: ${CHARACTERS[p.character as CharacterId].ability}` : 'Choosing a Drifter…'}</div>
                </div>
                {!p.connected && <span className="pill">away</span>}
                {p.bot && (
                  <>
                    <span className="pill" style={{ marginLeft: 'auto' }}>computer</span>
                    <button className="btn small ghost" onClick={() => sendRaw(C2S.removeBot, { playerId: p.id })} aria-label={`Remove ${p.name}`}>✕</button>
                  </>
                )}
              </div>
            ) : (
              <div key={`empty${i}`} className="lobby-player empty">
                <div className="empty-dot" />
                <span className="dim">{i < 3 ? 'Waiting for a Drifter' : 'Open seat'}</span>
              </div>
            ),
          )}
        </div>
        <button className="btn block" disabled={!ready} onClick={() => sendRaw(C2S.startGame)}>
          Begin the journey
        </button>
        <p className="dim small" style={{ textAlign: 'center' }}>{why}</p>
        {pub.players.length < 5 && (
          <div className="practice">
            <button className="btn ghost small" onClick={() => sendRaw(C2S.addBot)}>+ Add a computer player</button>
            <span className="dim small">Practising alone? Add 2 computer players and join with your phone.</span>
          </div>
        )}
      </section>

      <section className="lobby-how glass">
        <h2>How to win</h2>
        {HOW_TO_WIN.map((h, i) => (
          <div key={h.title} className="how">
            <span className="how-n">{i + 1}</span>
            <div>
              <strong>{h.title}</strong>
              <p className="dim small">{h.text}</p>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}

// ───────────────────────────── in game ─────────────────────────────

function Game({ pub }: { pub: PublicView }) {
  return (
    <>
      <Board3D pub={pub} />
      <div className="hud">
        <TopBar pub={pub} />
        <Leaderboard pub={pub} />
        <HeartPanel pub={pub} />
        <Feed pub={pub} />
        <Chat pub={pub} />
        <TurnBanner pub={pub} />
      </div>
      {pub.phase === 'tideShift' && <ShiftOverlay pub={pub} />}
      {(pub.phase === 'chapterEnd' || pub.phase === 'gameOver') && pub.result && <EndScreen pub={pub} />}
      <BigMoments />
    </>
  );
}

function TopBar({ pub }: { pub: PublicView }) {
  const nextTide = pub.tideEveryRounds - ((pub.round - 1) % pub.tideEveryRounds);
  const nextShift = pub.shiftRounds.find((r) => r >= pub.round);
  return (
    <div className="topbar glass">
      <div>
        <div className="dim small">Chapter {pub.chapter}</div>
        <strong className="display">{pub.chapterTitle}</strong>
      </div>
      <div className="rounds" aria-label={`Round ${pub.round} of ${pub.rounds}`}>
        {Array.from({ length: pub.rounds }, (_, i) => (
          <span key={i} className={`round-pip ${i + 1 < pub.round ? 'done' : i + 1 === pub.round ? 'now' : ''} ${pub.shiftRounds.includes(i + 1) ? 'shift-round' : ''}`}>
            {i + 1}
          </span>
        ))}
      </div>
      <div className="small" style={{ textAlign: 'right' }}>
        <div>🌊 Tide rises {nextTide === 1 ? 'after this round' : `in ${nextTide} rounds`}</div>
        <div className="dim">{nextShift ? `Tide Shift after round ${nextShift}` : `Tide Shifts so far: ${pub.shiftsHappened}`}</div>
      </div>
    </div>
  );
}

function Leaderboard({ pub }: { pub: PublicView }) {
  const order = [...pub.players].sort((a, b) => b.score - a.score);
  return (
    <div className="leader glass">
      <h3>Drifters</h3>
      {order.map((p) => {
        const c = p.character ? CHARACTERS[p.character as CharacterId] : null;
        const turn = pub.turn?.playerId === p.id;
        return (
          <div key={p.id} className={`lead-row ${turn ? 'turn' : ''}`} style={{ ['--c' as any]: c?.color }}>
            <Avatar id={p.character as CharacterId | null} size={38} />
            <div className="grow">
              <strong>{p.name}</strong> {!p.connected && <span className="pill">away</span>} {p.bot && <span className="pill">computer</span>}
              <div className="dim small">{c?.name}</div>
            </div>
            <div className="lead-stats">
              <span title="Echoes"><i className="echo-dot" /> {p.echoes}</span>
              <span title="Tiles restored">🌱 {p.restored}</span>
              <strong title="Points so far">{p.score}</strong>
            </div>
          </div>
        );
      })}
      <p className="dim small">Points shown leave out secret missions and guesses.</p>
    </div>
  );
}

function HeartPanel({ pub }: { pub: PublicView }) {
  const pct = (pub.heart / pub.heartMax) * 100;
  const low = pub.heart < pub.heartLowThreshold;
  return (
    <div className={`heart glass ${low ? 'low' : ''}`}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h3>The Heart</h3>
        <strong className="heart-num">{pub.heart}<span className="dim">/{pub.heartMax}</span></strong>
      </div>
      <div className="heart-bar" role="meter" aria-valuemin={0} aria-valuemax={pub.heartMax} aria-valuenow={pub.heart}>
        <div className="heart-fill" style={{ width: `${pct}%` }} />
        {Array.from({ length: pub.heartMax - 1 }, (_, i) => (
          <i key={i} style={{ left: `${((i + 1) / pub.heartMax) * 100}%` }} />
        ))}
      </div>
      <p className="small dim">{pub.bloomed ? 'The world has bloomed this chapter 🌸' : low ? `Below ${pub.heartLowThreshold}: Echoes will be worth half!` : 'At 12 the world blooms. At 0 it falls silent.'}</p>
      <ul className="heart-log">
        {[...pub.heartLog].reverse().slice(0, 5).map((h, i) => (
          <li key={i} className={h.delta > 0 ? 'up' : 'down'}>
            <b>{h.delta > 0 ? `+${h.delta}` : h.delta}</b> {h.reason}
          </li>
        ))}
      </ul>
    </div>
  );
}

function TurnBanner({ pub }: { pub: PublicView }) {
  const now = useNow();
  const t = pub.turn;
  if (!t || pub.phase !== 'playing') return null;
  const p = pub.players.find((x) => x.id === t.playerId);
  const c = p?.character ? CHARACTERS[p.character as CharacterId] : null;
  const left = secondsLeft(t.puzzle ? Math.min(t.puzzle.deadline, t.deadline) : t.deadline, now);
  return (
    <div className="turn-banner glass" style={{ ['--c' as any]: c?.color }}>
      <Avatar id={p?.character as CharacterId | null} size={46} />
      <div className="grow">
        <div className="dim small">Round {pub.round} · {t.puzzle ? 'Solving a puzzle' : t.moved ? 'Choosing an action' : 'Moving'}</div>
        <strong className="display" style={{ fontSize: '1.4rem' }}>{p?.name}&rsquo;s turn</strong>
        {t.puzzle?.task && <div className="troop">Troop task: “{t.puzzle.task}” <span className="dim">({t.puzzle.votesCast}/{t.puzzle.judges} judged)</span></div>}
        {t.puzzle && !t.puzzle.task && <div className="dim small">{t.puzzle.name}</div>}
      </div>
      <div className={`timer ${left <= 10 ? 'urgent' : ''}`}>{fmt(left)}</div>
    </div>
  );
}

function Feed({ pub }: { pub: PublicView }) {
  const events = useGame((s) => s.events);
  const lines = useMemo(
    () =>
      events
        .map((e) => ({ seq: e.seq, text: narrate(e, pub) }))
        .filter((l): l is { seq: number; text: string } => !!l.text)
        .slice(-6)
        .reverse(),
    [events, pub],
  );
  return (
    <div className="feed glass" aria-live="polite">
      {lines.map((l, i) => (
        <div key={l.seq} style={{ opacity: 1 - i * 0.14 }}>{l.text}</div>
      ))}
      {!lines.length && <div className="dim">The world waits…</div>}
    </div>
  );
}

function Chat({ pub }: { pub: PublicView }) {
  if (!pub.chat.length) return null;
  return (
    <div className="chat glass">
      {pub.chat.slice(-5).map((m) => {
        const p = pub.players.find((x) => x.id === m.from);
        const c = p?.character ? CHARACTERS[p.character as CharacterId] : null;
        return (
          <div key={m.id}>
            <b style={{ color: c?.glow }}>{p?.name ?? '?'}:</b> {m.text}
          </div>
        );
      })}
    </div>
  );
}

/** Full-screen moments: the bloom, the tide shifting, the world falling silent. */
function BigMoments() {
  const events = useGame((s) => s.events);
  const [moment, setMoment] = useState<{ seq: number; text: string; tone: string } | null>(null);
  const last = useRef(0);
  useEffect(() => {
    const fresh = events.filter((e) => e.seq > last.current);
    if (!fresh.length) return;
    last.current = fresh[fresh.length - 1].seq;
    const big = fresh.find((e) => ['bloom', 'tideShift', 'roundEnded', 'chapterStarted'].includes(e.kind));
    if (!big) return;
    const text =
      big.kind === 'bloom' ? 'The world blooms' :
      big.kind === 'tideShift' ? 'The tide has shifted…' :
      big.kind === 'chapterStarted' ? `Chapter ${big.chapter}` :
      big.kind === 'roundEnded' && big.tide ? 'The tide is rising' : null;
    if (!text) return;
    setMoment({ seq: big.seq, text, tone: big.kind });
    const t = setTimeout(() => setMoment(null), 3200);
    return () => clearTimeout(t);
  }, [events]);
  if (!moment) return null;
  return (
    <div key={moment.seq} className={`moment ${moment.tone}`}>
      <h1>{moment.text}</h1>
    </div>
  );
}

function ShiftOverlay({ pub }: { pub: PublicView }) {
  const now = useNow();
  const s = pub.shift!;
  const p = pub.players.find((x) => x.id === s.shifterId);
  const bargaining = now < s.bargainUntil;
  return (
    <div className="shift">
      <div className="shift-wave" aria-hidden />
      <div className="shift-card glass">
        <p className="dim" style={{ letterSpacing: '.25em', textTransform: 'uppercase' }}>Tide Shift {s.index + 1} of 2</p>
        <h1>The tide is shifting</h1>
        <div className="row" style={{ justifyContent: 'center', gap: 16 }}>
          <Avatar id={p?.character as CharacterId | null} size={64} />
          <div style={{ textAlign: 'left' }}>
            <strong style={{ fontSize: '1.4rem' }}>{p?.name}</strong>
            <div className="dim">is the Tide Shifter</div>
          </div>
        </div>
        <p>They hold 3 secret Tide cards and will choose one, or Calm Tide.</p>
        {bargaining ? (
          <>
            <div className="shift-timer">{secondsLeft(s.bargainUntil, now)}</div>
            <p className="dim">Bribe, beg or bargain! Send them trades and messages from your phones.</p>
          </>
        ) : (
          <p className="dim" style={{ animation: 'pulse 1.6s infinite' }}>{s.chosen ? 'The choice is made…' : `${p?.name} is choosing… (${secondsLeft(s.pickDeadline, now)}s)`}</p>
        )}
      </div>
    </div>
  );
}

// ───────────────────────────── end of chapter ─────────────────────────────

function EndScreen({ pub }: { pub: PublicView }) {
  const r = pub.result!;
  const [stage, setStage] = useState<'results' | 'reveal'>('results');
  const name = (id: string) => pub.players.find((p) => p.id === id)?.name ?? '?';
  const silent = r.reason === 'heartZero';
  const rows = [...r.scores].sort((a, b) => b.total - a.total);
  const final = pub.phase === 'gameOver';
  return (
    <div className="end">
      {stage === 'results' ? (
        <div className="end-card glass">
          <p className="dim" style={{ letterSpacing: '.25em', textTransform: 'uppercase' }}>{silent ? 'The world fell silent' : `Chapter ${r.chapter} complete`}</p>
          <h1>
            {r.winners.length === 0
              ? 'Nobody wins. Nobody restored the world.'
              : `${r.winners.map(name).join(' & ')} ${r.winners.length > 1 ? 'share the win' : 'wins'}`}
          </h1>
          <p className="dim">
            {silent ? 'When the Heart goes dark, only the Drifter who restored the most is remembered.' : `The Heart held at ${r.heart}/${pub.heartMax}${r.bloomed ? ' and the world bloomed' : ''}.`}
          </p>
          <table className="scores">
            <thead>
              <tr>
                <th>Drifter</th><th>Echoes</th><th>Restored</th><th>Mission</th><th>Guesses</th><th>Bloom</th><th>Penalty</th><th>Chapter</th>{r.chapter > 1 && <th>Total</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const p = pub.players.find((x) => x.id === s.playerId);
                return (
                  <tr key={s.playerId} className={r.winners.includes(s.playerId) ? 'win' : ''}>
                    <td><div className="row"><Avatar id={p?.character as CharacterId | null} size={30} /> {name(s.playerId)}</div></td>
                    <td>{s.echoPoints}{s.echoesHalved && <span className="dim small"> (½ of {s.echoes})</span>}</td>
                    <td>{s.restorePoints} <span className="dim small">({s.restored} tiles)</span></td>
                    <td title={s.missionId ? MISSIONS[s.missionId as MissionId].name : ''}>
                      {s.missionDone ? `✓ +${s.missionPoints}` : '✗'} <span className="dim small">{s.missionId ? MISSIONS[s.missionId as MissionId].name : ''}</span>
                    </td>
                    <td>{s.guessPoints ? `+${s.guessPoints}` : '–'}</td>
                    <td>{s.bloomPoints ? `+${s.bloomPoints}` : '–'}</td>
                    <td>{s.penaltyPoints ? `−${s.penaltyPoints}` : '–'}</td>
                    <td><strong>{s.chapterTotal}</strong></td>
                    {r.chapter > 1 && <td><strong>{s.total}</strong></td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {r.shifts.length > 0 && (
            <div className="revealed">
              <h3>The tides, revealed</h3>
              {r.shifts.map((s, i) => (
                <div key={i}>
                  <b>{name(s.shifterId)}</b> chose <b>{pub.result!.shiftNames[i]}</b> <span className="dim">· {pub.result!.shiftTexts[i]}</span>
                </div>
              ))}
            </div>
          )}
          <button className="btn" onClick={() => setStage('reveal')}>Continue</button>
        </div>
      ) : (
        <div className="end-card glass reveal">
          <h1>{REVEAL.title}</h1>
          <p className="lead">{REVEAL.intro}</p>
          <ul>
            {REVEAL.facts.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
          <p>{REVEAL.outro}</p>
          <div className="closing">
            {REVEAL.closing.map((l) => (
              <p key={l} className="display">{l}</p>
            ))}
          </div>
          <div className="row" style={{ justifyContent: 'center' }}>
            <button className="btn ghost" onClick={() => setStage('results')}>Back to scores</button>
            {!final && (
              <>
                <button className="btn" onClick={() => sendRaw(C2S.continueChapter)}>Play the next chapter</button>
                <button className="btn ghost" onClick={() => sendRaw(C2S.endGame)}>End the game</button>
              </>
            )}
            {final && <button className="btn" onClick={() => { sessionStorage.removeItem('tides:hosting'); location.href = '/host'; }}>New game</button>}
          </div>
          {!final && <p className="dim small" style={{ textAlign: 'center' }}>Next chapter: scores and the Heart carry over, the map reshuffles, and everyone gets a new secret mission.</p>}
        </div>
      )}
    </div>
  );
}
