/**
 * HTTP + WebSocket server: Colyseus rooms, a health check and (in production) the built client.
 * One process, one URL: the phone and the shared screen load the page and open a socket
 * to the same origin.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import express from 'express';
import { ROOM_NAME } from '@tides/shared';
import { TidesRoom } from './TidesRoom';

const here = path.dirname(fileURLToPath(import.meta.url));

/** Where the built client lives: next to the bundle in production, or apps/client/dist in the repo. */
export function clientDist(): string | null {
  const candidates = [process.env.TIDES_CLIENT_DIST, path.resolve(here, 'public'), path.resolve(here, '../../client/dist')];
  return candidates.find((p) => p && existsSync(path.join(p, 'index.html'))) ?? null;
}

export function createServer() {
  const startedAt = Date.now();
  const server = new Server({
    transport: new WebSocketTransport({ pingInterval: 6000, pingMaxRetries: 3 }),
    gracefullyShutdown: true,
    express: (app) => {
      app.disable('x-powered-by');
      app.get('/health', (_req, res) => {
        res.json({ ok: true, uptimeSec: Math.round((Date.now() - startedAt) / 1000) });
      });
      const dist = clientDist();
      if (dist) {
        app.use(express.static(dist, { index: false, maxAge: '1h' }));
        // single-page app: every other GET returns the app shell
        app.get('/{*splat}', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
      }
    },
  });
  server.define(ROOM_NAME, TidesRoom);
  return server;
}
