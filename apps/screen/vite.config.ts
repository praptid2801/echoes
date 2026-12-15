import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// 5320: the old client uses 5317 and another local project uses 5173.
export default defineConfig({
  plugins: [react()],
  server: { port: 5320, strictPort: true },
});
