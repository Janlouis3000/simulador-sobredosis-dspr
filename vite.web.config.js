import { copyFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { PAGINAS, SITIO_URL } from './scripts/sitio.js';

// Build de sitio estático para publicar con un enlace o dentro de un iframe: `npm run build:web` → dist-web/.
// A diferencia de los builds de un solo archivo, aquí cada pieza va aparte y se carga cuando hace falta:
// React solo en el árbol, three.js solo en el simulador clásico y cada modelo GLB solo cuando se escoge su caso.
// Las rutas son relativas (base './'): funciona en cualquier carpeta del servidor.
//
// Páginas del sitio: la dirección principal (index.html) abre el árbol de decisiones, que es el recomendado.
// arbol.html es la misma página, para los enlaces e iframes que ya la usan. El clásico queda en clasico.html.
// En el código fuente y en `npm run dev` no cambia nada: index.html sigue siendo el clásico.
const CLASICO = 'clasico.html';
const paginas = {
  name: 'dspr-paginas',
  apply: 'build',
  // Después de escribir los archivos: las rutas de los assets son relativas y las tres páginas están en la misma
  // carpeta, así que mover o copiar el HTML no rompe nada.
  writeBundle({ dir }) {
    renameSync(join(dir, 'index.html'), join(dir, CLASICO));
    copyFileSync(join(dir, 'arbol.html'), join(dir, 'index.html'));
  },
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
  // 'unsafe-inline' en estilos: atributos style de React (ancho de la barra de agitación) y del aviso de index.html.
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

export default defineConfig({
  base: './',
  plugins: [react(), csp, sitio, paginas],
  // El enlace "Abrir el simulador clásico" del árbol (App.tsx) va a clasico.html en este build.
  define: { 'import.meta.env.VITE_CLASICO': JSON.stringify(`./${CLASICO}`) },
  build: {
    outDir: 'dist-web',
    emptyOutDir: true,
    // three.js solo ya pesa unos 700 KB sin comprimir (190 KB con gzip); solo lo carga el simulador clásico.
    chunkSizeWarningLimit: 800,
    rollupOptions: { input: { index: 'index.html', arbol: 'arbol.html', privacidad: 'privacidad.html', terminos: 'terminos.html' } },
  },
});
