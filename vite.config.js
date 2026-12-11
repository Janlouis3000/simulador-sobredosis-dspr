import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { enlacesAlSitio } from './scripts/sitio.js';

// `npm run build` genera dist/index.html: un solo archivo con JS, CSS y logos embebidos,
// que se comparte y se abre con doble clic, sin servidor.
// En desarrollo (`npm run dev`) también se sirve /arbol.html, la prueba vertical del árbol de decisiones;
// su build va aparte (`npm run build:arbol`, vite.arbol.config.js).
// Los enlaces del pie a privacidad y términos apuntan al sitio publicado (enlacesAlSitio): no van dentro del archivo.
export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile(), enlacesAlSitio],
  build: { outDir: 'dist', emptyOutDir: true },
  test: { include: ['src/**/*.test.{js,ts,tsx}'] },
});
