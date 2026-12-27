# Publicar el simulador (enlace e iframe)

Hay dos formas de distribuirlo. Las dos salen del mismo código.

| Build | Comando | Resultado | Para qué |
|---|---|---|---|
| Sitio web | `npm run build:web` | `dist-web/` (unos 13.6 MB en 47 archivos) | Publicarlo con un enlace o dentro de otra página (iframe) |
| Un solo archivo | `npm run build` | `dist/index.html` (unos 18 MB, con la escena 3D y los modelos) | Compartir por correo o abrir con doble clic |

## Sitio web (`dist-web/`)

- **Páginas:**
  - `index.html` (la dirección principal): el simulador por pasos. Menú, instrucciones, tutorial, cómo usar la naloxona, cómo hacer CPR, cuatro escenarios, temporizador de 15 minutos y escena 3D.
  - `arbol.html`: una copia de `index.html`, para los enlaces e iframes que ya usan esa dirección. La escribe `vite.web.config.js`.
  - `clasico.html` ya no existe: el simulador clásico se retiró en diciembre de 2026, a pedido del equipo de prevención.
  - `privacidad.html` y `terminos.html`, más `sitemap.xml` y `robots.txt`: ver "Sitio público" abajo.
- **Tamaños.** Cada página baja solo lo suyo:
  - El simulador: unos 137 KB comprimidos (React, el árbol y los textos) y las cuatro miniaturas de los escenarios (unos 25 KB cada una). La escena 3D (three.js, unos 266 KB comprimidos) y los modelos del caso se bajan al comenzar un escenario. Sin WebGL sigue funcionando con la lista de opciones.
  - Modelos 3D: un caso baja una persona (0.7 a 1 MB) y su escenario (0.6 a 1.1 MB).
- **Rutas relativas:** funciona en cualquier carpeta del servidor, por ejemplo `https://www.salud.pr.gov/simulador/arbol.html`.
- **Requisitos del servidor:** es un sitio estático (HTML, JS, CSS, GLB) y no necesita base de datos ni servidor de aplicaciones. Sirve cualquier servidor web, Azure Static Web Apps, GitHub Pages o un bucket de S3.
- **Tipo de los modelos:** el servidor debe enviar los `.glb` como `model/gltf-binary`. Si no lo hace, la mayoría de los navegadores igual los aceptan.
- **Equipos lentos (talleres):** la calidad de la imagen baja sola si el equipo no llega. Para fijarla desde el principio, agregar `?calidad=baja` a la dirección (por ejemplo, `arbol.html?calidad=baja`). La escena dibuja menos píxeles y sombras más suaves; las decisiones y los textos no cambian.
- **Duración:** `?minutos=10` cambia los 15 minutos del temporizador (hasta 60).

### Encabezados recomendados del servidor

La página ya trae su política de seguridad (CSP) en una etiqueta `<meta>`. Hay una directiva que solo funciona como encabezado: `frame-ancestors`, que decide qué sitios pueden meter el simulador en un iframe.

```
Content-Security-Policy: frame-ancestors 'self' https://www.salud.pr.gov https://*.salud.pr.gov
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

**Caché.** Todo lo que está en `assets/` lleva un código en el nombre que cambia con el contenido, así que se puede guardar para siempre. Las páginas no: si se guardan, la gente sigue viendo la versión anterior después de publicar.

```
/assets/*                                  Cache-Control: public, max-age=31536000, immutable
*.html, sitemap.xml, robots.txt            Cache-Control: no-cache
```

GitHub Pages no deja escogerlo: guarda todo 10 minutos. En el servidor del Departamento sí conviene ponerlo, para que los modelos 3D no se bajen de nuevo en cada visita.

**Qué permite la política de la página:**
- Scripts solo del mismo sitio. `'wasm-unsafe-eval'` existe solo para el descompresor de modelos (WebAssembly); no permite `eval` de JavaScript.
- Estilos en línea, por los atributos `style`.
- Fuentes de Google Fonts. Si el servidor de letras no contesta (red lenta o bloqueada), la página se ve igual, con las letras del equipo.
- Imágenes del mismo sitio y `data:`.
- Sin workers, sin `object` y sin formularios.

**Pendiente:** alojar las fuentes Poppins y Cinzel en el mismo sitio, para no depender de Google ni contactarlo. Las dos tienen licencia OFL.

### Sitio público: privacidad, términos, buscadores y HTTPS

Lo que se agregó en diciembre de 2026 para publicarlo en el sitio de Salud, y lo que no hizo falta.

**Páginas nuevas** (enlazadas desde el pie del simulador):
- `privacidad.html`: quién lo ofrece, qué datos usa el simulador (ninguno personal) y menores de edad. El equipo de prevención pidió quitar lo demás (23 de diciembre de 2026): ya no menciona Google Fonts (recibe la dirección IP), los registros del servidor ni la voz del navegador. Con las letras alojadas en el sitio, lo primero dejaría de hacer falta.
- `terminos.html`: herramienta educativa, no sustituye un curso certificado ni la atención médica, fuentes del contenido, contenido sensible con la Línea PAS, uso de la marca y licencias de los recursos.
- **Antes de publicarlas en salud.pr.gov, la Oficina de Asuntos Legales o quien revise el contenido del sitio del Departamento debe revisar la privacidad y los términos.** Los textos describen lo que hace el código hoy; no son un documento legal aprobado.

**Buscadores:**
- Cada página tiene su `<title>`, su descripción, `canonical`, Open Graph y `lang="es-PR"`. `arbol.html` apunta su `canonical` a la dirección principal, porque es la misma página.
- El build escribe `sitemap.xml` y `robots.txt` con la dirección pública del sitio. Por omisión es la de GitHub Pages; para salud.pr.gov:

  ```powershell
  $env:SITIO_URL = 'https://www.salud.pr.gov/simulador/'; npm run build:web
  ```

  `SITIO_URL` está en `scripts/sitio.js`. También la usan los enlaces a privacidad y términos de los builds de un solo archivo (que no llevan esas páginas dentro).
- Los buscadores solo leen el `robots.txt` de la raíz del dominio. Si el simulador queda en una carpeta, hay que agregar `Sitemap: https://www.salud.pr.gov/simulador/sitemap.xml` al `robots.txt` del dominio o enviar el sitemap en Google Search Console.

**HTTPS:**
- GitHub Pages ya redirige `http://` a `https://` (301) y envía `Strict-Transport-Security` (comprobado con curl el 11 de diciembre de 2026).
- La CSP lleva `upgrade-insecure-requests`: si alguna dirección quedara en `http://`, el navegador la pide por `https://`.
- En salud.pr.gov la redirección y HSTS los pone el servidor. Agregar a los encabezados recomendados:

  ```
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  ```

  Más la redirección de `http://` a `https://` (en Azure Static Web Apps es automática).

**Lo que no hizo falta:**
- **Aviso de cookies:** el simulador no usa cookies, almacenamiento local ni analítica. Google Fonts tampoco pone cookies. Si algún día se activa `src/analitica.ts` con un servicio que use cookies o identificadores, entonces sí hará falta el aviso y actualizar la página de privacidad.
- **Secretos:** el código no tiene claves, tokens ni contraseñas. La única variable de entorno (`SITIO_URL`) es la dirección pública del sitio. Al ser un sitio estático, todo lo que se construye se descarga al navegador: nunca hay que poner una clave en el código ni en variables `VITE_*`.
- **Validar formularios y protegerlos contra el spam:** no hay formularios que envíen datos. Los botones de opción y las casillas solo cambian el simulador en el navegador, y la CSP tiene `form-action 'none'`. Si se agrega un formulario (por ejemplo, la evaluación de la fase 5), hará falta validarlo en el servidor que lo reciba y protegerlo (límite de envíos o un reto sin cookies), y revisar la privacidad.
- **Contraste:** axe-core (WCAG 2.2 AA) revisa cada pantalla, ahora también privacidad y términos (`e2e/sitio.spec.ts`). El anillo de foco tiene su propia prueba de 3:1.

### Insertarlo en otra página (iframe)

```html
<iframe
  src="https://www.salud.pr.gov/simulador/arbol.html"
  title="Simulador de respuesta a sobredosis"
  sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-modals"
  allow="fullscreen"
  loading="lazy"
  style="width:100%; min-height:720px; border:0">
</iframe>
```

**Atributos del `sandbox`:**
- `allow-scripts` es necesario: el simulador es una aplicación de JavaScript.
- `allow-same-origin` es necesario para cargar sus propios archivos.
- `allow-popups` y `allow-popups-to-escape-sandbox` hacen que los enlaces de recursos (sitio web, correo, teléfono) abran bien fuera del iframe.
- `allow-modals` deja que el navegador pregunte antes de salir de la página con un caso a medias. Sin él todo funciona, pero sale sin preguntar.
- No hace falta nada más: el simulador no pide cámara, micrófono, ubicación, almacenamiento ni formularios.

**En teléfonos conviene una altura fija** (por ejemplo, `height: 100vh` o un enlace que abra el simulador en su propia página). Con la altura que se ajusta sola, el iframe crece con el contenido y se mueve la página de afuera: el tiempo y la escena no pueden quedarse fijos arriba mientras se leen las opciones.

**Ajustar la altura sola.** Dentro de un iframe, `arbol.html` le avisa a la página que lo contiene la altura de su contenido. Solo envía un número; nunca lo que la persona escoge.

```html
<script>
  window.addEventListener('message', (e) => {
    if (e.origin !== 'https://www.salud.pr.gov') return;            // el sitio donde está el simulador
    if (e.data && e.data.tipo === 'dspr-simulador-altura') {
      document.querySelector('iframe[title="Simulador de respuesta a sobredosis"]').style.height = e.data.altura + 'px';
    }
  });
</script>
```

## Publicar en GitHub Pages

El sitio de prueba sale de la rama `gh-pages`, que solo tiene lo que genera `npm run build:web`.

1. Pasar las pruebas (ver "Pruebas"), hacer commit en `main` y `git push origin main`.
2. `npm run build:web`: genera `dist-web/`.
3. `git fetch origin gh-pages` y `git worktree add --detach <carpeta temporal> origin/gh-pages`.
4. En esa carpeta, borrar todo menos `.git` y `.nojekyll`, copiar dentro el contenido de `dist-web/`, hacer commit y `git push origin HEAD:gh-pages`.
5. `git worktree remove <carpeta temporal>`. El sitio cambia en alrededor de un minuto.

## Empezar en otra computadora

1. Instalar Git y Node.js.
2. `git clone https://github.com/Janlouis3000/simulador-sobredosis-dspr.git`, entrar en la carpeta y correr `npm ci`.
3. `npm test` y `npm run dev` para comprobar que todo funciona.

| Rama | Qué tiene |
|---|---|
| `main` | El simulador: código, textos, modelos 3D, sonidos y documentos |
| `gh-pages` | El sitio publicado |
| `respaldo` | Guía en Word para el equipo, película, fotos en 4K y versiones anteriores. Pesa unos 90 MB. Para bajar solo el simulador: `git clone --single-branch` |

**Lo que no está en GitHub**, y solo hace falta para regenerar los modelos 3D (los modelos ya hechos sí están):

- Los paquetes "House Interior - Free" y "Appliances - SnapNSet Starter" de la Unity Asset Store. Su licencia no permite ponerlos en un repositorio público; se bajan otra vez con la cuenta de Unity. Van en `%USERPROFILE%\UnityProjects\SimuladorDSPR-assets\Assets`, o en otra carpeta con `--unity`.
- Blender, la extensión MPFB y sus paquetes CC0 (ver "Requisitos" en `README.md`).

## Analítica (desactivada)

`src/analitica.ts` es un adaptador que por omisión no envía nada. Para conectarlo a un servicio del Departamento:

```ts
import { configurarAnalitica } from './analitica';
configurarAnalitica({ enviar: (evento, datos) => navigator.sendBeacon('/metricas', JSON.stringify({ evento, ...datos })) });
```

- **Eventos:** `scenario_started`, `scenario_completed`, `scenario_repeated`, `naloxone_demo_started`, `naloxone_demo_completed`, `critical_action_missed` y `accessibility_mode_enabled`.
- **Datos:** solo identificadores como caso, perfil, desenlace o la acción que faltó. Nunca nombres, ubicación, información médica ni el texto de las decisiones.
- **Antes de activarlo:** si el servicio está en otro dominio, hay que agregarlo a `connect-src` en `vite.web.config.js`.

## Pruebas

| Comando | Qué revisa |
|---|---|
| `npm test` | Motor (calibración y propiedades), árbol, intérprete, validador e informe (Vitest) |
| `npm run typecheck` | TypeScript estricto |
| `npm run lint` | ESLint |
| `npm run test:e2e` | Construye `dist-web/` y prueba con Playwright en Microsoft Edge |

**Qué cubre `test:e2e`:**
- axe-core (WCAG 2.2 AA) en menú, tutorial con controles, instrucciones, escenarios, perfil, pasos, tiempo agotado, demostración, práctica, conversación e informe.
- Menús: tutorial, repaso de la naloxona y las cuatro tarjetas de escenario.
- Temporizador: baja, se pausa, se reinicia y se puede añadir tiempo.
- Dentro del caso no hay costos, íconos, pistas ni explicaciones; las explicaciones salen en el informe.
- El caso completo solo con teclado, sin perder el foco.
- El anillo de foco tiene 3:1 de contraste contra lo que lo rodea (axe no lo revisa).
- Teléfono de 400 px, con botones de 44 px o más.
- Dentro de un iframe, sin WebGL, y con un modelo 3D que no carga.
- Movimiento reducido, idioma fijo en español de Puerto Rico (sin selector) y reinicio.
- Sin errores en la consola, con la política de seguridad activa.

Las pruebas usan el Edge instalado (`channel: 'msedge'`), así que no hace falta bajar los navegadores de Playwright.

### Pruebas manuales pendientes (lectores de pantalla)

Las herramientas automáticas no reemplazan estas pruebas. Hay que hacerlas antes de publicar.

| Lector | Plataforma | Qué revisar |
|---|---|---|
| NVDA | Windows + Edge o Firefox | Al cambiar de pantalla o de paso se lee el título. "Lo que se observa" se anuncia, y el temporizador avisa solo a los 5 minutos y al minuto. Los grupos de opciones y el medidor de agitación se leen con su valor. La escena 3D se lee como una frase ("Escena 3D: lugar. Posición de la persona"); las opciones están en la lista. |
| VoiceOver | macOS + Safari; iOS + Safari | Lo mismo. Además, en iPhone: los gestos para pasar de opción en opción y activar botones, y que la narración de la demostración no choque con VoiceOver. |
| TalkBack | Android + Chrome | Lo mismo. Además: el tamaño de los botones y que el teclado en pantalla no tape las opciones. |

**Revisar también:** el contraste con alto contraste de Windows; el zoom al 200 % y al 400 %, que debe reacomodarse sin desplazamiento lateral; y la narración de la demostración con distintas voces en español.
