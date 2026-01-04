import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Declare process for TS to avoid "Cannot find name 'process'" if @types/node is missing
declare const process: { env: Record<string, string | undefined> };

export default defineConfig({
  plugins: [react()],
  define: {
    // ВАЖНО: Vite заменяет process.env.API_KEY на строку во время сборки.
    'process.env.API_KEY': JSON.stringify(process.env.API_KEY)
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        secure: false,
      }
    }
  },
  build: {
    outDir: 'dist', // Куда складывать готовый сайт
    emptyOutDir: true
  }
});