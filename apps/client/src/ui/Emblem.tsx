/** Original line-art emblems for the five Drifters. */
import { CHARACTERS, type CharacterId } from '@tides/shared';

const PATHS: Record<string, string> = {
  shell: 'M12 3c-5 0-9 4-9 9 0 3 2 6 5 7h8c3-1 5-4 5-7 0-5-4-9-9-9zm0 0v16M7 6l5 13M17 6l-5 13M4 11l8 8M20 11l-8 8',
  feather: 'M20 4C11 4 6 10 5 19l-1 2M20 4c0 8-5 13-13 14M9 15l5-1M11 12l5-1M13 9l4-1',
  lantern: 'M9 4h6M12 2v2M8 7h8l1 3v6l-1 3H8l-1-3v-6zM12 10v5M10 22h4',
  book: 'M4 5c3-1 6-1 8 1v14c-2-2-5-2-8-1zM20 5c-3-1-6-1-8 1v14c2-2 5-2 8-1z',
  mask: 'M3 8c3-2 6-2 9 0 3-2 6-2 9 0 0 6-3 10-9 10S3 14 3 8zM7 11h3M14 11h3M9 15c2 1 4 1 6 0',
};

export function Emblem({ id, size = 28, color }: { id: CharacterId; size?: number; color?: string }) {
  const c = CHARACTERS[id];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color ?? c.color} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[c.emblem]} />
    </svg>
  );
}

export function Avatar({ id, size = 44 }: { id: CharacterId | null; size?: number }) {
  if (!id) return <div style={{ width: size, height: size, borderRadius: '50%', background: 'rgba(255,255,255,.08)' }} />;
  const c = CHARACTERS[id];
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        display: 'grid',
        placeItems: 'center',
        background: `radial-gradient(circle at 35% 30%, ${c.glow}55, ${c.color}33 60%, transparent)`,
        border: `2px solid ${c.color}`,
        boxShadow: `0 0 16px ${c.color}66`,
        flex: 'none',
      }}
    >
      <Emblem id={id} size={size * 0.58} color={c.glow} />
    </div>
  );
}
