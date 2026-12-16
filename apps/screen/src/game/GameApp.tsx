/** The shared screen: connect, then the lobby or the world. */
import { useEffect, useState } from 'react';
import { ZONE_DEFS } from '../zones';
import { Hud } from './Hud';
import { Lobby } from './Lobby';
import { screenTable, useScreen } from './net';
import { Intro } from './Intro';
import { LoreIntro, loreSeen } from './LoreIntro';
import { needsPanel, setPanelOpen, SoloPanel, useSolo } from './SoloPanel';
import { Stage } from './Stage';
import '../spike/spike.css';
import './game.css';

export function GameApp() {
  const s = useScreen();
  useEffect(() => void screenTable.open(), []);
  // playing on this computer: your name, kept for this tab
  const [solo, setSolo] = useState<string | null>(() => sessionStorage.getItem('echoes:solo'));
  const startSolo = (name: string) => {
    sessionStorage.setItem('echoes:solo', name);
    setSolo(name);
  };
  const pub = s.pub;
  const viewer = s.role === 'viewer';
  // the side panel: open in the lobby and whenever the game needs it; otherwise your choice
  // (closed by default, so the world fills the screen)
  const soloState = useSolo();
  const panelOpen = !!solo && (soloState.userOpen ?? (pub?.phase === 'lobby' || needsPanel(soloState)));
  const active = pub?.players.find((p) => p.id === pub.turn?.playerId);
  const zone = active ? Object.values(ZONE_DEFS).find((z) => active.at in z.places)?.name : undefined;
  // the lore film first (the table opens behind it), then the lobby to join the room
  const [lore, setLore] = useState(() => !loreSeen());
  if (lore) return <LoreIntro onDone={() => setLore(false)} />;

  if (s.status === 'error')
    return (
      <div className="screen-msg">
        <p>{s.error}</p>
        <button className="start" onClick={() => void screenTable.create()}>
          Try again
        </button>
      </div>
    );
  if (!pub) return <div className="screen-msg">Opening the table…</div>;
  return (
    <div className={`game${solo ? ' solo' : ''}${panelOpen ? ' panel-open' : ''}`}>
      <div className="world">
        {pub.phase === 'lobby' ? (
          <Lobby pub={pub} lan={s.lan} solo={solo} onSolo={startSolo} viewer={viewer} />
        ) : (
          <>
            <Stage pub={pub} reach={s.reach} />
            <Hud pub={pub} feed={s.feed} zoneName={zone} />
          </>
        )}
        {viewer ? (
          <a className="new-table" href="/" onClick={(e) => !['lobby', 'chapterEnd', 'gameOver'].includes(pub.phase) && !confirm('Leave this game?') && e.preventDefault()}>
            Leave table {pub.roomCode}
          </a>
        ) : (
          <button
            className="new-table"
            onClick={() => {
              if (['lobby', 'chapterEnd', 'gameOver'].includes(pub.phase) || confirm('Leave this game and open a new table?')) void screenTable.create();
            }}
          >
            New table
          </button>
        )}
      </div>
      {solo && <SoloPanel key={pub.roomCode} code={pub.roomCode} name={solo} open={panelOpen} />}
      {solo && (
        <button
          className="panel-toggle"
          onClick={() => setPanelOpen(!panelOpen)}
          title={panelOpen ? 'Hide your controls panel' : 'Show your controls panel (mission, trades, Tide guesses, chat)'}
        >
          {panelOpen ? 'Hide panel ▸' : '◂ Panel'}
          {!panelOpen && soloState.attention.table && <i />}
        </button>
      )}
      {solo && pub.phase === 'playing' && <Intro />}
      {s.status === 'reconnecting' && <div className="reconnecting">Reconnecting to the table…</div>}
    </div>
  );
}
