// Dirección pública del sitio, para lo que necesita una dirección absoluta: el sitemap, robots.txt, las etiquetas
// canonical y og:url y los enlaces a privacidad y términos de los builds de un solo archivo.
// Por omisión es el sitio de prueba de GitHub Pages. Para publicarlo en el sitio de Salud, por ejemplo:
//   $env:SITIO_URL = 'https://www.salud.pr.gov/simulador/'; npm run build:web
// Siempre termina en "/".
export const SITIO_URL = (process.env.SITIO_URL || 'https://janlouis3000.github.io/simulador-sobredosis-dspr/').replace(/\/*$/, '/');

// Páginas públicas del build web: archivo → dirección relativa a SITIO_URL ('' es la dirección principal).
// arbol.html es la misma página que index.html (el árbol): su canonical es la dirección principal.
export const PAGINAS = {
  'arbol.html': '',
  'index.html': 'clasico.html', // en el código fuente index.html es el clásico; el build web lo renombra
  'privacidad.html': 'privacidad.html',
  'terminos.html': 'terminos.html',
};

/** Builds de un solo archivo (se comparten por correo y se abren sin servidor): los enlaces a privacidad y
 *  términos del pie apuntan al sitio publicado, porque esas páginas no van dentro del archivo. */
export const enlacesAlSitio = {
  name: 'dspr-enlaces-al-sitio',
  apply: 'build',
  transformIndexHtml: (html) => html.replace(/href="\.\/(privacidad|terminos)\.html"/g, (_, p) => `href="${SITIO_URL}${p}.html"`),
};
