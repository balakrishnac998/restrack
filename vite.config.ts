import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { crx } from '@crxjs/vite-plugin';
import { fileURLToPath } from 'node:url';
import manifest from './src/manifest.ts';

const DEV_SERVER_PORT = 5173;
const LOCAL_EXTENSION_CHUNK_LIMIT_KB = 1500;

export default defineConfig({
  plugins: [react(), tailwindcss(), crx({ manifest })],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: LOCAL_EXTENSION_CHUNK_LIMIT_KB,
    rolldownOptions: {
      input: {
        app: 'src/ui/app/index.html',
        sidepanel: 'src/ui/sidepanel/index.html',
      },
    },
  },
  server: { port: DEV_SERVER_PORT, strictPort: true, hmr: { port: DEV_SERVER_PORT } },
});
