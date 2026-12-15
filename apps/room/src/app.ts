/**
 * HTTP + WebSocket in one process: the Colyseus room, a health check and, in production, the
 * built screen (at /) and phone (at /play) apps, so one URL serves the whole game.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { ROOM_NAME } from '@echoes/protocol';
import express from 'express';
import { EchoesRoom } from './EchoesRoom';

const here = path.dirname(fileURLToPath(import.meta.url));
const built = (app: string) => {
  const dir = path.resolve(here, `../../${app}/dist`);
  return existsSync(path.join(dir, 'index.html')) ? dir : null;
};

export function createServer() {
  const startedAt = Date.now();
  const server = new Server({
    transport: new WebSocketTransport({ pingInterval: 6000, pingMaxRetries: 3 }),
    gracefullyShutdown: true,
    express: (app) => {
      app.disable('x-powered-by');
      app.get('/health', (_req, res) => void res.json({ ok: true, uptimeSec: Math.round((Date.now() - startedAt) / 1000) }));
      const phone = built('phone');
      const screen = built('screen');
      if (phone) {
        app.use('/play', express.static(phone, { maxAge: '1h' }));
        app.get('/play/{*rest}', (_req, res) => res.sendFile(path.join(phone, 'index.html')));
      }
      if (screen) app.use(express.static(screen, { maxAge: '1h' }));
    },
  });
  server.define(ROOM_NAME, EchoesRoom);
  return server;
}
