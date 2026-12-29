import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'interface',
  plugins: [react()],
  build: { outDir: '../dist', emptyOutDir: true },
  // Développement : l'interface se recharge seule, l'API vient de « npm start ».
  server: { host: '127.0.0.1', port: 5173, proxy: { '/api': `http://127.0.0.1:${process.env.BRIEFING_PORT ?? 8787}` } },
});
