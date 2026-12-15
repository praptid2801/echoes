import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Served at /play in production (by the room server); 5321 in development.
export default defineConfig({
  base: '/play/',
  plugins: [react()],
  server: { port: 5321, strictPort: true },
});
