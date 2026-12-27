import { execSync } from 'node:child_process';
import { copyFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { PAGINAS, SITIO_URL } from './scripts/sitio.js';

// Build de sitio estático para publicar con un enlace o dentro de un iframe: `npm run build:web` → dist-web/.
// A diferencia del build de un solo archivo, aquí cada pieza va aparte y se carga cuando hace falta: three.js y cada
// modelo GLB solo cuando se escoge un caso. Las rutas son relativas (base './'): funciona en cualquier carpeta.
//
// arbol.html es una copia de index.html: hay enlaces e iframes que ya usan esa dirección.
const paginas = {
  name: 'dspr-paginas',
  apply: 'build',
  // Después de escribir los archivos: las rutas de los assets son relativas, así que copiar el HTML no rompe nada.
  writeBundle({ dir }) { copyFileSync(join(dir, 'index.html'), join(dir, 'arbol.html')); },
};

// Archivos del sitio público que no son páginas de Vite (diciembre de 2026). Usan la dirección absoluta del sitio
// (SITIO_URL en scripts/sitio.js; se cambia con la variable de entorno SITIO_URL al construir).
// - sitemap.xml: las páginas públicas (arbol.html no va: es la misma página que la dirección principal).
// - robots.txt: permite todo y dice dónde está el sitemap. Los buscadores solo leen el robots.txt de la raíz del
//   dominio; si el simulador queda en una carpeta (salud.pr.gov/simulador/), hay que agregar la línea Sitemap al
//   robots.txt del dominio o enviar el sitemap en Google Search Console (ver docs/despliegue.md).
const sitio = {
  name: 'dspr-sitio',
  apply: 'build',
  // canonical y og:url de cada página, con su dirección pública.
  transformIndexHtml(html, ctx) {
    const ruta = PAGINAS[basename(ctx.filename)];
    if (ruta === undefined) return html;
    const url = SITIO_URL + ruta;
    return html.replace(/(<meta name="description"[^>]*>)/, `$1\n<link rel="canonical" href="${url}">\n<meta property="og:url" content="${url}">`);
  },
  writeBundle({ dir }) {
    const hoy = new Date().toISOString().slice(0, 10);
    const urls = [...new Set(Object.values(PAGINAS))].map((r) =>
      `  <url><loc>${SITIO_URL}${r}</loc><lastmod>${hoy}</lastmod></url>`).join('\n');
    writeFileSync(join(dir, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
    writeFileSync(join(dir, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITIO_URL}sitemap.xml\n`);
  },
};
//
// Política de seguridad (CSP) en una etiqueta <meta>. Lo que no se puede poner en <meta> (frame-ancestors, que
// decide qué sitios pueden meterlo en un iframe) va como encabezado del servidor: ver docs/despliegue.md.
const CSP = [
  "default-src 'self'",
  // 'wasm-unsafe-eval' solo permite WebAssembly (el descompresor meshopt de los modelos); no permite eval de JS.
  "script-src 'self' 'wasm-unsafe-eval'",
  // 'unsafe-inline' en estilos: atributos style de React (ancho de la barra de agitación).
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  // data: y blob: para las texturas de los modelos (scene.js las pasa a data URL) y los logos.
  "img-src 'self' data: blob:",
  "connect-src 'self' data: https://fonts.googleapis.com https://fonts.gstatic.com",
  "worker-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  // Si alguna dirección quedara en http://, el navegador la pide por https:// (el sitio solo se sirve con HTTPS).
  'upgrade-insecure-requests',
].join('; ');

const csp = {
  name: 'dspr-csp',
  apply: 'build',
  transformIndexHtml: (html) => html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${CSP}">`),
};

// Versión que se evaluó, para la hoja del equipo (evaluar.html): el commit con que se construyó el sitio.
try { process.env.VITE_VERSION ??= execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* sin git: la hoja dice "desarrollo" */ }

export default defineConfig({
  base: './',
  plugins: [react(), csp, sitio, paginas],
  build: {
    outDir: 'dist-web',
    emptyOutDir: true,
    // Avisos de las licencias de código abierto (three.js, React, Zod: MIT). La licencia pide que acompañen al programa;
    // estaban en la página de términos hasta diciembre de 2026.
    license: { fileName: 'licencias.md' },
    // three.js solo ya pesa unos 700 KB sin comprimir (190 KB con gzip); solo se baja al escoger un caso.
    chunkSizeWarningLimit: 800,
    rollupOptions: { input: { index: 'index.html', privacidad: 'privacidad.html', terminos: 'terminos.html', evaluar: 'evaluar.html' } },
  },
});
