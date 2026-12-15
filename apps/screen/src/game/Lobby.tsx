/** The table before a chapter: the code and QR for phones, who has joined, and their Drifters. */
import { C2S, type PublicView } from '@echoes/protocol';
import { CHARACTERS, type CharacterId } from '@echoes/rules';
import qrcode from 'qrcode-generator';
import { useEffect, useMemo, useState } from 'react';
import { drifterArt } from '../scene/elements';
import { screenTable } from './net';

export function phoneUrl(code: string, lan: string[]) {
  if (!import.meta.env.DEV) return `${location.origin}/play/?code=${code}`;
  // development: the phone app runs on 5321, at this computer's address on the network
  const host = ['localhost', '127.0.0.1'].includes(location.hostname) && lan[0] ? lan[0] : location.hostname;
  return `${location.protocol}//${host}:5321/play/?code=${code}`;
}

function Qr({ text }: { text: string }) {
  const svg = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  }, [text]);
  return <div className="qr" dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** the link that lets a friend somewhere else join this table, with the world on their own screen */
export const inviteUrl = (code: string) => `${location.origin}/?join=${code}`;

function Invite({ code }: { code: string }) {
  const url = inviteUrl(code);
  const [copied, setCopied] = useState(false);
  return (
    <section className="invite-card">
      <b>🌍 Friends somewhere else?</b>
      <span>Send them this link. They open it on a laptop, type their name and play in this room, each with their own view of the world.</span>
      <div className="invite-row">
        <code>{url.replace(/^https?:\/\//, '')}</code>
        <button
          className="start small"
          onClick={() => {
            const done = () => (setCopied(true), setTimeout(() => setCopied(false), 1800));
            navigator.clipboard?.writeText(url).then(done, () => prompt('Copy this link', url));
          }}
        >
          {copied ? 'Copied ✓' : 'Copy link'}
        </button>
      </div>
      {import.meta.env.DEV && <small>This only works for friends once the game is online. On this computer it is a local test link.</small>}
    </section>
  );
}

export function Lobby({ pub, lan, solo, onSolo, viewer }: { pub: PublicView; lan: string[]; solo: string | null; onSolo: (name: string) => void; viewer: boolean }) {
  const [name, setName] = useState(localStorage.getItem('echoes:name') ?? '');
  const url = phoneUrl(pub.roomCode, lan);
  const chosen = pub.players.every((p) => p.character);
  const ready = pub.players.length >= 3 && chosen;
  // fewer than three people: computer players fill the empty seats when you begin
  const [filling, setFilling] = useState(false);
  useEffect(() => {
    if (filling && ready) {
      setFilling(false);
      screenTable.send(C2S.start);
    }
  }, [filling, ready]);
  const begin = () => {
    if (ready) return screenTable.send(C2S.start);
    for (let i = pub.players.length; i < 3; i++) screenTable.send(C2S.addBot);
    setFilling(true);
  };
  const canBegin = pub.players.some((p) => !p.bot) && chosen;
  return (
    <div className="lobby">
      <header>
        <h1>Echoes</h1>
        <p className="tag">The future is yours to restore</p>
      </header>
      {viewer && (
        <section className="invite-card">
          <b>You are joining table {pub.roomCode}</b>
          <span>Type your name below and choose a Drifter. Everyone at this table sees the same world.</span>
        </section>
      )}
      {!viewer && <Invite code={pub.roomCode} />}
      <section className="join-card">
        <div className="qr-wrap">
          <Qr text={url} />
          <span className="scan">📷 Scan with your phone camera</span>
        </div>
        <div>
          <p className="scan-title">Join from your phone</p>
          <ol className="steps">
            <li>Open your phone’s camera and point it at the code.</li>
            <li>Tap the link that pops up. You join this table straight away.</li>
            <li>{import.meta.env.DEV ? 'Phones must be on the same Wi-Fi or hotspot as this computer.' : 'Your phone becomes your controller: stick to walk, buttons to act. The world plays on this screen.'}</li>
          </ol>
          <p className="how">or type</p>
          <p className="url">{url.replace(/^https?:\/\//, '').replace(/\?code=.*/, '')}</p>
          <p className="how">and the code</p>
          <p className="code">{pub.roomCode}</p>
        </div>
      </section>
      {!solo && (
        <form
          className="solo-card"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            localStorage.setItem('echoes:name', name.trim());
            onSolo(name.trim());
          }}
        >
          <b>{viewer ? 'Your name' : 'No phones? Play on this computer'}</b>
          <span>{viewer ? 'then pick your Drifter in the panel' : 'computer players can fill the empty seats'}</span>
          <div>
            <input value={name} onChange={(e) => setName(e.target.value.slice(0, 16))} placeholder="Your name" aria-label="Your name" />
            <button className="start small" disabled={!name.trim()}>
              Play
            </button>
          </div>
        </form>
      )}
      <section className="seats">
        {pub.players.map((p) => {
          const c = p.character ? CHARACTERS[p.character as CharacterId] : null;
          return (
            <div key={p.id} className={`seat${c ? ' chosen' : ''}${p.connected ? '' : ' away'}`} style={{ '--c': c?.color ?? '#9a92c4' } as React.CSSProperties}>
              {c ? <img src={drifterArt(c.id)} alt="" /> : <div className="silhouette">?</div>}
              <b>{p.name}</b>
              <span>{c ? c.name : 'choosing…'}</span>
              {p.bot && !viewer && (
                <button className="remove" onClick={() => screenTable.send(C2S.removeBot, { playerId: p.id })} aria-label={`Remove ${p.name}`}>
                  ×
                </button>
              )}
            </div>
          );
        })}
        {pub.players.length < 5 && !viewer && (
          <button className="seat add" onClick={() => screenTable.send(C2S.addBot)}>
            <div className="silhouette">+</div>
            <b>Computer player</b>
            <span>for practice</span>
          </button>
        )}
      </section>
      <footer>
        {viewer ? (
          <p className="muted-note">{ready ? 'Ready. Press Start in your panel, or wait for the host.' : 'Waiting for the host to begin.'}</p>
        ) : (
          <button className="start" disabled={!canBegin || filling} onClick={begin}>
            {!pub.players.some((p) => !p.bot)
              ? 'Waiting for players to join'
              : !chosen
                ? 'Waiting for everyone to choose a Drifter'
                : ready
                  ? 'Begin the chapter'
                  : `Begin with ${3 - pub.players.length} computer player${3 - pub.players.length > 1 ? 's' : ''}`}
          </button>
        )}
      </footer>
    </div>
  );
}
