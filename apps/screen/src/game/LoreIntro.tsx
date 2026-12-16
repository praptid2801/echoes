/**
 * The lore film, before the lobby: a title card with one big button (browsers only play sound
 * after a tap), then the film full screen with Skip in the corner. When it ends (or is skipped)
 * the lobby opens, where you join the room. Shown once per browser tab.
 */
import { useEffect, useRef, useState } from 'react';

const SEEN = 'echoes:lore';
export const loreSeen = () => sessionStorage.getItem(SEEN) === 'seen';

export function LoreIntro({ onDone }: { onDone: () => void }) {
  const [playing, setPlaying] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const video = useRef<HTMLVideoElement>(null);

  const finish = () => {
    if (leaving) return;
    sessionStorage.setItem(SEEN, 'seen');
    setLeaving(true);
    video.current?.pause();
    setTimeout(onDone, 600);
  };
  const play = () => {
    setPlaying(true);
    const v = video.current;
    if (!v) return;
    v.currentTime = 0;
    // if sound is refused, play muted rather than not at all
    v.play().catch(() => {
      v.muted = true;
      void v.play().catch(finish);
    });
  };

  // Enter or Space starts the film; Escape skips it
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
      else if (!playing && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        play();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  return (
    <div className={`lore${playing ? ' playing' : ''}${leaving ? ' leaving' : ''}`}>
      <video ref={video} src="/video/lore-intro.mp4" poster="/video/lore-intro.jpg" playsInline preload="auto" onEnded={finish} />
      {!playing && (
        <div className="lore-start">
          <button className="lore-play" onClick={play} autoFocus>
            <span>▶</span> Begin
          </button>
          <small>Turn your sound on</small>
        </div>
      )}
      <button className="lore-skip" onClick={finish}>
        {playing ? 'Skip ▸▸' : 'Skip intro'}
      </button>
    </div>
  );
}
