import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// В dev-режиме клиент ходит на относительные пути /api, /static, /ws,
// а Vite проксирует их на NestJS-сервер (порт 6600).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://localhost:6600',
        changeOrigin: true,
      },
      '/static': {
        target: 'http://localhost:6600',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://localhost:6600',
        ws: true,
      },
    },
  },
  preview: {
    port: 4173,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
