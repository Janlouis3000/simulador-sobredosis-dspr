# Simulador de Respuesta a Sobredosis · paquete para publicar

Para el equipo que administra www.salud.pr.gov. Acompaña a `simulador-dspr-sitio-web.zip`.

## Qué es

Un simulador educativo de la División para la Prevención de Sobredosis. La persona encuentra a alguien con una sobredosis por opioides y decide paso a paso qué hacer: llamar al 9-1-1, dar naloxona, ayudar a respirar, hacer RCP y poner a la persona en posición de rescate. Funciona en computadora y en teléfono.

Estado: versión de prueba para presentar a la gerencia. Todavía no es una publicación oficial (ver "Pendiente antes de publicar").

## Qué trae el zip

Un sitio estático: 27 archivos, 8.3 MB. No necesita base de datos, servidor de aplicaciones ni instalar nada.

| Archivo | Qué es |
|---|---|
| `arbol.html` | El simulador por pasos. **Es la página que se enlaza.** |
| `index.html` | El simulador clásico de acciones libres (opcional). |
| `assets/` | Código, estilos, imágenes y modelos 3D. Tiene que quedar junto a las dos páginas. |

## Cómo publicarlo

1. Descomprimir el zip en una carpeta del servidor. Las rutas son relativas, así que sirve cualquier carpeta.
2. Dirección propuesta: `https://www.salud.pr.gov/simulador/arbol.html`. Es solo una propuesta: la dirección final la decide quien administra el portal.
3. Enlazarlo desde la página de la División, https://www.salud.pr.gov/CMS/600. Sugerencia: en "Material educativo" o junto al video "Administración correcta de la naloxona".

Texto sugerido para el enlace: **Simulador: practica cómo responder a una sobredosis**

### Opción A: enlace

```html
<a href="https://www.salud.pr.gov/simulador/arbol.html">Simulador: practica cómo responder a una sobredosis</a>
```

### Opción B: dentro de la página (iframe)

```html
<iframe
  src="https://www.salud.pr.gov/simulador/arbol.html"
  title="Simulador de respuesta a sobredosis"
  sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
  allow="fullscreen"
  loading="lazy"
  style="width:100%; min-height:720px; border:0">
</iframe>
```

Para que el iframe ajuste su altura solo (opcional):

```html
<script>
  window.addEventListener('message', (e) => {
    if (e.origin !== 'https://www.salud.pr.gov') return;
    if (e.data && e.data.tipo === 'dspr-simulador-altura') {
      document.querySelector('iframe[title="Simulador de respuesta a sobredosis"]').style.height = e.data.altura + 'px';
    }
  });
</script>
```

Si el simulador se aloja en otro dominio, hay que cambiar esa dirección en `src` y en `e.origin`.

## Requisitos del servidor

- Servir archivos estáticos por HTTPS.
- Tipo de los modelos: `.glb` como `model/gltf-binary` (la mayoría de los navegadores los acepta aunque no venga).
- Encabezados recomendados:

```
Content-Security-Policy: frame-ancestors 'self' https://www.salud.pr.gov https://*.salud.pr.gov
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

## Seguridad y privacidad

- No recoge datos: no hay formularios, cuentas, cookies ni analítica activa.
- No pide cámara, micrófono ni ubicación.
- Cada página trae su política de seguridad de contenido: solo carga scripts del mismo sitio.
- Única conexión externa: las tipografías de Google Fonts (Poppins y Cinzel). Se pueden alojar en el mismo sitio; está pendiente.

## Accesibilidad

- Pruebas automáticas con axe-core (WCAG 2.2 AA) en todas las pantallas, sin violaciones.
- Todo el simulador se puede usar solo con teclado. Respeta la preferencia de movimiento reducido.
- Sin WebGL sigue funcionando con la lista de opciones, sin la escena 3D.

## Pendiente antes de publicar

- Revisión clínica de las reglas marcadas "requiere revisión clínica" y aprobación del contenido por la División.
- Pruebas manuales con lectores de pantalla (NVDA, VoiceOver y TalkBack).
- Confirmar la licencia de los muebles de los escenarios (paquetes de la Unity Asset Store) para uso en un sitio público.
- Alojar las tipografías en el mismo sitio.

## Contacto

División para la Prevención de Sobredosis · opioides@salud.pr.gov · 787-765-2929, ext. 3777 o 3682
