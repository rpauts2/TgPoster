import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  define: {
    // ВАЖНО: Vite заменяет process.env.API_KEY на строку во время сборки.
    'process.env.API_KEY': JSON.stringify(process.env.API_KEY || "AIzaSyAkGu7D0i0rWTEJ4BUvPnHcmmBpzCAHM2Y")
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