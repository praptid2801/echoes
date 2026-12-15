/**
 * Phase 4: the rest of the rules on the phone.
 * Trade (offers in and out, a new offer), Tides (rules you know, guessing the secret shifts) and Chat.
 * The engine checks everything; these screens only ask.
 */
import type { PrivateView, PublicView } from '@echoes/rules';
import { useState } from 'react';
import { echoes, table } from './net';

const nameOf = (pub: PublicView, id: string) => pub.players.find((p) => p.id === id)?.name ?? 'Someone';

// ───────────────────────────── trade ─────────────────────────────

function Stepper({ label, value, set, max }: { label: string; value: number; set: (n: number) => void; max: number }) {
  return (
    <div className="stepper">
      <span>{label}</span>
      <button className="round" onClick={() => set(Math.max(0, value - 1))} disabled={value <= 0} aria-label={`less ${label}`}>
        −
      </button>
      <b>{value}</b>
      <button className="round" onClick={() => set(Math.min(max, value + 1))} disabled={value >= max} aria-label={`more ${label}`}>
        +
      </button>
    </div>
  );
}

export function Trade({ pub, priv }: { pub: PublicView; priv: PrivateView }) {
  const others = pub.players.filter((p) => p.id !== priv.playerId);
  const [to, setTo] = useState<string | null>(null);
  const [give, setGive] = useState(1);
  const [want, setWant] = useState(0);
  const [note, setNote] = useState('');
  const out = priv.tradesOut[0];
  const partner = to ? pub.players.find((p) => p.id === to) : null;

  return (
    <section className="card trade">
      <header>
        <h2>Trade Echoes</h2>
        <span className="pill">{echoes(priv.echoes)}</span>
      </header>

      {priv.tradesIn.length > 0 && (
        <div className="offers">
          {priv.tradesIn.map((t) => (
            <div key={t.id} className="offer incoming">
              <p>
                <b>{nameOf(pub, t.from)}</b> offers {t.give ? echoes(t.give) : 'nothing'}
                {t.want ? ` for ${echoes(t.want)} of yours` : ' as a gift'}.
              </p>
              {t.note && <p className="note-text">“{t.note}”</p>}
              <div className="row">
                <button className="ghost" onClick={() => table.send({ type: 'respondTrade', tradeId: t.id, accept: false })}>
                  No thanks
                </button>
                <button className="primary" onClick={() => table.send({ type: 'respondTrade', tradeId: t.id, accept: true })}>
                  Accept
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {out ? (
        <div className="offer outgoing">
          <p>
            Waiting for <b>{nameOf(pub, out.to)}</b>: you give {echoes(out.give)}, you ask {echoes(out.want)}.
          </p>
          <button className="ghost" onClick={() => table.send({ type: 'cancelTrade', tradeId: out.id })}>
            Take the offer back
          </button>
        </div>
      ) : (
        <>
          <p className="muted">Make an offer. Talk it over out loud; it only happens if they accept.</p>
          <div className="chips">
            {others.map((p) => (
              <button key={p.id} className={`chip${to === p.id ? ' on' : ''}`} onClick={() => setTo(p.id)}>
                {p.name}
              </button>
            ))}
          </div>
          {partner && (
            <>
              <Stepper label="You give" value={give} set={setGive} max={priv.echoes} />
              <Stepper label="You ask for" value={want} set={setWant} max={Math.max(0, partner.echoes)} />
              <input className="text" value={note} onChange={(e) => setNote(e.target.value.slice(0, 80))} placeholder="A word with it (optional)" />
              <button
                className="primary"
                disabled={give + want === 0 || give > priv.echoes}
                onClick={() => {
                  table.send({ type: 'offerTrade', to: partner.id, give, want, note });
                  setNote('');
                }}
              >
                Offer {partner.name} this trade
              </button>
            </>
          )}
        </>
      )}
    </section>
  );
}

// ───────────────────────────── tides ─────────────────────────────

export function Tides({ pub, priv }: { pub: PublicView; priv: PrivateView }) {
  const [shift, setShift] = useState<number | null>(null);
  const happened = pub.shiftsHappened;
  return (
    <section className="card tides">
      <header>
        <h2>The Tides</h2>
        {priv.guessPointsEarned > 0 && <span className="pill good">+{priv.guessPointsEarned} from guesses</span>}
      </header>
      {happened === 0 && (
        <p className="muted">
          After rounds {pub.shiftRounds.join(' and ')} someone secretly changes a rule of the world. Watch what changes, then guess the rule here.
        </p>
      )}

      {priv.knownRules.length > 0 && (
        <>
          <h3>Rules you know are in play</h3>
          {priv.knownRules.map((r) => (
            <div key={r.id} className="rule known">
              <b>{r.name}</b>
              <small>{r.ruleText}</small>
            </div>
          ))}
        </>
      )}

      {Array.from({ length: happened }, (_, i) => i).map((i) => {
        const mine = priv.shiftedByYou.includes(i);
        const g = priv.guesses[i];
        const open = priv.guessableShifts.includes(i);
        return (
          <div key={i} className="shift-row">
            <div>
              <b>Tide Shift {i + 1}</b>
              <small>
                {mine
                  ? 'You chose this one.'
                  : g
                    ? `You guessed “${g.name}”: ${g.correct ? 'right!' : 'not that one.'}`
                    : open
                      ? `Guess the hidden rule (costs ${echoes(priv.guessCost)}; a right guess scores points).`
                      : 'Not guessable.'}
              </small>
            </div>
            {open && !mine && (
              <button className="ghost small" onClick={() => setShift(shift === i ? null : i)} disabled={priv.echoes < priv.guessCost}>
                {shift === i ? 'Close' : 'Guess'}
              </button>
            )}
          </div>
        );
      })}

      {shift !== null && (
        <div className="options">
          {priv.guessOptions.map((r) => (
            <button
              key={r.id}
              className="option"
              onClick={() => {
                table.send({ type: 'guessRule', shift, ruleId: r.id });
                setShift(null);
              }}
            >
              <b>{r.name}</b>
              <small>{r.ruleText}</small>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

// ───────────────────────────── chat ─────────────────────────────

const QUICK = ['👍', '👎', '🤝', '🙏', '😮', '😂', '💖', '🌊', '🌿', '✨'];

export function Chat({ pub, priv }: { pub: PublicView; priv: PrivateView }) {
  const [text, setText] = useState('');
  const send = (t: string) => {
    if (!t.trim()) return;
    table.send({ type: 'chat', text: t.trim() });
    setText('');
  };
  const msgs = pub.chat.slice(-30);
  return (
    <section className="card chat">
      <header>
        <h2>Table talk</h2>
      </header>
      <div className="messages">
        {msgs.length === 0 && <p className="muted">Nothing yet. Messages show on the big screen too.</p>}
        {msgs.map((m) => (
          <p key={m.id} className={m.from === priv.playerId ? 'mine' : ''}>
            <b>{nameOf(pub, m.from)}</b> {m.text}
          </p>
        ))}
      </div>
      <div className="quick">
        {QUICK.map((e) => (
          <button key={e} onClick={() => send(e)} aria-label={`send ${e}`}>
            {e}
          </button>
        ))}
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <input className="text" value={text} onChange={(e) => setText(e.target.value.slice(0, 200))} placeholder="Say something" />
        <button className="primary send" disabled={!text.trim()}>
          Send
        </button>
      </form>
    </section>
  );
}
