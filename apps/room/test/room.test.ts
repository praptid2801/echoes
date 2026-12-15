/** A real server on a spare port, a screen and three phones over real WebSockets. */
import { Client, type Room } from '@colyseus/sdk';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { C2S, ROOM_NAME, S2C, type PrivateView, type PublicView, type SeatMsg } from '@echoes/protocol';
import type { createServer as Create } from '../src/app';

process.env.ECHOES_TEST = '1';
process.env.ECHOES_BOT_DELAY_MS = '20';
process.env.ECHOES_BOT_WALK_MS = '20';
const PORT = 2700 + Math.floor(Math.random() * 200);
let server: ReturnType<typeof Create>;

beforeAll(async () => {
  const { createServer } = await import('../src/app');
  server = createServer();
  await server.listen(PORT, '127.0.0.1');
});
afterAll(async () => void (await server.gracefullyShutdown(false)));

/** A client that remembers the last of every message it got. */
async function connect(join: (c: Client) => Promise<Room>) {
  const room = await join(new Client(`http://127.0.0.1:${PORT}`));
  const got: Record<string, any> = {};
  const log: { type: string; msg: any }[] = [];
  for (const t of Object.values(S2C)) room.onMessage(t, (msg) => ((got[t] = msg), log.push({ type: t, msg })));
  return { room, got, log };
}
const tick = (ms = 120) => new Promise((r) => setTimeout(r, ms));
const until = async (f: () => unknown, ms = 3000) => {
  const end = Date.now() + ms;
  while (!f()) {
    if (Date.now() > end) throw new Error('timed out');
    await tick(20);
  }
};

describe('a table of three', () => {
  it('joins, starts, keeps secrets, relays steering, moves and survives a reload', async () => {
    const screen = await connect((c) => c.create(ROOM_NAME, { role: 'screen', seed: 7 }));
    await until(() => screen.got[S2C.seat]);
    const code = (screen.got[S2C.seat] as SeatMsg).code;
    expect(code).toMatch(/^[B-Z]{4}$/);

    const names = ['Ada', 'Bo', 'Cy'];
    const chars = ['wanderer', 'collector', 'keeper'];
    const phones: Awaited<ReturnType<typeof connect>>[] = [];
    for (const name of names) phones.push(await connect((c) => c.joinById(code, { role: 'player', name })));
    await until(() => phones.every((p) => p.got[S2C.seat]));
    phones.forEach((p, i) => p.room.send(C2S.pick, { character: chars[i] }));
    await until(() => (screen.got[S2C.pub] as PublicView).players.every((p) => p.character));

    // a fourth join with a used name or after the start is refused politely
    screen.room.send(C2S.start);
    await until(() => (screen.got[S2C.pub] as PublicView).phase === 'playing');
    await expect(new Client(`http://127.0.0.1:${PORT}`).joinById(code, { role: 'player', name: 'Late' })).rejects.toThrow(/already started/);

    // privacy: each phone sees only its own mission; the screen gets no private view
    const pv = phones.map((p) => p.got[S2C.priv] as PrivateView);
    expect(new Set(pv.map((v) => v.playerId)).size).toBe(3);
    expect(screen.got[S2C.priv]).toBeUndefined();
    expect(JSON.stringify(screen.log)).not.toContain(pv[0].mission?.name ?? '§');

    // the active phone steers; the screen hears it. Others are ignored.
    const pub = screen.got[S2C.pub] as PublicView;
    const active = phones.find((p) => (p.got[S2C.seat] as Extract<SeatMsg, { role: 'player' }>).playerId === pub.turn!.playerId)!;
    const idle = phones.find((p) => p !== active)!;
    idle.room.send(C2S.steer, { x: 1, y: 0 });
    active.room.send(C2S.steer, { x: 5, y: 0 });
    await until(() => screen.got[S2C.steer]);
    expect(screen.got[S2C.steer]).toEqual({ playerId: pub.turn!.playerId, x: 1, y: 0 });

    // the screen reports where she stands; only that phone hears it
    screen.room.send(C2S.standing, { playerId: pub.turn!.playerId, place: 'f.path' });
    await until(() => active.got[S2C.standing]);
    expect(idle.got[S2C.standing]).toBeUndefined();

    // a move to a lit place is applied once, even if sent twice
    const to = (active.got[S2C.priv] as PrivateView).legal.reachable[0];
    active.room.send(C2S.cmd, { id: 'm1', cmd: { type: 'move', to } });
    active.room.send(C2S.cmd, { id: 'm1', cmd: { type: 'move', to } });
    await until(() => (screen.got[S2C.pub] as PublicView).turn?.moved);
    expect((screen.got[S2C.pub] as PublicView).players.find((p) => p.id === pub.turn!.playerId)!.at).toBe(to);
    expect(active.log.filter((l) => l.type === S2C.ack).length).toBe(2);
    expect(screen.log.filter((l) => l.type === S2C.events && l.msg.some((e: any) => e.kind === 'moved')).length).toBe(1);

    // an illegal command is refused with a reason
    idle.room.send(C2S.cmd, { id: 'x1', cmd: { type: 'harvest' } });
    await until(() => idle.log.some((l) => l.type === S2C.ack && l.msg.id === 'x1'));
    expect(idle.log.find((l) => l.type === S2C.ack && l.msg.id === 'x1')!.msg.ok).toBe(false);

    // reload: a fresh connection with the seat key gets the same seat back
    const seat = idle.got[S2C.seat] as Extract<SeatMsg, { role: 'player' }>;
    await idle.room.leave(true);
    const back = await connect((c) => c.joinById(code, { role: 'player', key: seat.key }));
    await until(() => back.got[S2C.seat]);
    expect((back.got[S2C.seat] as Extract<SeatMsg, { role: 'player' }>).playerId).toBe(seat.playerId);
    await until(() => (back.got[S2C.pub] as PublicView).players.find((p) => p.id === seat.playerId)!.connected);
  });

  it('plays a whole chapter with computer players only, to the results', async () => {
    const screen = await connect((c) => c.create(ROOM_NAME, { role: 'screen', seed: 3, config: { turnTimeLimitSec: 5, shiftBargainSec: 1, shiftPickGraceSec: 1 } }));
    await until(() => screen.got[S2C.seat]);
    for (let i = 0; i < 3; i++) screen.room.send(C2S.addBot);
    await until(() => (screen.got[S2C.pub] as PublicView)?.players.length === 3);
    screen.room.send(C2S.start);
    await until(() => ['chapterEnd', 'gameOver'].includes((screen.got[S2C.pub] as PublicView).phase), 60_000);
    const end = screen.got[S2C.pub] as PublicView;
    expect(end.result?.scores.length).toBe(3);
    expect(end.heartLog.length).toBeGreaterThan(0);
  }, 70_000);
});

describe('online play: a viewer somewhere else', () => {
  it('sees the public world and steering, never secrets, and has no host powers', async () => {
    const screen = await connect((c) => c.create(ROOM_NAME, { role: 'screen', seed: 3 }));
    await until(() => screen.got[S2C.seat]);
    const code = (screen.got[S2C.seat] as SeatMsg).code;
    const viewer = await connect((c) => c.joinById(code, { role: 'viewer' }));
    await until(() => viewer.got[S2C.seat] && viewer.got[S2C.pub]);
    expect(viewer.got[S2C.seat]).toEqual({ role: 'viewer', code });

    // the viewer's player joins with their own controls, alongside two more
    const me = await connect((c) => c.joinById(code, { role: 'player', name: 'Remote' }));
    const others = [await connect((c) => c.joinById(code, { role: 'player', name: 'Bo' })), await connect((c) => c.joinById(code, { role: 'player', name: 'Cy' }))];
    await until(() => (viewer.got[S2C.pub] as PublicView).players.length === 3);

    // a viewer cannot add computer players
    viewer.room.send(C2S.addBot);
    await until(() => viewer.got[S2C.error]);
    expect((viewer.got[S2C.pub] as PublicView).players.length).toBe(3);

    [me, ...others].forEach((p, i) => p.room.send(C2S.pick, { character: ['wanderer', 'trickster', 'keeper'][i] }));
    await until(() => (viewer.got[S2C.pub] as PublicView).players.every((p) => p.character));
    me.room.send(C2S.start);
    await until(() => (viewer.got[S2C.pub] as PublicView).phase === 'playing');
    expect(viewer.got[S2C.priv]).toBeUndefined();
    expect(JSON.stringify(viewer.log)).not.toMatch(/mission/i);

    // steering by the active player reaches the viewer too
    const active = (viewer.got[S2C.pub] as PublicView).turn!.playerId;
    const phone = [me, ...others].find((p) => (p.got[S2C.seat] as Extract<SeatMsg, { role: 'player' }>).playerId === active)!;
    phone.room.send(C2S.steer, { x: 1, y: 0 });
    await until(() => viewer.got[S2C.steer]);
    expect(viewer.got[S2C.steer].playerId).toBe(active);
    for (const c of [screen, viewer, me, ...others]) await c.room.leave(true);
  });
});
