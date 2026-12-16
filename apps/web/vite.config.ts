import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // La API corre en :3001 (npm run dev la arranca a la vez).
      '/api': 'http://127.0.0.1:3001',
    },
  },
});
