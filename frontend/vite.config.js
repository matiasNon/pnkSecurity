// Compilacion de la interfaz React. El resultado (dist/) son archivos estaticos que sirve nginx; no hay codigo en linea
// (la CSP del frontend exige script-src 'self').
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// En desarrollo (npm run dev) la API se pide al backend que corre en este puerto (docker compose up en dev: 3000).
const API = process.env.API_DEV || 'http://localhost:3000';

export default defineConfig({
  plugins: [react()],
  build: { outDir: 'dist', sourcemap: false, assetsInlineLimit: 0 },
  server: { proxy: { '/api': API, '/uploads': API } },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/pruebas/setup.js'],
    include: ['src/**/*.test.{js,jsx}'],
  },
});
