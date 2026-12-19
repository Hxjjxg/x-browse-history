import { resolve } from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { crx, type ManifestV3Export } from '@crxjs/vite-plugin';
import manifest from './manifest.json';

export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
    crx({
      manifest: manifest as ManifestV3Export,
      browser: 'chrome',
      contentScripts: {
        injectCss: true,
      },
    }),
  ],
  publicDir: resolve(__dirname, 'public'),
  build: {
    outDir: resolve(__dirname, 'dist_chrome'),
    emptyOutDir: true,
  },
});
