/**
 * Vite and Vitest configuration. `npm run dev` serves on the LAN (`--host`) so a phone on the
 * same Wi-Fi can open it.
 *
 * @author Krish Kowli
 */
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  plugins: [react()],
  server: { host: true, port: 5173 },
  build: { target: 'es2022', sourcemap: true },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
