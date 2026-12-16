/** Everything drawn over the world: the Heart and why it changed, the players, the turn, the feed. */
import { C2S, type GameEvent, type PublicView } from '@echoes/protocol';
import { CHARACTERS, DISCOVERIES, PUZZLE_INFO, type CharacterId } from '@echoes/rules';
import { placeDef, ZONES, type ZoneId } from '@echoes/world';
import { useEffect, useState } from 'react';
import { drifterArt } from '../scene/elements';
import { screenTable, type Feed } from './net';

const placeName = (id: string) => placeDef(id)?.name ?? id;

/** "1 Echo", "3 Echoes" */
const echoes = (n: number) => `${n} ${n === 1 ? 'Echo' : 'Echoes'}`;
/** "a Riddle", "a Logic puzzle", "an Echo…" */
const puzzleName = (name: string) => {
  const full = /^(Logic|Memory)$/.test(name) ? `${name} puzzle` : name;
  return `${/^[AEIOU]/.test(full) ? 'an' : 'a'} ${full}`;
};

const colourOf = (c: string | null) => (c ? CHARACTERS[c as CharacterId]?.color : undefined) ?? '#ffffff';

function useNow(ms = 500) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}
const secs = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s}s`;
};

/** One line for the feed, or null for events the table does not need to read. */
export function describe(e: GameEvent, name: (id: string) => string): { text: string; tone: string } | null {
  switch (e.kind) {
    case 'moved':
      return { text: `${name(e.playerId)} walked to ${placeName(e.path[e.path.length - 1])}${e.paid ? ` (paid ${e.paid})` : ''}`, tone: 'info' };
    case 'harvested':
      return { text: `${name(e.playerId)} harvested ${echoes(e.echoes)} at ${placeName(e.at)}`, tone: 'warm' };
    case 'restored':
      return { text: `${name(e.playerId)} restored ${placeName(e.at)}`, tone: 'good' };
    case 'stole':
      return { text: `${name(e.playerId)} took ${echoes(e.amount)} from ${name(e.targetId)}`, tone: 'sly' };
    case 'blocked':
      return { text: `${name(e.playerId)} grew thorns at ${placeName(e.at)}`, tone: 'sly' };
    case 'passed':
      return { text: e.auto ? `${name(e.playerId)} ran out of time` : `${name(e.playerId)} rested`, tone: 'info' };
    case 'puzzleStarted':
      return { text: `${name(e.playerId)} is solving ${puzzleName(PUZZLE_INFO[e.puzzleType].name)}${e.task ? `: “${e.task}”` : ''}`, tone: 'info' };
    case 'puzzleResolved':
      return { text: e.solved ? `${name(e.playerId)} solved it! +${echoes(e.echoes)}` : `${name(e.playerId)} did not solve it`, tone: e.solved ? 'good' : 'info' };
    case 'discovery': {
      const d = DISCOVERIES.find((x) => x.id === e.effect);
      // the Carving can reveal a secret rule: only its finder learns which
      const what = !d ? '' : e.effect === 'carving' ? `: ${d.name}` : `: ${d.name}. ${d.text}`;
      return { text: `${name(e.playerId)} found something at ${placeName(e.at)}${what}`, tone: 'good' };
    }
    case 'thornsWithered':
      return { text: 'The thorns withered away', tone: 'info' };
    case 'echoesDrifted':
      return { text: 'The Echoes drifted to new places', tone: 'info' };
    case 'missionWhisper':
      return { text: 'Someone has fulfilled a secret mission…', tone: 'good' };
    case 'tideShift':
      return { text: 'The Tide has shifted. A new rule is in play, but whose?', tone: 'sly' };
    case 'tradeResolved':
      if (!e.accepted) return null;
      return {
        text:
          e.give && e.want
            ? `${name(e.from)} traded ${echoes(e.give)} for ${name(e.to)}'s ${echoes(e.want)}`
            : e.give
              ? `${name(e.from)} gave ${name(e.to)} ${echoes(e.give)}`
              : `${name(e.to)} gave ${name(e.from)} ${echoes(e.want)}`,
        tone: 'warm',
      };
    case 'ruleGuessed':
      return { text: `${name(e.playerId)} made a guess about Tide Shift ${e.shift + 1}…`, tone: 'sly' };
    case 'chat':
      return { text: `${name(e.message.from)}: ${e.message.text}`, tone: 'chat' };
    case 'bloom':
      return { text: 'The world blooms!', tone: 'good' };
    case 'worldSilent':
      return { text: 'The world falls silent…', tone: 'bad' };
    default:
      return null;
  }
}

export function Hud({ pub, feed, zoneName }: { pub: PublicView; feed: Feed[]; zoneName?: string }) {
  const now = useNow();
  const name = (id: string) => pub.players.find((p) => p.id === id)?.name ?? 'Someone';
  const t = pub.turn;
  const active = pub.players.find((p) => p.id === t?.playerId);
  const recent = feed.map((f) => ({ f, d: describe(f.event, name) })).filter((x) => x.d && now - x.f.at < 9000).slice(-4);
  const heartPct = (pub.heart / pub.heartMax) * 100;
  const low = pub.heart <= pub.heartLowThreshold;

  return (
    <div className="hud-game">
      <section className="heart-panel">
        <div className="heart-head">
          <span>The Heart</span>
          <b className={low ? 'low' : ''}>{pub.heart}</b>
        </div>
        <div className="heart-bar">
          <i style={{ width: `${heartPct}%` }} className={low ? 'low' : ''} />
        </div>
        <ul className="reasons">
          {pub.heartLog
            .slice(-3)
            .reverse()
            .map((h, i) => (
              <li key={`${h.at}-${i}`} className={h.delta > 0 ? 'up' : 'down'}>
                <b>{h.delta > 0 ? `+${h.delta}` : h.delta}</b> {h.reason}
              </li>
            ))}
        </ul>
      </section>

      <section className="chapter">
        <div className="title">{pub.chapterTitle}</div>
        <div className="round">
          Round {pub.round} of {pub.rounds}
          {pub.shiftRounds.includes(pub.round) ? ' · the Tide shifts after this round' : ''}
        </div>
        {zoneName && <div className="where">{zoneName}</div>}
      </section>

      <section className="roster">
        {/* what the marks mean: in the same column as the players, so they can never overlap */}
        <div className="legend" aria-label="What the marks mean">
          <span><i className="l-go" /> Gold ring: you can walk there</span>
          <span><i className="l-echo" /> Floating orb: an Echo to harvest</span>
          <span><i className="l-grey" /> Grey patch: harvested, restore it</span>
        </div>
        {pub.turnOrder.map((id) => {
          const p = pub.players.find((o) => o.id === id)!;
          const on = id === t?.playerId;
          return (
            <div key={id} className={`who${on ? ' on' : ''}${p.connected ? '' : ' away'}`} style={{ '--c': colourOf(p.character) } as React.CSSProperties}>
              <img src={drifterArt(p.character ?? 'wanderer')} alt="" />
              <div>
                <b>{p.name}</b>
                <span>
                  {echoes(p.echoes)} · {p.restored} restored
                </span>
                {!p.connected && <span className="flag">reconnecting…</span>}
              </div>
            </div>
          );
        })}
      </section>

      {pub.phase === 'playing' && t && active && (
        <section className="turn-banner" style={{ '--c': colourOf(active.character) } as React.CSSProperties}>
          <b>{active.name}</b>
          <span>
            {t.puzzle
              ? t.puzzle.type === 'troop'
                ? `Troop Task: “${t.puzzle.task}”. Judges, vote on your phones! (${t.puzzle.votesCast}/${t.puzzle.judges})`
                : `is solving ${puzzleName(t.puzzle.name)}`
              : !t.moved
                ? 'Walk to a glowing place'
                : 'Choose an action'}
          </span>
          <em>{secs((t.puzzle?.deadline ?? t.deadline) - now)}</em>
        </section>
      )}

      <section className="feed">
        {recent.map(({ f, d }) => (
          <div key={f.id} className={`line ${d!.tone}`}>
            {d!.text}
          </div>
        ))}
      </section>

      {pub.phase === 'tideShift' && pub.shift && (
        <div className="overlay shift">
          <h2>The Tide is shifting</h2>
          <p>
            <b>{name(pub.shift.shifterId)}</b> {pub.shift.chosen ? 'has chosen a new rule, in secret.' : 'is choosing a new rule in secret.'}
          </p>
          <p className="muted">Bargain with them now: offer trades on your phones.</p>
          <em>{secs(Math.max(pub.shift.bargainUntil, pub.shift.chosen ? 0 : pub.shift.pickDeadline) - now)}</em>
        </div>
      )}

      {(pub.phase === 'chapterEnd' || pub.phase === 'gameOver') && pub.result && <Results pub={pub} />}
    </div>
  );
}

function Results({ pub }: { pub: PublicView }) {
  const r = pub.result!;
  const name = (id: string) => pub.players.find((p) => p.id === id)?.name ?? '?';
  const winners = r.winners.map(name);
  return (
    <div className="overlay results">
      <h2>{r.bloomed ? 'The world blooms' : r.reason === 'heartZero' ? 'The world falls silent' : `Chapter ${r.chapter} ends`}</h2>
      <p className="lead">{winners.length ? `${winners.join(' and ')} restored the most` : 'Nobody could save it this time'}</p>
      <table>
        <thead>
          <tr>
            <th />
            <th>Echoes</th>
            <th>Restored</th>
            <th>Mission</th>
            <th>Guesses</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {r.scores.map((s) => {
            const p = pub.players.find((o) => o.id === s.playerId);
            return (
              <tr key={s.playerId} className={r.winners.includes(s.playerId) ? 'win' : ''} style={{ '--c': colourOf(p?.character ?? null) } as React.CSSProperties}>
                <td>{name(s.playerId)}</td>
                <td>{s.echoPoints}</td>
                <td>{s.restorePoints}</td>
                <td>{s.missionDone ? `✓ ${s.missionPoints}` : '—'}</td>
                <td>{s.guessPoints}</td>
                <td>
                  <b>{s.total}</b>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {r.shifts.length > 0 && (
        <p className="muted">
          The Tide Shifts were: {r.shifts.map((s, i) => `${name(s.shifterId)} chose “${pub.result!.shiftNames[i] ?? s.chosen}”`).join(' · ')}
        </p>
      )}
      {pub.phase === 'chapterEnd' && (
        <button className="start" onClick={() => screenTable.send(C2S.continue)}>
          Next chapter
        </button>
      )}
    </div>
  );
}

export const zoneTitle = (id: string) => ZONES[id as ZoneId]?.name;
