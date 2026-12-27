import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { enlacesAlSitio } from './scripts/sitio.js';

// `npm run build` genera dist/index.html: un solo archivo con JS, CSS, logos y modelos embebidos,
// que se comparte y se abre con doble clic, sin servidor. El sitio para publicar es `npm run build:web`.
// Los enlaces del pie a privacidad y términos apuntan al sitio publicado (enlacesAlSitio): no van dentro del archivo.
export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile(), enlacesAlSitio],
  build: { outDir: 'dist', emptyOutDir: true },
  // Las 800 partidas al azar tardan unos 3 segundos; con el equipo ocupado pasaban de los 5 que da Vitest.
  test: { include: ['src/**/*.test.{js,ts,tsx}'], testTimeout: 30_000 },
});
