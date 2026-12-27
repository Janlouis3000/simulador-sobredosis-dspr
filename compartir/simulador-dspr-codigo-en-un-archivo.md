# Simulador de Respuesta a Sobredosis · DSPR: código fuente en un solo archivo

Este archivo junta el código fuente de texto del proyecto para dárselo a un asistente de IA. Cada sección empieza con la ruta del archivo. Lee primero `CLAUDE.md` y `.github/copilot-instructions.md`: traen las reglas clínicas que no se cambian sin fuente, la marca y la hoja de ruta.

No incluye: `node_modules`, los builds, `package-lock.json`, el prototipo v2 ni los archivos binarios (modelos 3D e imágenes), que se listan al final.

## Índice (68 archivos)

- `CLAUDE.md`
- `.github/copilot-instructions.md`
- `README.md`
- `docs/despliegue.md`
- `package.json`
- `.gitignore`
- `arbol.html`
- `blender/generar_escenarios.py`
- `blender/generar_personaje.py`
- `blender/generar_personajes_mpfb.py`
- `blender/miniaturas_escenarios.py`
- `e2e/arbol.spec.ts`
- `e2e/clasico.spec.ts`
- `e2e/movil.spec.ts`
- `e2e/sin-webgl.spec.ts`
- `e2e/util.ts`
- `eslint.config.js`
- `index.html`
- `playwright.config.ts`
- `scripts/calibrar.js`
- `scripts/comprimir.js`
- `src/ambiente.js`
- `src/analitica.ts`
- `src/arbol/App.tsx`
- `src/arbol/arbol.css`
- `src/arbol/componentes/DemoNaloxona.tsx`
- `src/arbol/componentes/Escena3D.tsx`
- `src/arbol/componentes/Iconos.tsx`
- `src/arbol/componentes/IlustracionNaloxona.tsx`
- `src/arbol/componentes/Informe.tsx`
- `src/arbol/componentes/Simulacion.tsx`
- `src/arbol/contexto.ts`
- `src/arbol/estadoEscena.ts`
- `src/arbol/idioma.tsx`
- `src/arbol/main.tsx`
- `src/charts.js`
- `src/content/locales/en-US.json`
- `src/content/locales/es-PR.json`
- `src/content/recursos.ts`
- `src/content.js`
- `src/engine.d.ts`
- `src/engine.js`
- `src/engine.propiedades.test.js`
- `src/engine.test.js`
- `src/escenarios.js`
- `src/i18n/i18n.ts`
- `src/main.js`
- `src/scene.js`
- `src/sim/arbol/arbol.ts`
- `src/sim/arbol/esquemas.ts`
- `src/sim/arbol/validar.test.ts`
- `src/sim/arbol/validar.ts`
- `src/sim/casos/casos.ts`
- `src/sim/config/clinica.ts`
- `src/sim/interprete.test.ts`
- `src/sim/interprete.ts`
- `src/sim/observaciones.ts`
- `src/sim/prueba-util.ts`
- `src/sim/retro.ts`
- `src/sim/tipos.ts`
- `src/styles.css`
- `src/ui.js`
- `src/util.js`
- `src/visual/naloxona3d.ts`
- `tsconfig.json`
- `vite.arbol.config.js`
- `vite.config.js`
- `vite.web.config.js`


---

## Archivo: `CLAUDE.md`

````markdown
# Simulador de Respuesta a Sobredosis · DSPR

Simulador educativo en español para adiestramiento comunitario. Lo desarrolla la División de Salud Pública para la Prevención de Sobredosis por Sustancias Psicoactivas del Departamento de Salud de Puerto Rico (DSPR). La persona usuaria encuentra a alguien con una sobredosis, toma decisiones libres (9-1-1, vía aérea, naloxona, respiraciones, RCP, posición de rescate) y ve cómo cambian los signos, el oxígeno y el desenlace.

## Estado actual (v3: fases 1, 2 y 3 completadas)
- Proyecto Vite con ES modules y Three.js r187 instalado por npm (sin CDN). `npm run build` genera `dist/index.html`: un solo archivo con JS, CSS, logos, los siete personajes que usan los casos y los cuatro escenarios GLB embebidos (vite-plugin-singlefile) para compartir sin servidor. Pesa unos 9.9 MB: la geometría de personajes y escenarios va comprimida con meshopt (`npm run comprimir`), y las texturas son WebP.
- `index.html`: marcado de las tres pantallas (inicio, simulación, resultado).
- `src/`:
  - `engine.js`: motor fisiológico puro, sin DOM. Es la fuente de verdad clínica del modelo. No cambió en la migración.
  - `escenarios.js`: planes de calibración (los mismos del `test.js` de la v2).
  - `engine.test.js`: pruebas de Vitest. Fijan los desenlaces exactos de la v2 y las reglas de abajo.
  - `engine.propiedades.test.js`: pruebas de propiedades, sin números fijos.
    - Determinismo, y que el resultado no dependa del tamaño de los bloques en que avanza la interfaz.
    - Que los signos queden dentro de rango con 300 planes al azar.
    - Que actuar antes o más tiempo nunca empeore el desenlace: naloxona, 9-1-1, respiraciones de rescate, RCP en paro, segunda dosis y posición de rescate.
    - "Peor" quiere decir: peor desenlace; si ambos mueren, morir antes; si no, más daño. La rutina `jugar` se detiene en la muerte, la ambulancia o el límite, como la interfaz (el motor solo no se detiene).
  - `scene.js`: escena 3D, poses por articulación (`POSES`), cianosis, utilería y cámaras. Las luces van multiplicadas por PI (`LI`) porque desde r155 son físicas.
    - Los personajes son `modelos/persona_*.glb` (MPFB, ver abajo), cargados con `import.meta.glob` y GLTFLoader. Cada caso pide un tipo de persona (`SET[id].persona`, la primera letra de la variante: `h` hombre adulto, `m` mujer adulta, `a` adolescente, `v` adulto mayor) y se escoge al azar una de sus variantes, para que ningún caso quede atado a un tono de piel. `?persona=a2` en la dirección fija una variante (capturas, talleres).
    - Hoy: casos 1 y 3 → `h1` a `h3`; caso 2 → `a1`, `a2` (16 años); caso 4 → `v1`, `v2` (72 años). Ningún caso pide `m`, así que `persona_m*.glb` se dejan fuera del build con un patrón negativo en el glob (siguen en `modelos/`).
    - Conducta al despertar (`EMOCIONES`, `ponerConducta`): es el equivalente web del Random Behavior System de Unity. Cada emoción (`state.emocion`: enojo, miedo, confusion, asco, gratitud, verguenza) es un contenedor de bloques con su porcentaje, y cada pocos segundos se escoge uno al azar. Los bloques son: quieta, mirar, negar, cabizbaja, mecer, asentir, apartar la cara, mano a la mejilla y mano a la boca.
    - La agitación (`state.agit`, de 0 a 1) acorta la espera, agranda los gestos y suma un temblor fino. Los giros se escriben como en `POSES` y se suman después del slerp. Los de la mano (`MANO`) se midieron a ojo con `persona_a1`.
    - El modelo empieza a cargar cuando se escoge el caso (`Scene3D.prepare`). Mientras carga, o si no carga, se usa el maniquí de cápsulas de la v2 (`buildPerson`).
    - `POSES` está escrito para articulaciones sin rotación de reposo y con brazos y piernas rectos. MakeHuman deja los brazos abiertos (pose A) y los codos doblados, así que `buildPersonGLB` corrige el reposo de brazos y piernas (`Cw`) y convierte: local = (reposo del padre)⁻¹ · pose · (reposo del hueso). Un modelo nuevo con los mismos nombres de huesos funciona sin tocar `POSES`.
    - `groundPoses` calcula la altura de la raíz en cada pose para que el punto más bajo del cuerpo toque el piso.
    - Ojos: claves de forma `eyeBlinkLeft`/`eyeBlinkRight` (en piel, cejas y pestañas). Si `cons` es 0-1 quedan entreabiertos (`EYE_REST`), a medio abrir en 2 y abiertos en 3. Al revisar las pupilas (`Scene3D.checkPupils`), el ojo derecho se abre 5 segundos.
    - Pupila: `pupilShader` agranda o achica el disco negro de la textura del ojo según `d.pupil` del motor (mm). Depende de la posición de los ojos en `brown_eye.png` de MakeHuman (`OJO`); si se cambia la textura del ojo hay que medirla de nuevo.
    - Vómito: charco con borde irregular y grumos (`vomitPuddle` en `ambiente.js`). Aparece junto a la boca y crece en un segundo.
    - Sombra de contacto bajo el cuerpo (`contactShadow`) y luz de entorno (`RoomEnvironment`) para reflejos y luz rebotada.
    - Cianosis: la piel se multiplica por un tinte gris azulado y un shader (`cyanosisShader`) mezcla labios y uñas hacia morado y enfría los dedos. Usa las máscaras del color de vértice (r = labios, g = uñas, b = falanges de los dedos).
    - Respiración: se escala el hueso `chest` en ancho y profundidad del cuerpo (`breathe`); el cuello y las clavículas se escalan al revés para no inflarse.
  - Escenarios: se usan los horneados en Blender (`modelos/escenario_<caso>.glb`, ver abajo). `ponerEscenario` los carga; sus materiales vienen negros con la luz horneada como emisión, así que el navegador solo les agrega reflejos. Un plano con `ShadowMaterial` muestra la sombra de la persona sobre el piso horneado. Si el GLB no está listo o no carga, se arma el escenario procedural de `ambiente.js`.
  - `ambiente.js`: escenarios procedurales de respaldo (`buildSet`), luces por caso (`ESCENARIOS`), sombra de contacto y vómito. Sus superficies se generan en el navegador con mapa de color, relieve y rugosidad.
  - `ui.js`: estado de la simulación, acciones, Narcan paso a paso, diálogos y resultado.
    - Al despertar (`openAwake`) hay una conversación de tres turnos para calmar a la persona, con un medidor de agitación. Termina en "se calma y se queda", "se queda de mala gana" o "se va" (agitación 100 desde el segundo turno), y aparece en el resultado como "Calmarlo/a al despertar". No toca el motor, salvo dar otra dosis o cancelar la ambulancia, que actúan como los botones de siempre.
  - `content.js`: textos de los casos, acciones, pasos de Narcan, datos de la División y `DESPERTAR`.
    - `DESPERTAR` tiene un perfil por caso (`CASE_INFO[id].despertar`): `nota` (adulto que usa sustancias), `joven` (adolescente) y `mayor` (adulto mayor). Cada perfil trae variantes de cómo despierta, escogidas al azar, cada una con su emoción: enojo porque "le quitaron la nota", miedo, confusión, asco, agradecimiento o vergüenza. Después vienen tres turnos de respuestas, con su efecto en la agitación y su explicación. Si se calma, da las gracias y su emoción pasa a gratitud.
    - `?emocion=asco` en la dirección fija la reacción (capturas, talleres), como `?persona=`.
    - Fuente del despertar con síntomas: hoja de datos y guía de inicio rápido de NARCAN en español (Emergent, 2025-2026). Las respuestas siguen prácticas generales de cuidado después de la naloxona y están pendientes de revisión.
  - `charts.js`: gráficas SVG. `util.js`: `$`, `fmt`, `esc`. `main.js`: punto de entrada. `styles.css`: estilos.
- **Simulador con árbol de decisiones (los cuatro casos).** Página aparte: `arbol.html` (`npm run dev` → /arbol.html; `npm run build:arbol` → `dist-arbol/arbol.html`, un solo archivo de unos 10.4 MB porque lleva la escena 3D y los modelos). El simulador clásico (`index.html`) no cambió.
  - **Flujo y escena (`src/arbol/App.tsx`):** menú (Jugar, Tutorial, Controles, Cómo usar la naloxona) → pregunta del tutorial (solo la primera vez) → tarjetas de los cuatro escenarios con miniatura → modo y perfil → simulación → informe. El estilo de interacción (menú, escenarios, modo guiado, iconos sobre el cuerpo, resúmenes) sigue el de simuladores de respuesta a sobredosis que la persona a cargo compartió como referencia; el diseño, la marca, los modelos y los textos son del DSPR.
    - Modos (`Modo` en `tipos.ts`): `guiado` muestra una pista por paso y la explicación después de cada decisión; `sin_guia` no, y la explicación llega en el resumen de la fase y en el informe. Las pistas (`PISTA_DE` en `arbol.ts`) reutilizan los textos `retro.falta.*`: no agregan contenido clínico.
    - Fases (`FASES`, `FASE_DE`): evaluar, ayuda, apoyo, despertar. Al pasar a una fase posterior, `Simulacion.tsx` muestra el resumen de lo decidido. En un paro la naloxona se da durante la RCP, así que ese resumen se titula "Pedir ayuda" (`fase.ayuda_sola`).
    - `componentes/Escena3D.tsx` carga `scene.js` con import diferido y le pasa el estado del motor (`estadoEscena.ts`: pose, respiración, cianosis, vómito, teléfono, dosis, pupilas, emoción). Si no hay WebGL no muestra nada y queda la lista.
    - Iconos (`.marca`): cada opción con `ancla` e `icono` (`VISUAL` en `arbol.ts`) sale como botón redondo sobre esa parte del cuerpo o ese objeto. `Scene3D.anclas()` da la posición en pantalla en cada cuadro; si dos caen juntos se separan 52 px. Repiten la lista de opciones, así que van con `aria-hidden` y fuera del orden de Tab. Mientras se ve una acción (RCP, respiraciones) se atenúan.
    - Naloxona a la vista (`Scene3D.darNaloxona`): al usarse una dosis, la cámara va de perfil a la cara y una mano con guante lleva el dispositivo a la fosa nasal, con el pulgar en el émbolo y dos dedos a los lados de la boquilla; la segunda dosis va en la otra fosa. De lado (posición de rescate) la cámara solo se acerca desde arriba. Dura 4.5 s; con movimiento reducido no se anima. `?nalox=0.62` deja la animación quieta en ese punto (capturas).
    - El teléfono (`phone()` en `scene.js`) quedó del lado de la cámara, junto al hombro, para que su icono no caiga sobre la cabeza. `anclas()` saca de ahí y de los dispositivos las posiciones de "teléfono" y "kit".
    - Miniaturas: `blender/miniaturas_escenarios.py` renderiza cada `modelos/escenario_<caso>.glb` a `src/assets/escena_<caso>.webp` (640×400).
    - Segunda dosis: aparece en `decidir` y en `vigilar` cuando pasaron 3 minutos y la persona sigue sin responder (en los casos 1 y 2 basta esperar o vigilar para verla; con ella la adolescente del caso 2 despierta). No se cambió ninguna regla clínica para esto.
    - Higgsfield (generación de imagen a 3D) no se usa: el plan gratuito da 10 créditos y sus mallas no traen el rig, el parpadeo ni las máscaras de cianosis de las personas MPFB.
  - TypeScript estricto (`tsconfig.json`), React 19 y Zod. `npm run typecheck`, `npm run lint` (ESLint) y `npm test` deben pasar.
  - `src/sim/`: lógica pura, sin DOM.
    - `tipos.ts`: tipos (DecisionNode, DecisionOption, CaseDefinition, ClinicalConfig, Partida, SimulationResult…).
    - `config/clinica.ts`: TODO número clínico configurable (intervalo de 2.ª dosis 180 s, umbrales de respiración, tiempos de cada acción, umbrales de la conversación). Cada valor dice su fuente y está marcado "requiere revisión clínica".
    - `arbol/arbol.ts`: un solo árbol para todos los casos. Los nodos `assessment` no los escoge la persona: el intérprete los resuelve con el motor. Los eventos del motor (paro, vómito, despertar, ambulancia, muerte) interrumpen y saltan a su nodo.
    - Evaluación de la respiración: la inicial ("¿respira normalmente?") usa 12 por minuto; después de la naloxona ("¿respira por su cuenta?") usa 8. Con 12 la ruta "de lado y vigilar" era inalcanzable (la persona despierta antes de llegar a 12). Requiere revisión clínica.
    - `interprete.ts`: transiciones puras (cada una devuelve una partida nueva). El motor (`engine.js`) sigue siendo la fuente de verdad clínica; `engine.d.ts` le da tipos.
    - `arbol/validar.ts` (`validateDecisionTree`) + `arbol/esquemas.ts` (Zod): detecta nodos sin destino, duplicados, inalcanzables o sin salida, evaluaciones incompletas, opciones sin retroalimentación, textos faltantes, diálogo inexistente, caso sin objetivos, terminar sin 9-1-1, dosis adicional sin criterio y género. `arbol/main.tsx` lo corre antes de arrancar y no muestra la app si hay errores.
    - `retro.ts`: informe (acciones críticas completadas, a reforzar, practicadas, tiempos, mensaje central). No es una puntuación.
    - `casos/casos.ts`: FENTANILO, PASTILLAS, XILAZINA y TARDIO. Solo configuración (motor, textos, diálogo, acciones críticas, `dosisExtraSiRespira`); el motor y sus valores no cambiaron. Las lecciones del informe salen de CASE_INFO (content.js).
    - Rama de paro (caso 4): si no respira o solo jadea, `llamar_paro` → llamar en altavoz y empezar la RCP de inmediato (AHA 2025); la naloxona se da durante la RCP (opción `rcp.naloxona`). Darla antes de la RCP es una opción incorrecta. Con la mejor respuesta el caso 4 termina en "posible daño cerebral", igual que la calibración del motor ("tardio: RCP inmediata").
    - Xilazina (caso 3): `dosisExtraSiRespira: false`. Respira por su cuenta y sigue dormido; no se ofrece otra dosis mientras respira de lado (lección del caso). Los demás casos sí la ofrecen si sigue sin responder tras 3 minutos (guía de NARCAN). Requiere revisión clínica.
    - "No llamar, para que nadie se meta en problemas" es una opción incorrecta en todos los casos (sale del texto del caso 2).
  - Perfiles: `cpr_trained` (predeterminado), `basic_responder`, `unsure`. Cambian las opciones (respiraciones/RCP 30:2 vs. seguir al operador/compresiones guiadas), lo que dice el operador y el informe; no cambian llamar al 9-1-1 ni dar naloxona. Las compresiones guiadas usan la RCP del motor (no hay modelo de solo compresiones): requiere revisión clínica.
  - Textos: `src/content/locales/es-PR.json` (todas las claves) y `en-US.json` (vacío: pendiente; en desarrollo se marca "⟦pendiente⟧", en producción no se ofrece). `src/i18n/i18n.ts`. DESPERTAR y NARC_STEPS siguen en `content.js` (los comparte el clásico) y se validan con Zod.
  - `src/content/recursos.ts`: contactos como datos (reemplaza DIVISION_HTML en el árbol) y los 10 pasos de la naloxona. `src/visual/naloxona3d.ts`: adaptador 3D vacío para la demostración paso a paso, hasta tener GLB del dispositivo, la cabeza y la mano (la dosis dentro de la simulación ya se ve en la escena, con `darNaloxona`).
  - Interfaz (`src/arbol/`): HTML semántico, botones reales, foco al título de cada paso, `aria-live` para retroalimentación y observaciones, sin temporizadores, `prefers-reduced-motion`. La demostración tiene ilustraciones SVG provisionales hechas en código, narración opcional (voz del navegador, sin red) y Anterior/Siguiente/Repetir/Omitir.
  - Pruebas: `src/sim/interprete.test.ts` y `arbol/validar.test.ts` (transiciones, perfiles, naloxona perdida/parcial/nuevo dispositivo, 2.ª dosis, paro y vuelta a respirar, conversación calma/mala gana/se va, cancelar ambulancia, informe, los cuatro casos con los tres perfiles, RCP antes de la naloxona en paro, xilazina sin dosis extra, 800 partidas al azar que recorren todos los nodos y opciones). Pendiente (`it.todo`): volver a dormirse después de despertar; el motor no hace que la naloxona se pase.
  - Build web para enlace e iframe: `npm run build:web` → `dist-web/` (varios archivos, rutas relativas; arbol.html ≈ 122 KB gzip y baja three (≈ 184 KB gzip) y los GLB del caso al comenzar un escenario; index.html carga three y cada GLB solo al escoger el caso). Lleva la política de seguridad (CSP) en `<meta>` (vite.web.config.js): scripts solo propios + `'wasm-unsafe-eval'` para el descompresor meshopt (sin eso los modelos no cargan), Zod en modo `jitless` para no usar `new Function`. Dentro de un iframe, arbol.html envía su altura con `postMessage` (`dspr-simulador-altura`). Detalles, encabezados, `sandbox` del iframe y pruebas manuales pendientes con lectores de pantalla: `docs/despliegue.md`.
  - Analítica: `src/analitica.ts`, adaptador desactivado por omisión; solo eventos agregados sin datos identificables.
  - Pruebas de interfaz: `npm run test:e2e` (construye dist-web y corre Playwright con el Microsoft Edge instalado, `channel: 'msedge'`; no baja navegadores). `e2e/`: axe-core WCAG 2.2 AA en cada pantalla (menús incluidos), caso completo solo con teclado, menús, iconos de la escena 3D, modo guiado y sin guía, 400 px, iframe, sin WebGL, GLB que no carga, movimiento reducido, idioma, reinicio y sin errores de consola con la CSP. `entrar()` en `e2e/util.ts` va del menú a la simulación.
  - Fuentes de Google Fonts todavía externas; alojarlas en el sitio queda pendiente (OFL).
- `scripts/calibrar.js`: imprime la calibración con el mismo formato que el `test.js` de la v2.
- `scripts/comprimir.js` (`npm run comprimir`): comprime con meshopt la geometría de `modelos/persona_*.glb` y `escenario_*.glb`, en el lugar.
  - Usa glTF Transform y meshoptimizer, que son dependencias de desarrollo.
  - Conserva nombres, huesos, claves de forma, colores de vértice y texturas. No usa `prune()`, que borraría las máscaras de cianosis.
  - Salta los archivos que ya están comprimidos.
  - Hay que correrlo después de regenerar personas o escenarios en Blender. Personas: de 6.9 a 2.9 MB; escenarios: de 2.8 a 2.2 MB.
  - `scene.js` los descomprime con `MeshoptDecoder` de three, sin hilos, para no usar `Worker` ni URL `blob:`.
- `prototipo/simulador-sobredosis-dspr.html` es la v2 original, que queda como referencia. No tenía `<!doctype>` ni `<meta viewport>`: abría en modo de compatibilidad y en el teléfono se veía como de escritorio. La v3 ya tiene las dos cosas.
- `blender/generar_personajes_mpfb.py` genera los nueve personajes con MPFB 2 (MakeHuman para Blender) y los exporta a `modelos/persona_<id>.glb` (unos 1.3 MB cada uno, texturas WebP; 0.5 MB después de `npm run comprimir`). `--solo a1,v2` genera solo esos.
  - Edad en MPFB: 0.1875 = 11 años, 0.5 = 25 y 1.0 = 90. Adolescentes en 0.30 (≈16 años) y adultos mayores en 0.86 (≈72 años), con pieles "old" de MakeHuman y `canas` (pelo y cejas hacia gris).
  - Pelo de las adolescentes sin flequillo sobre los ojos: `bob01`/`bob02` los tapan y no se verían las pupilas.
  - Necesita la extensión MPFB y los paquetes CC0 "MakeHuman system assets" y "Faceunits 01" cargados en MPFB. Todo lo que produce es CC0.
  - Guarda en el color de vértice las zonas de cianosis: labios (grupo `lips`), uñas (`fingernails`, `toenails`) y dedos (pesos de los huesos de las falanges 2 y 3).
  - `VARIANTES` define cada persona: género, edad, peso, mezcla de ancestría, piel, pelo y ropa. La piel mezcla dos texturas de MakeHuman con el mismo mapa UV (clara y oscura) para lograr tonos intermedios.
  - Rig "Game engine" con los huesos del simulador renombrados (`HUESOS`): `pelvis`→`spine`, `spine_03`→`chest`, `upperarm_l`→`shL`, etc. Los demás (dedos, clavículas) conservan su nombre.
  - Ropa sin logos: varias prendas de MakeHuman traen su logo en la camisa. Los hombres usan prendas sin logo; a la camiseta de mujer se le borra en la textura (`LOGOS`). También se evitaron el pantalón muy corto y el top corto.
- `blender/generar_escenarios.py` arma los cuatro escenarios en Blender (cuarto y muebles simples con biseles y materiales procedurales, más muebles y enseres de la Asset Store; ver Unity abajo), hornea su luz con Cycles y los exporta a `modelos/escenario_<caso>.glb`.
  - Las posiciones se escriben en coordenadas de scene.js y `P()` las pasa a Blender. El sol apunta como la luz principal de scene.js para que la persona y el cuarto tengan la misma luz.
  - Hornea dos texturas por escenario (piso y resto): luz difusa (suavizada para quitar el ruido) × color. Borra antes las caras que no se ven (contra el piso o la pared).
  - Espejo, grifos, bombillas, pantalla de la lámpara y charco no se hornean (`dinamico`): conservan su material y brillan o reflejan en vivo.
  - Objetos de `modelos/objetos/` (los aportó la persona a cargo; GLB de Blender con textura pequeña) se colocan con `objeto_glb`: son dinámicos, pero están en la escena al hornear y dejan su sombra. Cada uno sigue el texto del caso en `content.js`:
    - Baño: la jeringuilla y el papelito doblado del texto.
    - Sala: pastillas sueltas y una cajetilla en la mesa.
    - Cuarto: un frasco y pastillas en la mesa de noche.
    - Callejón: una botella tirada junto al contenedor.
    - Sin jeringuilla en el callejón: el texto no la menciona y no se quiere sumar estigma a la escena de la calle.
  - `--texturas carpeta` guarda las texturas horneadas en PNG para revisarlas. `--muestras` y `--tam` controlan la calidad.
- `blender/generar_personaje.py` y `modelos/persona.glb` son el personaje simple de la fase 2. El simulador ya no lo usa; queda como referencia.
- Unity: el proyecto `%USERPROFILE%\UnityProjects\SimuladorDSPR-assets` (Unity 6000.6.8f1, fuera de OneDrive) solo guarda los assets de la Asset Store de la persona a cargo, para que Blender los lea. El simulador sigue siendo web.
  - `generar_escenarios.py` lee de su carpeta `Assets` (`--unity`) los FBX y materiales de "House Interior - Free" (nappin) y "Appliances - SnapNSet Starter" (Alstra Infinite) con `mueble()`. Los escala a medidas reales (los de House Interior vienen a casi el doble, cada uno distinto), simplifica los muy densos y los hornea con el cuarto: la textura de color se lee de su UV original y la luz va a una UV nueva.
  - Objetos aportados por la persona a cargo (`modelos/objetos/`): en el baño, rollo de papel de baño y destapador; en la sala del caso 2, un cubo de Rubik (`nitido=True` para que sus cuadros no se vean borrosos).
  - Hoy: baño → inodoro, dispensador de jabón y lavadora; sala → sofá y lámpara de pie; cuarto → cama con cabecera, gavetero y cafetera; callejón → una secadora tirada junto al contenedor. Los "Fan" de Appliances son campanas de cocina, no abanicos.
  - No se usan: Random Behavior System y NPC AI Engine (Convai) son C#. Convai además manda la voz a la nube y necesita una clave, así que la persona a cargo decidió no usarlo. Su papel lo hacen `EMOCIONES` en `scene.js` y `DESPERTAR` en `content.js`. "1 toon teen" es estilo caricatura y no pega con las personas MPFB.
  - Para correr el script desde una copia en otra carpeta (rutas cortas), pasa `--objetos` con la carpeta de `modelos/objetos`.

## Reglas que no se cambian sin fuente
- **Protocolo DSPR.** Viene de la cápsula "Administración correcta de la naloxona", el afiche "Identifica, actúa y salva una vida" y el folleto de naloxona:
  1. Llamar al 9-1-1 y quedarse con la persona.
  2. Identificar la tríada: pupilas contraídas o puntiformes, depresión respiratoria y pérdida de conciencia. Otros signos: cianosis en labios y uñas, piel fría y cuerpo flojo.
  3. Poner a la persona boca arriba y abrir la vía aérea subiendo la barbilla. RCP si es necesaria.
  4. Abrir el empaque. No se prueba ni se bate el dispositivo.
  5. Pulgar en el émbolo; dedo índice y del corazón a cada lado de la boquilla.
  6. Introducir la boquilla en una fosa nasal hasta que los dedos rocen la nariz y presionar el émbolo rápido y firme. Toda la dosis va en una sola fosa nasal.
  7. Posición de rescate. Esperar 3 minutos antes de una segunda dosis. No dejar sola a la persona.
- **Ley 35 de Puerto Rico.** Protege a quien, de buena fe, administra naloxona (según el folleto DSPR).
- **AHA 2025.** Si la persona no respira o solo jadea, se hace RCP sin demorarla por la naloxona.
- **CDC (xilazina).** La naloxona no revierte la xilazina, pero se administra igual.
- Cualquier cambio de contenido clínico necesita una fuente citada en el commit y revisión de la persona a cargo del proyecto.

## Marca DSPR
- Colores: azul marino `#1C2854`, dorado `#e5bc44`, celeste `#8ACFF3`, gris `#cccccc`.
- Tipografía: Poppins para el texto. Trajan Pro para títulos; Cinzel es el respaldo web porque Trajan Pro tiene licencia de Adobe.
- Logos: `src/assets/logo_blanco.webp` para la banda azul y `logo_color.webp` para fondos claros. No se deforman ni se recolorean.
- Idioma: español formal de Puerto Rico, lenguaje sencillo para la comunidad, sin estigma. Se dice "persona que usa sustancias", no "adicto".

## Contactos (no inventar otros)
- Navegadores (NaPro): 787-765-2929, ext. 2253
- Educación, talleres y naloxona: 787-765-2929, ext. 3777 o 3682
- opioides@salud.pr.gov · www.salud.pr.gov/opioides
- Línea PAS (ASSMCA): 1-800-981-0023 o 988

## Cómo trabajar
- `npm install` una vez. Después:
  - `npm test`: Vitest debe pasar completo (buena respuesta = sobrevive; no hacer nada = muerte; tardío sin RCP = muerte). Si cambia un valor esperado de `engine.test.js`, el modelo clínico cambió: hace falta fuente y revisión. Si falla una propiedad de `engine.propiedades.test.js`, el cambio contradice el protocolo (por ejemplo, dar naloxona antes saldría peor): no se ajusta la prueba sin revisión.
  - `npm run calibrar`: tabla de desenlaces para comparar a ojo.
  - `npm run dev`: servidor de desarrollo. `npm run build` → `dist/index.html`. `npm run preview`: sirve el build.
- Probar en navegador con Playwright, incluido el ancho de teléfono (400 px), sin errores en la consola.

## Hoja de ruta (una fase por sesión)
1. ✅ **Migrar a Vite + Three.js moderno (ES modules).** Completada en la v3. `engine.js` queda como módulo puro con pruebas en Vitest. La interfaz y la escena se separan en módulos. Se mantiene un build que genere un solo HTML (vite-plugin-singlefile) para compartir sin servidor.
2. ✅ **Personaje GLB.** Completada en la v3. En la v2, sentada, las piernas atravesaban el piso y, de lado, el brazo de abajo también; se corrigieron esos ángulos de `POSES`. Lo que pedía la fase: cargar `modelos/persona.glb` con GLTFLoader. Mapear las poses de `scene.js` (`POSES`) a los huesos del GLB, que ya tienen los mismos nombres. La cianosis se hace cambiando el color del material "Piel" y de los labios. Hay que agregar ojos, párpados y labios como mallas hijas del hueso `head`.
3. ✅ **Personaje realista.** Completada en la v3: tres hombres, dos mujeres, dos adolescentes y dos adultos mayores, con tonos de piel de claro a oscuro. La geometría ya va comprimida con meshopt. Lo que pedía la fase: generar uno con MPFB2 (MakeHuman para Blender, salida CC0), con el rig "Game engine". Renombrar sus huesos a los del simulador y exportar a GLB. Hacer variantes de piel, cuerpo y ropa para representar la diversidad de Puerto Rico.
4. **Animación y sonido.** Respiración, ronquido y gorgoteo, jadeo agónico, compresiones con manos del rescatista, vómito, y despertar con abstinencia (ya hay conducta al azar y conversación al despertar; falta el sonido). Los sonidos arrancan solo después de que la persona toca un botón.
5. **Evaluación.** Prueba corta antes y después del simulador. Guardar decisiones, tiempos y desenlace para exportarlos a CSV o REDCap, sin datos que identifiquen a la persona.
6. **Opcional:** WebXR para visores de realidad virtual y modo proyector para talleres.

## Ejemplos de lo que se le puede pedir a Claude Code
- "Lee CLAUDE.md y ejecuta la fase 1. Corre las pruebas del motor antes y después."
- "Fase 2: conecta modelos/persona.glb y verifica las cuatro poses con capturas de Playwright."
- "Agrega un caso 5 de benzodiacepinas con alcohol: respuesta parcial a la naloxona. Calibra con `npm run calibrar` y agrega sus escenarios a `src/escenarios.js`."
````

---

## Archivo: `.github/copilot-instructions.md`

````markdown
# Instrucciones para GitHub Copilot · Simulador de Respuesta a Sobredosis (DSPR)

Simulador educativo en español para adiestramiento comunitario, de la División de Salud Pública para la Prevención de Sobredosis por Sustancias Psicoactivas del Departamento de Salud de Puerto Rico (DSPR). Es para la página del Departamento: la información de salud no se cambia.

**Lee `CLAUDE.md` antes de proponer cambios.** Es la referencia completa del proyecto (estado, arquitectura, reglas clínicas, marca, contactos y hoja de ruta). Este archivo solo resume lo que no se puede pasar por alto.

## Reglas que no se rompen

- **Contenido clínico:** no cambies textos de salud, reglas del protocolo, contactos ni valores del motor sin una fuente citada y la revisión de la persona a cargo del proyecto. Si algo clínico parece incorrecto, señálalo y no lo cambies.
  - No toques por tu cuenta: `src/engine.js`, `src/sim/config/clinica.ts`, los textos de salud de `src/content.js` y de `src/content/locales/es-PR.json`, ni los valores esperados de `src/engine.test.js` y `src/engine.propiedades.test.js`.
  - Si una prueba del motor falla, el cambio contradice el modelo o el protocolo: no ajustes la prueba.
- **Protocolo DSPR, Ley 35, AHA 2025 y CDC (xilazina):** están en la sección "Reglas que no se cambian sin fuente" de `CLAUDE.md`.
- **Contactos:** solo los que aparecen en `CLAUDE.md`. No inventes teléfonos, correos ni enlaces.
- **Idioma:** español formal de Puerto Rico, lenguaje sencillo y sin estigma. Se dice "persona que usa sustancias", no "adicto".
- **Marca DSPR:** azul marino `#1C2854`, dorado `#e5bc44`, celeste `#8ACFF3`, gris `#cccccc`; Poppins para el texto y Cinzel para títulos. Los logos no se deforman ni se recolorean.
- **Accesibilidad (WCAG 2.2 AA):** HTML semántico, botones reales, foco al título de cada paso, objetivos táctiles de 44 px, `prefers-reduced-motion`. Los iconos de la escena 3D repiten la lista de opciones y van con `aria-hidden`.
- **Privacidad y seguridad:** sin datos que identifiquen a la persona, sin servicios externos nuevos y sin `eval` ni `new Function` (el sitio lleva política de seguridad de contenido).

## Dónde está cada cosa

- `index.html` + `src/*.js`: simulador clásico (motor `engine.js`, escena 3D `scene.js`, interfaz `ui.js`, textos `content.js`).
- `arbol.html` + `src/arbol/` (React y TypeScript) + `src/sim/` (lógica pura): simulador por pasos con árbol de decisiones.
  - `src/sim/arbol/arbol.ts`: el árbol. `src/sim/interprete.ts`: transiciones puras. `src/sim/casos/casos.ts`: los cuatro casos.
  - `src/content/locales/es-PR.json`: todos los textos de la interfaz del árbol.
- `modelos/`: personas y escenarios GLB. `blender/`: scripts que los generan.
- `e2e/`: pruebas de interfaz y accesibilidad (Playwright y axe-core).
- `docs/despliegue.md`: cómo publicarlo (enlace e iframe).

## Cómo trabajar

- `npm install` una vez; `npm run dev` para desarrollar (`/arbol.html` y `/index.html`).
- Antes de dar un cambio por terminado deben pasar: `npm test`, `npm run typecheck`, `npm run lint` y `npm run test:e2e`.
- TypeScript estricto. Los textos nuevos de la interfaz van en `es-PR.json`, no escritos dentro de los componentes.
- Prueba en el navegador, también a 400 px de ancho, y sin errores en la consola.
- La hoja de ruta está al final de `CLAUDE.md`. La fase siguiente es la 4 (animación y sonido).
````

---

## Archivo: `README.md`

````markdown
# Simulador de Respuesta a Sobredosis · DSPR

**Para verlo:** abre `dist/index.html` con doble clic. Ese es el archivo para compartir.
El `index.html` de la raíz es el código fuente y solo funciona con `npm run dev`.

1. Instala Claude Code en tu computadora. Las instrucciones están en docs.claude.com, en la sección de Claude Code.
2. Abre esta carpeta en una terminal y corre `npm install`.
3. Escribe `claude` y pídele: "Lee CLAUDE.md y ejecuta la fase 4".

**Simulador con árbol de decisiones (los cuatro casos):** abre `dist-arbol/arbol.html` con doble clic. Tiene menú (Jugar, Tutorial, Controles), cuatro escenarios con miniatura y dos modos: guiado (con pistas) y sin guía. Avanza paso a paso: en cada paso escoges qué hacer, con la lista de opciones o tocando los iconos sobre la persona en la escena 3D, y el cuerpo responde. Se ve la naloxona entrar en la fosa nasal, la segunda dosis si a los 3 minutos no responde, la RCP, la posición de rescate y el despertar. Incluye la demostración de la naloxona, tres perfiles de capacitación en RCP, la conversación al despertar, un resumen por fase y un informe final.

## Comandos
- `npm test`: pruebas del motor (Vitest).
- `npm run calibrar`: tabla de desenlaces del motor.
- `npm run dev`: servidor de desarrollo.
- `npm run build`: genera `dist/index.html`, un solo archivo para compartir que se abre con doble clic.
- `npm run build:arbol`: genera `dist-arbol/arbol.html`, el simulador con árbol de decisiones.
- `npm run build:web`: genera `dist-web/`, el sitio para publicar con un enlace o dentro de un iframe. Ver `docs/despliegue.md`.
- `npm run test:e2e`: pruebas de interfaz y accesibilidad con Playwright y axe-core (usa el Microsoft Edge instalado).
- `npm run typecheck` y `npm run lint`: revisan el código TypeScript y el estilo.
- `npm run comprimir`: comprime la geometría de las personas y los escenarios. Córrelo después de regenerarlos en Blender y antes de `npm run build`.

## Contenido
- `index.html` y `src/`: el simulador en módulos ES (motor, escena 3D, interfaz, contenido y gráficas).
- `prototipo/`: la v2 original, como referencia.
- `blender/generar_personajes_mpfb.py`: crea las nueve personas realistas con MPFB (MakeHuman para Blender): hombres y mujeres adultos, dos adolescentes y dos adultos mayores.
  - Comando: `blender --background --python blender/generar_personajes_mpfb.py -- --out modelos`
  - Solo algunas: agrega `--solo h2` o `--solo a1,v2`.
- `blender/generar_escenarios.py`: arma los cuatro escenarios y hornea su luz en Blender. Usa muebles y enseres de la Asset Store (House Interior y Appliances) desde el proyecto de Unity en `%USERPROFILE%\UnityProjects\SimuladorDSPR-assets`; otra carpeta se indica con `--unity`.
  - Comando: `blender --background --python blender/generar_escenarios.py -- --out modelos`
  - Uno solo y rápido: `--solo fentanilo --muestras 32 --tam 1024`.
- `modelos/escenario_*.glb`: los escenarios con luz horneada.
- `modelos/persona_*.glb`: las personas que usa el simulador. Se escoge una al azar según el caso. Para fijarla, agrega `?persona=h2` a la dirección (`h` adultos, `a` adolescentes, `v` adultos mayores).
- Al despertar con Narcan, la persona reacciona: se enoja porque le quitaron la nota, se asusta, siente asco, se avergüenza o da las gracias. Hay una conversación corta para calmarla, distinta en cada caso y con variantes al azar, y en 3D hace gestos según su emoción. Para fijar la reacción, agrega `?emocion=asco` (o `enojo`, `miedo`, `confusion`, `gratitud`, `verguenza`) a la dirección.
- `blender/generar_personaje.py` y `modelos/persona.glb`: el personaje simple de la fase 2, como referencia.
- `CLAUDE.md`: contexto, reglas clínicas, marca y hoja de ruta. Claude Code lo lee automáticamente.

## Cómo colaborar
- Clona el repositorio, corre `npm install` y luego `npm run dev`.
- Antes de proponer un cambio deben pasar `npm test`, `npm run typecheck`, `npm run lint` y `npm run test:e2e`.
- El contenido clínico (textos de salud, reglas del protocolo, contactos y valores del motor) no se cambia sin una fuente citada y la revisión de la persona a cargo del proyecto. Las reglas están en `CLAUDE.md`.
- Es una herramienta educativa en desarrollo: varias reglas están marcadas "requiere revisión clínica" y todavía no es una publicación oficial del Departamento de Salud.

## Materiales de terceros y licencias
- Este repositorio todavía no tiene una licencia para el código; la define el Departamento de Salud. Mientras no la tenga, no se concede permiso de reutilización.
- Logos y marca: son del Departamento de Salud de Puerto Rico. No se reutilizan fuera de este proyecto.
- Personas (`modelos/persona_*.glb`): generadas con MPFB y los recursos de MakeHuman, que son CC0.
- Muebles y enseres dentro de `modelos/escenario_*.glb`: vienen de los paquetes "House Interior - Free" (nappin) y "Appliances - SnapNSet Starter" (Alstra Infinite) de la Unity Asset Store y siguen bajo la licencia de esa tienda. No se extraen ni se reutilizan en otros proyectos.
- Objetos de `modelos/objetos/`: los aportó la persona a cargo del proyecto; su licencia está pendiente de documentar.
- Tipografías Poppins y Cinzel: licencia OFL. Las bibliotecas de código (three.js, React, Zod, Vite y otras) conservan sus propias licencias; están en `package.json`.

## Requisitos
- Node.js 18 o más reciente.
- Blender 4.2 o más reciente, solo para regenerar las personas y los escenarios. Para las personas, además:
  - la extensión MPFB;
  - los paquetes CC0 "MakeHuman system assets" y "Faceunits 01" cargados en MPFB.
````

---

## Archivo: `docs/despliegue.md`

````markdown
# Publicar el simulador (enlace e iframe)

Hay tres formas de distribuirlo. Las tres salen del mismo código.

| Build | Comando | Resultado | Para qué |
|---|---|---|---|
| Sitio web | `npm run build:web` | `dist-web/` (unos 8 MB en 20 archivos) | Publicarlo con un enlace o dentro de otra página (iframe) |
| Simulador por pasos, un archivo | `npm run build:arbol` | `dist-arbol/arbol.html` (unos 10.4 MB, con la escena 3D y los modelos) | Compartir por correo o abrir con doble clic |
| Simulador clásico 3D, un archivo | `npm run build` | `dist/index.html` (unos 9.9 MB) | Compartir por correo o abrir con doble clic |

## Sitio web (`dist-web/`)

- **Páginas:**
  - `arbol.html`: el simulador por pasos con árbol de decisiones: menú, tutorial, cuatro escenarios, modo guiado o sin guía y escena 3D con iconos sobre la persona. Es el recomendado para la comunidad y para teléfonos.
  - `index.html`: el simulador clásico con escena 3D y acciones libres.
- **Tamaños.** Cada página baja solo lo suyo:
  - `arbol.html`: unos 122 KB comprimidos (React, el árbol y los textos) y las cuatro miniaturas de los escenarios (unos 25 KB cada una). La escena 3D (three.js, unos 184 KB comprimidos) y los modelos del caso se bajan al comenzar un escenario. Sin WebGL sigue funcionando con la lista de opciones.
  - `index.html`: unos 195 KB comprimidos de código (three.js).
  - Modelos 3D: unos 0.5 a 1 MB cada uno. El clásico baja solo los del caso escogido, cuando se escoge.
- **Rutas relativas:** funciona en cualquier carpeta del servidor, por ejemplo `https://www.salud.pr.gov/simulador/arbol.html`.
- **Requisitos del servidor:** es un sitio estático (HTML, JS, CSS, GLB) y no necesita base de datos ni servidor de aplicaciones. Sirve cualquier servidor web, Azure Static Web Apps, GitHub Pages o un bucket de S3.
- **Tipo de los modelos:** el servidor debe enviar los `.glb` como `model/gltf-binary`. Si no lo hace, la mayoría de los navegadores igual los aceptan.

### Encabezados recomendados del servidor

La página ya trae su política de seguridad (CSP) en una etiqueta `<meta>`. Hay una directiva que solo funciona como encabezado: `frame-ancestors`, que decide qué sitios pueden meter el simulador en un iframe.

```
Content-Security-Policy: frame-ancestors 'self' https://www.salud.pr.gov https://*.salud.pr.gov
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

**Qué permite la política de la página:**
- Scripts solo del mismo sitio. `'wasm-unsafe-eval'` existe solo para el descompresor de modelos (WebAssembly); no permite `eval` de JavaScript.
- Estilos en línea, por los atributos `style`.
- Fuentes de Google Fonts.
- Imágenes del mismo sitio y `data:`.
- Sin workers, sin `object` y sin formularios.

**Pendiente:** alojar las fuentes Poppins y Cinzel en el mismo sitio, para no depender de Google ni contactarlo. Las dos tienen licencia OFL.

### Insertarlo en otra página (iframe)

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

**Atributos del `sandbox`:**
- `allow-scripts` es necesario: el simulador es una aplicación de JavaScript.
- `allow-same-origin` es necesario para cargar sus propios archivos. Los modelos del clásico se bajan del mismo servidor.
- `allow-popups` y `allow-popups-to-escape-sandbox` hacen que los enlaces de recursos (sitio web, correo, teléfono) abran bien fuera del iframe.
- No hace falta nada más: el simulador no pide cámara, micrófono, ubicación, almacenamiento ni formularios.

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
- axe-core (WCAG 2.2 AA) en menú, controles, tutorial, escenarios, modo, pasos con iconos, resumen de fase, demostración, práctica, conversación e informe.
- Menús: tutorial, controles, repaso de la naloxona y las cuatro tarjetas de escenario.
- Escena 3D: los iconos sobre la persona escogen la opción, no se enciman y quedan fuera del orden de Tab.
- Modo guiado (pista y explicación) y modo sin guía (la explicación llega en el resumen de la fase).
- El caso completo solo con teclado, sin perder el foco.
- Teléfono de 400 px, con botones de 44 px o más.
- Dentro de un iframe, sin WebGL, y con un modelo 3D que no carga.
- Movimiento reducido, idioma y reinicio.
- Sin errores en la consola, con la política de seguridad activa.

Las pruebas usan el Edge instalado (`channel: 'msedge'`), así que no hace falta bajar los navegadores de Playwright.

### Pruebas manuales pendientes (lectores de pantalla)

Las herramientas automáticas no reemplazan estas pruebas. Hay que hacerlas antes de publicar.

| Lector | Plataforma | Qué revisar |
|---|---|---|
| NVDA | Windows + Edge o Firefox | Al cambiar de pantalla o de paso se lee el título. "Tu decisión" y "Lo que observas" se anuncian. Los grupos de opciones y el medidor de agitación se leen con su valor. La escena 3D se lee como una frase ("Escena 3D: lugar. Posición de la persona") y sus iconos no se anuncian: las opciones están en la lista. |
| VoiceOver | macOS + Safari; iOS + Safari | Lo mismo. Además, en iPhone: los gestos para pasar de opción en opción y activar botones, y que la narración de la demostración no choque con VoiceOver. |
| TalkBack | Android + Chrome | Lo mismo. Además: el tamaño de los botones y que el teclado en pantalla no tape las opciones. |

**Revisar también:** el contraste con alto contraste de Windows; el zoom al 200 % y al 400 %, que debe reacomodarse sin desplazamiento lateral; y la narración de la demostración con distintas voces en español.
````

---

## Archivo: `package.json`

````json
{
  "name": "simulador-sobredosis-dspr",
  "version": "3.0.0",
  "private": true,
  "type": "module",
  "description": "Simulador educativo de respuesta a sobredosis (DSPR, Departamento de Salud de Puerto Rico)",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "build:arbol": "vite build --config vite.arbol.config.js",
    "build:web": "vite build --config vite.web.config.js",
    "test:e2e": "vite build --config vite.web.config.js && playwright test",
    "preview": "vite preview",
    "test": "vitest run",
    "typecheck": "tsc --noEmit -p tsconfig.json",
    "lint": "eslint .",
    "validar": "vitest run src/sim/arbol/validar.test.ts",
    "calibrar": "node scripts/calibrar.js",
    "comprimir": "node scripts/comprimir.js"
  },
  "dependencies": {
    "react": "19.3.1",
    "react-dom": "19.3.1",
    "three": "0.187.0",
    "zod": "4.6.7"
  },
  "devDependencies": {
    "@axe-core/playwright": "4.14.0",
    "@eslint/js": "10.0.1",
    "@gltf-transform/core": "4.5.1",
    "@gltf-transform/extensions": "4.5.1",
    "@gltf-transform/functions": "4.5.1",
    "@playwright/test": "1.65.0",
    "@types/react": "19.3.0",
    "@types/react-dom": "19.3.0",
    "@vitejs/plugin-react": "6.3.0",
    "eslint": "10.14.0",
    "eslint-plugin-react-hooks": "7.1.1",
    "globals": "17.14.0",
    "meshoptimizer": "1.3.0",
    "typescript": "6.0.3",
    "typescript-eslint": "8.72.1",
    "vite": "8.3.5",
    "vite-plugin-singlefile": "2.3.4",
    "vitest": "5.1.0"
  }
}
````

---

## Archivo: `.gitignore`

````
node_modules/
dist/
dist-arbol/
dist-web/
test-results/
playwright-report/
compartir/
.claude/
````

---

## Archivo: `arbol.html`

````html
<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Simulador de Respuesta a Sobredosis · Árbol de decisiones</title>
<link rel="icon" href="data:,">
<meta name="description" content="Prueba vertical del simulador con árbol de decisiones (caso 1, fentanilo). División de Salud Pública para la Prevención de Sobredosis por Sustancias Psicoactivas, Departamento de Salud de Puerto Rico.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600;700&family=Poppins:wght@400;500;600;700&display=swap">
</head>
<body>
<a class="saltar" href="#raiz">Saltar al contenido</a>
<header class="band gut">
  <div class="wrap">
    <img src="./src/assets/logo_blanco.webp" alt="Departamento de Salud, Gobierno de Puerto Rico" width="124" height="54">
    <div class="div-name"><small>Programa de opioides y sustancias</small>División de Salud Pública para la Prevención de Sobredosis por Sustancias Psicoactivas</div>
  </div>
</header>
<main id="raiz" class="wrap gut" tabindex="-1"></main>
<footer class="wrap gut">
  <img src="./src/assets/logo_color.webp" alt="Departamento de Salud, Gobierno de Puerto Rico" width="133" height="58">
  <p>Herramienta educativa; en una emergencia llama al 9-1-1.</p>
</footer>
<script type="module" src="./src/arbol/main.tsx"></script>
</body>
</html>
````

---

## Archivo: `blender/generar_escenarios.py`

````python
"""
Genera los cuatro escenarios del simulador en Blender, hornea su luz con Cycles y los exporta a GLB.

Uso (desde la carpeta del proyecto):
    blender --background --python blender/generar_escenarios.py -- --out modelos
    blender --background --python blender/generar_escenarios.py -- --out modelos --solo fentanilo --muestras 32

Qué hace con cada escenario:
  1. Arma el cuarto (piso, dos paredes) y los muebles simples con biseles, con materiales procedurales de Blender
     (losa, madera, concreto, ladrillo, repello, tela, alfombra). Los muebles y enseres de la Asset Store
     (House Interior y Appliances) se leen del proyecto de Unity (--unity) con mueble().
  2. Pone un sol en la misma dirección que la luz principal de scene.js, cielo y las lámparas del cuarto.
  3. Hornea en dos texturas (piso y resto) la luz difusa (directa + rebotada) y el color, y las combina:
     color × luz. La luz se suaviza para quitar el ruido de Cycles; el color queda nítido.
  4. Cambia los materiales a negro con la textura horneada como emisión: en three.js eso muestra la luz
     horneada y deja que el navegador agregue los reflejos (la rugosidad se conserva por material).
  5. Los objetos que brillan o reflejan (espejo, grifos, bombillas, pantalla de la lámpara, charco) no se
     hornean: se exportan con su material normal.

Coordenadas: las posiciones se escriben como en scene.js (x, y arriba, z hacia la cámara) y P() las pasa a
Blender (z arriba). La pared de fondo está en z = -1.75 y la izquierda en x = -1.45, como en ambiente.js.
"""
import bpy, bmesh, sys, os, math, argparse, re
import numpy as np
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out", default="modelos")
ap.add_argument("--solo", default="")
ap.add_argument("--muestras", type=int, default=64)
ap.add_argument("--tam", type=int, default=2048)
ap.add_argument("--texturas", default="", help="carpeta donde guardar las texturas horneadas en PNG para revisarlas")
ap.add_argument("--unity", default=os.path.join(os.path.expanduser("~"), "UnityProjects", "SimuladorDSPR-assets", "Assets"),
                help="carpeta Assets del proyecto de Unity con House Interior (nappin) y Appliances (Alstra Infinite)")
ap.add_argument("--objetos", default="", help="carpeta de modelos/objetos, si el script se corre desde otra carpeta")
args = ap.parse_args(argv)

ESCENAS = ["fentanilo", "pastillas", "xilazina", "tardio"]
# Área del piso visible (coordenadas de scene.js): de la pared izquierda a x = 3.4 y de la de fondo a z = 3.2.
X0, X1, Z0, Z1, ALTO = -1.45, 3.4, -1.75, 3.2, 2.6
# Giro que deja de frente a la cámara los enseres de Appliances (Alstra Infinite), y alto del gavetero de House
# Interior escalado a 1 m de largo (para poner cosas encima).
ROT_ALSTRA = 0.0
ALTO_GAVETERO = 0.75


def P(x, y, z):
    return (x, -z, y)


def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c) + (1.0,)


# ---------- Materiales procedurales ----------
def nuevo_mat(nombre, rough=0.8):
    m = bpy.data.materials.new(nombre)
    if hasattr(m, "use_nodes") and not m.use_nodes:
        m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = rough
    m["rugosidad"] = rough
    return m, nt, b


def sock(node, ident, out=False):
    return next(s for s in (node.outputs if out else node.inputs) if s.identifier == ident)


def coords(nt, escala=1.0):
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (escala, escala, escala)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    return mp.outputs["Vector"]


def multiplicar(nt, a, b):
    mx = nt.nodes.new("ShaderNodeMix"); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'
    mx.inputs[0].default_value = 1.0
    nt.links.new(a, sock(mx, "A_Color")); nt.links.new(b, sock(mx, "B_Color"))
    return sock(mx, "Result_Color", out=True)


def relieve(nt, b, altura, fuerza=0.3, invertir=False):
    bp = nt.nodes.new("ShaderNodeBump"); bp.invert = invertir
    bp.inputs["Strength"].default_value = fuerza; bp.inputs["Distance"].default_value = 0.002
    nt.links.new(altura, bp.inputs["Height"]); nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])


def ruido(nt, vec, escala, detalle=6):
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = escala; n.inputs["Detail"].default_value = detalle
    nt.links.new(vec, n.inputs["Vector"])
    return n


def rampa(nt, fac, colores):
    r = nt.nodes.new("ShaderNodeValToRGB")
    els = r.color_ramp.elements
    for i, (pos, col) in enumerate(colores):
        e = els[i] if i < len(els) else els.new(pos)
        e.position = pos; e.color = srgb(col)
    nt.links.new(fac, r.inputs["Fac"])
    return r.outputs["Color"]


def ladrillo(nt, vec, c1, c2, mortero, ancho, alto, junta, desfase=0.5):
    t = nt.nodes.new("ShaderNodeTexBrick")
    t.offset = desfase; t.offset_frequency = 2
    t.inputs["Color1"].default_value = srgb(c1); t.inputs["Color2"].default_value = srgb(c2)
    t.inputs["Mortar"].default_value = srgb(mortero); t.inputs["Scale"].default_value = 1.0
    t.inputs["Mortar Size"].default_value = junta; t.inputs["Mortar Smooth"].default_value = 0.2
    t.inputs["Bias"].default_value = 0.0
    t.inputs["Brick Width"].default_value = ancho; t.inputs["Row Height"].default_value = alto
    nt.links.new(vec, t.inputs["Vector"])
    return t


def mat_color(nombre, color, rough=0.8, metal=0.0):
    m, nt, b = nuevo_mat(nombre, rough)
    b.inputs["Base Color"].default_value = srgb(color); b.inputs["Metallic"].default_value = metal
    return m


def mat_losa(nombre, base, junta, lado=0.3, rough=0.2):
    m, nt, b = nuevo_mat(nombre, rough)
    v = coords(nt)
    t = ladrillo(nt, v, base, base, junta, lado, lado, 0.004, desfase=0.0)
    n = ruido(nt, v, 3.0)
    var = rampa(nt, n.outputs["Fac"], [(0.3, "#f2f2f2"), (0.7, "#ffffff")])
    nt.links.new(multiplicar(nt, t.outputs["Color"], var), b.inputs["Base Color"])
    relieve(nt, b, t.outputs["Fac"], 0.35, invertir=True)
    return m


def mat_madera(nombre, c1, c2, junta="#2a1c12", rough=0.45):
    m, nt, b = nuevo_mat(nombre, rough)
    v = coords(nt)
    t = ladrillo(nt, v, c1, c2, junta, 1.3, 0.16, 0.0025)
    # Veta: ruido estirado a lo largo de la tabla (eje x)
    mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1.5, 40.0, 1.0)
    nt.links.new(v, mp.inputs["Vector"])
    n = ruido(nt, mp.outputs["Vector"], 2.0, 8)
    veta = rampa(nt, n.outputs["Fac"], [(0.35, "#c9b8a6"), (0.65, "#ffffff")])
    nt.links.new(multiplicar(nt, t.outputs["Color"], veta), b.inputs["Base Color"])
    relieve(nt, b, t.outputs["Fac"], 0.25, invertir=True)
    return m


def mat_concreto(nombre):
    m, nt, b = nuevo_mat(nombre, 0.9)
    v = coords(nt)
    n1 = ruido(nt, v, 1.5, 8); n2 = ruido(nt, v, 30.0, 4)
    c1 = rampa(nt, n1.outputs["Fac"], [(0.35, "#7d7f80"), (0.65, "#a3a5a4")])
    c2 = rampa(nt, n2.outputs["Fac"], [(0.4, "#e6e6e6"), (0.6, "#ffffff")])
    nt.links.new(multiplicar(nt, c1, c2), b.inputs["Base Color"])
    relieve(nt, b, n2.outputs["Fac"], 0.15)
    return m


def mat_ladrillo(nombre):
    m, nt, b = nuevo_mat(nombre, 0.9)
    v = coords(nt)
    t = ladrillo(nt, v, "#8c3b2a", "#a4553a", "#bdb5a8", 0.22, 0.075, 0.011)
    n = ruido(nt, v, 25.0)
    var = rampa(nt, n.outputs["Fac"], [(0.3, "#d8d8d8"), (0.7, "#ffffff")])
    nt.links.new(multiplicar(nt, t.outputs["Color"], var), b.inputs["Base Color"])
    relieve(nt, b, t.outputs["Fac"], 0.5, invertir=True)
    return m


def mat_repello(nombre, color):
    m, nt, b = nuevo_mat(nombre, 0.85)
    v = coords(nt)
    n = ruido(nt, v, 60.0, 4)
    var = rampa(nt, n.outputs["Fac"], [(0.35, "#ececec"), (0.65, "#ffffff")])
    base = nt.nodes.new("ShaderNodeRGB"); base.outputs[0].default_value = srgb(color)
    nt.links.new(multiplicar(nt, base.outputs[0], var), b.inputs["Base Color"])
    relieve(nt, b, n.outputs["Fac"], 0.08)
    return m


def mat_tela(nombre, color, rough=0.95):
    m, nt, b = nuevo_mat(nombre, rough)
    v = coords(nt)
    n = ruido(nt, v, 220.0, 2)
    var = rampa(nt, n.outputs["Fac"], [(0.3, "#d9d9d9"), (0.7, "#ffffff")])
    base = nt.nodes.new("ShaderNodeRGB"); base.outputs[0].default_value = srgb(color)
    nt.links.new(multiplicar(nt, base.outputs[0], var), b.inputs["Base Color"])
    if "Sheen Weight" in b.inputs:
        b.inputs["Sheen Weight"].default_value = 0.3
    return m


def mat_alfombra(nombre, colores, escala=6.0):
    m, nt, b = nuevo_mat(nombre, 1.0)
    v = coords(nt)
    w = nt.nodes.new("ShaderNodeTexWave"); w.wave_type = 'BANDS'; w.bands_direction = 'X'
    w.inputs["Scale"].default_value = escala; w.inputs["Distortion"].default_value = 0.0
    nt.links.new(v, w.inputs["Vector"])
    r = nt.nodes.new("ShaderNodeValToRGB"); r.color_ramp.interpolation = 'CONSTANT'
    els = r.color_ramp.elements
    for i, col in enumerate(colores):
        e = els[i] if i < len(els) else els.new(i / len(colores))
        e.position = i / len(colores); e.color = srgb(col)
    nt.links.new(w.outputs["Fac"], r.inputs["Fac"])
    n = ruido(nt, v, 300.0, 2)
    var = rampa(nt, n.outputs["Fac"], [(0.3, "#cfcfcf"), (0.7, "#ffffff")])
    nt.links.new(multiplicar(nt, r.outputs["Color"], var), b.inputs["Base Color"])
    relieve(nt, b, n.outputs["Fac"], 0.2)
    return m


def mat_emision(nombre, color, fuerza):
    m, nt, b = nuevo_mat(nombre, 0.5)
    b.inputs["Base Color"].default_value = srgb(color)
    b.inputs["Emission Color"].default_value = srgb(color); b.inputs["Emission Strength"].default_value = fuerza
    return m


# ---------- Geometría ----------
COL = None


def objeto(nombre, bm, mat, pos, rot=(0, 0, 0), bisel=0.0, dinamico=False):
    me = bpy.data.meshes.new(nombre); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(nombre, me); COL.objects.link(o)
    o.location = P(*pos)
    o.rotation_euler = (rot[0], -rot[2], rot[1])  # rotaciones de scene.js (x, y arriba, z) a Blender
    for m in (mat if isinstance(mat, list) else [mat]):
        o.data.materials.append(m)
    if bisel > 0:
        md = o.modifiers.new("Bisel", 'BEVEL'); md.width = bisel; md.segments = 3; md.limit_method = 'ANGLE'
    o["dinamico"] = dinamico
    return o


def caja(nombre, w, h, d, pos, mat, rot=(0, 0, 0), bisel=0.008, dinamico=False):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
    return objeto(nombre, bm, mat, pos, rot, bisel, dinamico)


def cilindro(nombre, r1, r2, h, pos, mat, rot=(0, 0, 0), seg=32, dinamico=False, tapas=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=tapas, segments=seg, radius1=r2, radius2=r1, depth=h)
    o = objeto(nombre, bm, mat, pos, rot, 0.0, dinamico)
    for p in o.data.polygons:
        p.use_smooth = len(p.vertices) == 4
    return o


def esfera(nombre, r, pos, mat, escala=(1, 1, 1), dinamico=False):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=14, radius=r)
    bmesh.ops.scale(bm, vec=(escala[0], escala[2], escala[1]), verts=bm.verts)
    o = objeto(nombre, bm, mat, pos, (0, 0, 0), 0.0, dinamico)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def toro(nombre, R, r, pos, mat, escala=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=40, minor_segments=12)
    o = bpy.context.active_object; o.name = nombre
    for c in o.users_collection:
        c.objects.unlink(o)
    COL.objects.link(o)
    o.location = P(*pos); o.scale = (escala[0], escala[2], escala[1])
    o.data.materials.append(mat); o["dinamico"] = False
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def tina(nombre, w, h, d, pared, pos, mat):
    """Bañera hueca: fondo y cuatro paredes con biseles (pos es el centro de la caja completa)."""
    x, y, z = pos
    caja(nombre + "_fondo", w, 0.1, d, (x, y - h / 2 + 0.05, z), mat, bisel=0.01)
    # Las paredes de los lados caben entre las de las puntas, sin encajarse (las caras encimadas salen negras).
    lado = d - 2 * pared
    for i, (ww, dd, dx, dz) in enumerate(((w, pared, 0, (d - pared) / 2), (w, pared, 0, -(d - pared) / 2),
                                          (pared, lado, (w - pared) / 2, 0), (pared, lado, -(w - pared) / 2, 0))):
        caja(f"{nombre}_pared{i}", ww, h, dd, (x + dx, y, z + dz), mat, bisel=0.012)


def plano(nombre, w, h, pos, mat, rot):
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5)
    bmesh.ops.scale(bm, vec=(w, h, 1), verts=bm.verts)
    return objeto(nombre, bm, mat, pos, rot)


def charco(nombre, R, pos, mat, semilla=3):
    bm = bmesh.new()
    c = bm.verts.new((0, 0, 0.001)); anillo = []
    f = [semilla * 1.3, semilla * 2.1, semilla * 0.7]
    for i in range(48):
        a = i / 48 * math.tau
        rr = R * (1 + 0.22 * math.sin(3 * a + f[0]) + 0.13 * math.sin(5 * a + f[1]) + 0.07 * math.sin(9 * a + f[2]))
        anillo.append(bm.verts.new((math.cos(a) * rr * 1.25, math.sin(a) * rr * 0.85, 0.001)))
    for i in range(48):
        bm.faces.new((c, anillo[i], anillo[(i + 1) % 48]))
    return objeto(nombre, bm, mat, pos, (0, 0, 0), 0.0, dinamico=True)


# ---------- Objetos de modelos/objetos (pastillas, jeringuilla, frasco, cigarrillos, botella) ----------
OBJETOS = args.objetos or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "modelos", "objetos")


def objeto_glb(archivo, pos, rot=(0, 0, 0), escala=1.0, nitido=False):
    """Importa un objeto GLB y lo coloca. Queda dinámico: conserva su textura y no se hornea, pero está en la
    escena al hornear, así que su sombra queda en la mesa o el piso. Sus texturas son pequeñas y vienen con
    filtro 'más cercano' (se ven pixeladas); se cambian a lineal, salvo con nitido=True (cuadros de colores
    como los del cubo de Rubik, que se ven mejor con bordes duros)."""
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(OBJETOS, archivo + ".glb"))
    for o in set(bpy.data.objects) - antes:
        if o.type != 'MESH':
            continue
        o.rotation_mode = 'XYZ'  # el importador los deja en cuaternión y rotation_euler no tendría efecto
        o.location = P(*pos); o.rotation_euler = (rot[0], -rot[2], rot[1]); o.scale = (escala, escala, escala)
        o["dinamico"] = True
        for m in o.data.materials:
            for nd in m.node_tree.nodes:
                if nd.type == 'TEX_IMAGE':
                    nd.interpolation = 'Closest' if nitido else 'Linear'


# ---------- Muebles y enseres de la Asset Store (proyecto de Unity) ----------
# House Interior - Free (nappin) y Appliances - SnapNSet Starter (Alstra Infinite), bajados por la persona a cargo con
# su cuenta de la Asset Store. Se leen los FBX y los materiales de Unity (.mat) directamente de la carpeta Assets.
# Quedan horneados como el resto del cuarto: su textura de color se lee con su UV original y la luz se hornea en
# una UV nueva ("horno"), que es la única que se exporta.
_UNITY = {}


def _indice_unity():
    if not _UNITY:
        import glob, re
        pngs = {}
        for meta in glob.glob(os.path.join(args.unity, "**", "*.png.meta"), recursive=True):
            m = re.search(r"^guid: (\w+)", open(meta, encoding="utf-8").read(), re.M)
            if m:
                pngs[m.group(1)] = meta[:-5]
        _UNITY["png"] = pngs
        _UNITY["mat"] = {os.path.basename(p)[:-4]: p for p in glob.glob(os.path.join(args.unity, "**", "*.mat"), recursive=True)}
        _UNITY["fbx"] = {os.path.basename(p).lower(): p for p in glob.glob(os.path.join(args.unity, "**", "*.fbx"), recursive=True)}
    return _UNITY


def _mat_unity(nombre):
    """Material de Blender a partir del .mat de Unity: textura (_BaseMap o _MainTex) × color, suavidad y metal."""
    import re
    U = _indice_unity()
    cache = U.setdefault("hechos", {})
    if nombre in cache:
        return cache[nombre]
    texto = open(U["mat"][nombre], encoding="utf-8").read() if nombre in U["mat"] else ""
    num = lambda clave, d: float(x.group(1)) if (x := re.search(r"- " + clave + r": ([\d.]+)", texto)) else d
    col = re.search(r"- _(?:BaseColor|Color): \{r: ([\d.]+), g: ([\d.]+), b: ([\d.]+)", texto)
    m, nt, b = nuevo_mat("U_" + nombre, 1.0 - num("_Smoothness", num("_Glossiness", 0.3)))
    cache[nombre] = m
    b.inputs["Metallic"].default_value = num("_Metallic", 0.0)
    if "MetallicBlack" in nombre:
        b.inputs["Base Color"].default_value = srgb("#1e1f22"); b.inputs["Metallic"].default_value = 0.6
    if col:
        b.inputs["Base Color"].default_value = (float(col.group(1)), float(col.group(2)), float(col.group(3)), 1)
    for clave in ("_BaseMap", "_MainTex"):
        t = re.search(r"- " + clave + r":\s*\n\s*m_Texture: \{fileID: \d+, guid: (\w+)", texto)
        if t and t.group(1) in U["png"]:
            im = nt.nodes.new("ShaderNodeTexImage"); im.image = bpy.data.images.load(U["png"][t.group(1)], check_existing=True)
            uv = nt.nodes.new("ShaderNodeUVMap"); uv.uv_map = "textura"
            nt.links.new(uv.outputs["UV"], im.inputs["Vector"])
            tinte = nt.nodes.new("ShaderNodeRGB"); tinte.outputs[0].default_value = tuple(b.inputs["Base Color"].default_value)
            nt.links.new(multiplicar(nt, im.outputs["Color"], tinte.outputs[0]), b.inputs["Base Color"])
            break
    return m


def mueble(fbx, pos, rot_y=0.0, medida=("largo", 1.0), max_tris=15000, dinamico=False):
    """Importa un FBX del proyecto de Unity, lo escala a una medida real y lo pone en pos (base en el piso).

    medida: ("largo", m) para el lado horizontal más largo o ("alto", m). Los modelos de House Interior vienen a
    una escala de casi el doble de la real, cada uno distinta, así que se escalan por su medida.
    rot_y gira alrededor de la vertical como en scene.js. Con rot_y = pi/2, los muebles de House Interior quedan
    con el respaldo o la cabecera hacia la pared de fondo y el frente hacia la cámara.
    max_tris: los modelos muy densos (camas, sofá) se simplifican para que el GLB no crezca de más."""
    U = _indice_unity()
    ruta = U["fbx"].get(fbx.lower() + ".fbx") or U["fbx"]["(msh)" + fbx.lower() + ".fbx"]
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=ruta)
    nuevos = [o for o in set(bpy.data.objects) - antes]
    mallas = [o for o in nuevos if o.type == 'MESH']
    # Primero se sueltan de sus padres (que traen la escala del FBX) y después se borra lo que no es malla.
    bpy.ops.object.select_all(action='DESELECT')
    for o in mallas:
        o.select_set(True)
    bpy.context.view_layer.objects.active = mallas[0]
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    for o in nuevos:
        if o.type != 'MESH':
            bpy.data.objects.remove(o)
    for o in mallas:
        if COL not in o.users_collection:
            for c in list(o.users_collection):
                c.objects.unlink(o)
            COL.objects.link(o)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(mallas) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = "Mueble_" + fbx
    # UV de la textura con nombre fijo; las demás (la de lightmap de Unity) sobran.
    while len(o.data.uv_layers) > 1:
        o.data.uv_layers.remove(o.data.uv_layers[-1])
    if o.data.uv_layers:
        o.data.uv_layers[0].name = "textura"
    for s in o.material_slots:
        if s.material:
            s.material = _mat_unity(re.sub(r"\.\d{3}$", "", s.material.name))
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if tris > max_tris:
        md = o.modifiers.new("Simplificar", 'DECIMATE'); md.ratio = max_tris / tris
        bpy.ops.object.modifier_apply(modifier=md.name)
    # Escala por la medida pedida y base en el piso, centrado en x/y.
    vs = [Vector(v) for v in o.bound_box]
    mn = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
    mx = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    d = mx - mn
    s = medida[1] / (d.z if medida[0] == "alto" else max(d.x, d.y))
    o.data.transform(Matrix.Translation(-Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))))
    o.data.transform(Matrix.Scale(s, 4))
    o.location = P(*pos); o.rotation_mode = 'XYZ'; o.rotation_euler = (0, 0, rot_y)
    o["dinamico"] = dinamico; o["de_unity"] = True
    print(f"Mueble {fbx}: {tris} triángulos -> {sum(len(p.vertices) - 2 for p in o.data.polygons)}, escala {s:.3f}, "
          f"{d.x * s:.2f} x {d.y * s:.2f} x {d.z * s:.2f} m")
    return o


def papelito(pos, rot_y):
    """Papel doblado en dos (el del caso de fentanilo): dos láminas en V."""
    papel = mat_color("Papel", "#f2efe6", 0.85)
    for i, a in enumerate((0.22, -0.22)):
        caja(f"Papelito_{i}", 0.028, 0.0015, 0.035, (pos[0] + (0.0125 if i else -0.0125), pos[1] + 0.004, pos[2]), papel,
             rot=(0, rot_y, a), bisel=0.0, dinamico=True)


# ---------- Cuarto ----------
def cuarto(m_piso, m_pared, zocalo=None, desde=0.0):
    # Los planos se crean en el plano XY de Blender (el piso) y las paredes se giran hacia el cuarto.
    # desde: altura donde empieza la pared pintada (en el baño, debajo va el enchapado).
    plano("Piso", X1 - X0, Z1 - Z0, ((X0 + X1) / 2, 0, (Z0 + Z1) / 2), m_piso, (0, 0, 0))
    alto = ALTO - desde
    f = plano("Pared_fondo", X1 - X0, alto, ((X0 + X1) / 2, desde + alto / 2, Z0), m_pared, (0, 0, 0))
    f.rotation_euler = (math.pi / 2, 0, 0)
    i = plano("Pared_izq", Z1 - Z0, alto, (X0, desde + alto / 2, (Z0 + Z1) / 2), m_pared, (0, 0, 0))
    i.rotation_euler = (math.pi / 2, 0, math.pi / 2)
    if zocalo:
        caja("Zocalo_fondo", X1 - X0, 0.09, 0.02, ((X0 + X1) / 2, 0.045, Z0 + 0.01), zocalo, bisel=0.003)
        caja("Zocalo_izq", 0.02, 0.09, Z1 - Z0, (X0 + 0.01, 0.045, (Z0 + Z1) / 2), zocalo, bisel=0.003)


def fentanilo():
    cuarto(mat_losa("Piso_losa", "#d3d9dc", "#8f989e", 0.3), mat_repello("Pared", "#bfd3de"), desde=1.2)
    enchape = mat_losa("Enchape", "#e8eef1", "#aeb8be", 0.2, 0.15)
    e1 = plano("Enchape_fondo", X1 - X0, 1.2, ((X0 + X1) / 2, 0.6, Z0 + 0.004), enchape, (0, 0, 0)); e1.rotation_euler = (math.pi / 2, 0, 0)
    e2 = plano("Enchape_izq", Z1 - Z0, 1.2, (X0 + 0.004, 0.6, (Z0 + Z1) / 2), enchape, (0, 0, 0)); e2.rotation_euler = (math.pi / 2, 0, math.pi / 2)
    blanco = mat_color("Porcelana", "#f4f6f6", 0.12)
    caja("Remate_fondo", X1 - X0, 0.03, 0.03, ((X0 + X1) / 2, 1.2, Z0 + 0.015), blanco, bisel=0.006)
    caja("Remate_izq", 0.03, 0.03, Z1 - Z0, (X0 + 0.015, 1.2, (Z0 + Z1) / 2), blanco, bisel=0.006)
    tina("Banera", 0.72, 0.55, 1.6, 0.06, (-1.06, 0.275, -0.6), blanco)
    caja("Toalla", 0.34, 0.012, 0.5, (-0.76, 0.575, -0.25), mat_tela("Toalla", "#e5bc44"), rot=(0, 0, -0.25), bisel=0.004)
    metal = mat_color("Metal", "#c9ced3", 0.18, 1.0)
    cilindro("Grifo_tina", 0.012, 0.012, 0.16, (-1.28, 0.64, -1.34), metal, dinamico=True)
    # Inodoro (House Interior) y lavadora (Appliances): en muchas casas de Puerto Rico la lavadora va en el baño.
    mueble("Toilet", (0.95, 0, -1.38), math.pi / 2, ("alto", 0.78))
    mueble("KA-F600_Washer_V1", (1.75, 0, -1.4), ROT_ALSTRA, ("alto", 0.85))
    # Rollo de papel de baño en el piso, entre el gabinete y el inodoro, y un destapador entre el inodoro y la
    # lavadora (los aportó la persona a cargo). El rollo viene de 14 cm; se baja a 11 cm.
    objeto_glb("toilet_paper_roll_mp_1", (0.58, 0.0, -1.55), rot=(0, 0.3, 0), escala=0.76)
    objeto_glb("toilet_plunger_mp_1", (1.29, 0.0, -1.62), rot=(0, 0.6, 0))
    # Gabinete con lavamanos
    gab = mat_color("Gabinete", "#6f8796", 0.55)
    caja("Gabinete", 0.7, 0.8, 0.45, (0.05, 0.4, -1.52), gab, bisel=0.01)
    for x in (-0.12, 0.22):
        caja(f"Puerta_{x}", 0.3, 0.66, 0.012, (x, 0.42, -1.292), mat_color("Puerta", "#7d94a3", 0.5), bisel=0.004)
    caja("Tope", 0.74, 0.04, 0.49, (0.05, 0.82, -1.5), blanco, bisel=0.01)
    cilindro("Grifo", 0.012, 0.012, 0.14, (0.05, 0.9, -1.66), metal, dinamico=True)
    mueble("SoapDispenser", (0.3, 0.84, -1.6), 0.4, ("alto", 0.17), max_tris=1500)
    caja("Espejo", 0.62, 0.8, 0.02, (0.05, 1.55, -1.735), mat_color("Espejo", "#d9e2e6", 0.04, 1.0), bisel=0.0, dinamico=True)
    caja("Marco", 0.66, 0.84, 0.015, (0.05, 1.55, -1.742), mat_color("Marco", "#8a6a4a", 0.6), bisel=0.004)
    caja("Alfombra_bano", 0.55, 0.012, 0.8, (-0.48, 0.006, -0.55), mat_alfombra("Alfombra_bano", ["#2f6f7f", "#3f8796", "#e9eef0", "#3f8796"], 8), bisel=0.004)
    # "Cerca hay una jeringuilla y un papelito doblado" (content.js): en el piso, junto a la mano derecha.
    objeto_glb("syringe_mp_1", (0.58, 0.0, 0.18), rot=(0, 0.7, 0))
    papelito((0.66, 0.0, -0.06), 0.4)


def pastillas():
    cuarto(mat_madera("Piso_madera", "#9a6a41", "#86593a"), mat_repello("Pared", "#efe6d6"), mat_color("Zocalo", "#f4efe6", 0.5))
    # Sofá y lámpara de pie de House Interior.
    mueble("Sofa", (-0.1, 0, -1.43), math.pi / 2, ("largo", 2.1), max_tris=16000)
    mueble("CornerLight", (-1.2, 0, -0.85), 0.0, ("alto", 1.6))
    caja("Alfombra", 1.7, 0.012, 1.2, (0.85, 0.006, -0.2), mat_alfombra("Alfombra", ["#7a3b2e", "#c9683f", "#efe0c4", "#2f6f7f", "#efe0c4"], 3), bisel=0.004)
    mesa = mat_madera("Mesa", "#5e4130", "#6b4a35")
    caja("Mesa_tope", 0.9, 0.04, 0.5, (0.95, 0.4, -0.2), mesa, bisel=0.008)
    for x, z in ((0.55, -0.4), (1.35, -0.4), (0.55, 0), (1.35, 0)):
        cilindro(f"Pata_{x}_{z}", 0.02, 0.02, 0.38, (x, 0.19, z), mat_color("Pata", "#3e2b1e", 0.6))
    cilindro("Vaso_rojo", 0.035, 0.028, 0.1, (0.8, 0.47, -0.25), mat_color("Vaso_rojo", "#d7392f", 0.35))
    cilindro("Vaso_azul", 0.035, 0.028, 0.1, (1.05, 0.47, -0.1), mat_color("Vaso_azul", "#2f6fd7", 0.35))
    cilindro("Plato", 0.08, 0.05, 0.05, (1.2, 0.445, -0.3), mat_color("Plato", "#efe9df", 0.3))
    # "Una pastilla que le vendieron como Percocet" (content.js): pastillas sueltas en la mesa, y unos cigarrillos.
    objeto_glb("pills_3", (0.68, 0.42, -0.06), rot=(0, 0.5, 0))
    objeto_glb("cigs_packet_1", (1.2, 0.42, -0.06), rot=(0, -0.35, 0), escala=0.55)
    # Un cubo de Rubik en la mesa: es la fiesta de una adolescente. Viene de 10 cm; el real mide 5.7 cm.
    objeto_glb("rubiks_cube_mx_1", (0.6, 0.42, -0.36), rot=(0, 0.35, 0), escala=0.57, nitido=True)
    cilindro("Maceta", 0.14, 0.11, 0.3, (1.25, 0.15, -1.5), mat_color("Maceta", "#b0603c", 0.8))
    hoja = mat_color("Hojas", "#45803e", 0.8)
    for i in range(7):
        a = i / 7 * math.tau
        esfera(f"Hoja_{i}", 0.12, (1.25 + math.cos(a) * 0.12, 0.45 + (i % 3) * 0.08, -1.5 + math.sin(a) * 0.12), hoja, (0.7, 1.3, 0.7))
    caja("Bocina", 0.28, 0.6, 0.28, (1.3, 0.3, -0.95), mat_color("Bocina", "#1c1e22", 0.5), bisel=0.01)
    for i in range(18):
        x, y = -1.3 + i * 0.16, 2.15 - math.sin(i / 17 * math.pi) * 0.18
        c = ["#ffd36b", "#ff9a6b", "#9fd8ff", "#ffe9a8"][i % 4]
        esfera(f"Bombilla_{i}", 0.022, (x, y, -1.7), mat_emision(f"Bombilla_{i}", c, 6), dinamico=True)
    luz = bpy.data.lights.new("Calida", 'POINT'); luz.energy = 60; luz.color = (1.0, 0.8, 0.55); luz.shadow_soft_size = 0.4
    lo = bpy.data.objects.new("Calida", luz); COL.objects.link(lo); lo.location = P(0, 2.0, -1.4)


def xilazina():
    cuarto(mat_concreto("Piso_concreto"), mat_ladrillo("Pared_ladrillo"))
    verde = mat_color("Contenedor", "#2f5a44", 0.55, 0.3)
    caja("Contenedor", 1.4, 0.85, 0.75, (0.75, 0.5, -1.3), verde, rot=(0, -0.08, 0), bisel=0.02)
    caja("Contenedor_tapa", 1.44, 0.05, 0.8, (0.75, 0.96, -1.28), mat_color("Tapa", "#244636", 0.6, 0.3), rot=(0.12, -0.08, 0), bisel=0.01)
    for x in (0.15, 1.35):
        for z in (-1.58, -1.02):
            cilindro(f"Rueda_{x}_{z}", 0.05, 0.05, 0.04, (x, 0.05, z), mat_color("Rueda", "#1a1a1a", 0.7), rot=(0, 0, math.pi / 2))
    # Una secadora vieja tirada junto al contenedor (Appliances).
    mueble("KA-F600_Dryer_V1", (1.95, 0, -1.3), ROT_ALSTRA - 0.35, ("alto", 0.85))
    carton = mat_color("Carton", "#a58b62", 0.95)
    caja("Caja_1", 0.45, 0.35, 0.4, (-1.1, 0.175, -1.35), carton, rot=(0, 0.3, 0), bisel=0.01)
    caja("Caja_2", 0.35, 0.28, 0.32, (-1.12, 0.49, -1.36), mat_color("Carton2", "#9a7f57", 0.95), rot=(0, -0.2, 0), bisel=0.01)
    caja("Carton_piso", 0.55, 0.012, 0.42, (-0.9, 0.006, 0.9), carton, rot=(0, 0.3, 0), bisel=0.003)
    esfera("Bolsa", 0.22, (-0.1, 0.16, -1.48), mat_color("Bolsa", "#15171a", 0.3), (1, 0.75, 0.9))
    cilindro("Tubo", 0.035, 0.035, ALTO, (-0.55, ALTO / 2, -1.7), mat_color("Tubo", "#7d858c", 0.4, 0.7))
    charco("Charco", 0.32, (0.7, 0, 0.9), mat_color("Agua", "#30363a", 0.04))
    # Basura del callejón, junto al contenedor y lejos de la persona: botella de cristal acostada.
    objeto_glb("glass_bottle_1", (1.2, 0.052, -0.68), rot=(0, 0.5, math.pi / 2))


def tardio():
    cuarto(mat_madera("Piso_madera", "#8a5d3b", "#9b6a45"), mat_repello("Pared", "#e3e7ef"), mat_color("Zocalo", "#f2f4f7", 0.5))
    madera = mat_madera("Mueble", "#5a3d2a", "#664632")
    # Cama con cabecera y gavetero de House Interior; cafetera de Appliances encima del gavetero.
    mueble("SingleBed", (-0.85, 0, -0.78), math.pi / 2, ("largo", 1.95), max_tris=20000)
    mueble("Dresser", (1.35, 0, -1.51), math.pi / 2, ("largo", 1.0))
    mueble("KA_CoffeeMaker_V1", (1.6, ALTO_GAVETERO, -1.55), ROT_ALSTRA, ("alto", 0.3))
    # Mesa de noche junto a la cama, con el frasco de pastillas, unas pastillas regadas y la lámpara.
    mx = 0.05
    caja("Mesa_noche", 0.42, 0.5, 0.4, (mx, 0.25, -1.5), madera, bisel=0.01)
    objeto_glb("pills_bottle_2", (mx - 0.13, 0.5, -1.41), escala=0.8)
    objeto_glb("pills_2_1", (mx + 0.11, 0.5, -1.37), rot=(0, 0.8, 0))
    cilindro("Lampara_base", 0.05, 0.07, 0.04, (mx, 0.52, -1.55), mat_color("Lampara", "#3a3d44", 0.4))
    cilindro("Lampara_tubo", 0.012, 0.012, 0.22, (mx, 0.65, -1.55), mat_color("Lampara", "#3a3d44", 0.4))
    cilindro("Pantalla", 0.08, 0.13, 0.16, (mx, 0.8, -1.55), mat_emision("Pantalla", "#f5e6c8", 3), tapas=False, dinamico=True)
    luz = bpy.data.lights.new("Lampara", 'POINT'); luz.energy = 25; luz.color = (1.0, 0.78, 0.5); luz.shadow_soft_size = 0.1
    lo = bpy.data.objects.new("Lampara_luz", luz); COL.objects.link(lo); lo.location = P(mx, 0.8, -1.55)
    caja("Alfombra", 1.5, 0.012, 1.0, (0.45, 0.006, 0.2), mat_alfombra("Alfombra", ["#5a4a6b", "#c9b38a", "#8a5a4a", "#e8dcc4"], 5), bisel=0.004)
    caja("Cuadro_marco", 0.7, 0.5, 0.02, (1.35, 1.55, -1.735), mat_color("Marco", "#6b5442", 0.6), bisel=0.004)
    caja("Cuadro", 0.62, 0.42, 0.004, (1.35, 1.55, -1.722), mat_color("Cuadro", "#8ab0c9", 0.9), bisel=0.0)


# ---------- Luz y horneado ----------
def luces():
    # Sol en la dirección de la luz principal de scene.js: desde (1.6, 3.4, 1.4) hacia el origen.
    sol = bpy.data.lights.new("Sol", 'SUN'); sol.energy = 3.3; sol.color = (1.0, 0.95, 0.88); sol.angle = math.radians(6)
    so = bpy.data.objects.new("Sol", sol); COL.objects.link(so)
    d = -Vector(P(1.6, 3.4, 1.4)).normalized()
    so.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    w = bpy.data.worlds.new("Cielo")
    if hasattr(w, "use_nodes") and not w.use_nodes:
        w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.78, 0.84, 0.92, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.55
    bpy.context.scene.world = w


def quitar_ocultas(o):
    """Borra las caras que nunca se ven (contra el piso o contra una pared) para no gastar textura en ellas."""
    if o.name.startswith(("Piso", "Pared", "Enchape")):
        return
    bm = bmesh.new(); bm.from_mesh(o.data)
    M = o.matrix_world; R = M.to_3x3().normalized()
    fondo, izq = -Z0, X0  # pared de fondo en y = 1.75 de Blender, izquierda en x = -1.45
    borrar = []
    for f in bm.faces:
        n = (R @ f.normal).normalized(); c = M @ f.calc_center_median()
        if (n.z < -0.95 and c.z < 0.03) or (n.y > 0.95 and c.y > fondo - 0.03) or (n.x < -0.95 and c.x < izq + 0.03):
            borrar.append(f)
    bmesh.ops.delete(bm, geom=borrar, context='FACES')
    bm.to_mesh(o.data); bm.free()


def preparar_uv(grupo):
    for o in grupo:
        bpy.context.view_layer.objects.active = o
        for md in list(o.modifiers):
            o.select_set(True)
            bpy.ops.object.modifier_apply(modifier=md.name)
        o.select_set(False)
        quitar_ocultas(o)
        if o.get("de_unity") and o.data.uv_layers:
            # La textura de color sigue leyendo "textura"; la luz se hornea en una UV nueva, que queda activa.
            h = o.data.uv_layers.new(name="horno")
            o.data.uv_layers.active = h
            o.data.uv_layers["textura"].active_render = True
    bpy.ops.object.select_all(action='DESELECT')
    for o in grupo:
        o.select_set(True)
    bpy.context.view_layer.objects.active = grupo[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.002, scale_to_bounds=False)
    bpy.ops.uv.pack_islands(rotate=True, margin=0.003)
    bpy.ops.object.mode_set(mode='OBJECT')


def hornear(grupo, nombre, tam, muestras):
    preparar_uv(grupo)
    luz = bpy.data.images.new(f"luz_{nombre}", tam, tam, float_buffer=True)
    col = bpy.data.images.new(f"color_{nombre}", tam, tam, float_buffer=True)
    mats = {m for o in grupo for m in o.data.materials}
    nodos = {}
    for m in mats:
        n = m.node_tree.nodes.new("ShaderNodeTexImage"); nodos[m] = n
        m.node_tree.nodes.active = n
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
    sc.render.bake.margin = 12
    bpy.ops.object.select_all(action='DESELECT')
    for o in grupo:
        o.select_set(True)
    bpy.context.view_layer.objects.active = grupo[0]
    for img, filtro, s in ((luz, {'DIRECT', 'INDIRECT'}, muestras), (col, {'COLOR'}, 4)):
        for n in nodos.values():
            n.image = img
        sc.cycles.samples = s
        bpy.ops.object.bake(type='DIFFUSE', pass_filter=filtro, margin=12, use_clear=True)
    # Luz suavizada (quita el ruido de Cycles) × color nítido, a sRGB de 8 bits.
    L = np.empty(tam * tam * 4, dtype=np.float32); luz.pixels.foreach_get(L); L = L.reshape(tam, tam, 4)[..., :3]
    C = np.empty(tam * tam * 4, dtype=np.float32); col.pixels.foreach_get(C); C = C.reshape(tam, tam, 4)[..., :3]
    # Suavizado que ignora los texeles sin luz (fondo vacío del atlas y caras ocultas), para que no oscurezcan
    # los bordes de las islas visibles: blur(L·m) / blur(m).
    def caja_blur(A, r):
        for ax in (0, 1):
            pad = [(r + 1, r) if a == ax else (0, 0) for a in range(2)] + [(0, 0)] * (A.ndim - 2)
            cs = np.cumsum(np.pad(A, pad, mode='edge'), axis=ax)
            A = (np.take(cs, range(2 * r + 1, cs.shape[ax]), axis=ax) - np.take(cs, range(0, cs.shape[ax] - 2 * r - 1), axis=ax)) / (2 * r + 1)
        return A
    m = (L.sum(axis=2, keepdims=True) > 0.004).astype(np.float32)
    r = max(2, tam // 700)
    num, den = L * m, m
    for _ in range(3):
        num, den = caja_blur(num, r), caja_blur(den, r)
    L = np.where(m > 0, num / np.maximum(den, 1e-4), L)
    lin = np.clip(C * L, 0, 1)
    s = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(lin, 1 / 2.4) - 0.055)
    out = bpy.data.images.new(f"horno_{nombre}", tam, tam, alpha=False)
    out.pixels.foreach_set(np.dstack([s, np.ones((tam, tam, 1), np.float32)]).astype(np.float32).ravel())
    if args.texturas:
        out.filepath_raw = os.path.join(args.texturas, f"horno_{nombre}.png"); out.file_format = 'PNG'; out.save()
    out.pack()
    # Materiales finales: negro con la luz horneada como emisión; se conserva la rugosidad.
    for o in grupo:
        for i, m in enumerate(o.data.materials):
            fm, nt, b = nuevo_mat(m.name + "_h", m.get("rugosidad", 0.8))
            b.inputs["Base Color"].default_value = (0, 0, 0, 1)
            t = nt.nodes.new("ShaderNodeTexImage"); t.image = out
            nt.links.new(t.outputs["Color"], b.inputs["Emission Color"])
            b.inputs["Emission Strength"].default_value = 1.0
            fm["horneado"] = True
            o.data.materials[i] = fm
        if o.get("de_unity"):
            # Ya horneado, solo queda la UV de la luz.
            for capa in [c for c in o.data.uv_layers if c.name != "horno"]:
                o.data.uv_layers.remove(capa)
    for img in (luz, col):
        bpy.data.images.remove(img)


def construir(nombre):
    global COL
    bpy.ops.wm.read_homefile(use_empty=True)
    _UNITY.pop("hechos", None)  # los materiales de Unity se borraron con la escena anterior
    COL = bpy.context.scene.collection
    luces()
    globals()[nombre]()
    estaticos = [o for o in COL.objects if o.type == 'MESH' and not o.get("dinamico")]
    piso = [o for o in estaticos if o.name == "Piso"]
    resto = [o for o in estaticos if o.name != "Piso"]
    hornear(piso, nombre + "_piso", args.tam, args.muestras)
    hornear(resto, nombre + "_resto", args.tam, args.muestras)
    # Biseles de los dinámicos aplicados también
    for o in COL.objects:
        if o.type == 'MESH':
            o.select_set(True)
    ruta = os.path.abspath(os.path.join(args.out, f"escenario_{nombre}.glb"))
    bpy.ops.export_scene.gltf(filepath=ruta, export_format='GLB', use_selection=False, export_apply=True,
                              export_lights=False, export_cameras=False, export_animations=False,
                              export_image_format='WEBP', export_image_quality=85)
    print("GLB exportado:", ruta, round(os.path.getsize(ruta) / 1024), "KB")


os.makedirs(args.out, exist_ok=True)
for n in ESCENAS:
    if args.solo and n != args.solo:
        continue
    construir(n)
````

---

## Archivo: `blender/generar_personaje.py`

````python
"""
Genera el personaje del simulador de sobredosis en Blender y lo exporta como GLB.

Uso (desde una terminal):
    blender --background --python blender/generar_personaje.py -- --out public/modelos/persona.glb --preview preview.png

O dentro de Blender: Scripting > Abrir > Ejecutar.

Qué hace:
  1. Crea un esqueleto de vértices (pelvis, columna, cabeza, brazos, piernas).
  2. Le aplica el modificador Skin + Subdivision para formar una malla orgánica continua.
  3. Crea una armadura con huesos con nombre (los mismos que usa el simulador web).
  4. Asigna pesos automáticos y materiales (piel, camisa, pantalón, zapatos, pelo, labios).
  5. Exporta GLB (con huesos) y, si se pide, un render de vista previa.

Los nombres de los huesos coinciden con las articulaciones de scene.js:
  spine, chest, neck, head, shL, elL, shR, elR, hipL, kneeL, ankleL, hipR, kneeR, ankleR
"""
import bpy, bmesh, sys, math, argparse
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out", default="persona.glb")
ap.add_argument("--preview", default="")
ap.add_argument("--skin", default="#9a6647")
ap.add_argument("--shirt", default="#3e6f91")
ap.add_argument("--pants", default="#2e3a48")
args = ap.parse_args(argv)


def hex_rgba(h):
    h = h.lstrip("#")
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return (*lin, 1.0)


# ---------- Escena limpia ----------
bpy.ops.wm.read_factory_settings(use_empty=True)

# ---------- Esqueleto (Blender: Z arriba, la persona mira hacia -Y) ----------
# Altura total aprox. 1.75 m. Pelvis en z = 0.95.
J = {
    "pelvis": (0, 0, 0.95), "spine": (0, 0, 1.08), "chest": (0, 0, 1.30), "neck": (0, 0, 1.47),
    "head": (0, 0, 1.56), "headtop": (0, -0.01, 1.70), "face": (0, -0.07, 1.60),
    "shL": (0.19, 0, 1.40), "elL": (0.22, 0.01, 1.12), "wrL": (0.23, -0.01, 0.88), "haL": (0.235, -0.02, 0.80),
    "shR": (-0.19, 0, 1.40), "elR": (-0.22, 0.01, 1.12), "wrR": (-0.23, -0.01, 0.88), "haR": (-0.235, -0.02, 0.80),
    "hipL": (0.095, 0, 0.90), "kneeL": (0.10, -0.01, 0.50), "ankleL": (0.10, 0.01, 0.09), "toeL": (0.10, -0.15, 0.04),
    "hipR": (-0.095, 0, 0.90), "kneeR": (-0.10, -0.01, 0.50), "ankleR": (-0.10, 0.01, 0.09), "toeR": (-0.10, -0.15, 0.04),
}
EDGES = [
    ("pelvis", "spine"), ("spine", "chest"), ("chest", "neck"), ("neck", "head"), ("head", "headtop"), ("head", "face"),
    ("chest", "shL"), ("shL", "elL"), ("elL", "wrL"), ("wrL", "haL"),
    ("chest", "shR"), ("shR", "elR"), ("elR", "wrR"), ("wrR", "haR"),
    ("pelvis", "hipL"), ("hipL", "kneeL"), ("kneeL", "ankleL"), ("ankleL", "toeL"),
    ("pelvis", "hipR"), ("hipR", "kneeR"), ("kneeR", "ankleR"), ("ankleR", "toeR"),
]
# Radios (x, y) del modificador Skin por vértice
RAD = {
    "pelvis": (0.16, 0.115), "spine": (0.15, 0.105), "chest": (0.19, 0.12), "neck": (0.055, 0.055),
    "head": (0.1, 0.105), "headtop": (0.085, 0.09), "face": (0.075, 0.06),
    "shL": (0.055, 0.055), "elL": (0.045, 0.045), "wrL": (0.035, 0.028), "haL": (0.04, 0.018),
    "hipL": (0.075, 0.075), "kneeL": (0.055, 0.055), "ankleL": (0.04, 0.04), "toeL": (0.035, 0.03),
}
for k in list(RAD):
    if k.endswith("L"):
        RAD[k[:-1] + "R"] = RAD[k]

names = list(J)
me = bpy.data.meshes.new("persona")
me.from_pydata([J[n] for n in names], [(names.index(a), names.index(b)) for a, b in EDGES], [])
obj = bpy.data.objects.new("Persona", me)
bpy.context.collection.objects.link(obj)
bpy.context.view_layer.objects.active = obj
obj.select_set(True)

skin = obj.modifiers.new("Skin", "SKIN")
skin.use_smooth_shade = True
for i, n in enumerate(names):
    sv = me.skin_vertices[0].data[i]
    sv.radius = RAD[n]
    if n == "pelvis":
        sv.use_root = True
sub = obj.modifiers.new("Subdiv", "SUBSURF")
sub.levels = 2
sub.render_levels = 2
bpy.ops.object.modifier_apply(modifier="Skin")
bpy.ops.object.modifier_apply(modifier="Subdiv")
bpy.ops.object.shade_smooth()

# ---------- Armadura con nombres del simulador ----------
BONES = [
    ("spine", "pelvis", "chest", None), ("chest", "chest", "neck", "spine"),
    ("neck", "neck", "head", "chest"), ("head", "head", "headtop", "neck"),
    ("shL", "shL", "elL", "chest"), ("elL", "elL", "haL", "shL"),
    ("shR", "shR", "elR", "chest"), ("elR", "elR", "haR", "shR"),
    ("hipL", "hipL", "kneeL", "spine"), ("kneeL", "kneeL", "ankleL", "hipL"), ("ankleL", "ankleL", "toeL", "kneeL"),
    ("hipR", "hipR", "kneeR", "spine"), ("kneeR", "kneeR", "ankleR", "hipR"), ("ankleR", "ankleR", "toeR", "kneeR"),
]
arm_data = bpy.data.armatures.new("Esqueleto")
arm = bpy.data.objects.new("Esqueleto", arm_data)
bpy.context.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode="EDIT")
eb = arm_data.edit_bones
for name, a, b, parent in BONES:
    bone = eb.new(name)
    bone.head = Vector(J[a])
    bone.tail = Vector(J[b])
    if parent:
        bone.parent = eb[parent]
bpy.ops.object.mode_set(mode="OBJECT")

# Pesos automáticos
bpy.ops.object.select_all(action="DESELECT")
obj.select_set(True)
arm.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type="ARMATURE_AUTO")

# ---------- Materiales por región ----------
def make_mat(name, color, rough=0.7):
    m = bpy.data.materials.new(name)
    if hasattr(m, 'use_nodes') and not m.use_nodes: m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = hex_rgba(color)
    bsdf.inputs["Roughness"].default_value = rough
    return m

MATS = {
    "piel": make_mat("Piel", args.skin, 0.55),
    "camisa": make_mat("Camisa", args.shirt, 0.85),
    "pantalon": make_mat("Pantalon", args.pants, 0.9),
    "zapato": make_mat("Zapato", "#1d1f24", 0.5),
    "pelo": make_mat("Pelo", "#1b1512", 0.8),
}
for m in MATS.values():
    obj.data.materials.append(m)
idx = {k: i for i, k in enumerate(MATS)}

def region(p):
    x, y, z = p
    if z > 1.64 or (z > 1.52 and y > 0.0):
        return "pelo"
    if z > 1.44:
        return "piel"
    if z < 0.12:
        return "zapato"
    if z < 1.0 and abs(x) < 0.2:
        return "pantalon"
    if abs(x) > 0.15 and z < 1.15:
        return "piel"  # antebrazos y manos
    return "camisa"

bm = bmesh.new()
bm.from_mesh(obj.data)
for f in bm.faces:
    f.material_index = idx[region(f.calc_center_median())]
bm.to_mesh(obj.data)
bm.free()

# Clave de forma para la cianosis no es necesaria: el color se cambia en el material desde three.js.

# ---------- Exportar ----------
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=args.out, export_format="GLB", use_selection=True, export_skins=True, export_apply=False)
print("GLB exportado:", args.out)

# ---------- Vista previa opcional ----------
if args.preview:
    cam_data = bpy.data.cameras.new("Cam")
    cam = bpy.data.objects.new("Cam", cam_data)
    bpy.context.collection.objects.link(cam)
    cam.location = (1.6, -2.6, 1.5)
    direction = Vector((0, 0, 0.9)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam
    sun = bpy.data.objects.new("Sol", bpy.data.lights.new("Sol", "SUN"))
    sun.data.energy = 3.5
    sun.rotation_euler = (math.radians(50), 0, math.radians(30))
    bpy.context.collection.objects.link(sun)
    world = bpy.data.worlds.new("Mundo")
    if not world.use_nodes: world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.6, 0.65, 0.7, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    bpy.context.scene.world = world
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 24
    sc.cycles.device = "CPU"
    sc.render.resolution_x, sc.render.resolution_y = 640, 800
    sc.render.filepath = args.preview
    bpy.ops.render.render(write_still=True)
    print("Vista previa:", args.preview)
````

---

## Archivo: `blender/generar_personajes_mpfb.py`

````python
"""
Genera los personajes realistas del simulador con MPFB (MakeHuman para Blender) y los exporta a GLB.

Requisitos (una sola vez):
  - Extensión MPFB 2 instalada en Blender (extensions.blender.org/add-ons/mpfb).
  - Paquetes CC0 "MakeHuman system assets" y "Faceunits 01" cargados en MPFB
    (Ajustes de MPFB > Asset packs > Load pack from zip, o el operador mpfb.load_pack).

Uso (desde la carpeta del proyecto):
    blender --background --python blender/generar_personajes_mpfb.py -- --out modelos
    blender --background --python blender/generar_personajes_mpfb.py -- --out modelos --solo h1

Qué hace con cada variante de VARIANTES:
  1. Crea el humano (género, edad, mezcla de ancestría, peso) con piel, ojos, cejas, pestañas, pelo y ropa.
  2. Agrega el rig "Game engine" y cambia el nombre de los huesos a los del simulador (scene.js).
  3. Carga las unidades faciales eyeBlinkLeft/eyeBlinkRight y las pasa a pestañas y cejas: así se cierran los ojos.
  4. Fija las formas del cuerpo, aplica las máscaras de la ropa y borra la geometría auxiliar.
  5. Mezcla dos pieles de MakeHuman (mismo mapa UV) para lograr tonos intermedios de piel.
  6. Guarda en el color de vértice las zonas de cianosis (labios, uñas y dedos) para el shader de scene.js.
  7. Reduce las texturas, quita los mapas normales y de oclusión, y exporta GLB con texturas WebP.

Todo lo que usa (MPFB, pieles, ropa, pelo) produce personajes CC0.
"""
import bpy, sys, os, argparse, re
import numpy as np
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService
from bl_ext.user_default.mpfb.services.faceservice import FaceService
from bl_ext.user_default.mpfb.services.exportservice import ExportService
from bl_ext.user_default.mpfb.services.locationservice import LocationService

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out", default="modelos")
ap.add_argument("--solo", default="", help="id de una sola variante")
args = ap.parse_args(argv)

# Diversidad de Puerto Rico: mezclas de ancestría africana, europea y taína/asiática y tonos de piel de claro a oscuro.
# "piel" mezcla dos texturas de MakeHuman: t = 0 es la piel clara, t = 1 la oscura. La luz de la escena aclara
# bastante las caras, así que los tonos medios van por encima de 0.5.
# El simulador escoge al azar entre las variantes del género que pide cada caso; ningún caso queda atado a un tono de piel.
VARIANTES = [
    {"id": "h1", "genero": 1.0, "edad": 0.5, "peso": 0.5, "musculo": 0.5,
     "raza": {"african": 0.30, "caucasian": 0.60, "asian": 0.10},
     "piel": ("young_caucasian_male", "young_african_male", 0.5),     "cejas": "eyebrow001", "pestanas": "eyelashes01", "pelo": "short02", "ropa": ["male_casualsuit03", "shoes01"]},
    {"id": "h2", "genero": 1.0, "edad": 0.68, "peso": 0.62, "musculo": 0.45,
     "raza": {"african": 0.60, "caucasian": 0.40, "asian": 0.0},
     "piel": ("middleage_caucasian_male", "middleage_african_male", 0.8),     "cejas": "eyebrow002", "pestanas": "eyelashes01", "pelo": "short04", "ropa": ["male_casualsuit01", "shoes02"]},
    {"id": "h3", "genero": 1.0, "edad": 0.45, "peso": 0.45, "musculo": 0.55,
     "raza": {"african": 0.15, "caucasian": 0.75, "asian": 0.10},
     "piel": ("young_caucasian_male", "young_african_male", 0.2),     "cejas": "eyebrow003", "pestanas": "eyelashes02", "pelo": "short01", "ropa": ["male_casualsuit05", "shoes01"]},
    {"id": "m1", "genero": 0.0, "edad": 0.45, "peso": 0.5, "musculo": 0.45,
     "raza": {"african": 0.40, "caucasian": 0.50, "asian": 0.10},
     "piel": ("young_caucasian_female", "young_african_female", 0.55),     "cejas": "eyebrow010", "pestanas": "eyelashes03", "pelo": "ponytail01", "ropa": ["female_casualsuit01", "shoes03"]},
    {"id": "m2", "genero": 0.0, "edad": 0.5, "peso": 0.55, "musculo": 0.45,
     "raza": {"african": 0.65, "caucasian": 0.35, "asian": 0.0},
     "piel": ("young_caucasian_female", "young_african_female", 0.85),     "cejas": "eyebrow011", "pestanas": "eyelashes03", "pelo": "afro01", "ropa": ["female_casualsuit01", "shoes03"]},
    # Adolescentes (caso 2). En MPFB, edad 0.1875 = 11 años y 0.5 = 25 años: 0.30 ≈ 16 años.
    # Pelo sin flequillo sobre los ojos (bob01/bob02 los tapan y no se verían las pupilas; bob02 además es rubio platino).
    {"id": "a1", "genero": 0.0, "edad": 0.30, "peso": 0.42, "musculo": 0.4,
     "raza": {"african": 0.35, "caucasian": 0.55, "asian": 0.10},
     "piel": ("young_caucasian_female", "young_african_female", 0.45),     "cejas": "eyebrow010", "pestanas": "eyelashes03", "pelo": "long01", "ropa": ["female_casualsuit01", "shoes03"]},
    {"id": "a2", "genero": 0.0, "edad": 0.30, "peso": 0.48, "musculo": 0.4,
     "raza": {"african": 0.70, "caucasian": 0.30, "asian": 0.0},
     "piel": ("young_caucasian_female", "young_african_female", 0.9),     "cejas": "eyebrow011", "pestanas": "eyelashes03", "pelo": "afro01", "ropa": ["female_casualsuit01", "shoes03"]},
    # Adultos mayores (caso 4). 0.5 = 25 años y 1.0 = 90 años: 0.86 ≈ 72 años. "canas" aclara pelo y cejas hacia gris.
    {"id": "v1", "genero": 1.0, "edad": 0.86, "peso": 0.55, "musculo": 0.35,
     "raza": {"african": 0.25, "caucasian": 0.65, "asian": 0.10},
     "piel": ("old_caucasian_male", "old_african_male", 0.4),     "cejas": "eyebrow002", "pestanas": "eyelashes01", "pelo": "short02", "canas": 0.85, "ropa": ["male_casualsuit01", "shoes02"]},
    {"id": "v2", "genero": 1.0, "edad": 0.86, "peso": 0.6, "musculo": 0.35,
     "raza": {"african": 0.65, "caucasian": 0.35, "asian": 0.0},
     "piel": ("old_caucasian_male", "old_african_male", 0.85),     "cejas": "eyebrow001", "pestanas": "eyelashes01", "pelo": "short04", "canas": 0.75, "ropa": ["male_casualsuit05", "shoes01"]},
]
# Ropa: male_casualsuit02/04/06 y female_casualsuit01/02 traen el logo de MakeHuman en la camisa, y en el simulador
# del DSPR no debe aparecer la marca de otra organización. Los hombres usan prendas sin logo; a las camisetas de
# mujer se les borra el logo en la textura (LOGOS: centro u, v desde arriba y radio, en fracción de la textura).
# female_casualsuit02 trae pantalón muy corto y female_sportsuit01 un top corto; se usan mahones y camiseta.
LOGOS = {"female_casualsuit01": (0.8125, 0.225, 0.10), "female_casualsuit02": (0.80, 0.225, 0.10)}

# Huesos del rig "Game engine" que usa POSES de scene.js. Los demás (dedos, clavículas, spine_01/02) conservan su nombre.
HUESOS = {"pelvis": "spine", "spine_03": "chest", "neck_01": "neck", "head": "head"}
for lado, s in (("l", "L"), ("r", "R")):
    HUESOS.update({f"upperarm_{lado}": "sh" + s, f"lowerarm_{lado}": "el" + s, f"thigh_{lado}": "hip" + s,
                   f"calf_{lado}": "knee" + s, f"foot_{lado}": "ankle" + s})

# Tamaño máximo de textura por tipo de malla (px). La piel lleva más detalle porque la cámara de cara se acerca.
# Los ojos usan la textura café por defecto de MPFB (brown_eye.png): scene.js agranda o achica su pupila con un
# shader que depende de la posición de los ojos en esa textura, así que no se cambia por otra.
TEX = {"Piel": 1024, "Ropa": 1024, "Pelo": 512, "Zapatos": 512, "Ojos": 512, "Cejas": 256, "Pestanas": 256}
DATA = LocationService.get_user_data()


def textura_de_piel(nombre):
    mhmat = os.path.join(DATA, "skins", nombre, nombre + ".mhmat")
    with open(mhmat, encoding="utf-8") as f:
        m = re.search(r"^diffuseTexture\s+(\S+)", f.read(), re.M)
    return os.path.join(os.path.dirname(mhmat), os.path.basename(m.group(1)))


def pixeles(img):
    a = np.empty(img.size[0] * img.size[1] * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    return a


def mezclar_piel(clara, oscura, t, lado):
    a = bpy.data.images.load(textura_de_piel(clara)); a.scale(lado, lado)
    b = bpy.data.images.load(textura_de_piel(oscura)); b.scale(lado, lado)
    out = bpy.data.images.new("piel", lado, lado, alpha=True)
    out.pixels.foreach_set((1 - t) * pixeles(a) + t * pixeles(b))
    out.pack()
    return out


def quitar_logo(img, u, v_arriba, r):
    """Pinta encima del logo con el color de la tela que lo rodea.

    En un cuadro alrededor del logo, los píxeles que se alejan del color mediano de la tela (el naranja y el gris
    del logo) se reemplazan por el promedio de los demás."""
    w, h = img.size
    a = pixeles(img).reshape(h, w, 4)
    cx, cy, rr = int(u * w), int((1 - v_arriba) * h), int(r * 1.3 * w)
    box = a[cy - rr:cy + rr, cx - rr:cx + rr, :3]
    tela = np.median(box.reshape(-1, 3), axis=0)
    logo = np.linalg.norm(box - tela, axis=2) > 0.12
    # Se agranda la máscara dos píxeles para no dejar bordes del logo.
    for _ in range(2):
        logo = logo | np.roll(logo, 1, 0) | np.roll(logo, -1, 0) | np.roll(logo, 1, 1) | np.roll(logo, -1, 1)
    box[logo] = box[~logo].mean(axis=0)
    a[cy - rr:cy + rr, cx - rr:cx + rr, :3] = box
    img.pixels.foreach_set(a.ravel())
    img.pack()


def canas(img, c):
    """Lleva el color del pelo hacia un gris claro (c = 0 sin canas, 1 todo gris). Conserva la transparencia."""
    a = pixeles(img).reshape(-1, 4)
    lum = a[:, :3] @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    gris = (0.5 + 0.45 * lum)[:, None]
    a[:, :3] = a[:, :3] * (1 - c) + gris * c
    img.pixels.foreach_set(a.ravel())
    img.pack()


def crear(v):
    info = HumanService._create_default_human_info_dict()
    info["name"] = "persona_" + v["id"]
    info["phenotype"].update({"gender": v["genero"], "age": v["edad"], "weight": v["peso"], "muscle": v["musculo"], "race": v["raza"]})
    info["rig"] = "game_engine"
    info["eyes"] = "low-poly/low-poly.mhclo"
    info["eyebrows"] = f"{v['cejas']}/{v['cejas']}.mhclo"
    info["eyelashes"] = f"{v['pestanas']}/{v['pestanas']}.mhclo"
    info["hair"] = f"{v['pelo']}/{v['pelo']}.mhclo"
    info["clothes"] = [f"{c}/{c}.mhclo" for c in v["ropa"]]
    info["skin_mhmat"] = f"skins/{v['piel'][0]}/{v['piel'][0]}.mhmat"
    info["skin_material_type"] = "MAKESKIN"
    info["eyes_material_type"] = "MAKESKIN"
    settings = HumanService.get_default_deserialization_settings()
    settings["subdiv_levels"] = 0
    body = HumanService.deserialize_from_dict(info, settings)
    rig = body.parent

    # Formas del cuerpo fijas; solo quedan los párpados como claves de forma.
    TargetService.bake_targets(body)
    FaceService.load_targets(body, load_microsoft_visemes=False, load_meta_visemes=False, load_arkit_faceunits=True)
    for kb in list(body.data.shape_keys.key_blocks):
        if kb.name not in ("Basis", "eyeBlinkLeft", "eyeBlinkRight"):
            body.shape_key_remove(kb)
    FaceService.interpolate_targets(body)
    ExportService.bake_modifiers_remove_helpers(body, bake_masks=True, bake_subdiv=False, remove_helpers=True, also_proxy=True)
    for m in list(body.modifiers):
        if m.type in ("MASK", "SUBSURF"):
            body.modifiers.remove(m)

    # Zonas de cianosis en el color de vértice: rojo = labios, verde = uñas, azul = dedos (falanges 2 y 3).
    # Labios y uñas llevan una orilla suave de dos anillos; los dedos usan el peso de sus huesos, que ya es gradual.
    n = len(body.data.vertices)
    ed = np.empty(len(body.data.edges) * 2, dtype=np.int32); body.data.edges.foreach_get("vertices", ed); ed = ed.reshape(-1, 2)

    def pesos(nombres):
        idx = {body.vertex_groups[g].index for g in nombres if g in body.vertex_groups}
        w = np.zeros(n, dtype=np.float32)
        for vert in body.data.vertices:
            for ge in vert.groups:
                if ge.group in idx:
                    w[vert.index] = max(w[vert.index], ge.weight)
        return w

    def orilla(w, anillos=2):
        for _ in range(anillos):
            nb = np.zeros(n, dtype=np.float32)
            np.maximum.at(nb, ed[:, 0], w[ed[:, 1]]); np.maximum.at(nb, ed[:, 1], w[ed[:, 0]])
            w = np.maximum(w, nb * 0.5)
        return w

    dedos = [g.name for g in body.vertex_groups if re.fullmatch(r"(index|middle|ring|pinky|thumb)_0[23]_[lr]", g.name)]
    attr = body.data.color_attributes.new("cianosis", 'FLOAT_COLOR', 'POINT')
    col = np.zeros((n, 4), dtype=np.float32)
    col[:, 0] = orilla(pesos(["lips"])); col[:, 1] = orilla(pesos(["fingernails", "toenails"])); col[:, 2] = pesos(dedos); col[:, 3] = 1
    attr.data.foreach_set("color", col.ravel())
    body.data.color_attributes.active_color = attr

    # Nombres de huesos del simulador (Blender cambia también los grupos de vértices).
    for viejo, nuevo in HUESOS.items():
        rig.data.bones[viejo].name = nuevo
    rig.name = "Esqueleto"

    # Materiales con nombres estables para scene.js y texturas más livianas.
    for o in rig.children:
        if o.type != 'MESH':
            continue
        nombre = o.name.split(".", 1)[-1]
        if o == body:
            tipo = "Piel"
        elif nombre in v["ropa"]:
            tipo = "Zapatos" if nombre.startswith("shoes") else "Ropa"
        elif nombre == v["pelo"]:
            tipo = "Pelo"
        elif nombre == v["cejas"]:
            tipo = "Cejas"
        elif nombre == v["pestanas"]:
            tipo = "Pestanas"
        else:
            tipo = "Ojos"
        o.name = tipo if tipo != "Ropa" else "Ropa_" + nombre
        for mat in o.data.materials:
            mat.name = o.name
            nodes = mat.node_tree.nodes
            for nd in list(nodes):
                if nd.type == 'NORMAL_MAP' or (nd.type == 'TEX_IMAGE' and nd.image and re.search(r"normal|_ao", nd.image.name, re.I)):
                    nodes.remove(nd)
            for nd in nodes:
                if nd.type == 'TEX_IMAGE' and nd.image:
                    if tipo == "Piel":
                        nd.image = mezclar_piel(*v["piel"], TEX["Piel"])
                    else:
                        if max(nd.image.size) > TEX[tipo]:
                            nd.image.scale(TEX[tipo], TEX[tipo])
                            nd.image.pack()
                        if nombre in LOGOS and "diffuse" in nd.image.name:
                            quitar_logo(nd.image, *LOGOS[nombre])
                        if v.get("canas") and tipo in ("Pelo", "Cejas") and not re.search(r"normal|_ao|bump", nd.image.name, re.I):
                            canas(nd.image, v["canas"])
    return rig


def exportar(rig, ruta):
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True)
    for o in rig.children:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=ruta, export_format='GLB', use_selection=True, export_apply=False,
        export_skins=True, export_morph=True, export_morph_normal=False, export_try_sparse_sk=True,
        export_animations=False, export_yup=True, export_tangents=False,
        export_vertex_color='ACTIVE', export_image_format='WEBP', export_image_quality=80)


os.makedirs(args.out, exist_ok=True)
for v in VARIANTES:
    if args.solo and v["id"] not in args.solo.split(","):
        continue
    bpy.ops.wm.read_homefile(use_empty=True)
    rig = crear(v)
    ruta = os.path.abspath(os.path.join(args.out, f"persona_{v['id']}.glb"))
    exportar(rig, ruta)
    print("GLB exportado:", ruta, round(os.path.getsize(ruta) / 1024), "KB")
````

---

## Archivo: `blender/miniaturas_escenarios.py`

````python
"""
Renderiza una miniatura de cada escenario horneado para la pantalla "Escoge el escenario" del simulador.

Uso (con los GLB SIN comprimir, tal como salen de generar_escenarios.py, antes de `npm run comprimir`):
    blender --background --python blender/miniaturas_escenarios.py -- --glb carpeta_con_glb --out src/assets

Salida: src/assets/escena_<caso>.webp (640 x 400). Los escenarios ya traen su luz horneada como emisión, así que
el render es rápido; un sol y un cielo suaves iluminan los objetos que no se hornean (espejo, grifos, utilería).
"""
import bpy, sys, os, argparse
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--glb", required=True)
ap.add_argument("--out", default="src/assets")
args = ap.parse_args(argv)

# Cámara por caso, en coordenadas de scene.js (x, y arriba, z hacia la cámara): (posición, punto al que mira).
VISTAS = {
    "fentanilo": ((2.3, 1.75, 2.1), (0.15, 0.55, -0.95)),
    "pastillas": ((2.4, 1.7, 2.2), (0.1, 0.55, -0.9)),
    "xilazina": ((2.5, 1.7, 2.3), (0.3, 0.6, -0.9)),
    "tardio": ((2.5, 1.75, 2.2), (0.0, 0.55, -0.9)),
}
P = lambda x, y, z: Vector((x, -z, y))

os.makedirs(args.out, exist_ok=True)
for caso, (pc, pt) in VISTAS.items():
    ruta = os.path.join(args.glb, f"escenario_{caso}.glb")
    if not os.path.exists(ruta):
        print("FALTA", ruta); continue
    bpy.ops.wm.read_homefile(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=ruta)
    sc = bpy.context.scene
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.lens = 24
    cam.location = P(*pc); cam.rotation_euler = (P(*pt) - P(*pc)).to_track_quat('-Z', 'Y').to_euler()
    sol = bpy.data.objects.new("sol", bpy.data.lights.new("sol", 'SUN')); sc.collection.objects.link(sol)
    sol.data.energy = 2.0; sol.rotation_euler = (-Vector(P(1.6, 3.4, 1.4)).normalized()).to_track_quat('-Z', 'Y').to_euler()
    w = bpy.data.worlds.new("w"); sc.world = w
    if hasattr(w, "use_nodes") and not w.use_nodes:
        w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.8, 0.86, 0.93, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.6
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 48
    sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = 640, 400
    sc.render.image_settings.file_format = 'WEBP'; sc.render.image_settings.quality = 82
    sc.render.filepath = os.path.abspath(os.path.join(args.out, f"escena_{caso}.webp"))
    bpy.ops.render.render(write_still=True)
    print("MINIATURA", sc.render.filepath, round(os.path.getsize(sc.render.filepath) / 1024), "KB")
````

---

## Archivo: `e2e/arbol.spec.ts`

````ts
// Simulador con árbol (arbol.html, build web): accesibilidad con axe, teclado, foco, reinicio, idioma,
// movimiento reducido, política de seguridad (sin errores en la consola), iframe, menús, iconos sobre la escena 3D
// y modo sin guía.
import { expect, test } from '@playwright/test';
import { entrar, focoEnTitulo, jugarHastaInforme, revisarAccesibilidad, teclado, vigilarConsola } from './util';

test('axe sin violaciones en menús, paso, resumen, demostración, práctica, conversación e informe', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('arbol.html');
  await revisarAccesibilidad(page, 'menú');
  await page.getByRole('button', { name: 'Controles' }).click();
  await revisarAccesibilidad(page, 'controles');
  await page.getByRole('button', { name: 'Menú principal' }).click();
  await page.getByRole('button', { name: 'Jugar' }).click();
  await revisarAccesibilidad(page, 'pregunta del tutorial');
  await page.getByRole('button', { name: 'Ver el tutorial' }).click();
  await revisarAccesibilidad(page, 'tutorial');
  await page.getByRole('button', { name: 'Escoger escenario' }).click();
  await revisarAccesibilidad(page, 'escenarios');
  await page.getByRole('button', { name: /^Fentanilo/ }).click();
  await revisarAccesibilidad(page, 'modo y perfil');
  await page.getByRole('button', { name: 'Comenzar' }).click();
  await expect(page.locator('.escena3d canvas')).toBeVisible();
  await revisarAccesibilidad(page, 'aviso');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: /Mirar rápido/ }).click();
  await page.getByRole('button', { name: /Echarle agua/ }).click();
  await revisarAccesibilidad(page, 'decisión incorrecta con su explicación y los iconos de la escena');
  for (const n of [/frotarle el centro/, /mirar el pecho/]) await page.getByRole('button', { name: n }).click();
  await expect(page.locator('#paso-titulo')).toHaveText('Resumen: Evaluación');
  await revisarAccesibilidad(page, 'resumen de la fase');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: /^Llamar al 9-1-1 y poner/ }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await revisarAccesibilidad(page, 'demostración de naloxona');
  await page.getByRole('button', { name: 'Omitir demostración' }).click();
  await page.getByRole('button', { name: /^Pulgar en el émbolo/ }).click();
  await revisarAccesibilidad(page, 'práctica de naloxona');
  await page.getByRole('button', { name: 'Siguiente' }).click();
  // Hasta la conversación
  for (let i = 0; i < 60 && !(await page.locator('.dialogo').count()); i++) {
    const t = await page.locator('main button').allInnerTexts();
    const re = [/^Nada: viene/, /^Siguiente$/, /^Introduzco/, /^Dar la naloxona$/, /otra dosis/, /inclinarle la cabeza/, /respiraciones de rescate/, /^Ponerla de lado, con/, /limpiarle la boca/, /^Quedarte a su lado/, /Seguir ayudándole/, /^Continuar$/]
      .find((r) => t.some((x) => r.test(x.trim())));
    if (!re) throw new Error(t.join(' / '));
    await page.locator('main button').filter({ hasText: re }).first().click();
  }
  await revisarAccesibilidad(page, 'conversación al despertar');
  await jugarHastaInforme(page);
  await revisarAccesibilidad(page, 'informe final');
  expect(errores).toEqual([]);
});

test('todo el caso 1 se puede hacer solo con teclado y el foco va al título de cada paso', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('arbol.html');
  await teclado(page, /^Jugar$/);
  expect(await focoEnTitulo(page)).toBe('¿Ver el tutorial primero?');
  await teclado(page, /^Escoger escenario$/);
  expect(await focoEnTitulo(page)).toBe('Escenarios');
  await teclado(page, /^Fentanilo/);
  expect(await focoEnTitulo(page)).toBe('Escoge el modo');
  await teclado(page, /^Comenzar$/);
  expect(await focoEnTitulo(page)).toBe('Antes de empezar');
  const PREF = [/^Omitir demostración$/, /^(Siguiente|Dar la naloxona|Usar un dispositivo nuevo|Seguir|Continuar)$/,
    /^Pulgar en el émbolo|^Nada: viene|^Introduzco|Hablarle bajo|Eso que sientes|Te entiendo|Estás a salvo/,
    /otra dosis/, /inclinarle la cabeza/, /respiraciones de rescate/, /^Ponerla de lado, con/, /limpiarle la boca/, /^Quedarte a su lado/,
    /hasta que llegue la ambulancia/, /^Llamar al 9-1-1 y poner/, /frotarle el centro/, /mirar el pecho/, /Mirar rápido/, /Seguir ayudándole/];
  let titulos = 0;
  for (let i = 0; i < 90 && !(await page.locator('.informe').count()); i++) {
    const textos = (await page.locator('main button').allInnerTexts()).map((x) => x.trim());
    const re = PREF.find((r) => textos.some((x) => r.test(x)));
    if (!re) throw new Error(`Sin opción: ${textos.join(' / ')}`);
    const objetivo = textos.find((x) => re.test(x)) as string;
    await teclado(page, new RegExp(`^${objetivo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
    const foco = await focoEnTitulo(page);
    if (!foco.startsWith('(foco')) titulos++;
    // El foco nunca se pierde en el cuerpo de la página.
    expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY');
  }
  await expect(page.locator('.informe h2')).toBeFocused();
  expect(titulos).toBeGreaterThan(10);
  expect(errores).toEqual([]);
});

test('menú: tutorial, controles y repaso de la naloxona vuelven al menú', async ({ page }) => {
  await page.goto('arbol.html');
  await page.getByRole('button', { name: 'Tutorial' }).click();
  await expect(page.locator('#pantalla-titulo')).toHaveText('Tutorial');
  await expect(page.locator('.tutorial li')).toHaveCount(5);
  await page.getByRole('button', { name: 'Menú principal' }).click();
  await page.getByRole('button', { name: 'Cómo usar la naloxona' }).click();
  await expect(page.getByText('Paso 1 de 10')).toBeVisible();
  await page.getByRole('button', { name: 'Omitir demostración' }).click();
  await expect(page.getByRole('button', { name: 'Jugar' })).toBeVisible();
  // Los cuatro escenarios con su miniatura; después de ver el tutorial ya no se pregunta por él.
  await page.getByRole('button', { name: 'Tutorial' }).click();
  await page.getByRole('button', { name: 'Escoger escenario' }).click();
  await expect(page.locator('.escenario img')).toHaveCount(4);
  await page.getByRole('button', { name: 'Menú principal' }).click();
  await page.getByRole('button', { name: 'Jugar' }).click();
  await expect(page.locator('#pantalla-titulo')).toHaveText('Escenarios');
});

test('escena 3D: los iconos sobre la persona escogen la opción y la naloxona se ve', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('arbol.html');
  await entrar(page);
  for (const n of ['Continuar', 'Continuar']) await page.getByRole('button', { name: n }).click();
  await page.getByRole('button', { name: /Mirar rápido/ }).click();
  // Tres opciones, tres iconos; el de la mano en el pecho es "llamarla fuerte y frotarle el pecho".
  await expect(page.locator('.marca')).toHaveCount(3);
  const mano = page.locator('.marca[title^="Llamar a la persona fuerte"]');
  await expect(mano).toBeVisible();
  // Los iconos no se enciman: quedan dentro de la escena y separados entre sí.
  const cajas = await page.locator('.marca').evaluateAll((ms) => ms.map((m) => { const r = m.getBoundingClientRect(); return { x: r.x, y: r.y }; }));
  for (let a = 0; a < cajas.length; a++) for (let b = a + 1; b < cajas.length; b++) {
    const p = cajas[a] as { x: number; y: number }, q = cajas[b] as { x: number; y: number };
    expect(Math.abs(p.x - q.x) >= 44 || Math.abs(p.y - q.y) >= 44, 'iconos separados').toBe(true);
  }
  await mano.click();
  await expect(page.locator('#paso-titulo')).toHaveText('No responde. ¿Qué revisas ahora?');
  // Los iconos repiten la lista: no entran en el orden de Tab ni los anuncia el lector de pantalla.
  expect(await page.locator('.marca').evaluateAll((ms) => ms.every((m) => m.getAttribute('aria-hidden') === 'true' && (m as HTMLElement).tabIndex === -1))).toBe(true);
  await page.getByRole('button', { name: /mirar el pecho/ }).click();
  for (const n of ['Continuar', /^Llamar al 9-1-1 y poner/, 'Continuar', 'Omitir demostración', /^Pulgar en el émbolo/, 'Siguiente', /^Nada: viene/, 'Siguiente', /^Introduzco/, 'Dar la naloxona'])
    await page.getByRole('button', { name: n }).click();
  await expect(page.locator('.estado')).toContainText('Te quedan 1 de 2 dispositivos');
  await page.waitForTimeout(5500); // la animación de la dosis termina y la cámara vuelve
  expect(errores).toEqual([]);
});

test('modo sin guía: sin pistas ni explicación inmediata; llegan en el resumen de la fase', async ({ page }) => {
  await page.goto('arbol.html');
  await entrar(page, /^Fentanilo/, /Modo sin guía/);
  for (const n of ['Continuar', 'Continuar']) await page.getByRole('button', { name: n }).click();
  await page.getByRole('button', { name: /Mirar rápido/ }).click();
  await expect(page.locator('.pista')).toHaveCount(0);
  await page.getByRole('button', { name: /Echarle agua/ }).click();
  await expect(page.locator('.ultimo .feedback')).toHaveCount(0);
  for (const n of [/frotarle el centro/, /mirar el pecho/]) await page.getByRole('button', { name: n }).click();
  await expect(page.locator('#paso-titulo')).toHaveText('Resumen: Evaluación');
  await expect(page.locator('.paso .checklist li')).toHaveCount(4);
  await expect(page.locator('.paso .checklist .mark.no')).toHaveCount(1);
});

test('modo guiado: da una pista y explica cada decisión', async ({ page }) => {
  await page.goto('arbol.html');
  await entrar(page);
  for (const n of ['Continuar', 'Continuar']) await page.getByRole('button', { name: n }).click();
  await page.getByRole('button', { name: /Mirar rápido/ }).click();
  await expect(page.locator('.pista')).toContainText('Comprueba primero si responde');
  await expect(page.locator('.ultimo .feedback')).toContainText('Tu decisión');
});

test('reiniciar el caso vuelve al principio con el tiempo en cero', async ({ page }) => {
  await page.goto('arbol.html');
  await entrar(page);
  for (const n of ['Continuar', 'Continuar']) await page.getByRole('button', { name: n }).click();
  await page.getByRole('button', { name: /Mirar rápido/ }).click();
  await page.getByRole('button', { name: /Dejar que "duerma la nota"/ }).click();
  await expect(page.locator('.estado')).not.toContainText('Tiempo: 00:00');
  await page.getByRole('button', { name: 'Reiniciar el caso' }).click();
  await expect(page.locator('#paso-titulo')).toHaveText('Antes de empezar');
  await expect(page.locator('.estado')).toContainText('Tiempo: 00:00');
});

test('idioma: en producción no se ofrece el inglés mientras su traducción no esté aprobada', async ({ page }) => {
  await page.goto('arbol.html');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.getByLabel('Idioma')).toHaveCount(0);
});

test('movimiento reducido: sin transiciones ni iconos que laten', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('arbol.html');
  await entrar(page);
  const dur = await page.evaluate(() => getComputedStyle(document.querySelector('.btn') as Element).transitionDuration);
  expect(dur).toBe('0s');
  for (const n of ['Continuar', 'Continuar']) await page.getByRole('button', { name: n }).click();
  await page.getByRole('button', { name: /Mirar rápido/ }).click();
  await expect(page.locator('.marca').first()).toBeVisible();
  expect(await page.locator('.marca').first().evaluate((m) => getComputedStyle(m).animationName)).toBe('none');
});

test('se puede usar dentro de un iframe y avisa su altura a la página que lo contiene', async ({ page, baseURL }) => {
  const errores = vigilarConsola(page);
  // Página anfitriona de prueba (como la de otro sitio que incrusta el simulador), servida por la prueba.
  await page.route(`${baseURL}anfitrion-prueba.html`, (r) => r.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Anfitrión</title></head><body>
      <h1>Página de prueba</h1>
      <iframe src="arbol.html" title="Simulador de respuesta a sobredosis"
        sandbox="allow-scripts allow-same-origin allow-popups" style="width:900px;height:700px;border:0"></iframe>
      <script>window.alturas = []; addEventListener('message', (e) => { if (e.data && e.data.tipo === 'dspr-simulador-altura') alturas.push(e.data.altura); });</script>
      </body></html>`,
  }));
  await page.goto('anfitrion-prueba.html');
  const f = page.frameLocator('iframe');
  await entrar(f);
  await f.getByRole('button', { name: 'Continuar' }).click();
  await expect(f.locator('#paso-titulo')).toHaveText('Esto es lo que encuentras');
  await expect(f.locator('.escena3d canvas')).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as unknown as { alturas: number[] }).alturas.length)).toBeGreaterThan(0);
  expect(errores).toEqual([]);
});
````

---

## Archivo: `e2e/clasico.spec.ts`

````ts
// Simulador clásico en el build web: carga el modelo del caso aparte y, si falla, sigue con el maniquí.
import { expect, test } from '@playwright/test';
import { vigilarConsola } from './util';

test('carga el modelo GLB del caso como archivo aparte, sin errores (con la política de seguridad)', async ({ page }) => {
  const errores = vigilarConsola(page);
  const glb: string[] = [];
  page.on('request', (r) => { if (r.url().endsWith('.glb')) glb.push(r.url()); });
  await page.goto('index.html');
  expect(glb).toEqual([]); // nada se baja antes de escoger el caso
  await page.locator('#case-pastillas').click();
  await page.getByRole('button', { name: 'Comenzar' }).click();
  await expect(page.locator('#stage canvas')).toBeVisible();
  await expect.poll(() => glb.length).toBeGreaterThan(0);
  await page.waitForTimeout(2000);
  expect(errores).toEqual([]);
});

test('si el modelo 3D no carga, sigue con el maniquí y la simulación funciona', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.route('**/*.glb', (r) => r.abort());
  await page.goto('index.html');
  await page.locator('#case-fentanilo').click();
  await page.getByRole('button', { name: 'Comenzar' }).click();
  await page.locator('#act-call').click();
  await expect(page.locator('#ems')).not.toHaveText('Sin llamar');
  // Solo se permiten los avisos de la descarga cancelada a propósito.
  expect(errores.filter((e) => !/Failed to load resource|ERR_FAILED/.test(e))).toEqual([]);
});
````

---

## Archivo: `e2e/movil.spec.ts`

````ts
// Teléfono (400 px): el caso completo sin desplazamiento horizontal y con objetivos táctiles grandes.
import { expect, test } from '@playwright/test';
import { jugarHastaInforme, vigilarConsola } from './util';

const sinScrollLateral = async (page: import('@playwright/test').Page, donde: string) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth), donde).toBeLessThanOrEqual(400);

test('caso 2 completo a 400 px', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('arbol.html');
  await sinScrollLateral(page, 'menú');
  await page.getByRole('button', { name: 'Jugar' }).click();
  await page.getByRole('button', { name: 'Escoger escenario' }).click();
  await sinScrollLateral(page, 'escenarios');
  await page.getByRole('button', { name: /^Pastilla falsa/ }).click();
  await sinScrollLateral(page, 'modo y perfil');
  await page.getByRole('button', { name: 'Comenzar' }).click();
  await sinScrollLateral(page, 'aviso');
  for (const n of ['Continuar', 'Continuar']) await page.getByRole('button', { name: n }).click();
  for (const n of [/Mirar rápido/, /frotarle el centro/, /mirar el pecho/, 'Continuar', /^Llamar al 9-1-1 y poner/]) await page.getByRole('button', { name: n }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await sinScrollLateral(page, 'demostración');
  // La escena 3D cabe en la pantalla, encima de las opciones.
  const escena = await page.locator('.escena3d').boundingBox();
  expect(escena && escena.x >= 0 && escena.x + escena.width <= 400).toBe(true);
  // Botones de al menos 44 px de alto (WCAG 2.2 pide 24 px como mínimo), incluidos los de la escena.
  const altos = await page.locator('main button').evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect().height));
  expect(Math.min(...altos)).toBeGreaterThanOrEqual(44);
  await jugarHastaInforme(page);
  await sinScrollLateral(page, 'informe');
  expect(errores).toEqual([]);
});
````

---

## Archivo: `e2e/sin-webgl.spec.ts`

````ts
// Navegador sin WebGL: el simulador con árbol no lo necesita; el clásico sigue funcionando sin la escena 3D.
import { expect, test } from '@playwright/test';
import { entrar, jugarHastaInforme } from './util';

test('árbol: funciona completo sin WebGL', async ({ page }) => {
  await page.goto('arbol.html');
  expect(await page.evaluate(() => !!document.createElement('canvas').getContext('webgl'))).toBe(false);
  await entrar(page);
  // Sin WebGL no hay escena 3D ni iconos: queda la lista de opciones, que es la equivalente accesible.
  await expect(page.locator('.escena3d')).toHaveCount(0);
  await expect(page.locator('#paso-titulo')).toHaveText('Antes de empezar');
  await jugarHastaInforme(page);
  await expect(page.locator('.informe h2')).toHaveText('Resultado de tu intervención');
});

test('clásico: sin WebGL avisa y la simulación sigue con signos y gráficas', async ({ page }) => {
  await page.goto('index.html');
  await page.locator('#case-fentanilo').click();
  await page.getByRole('button', { name: 'Comenzar' }).click();
  await expect(page.locator('#no3d')).toBeVisible();
  await page.locator('#act-call').click();
  await expect(page.locator('#ems')).not.toHaveText('Sin llamar');
});
````

---

## Archivo: `e2e/util.ts`

````ts
// Utilidades de las pruebas de interfaz.
import AxeBuilder from '@axe-core/playwright';
import { expect } from '@playwright/test';
import type { FrameLocator, Page } from '@playwright/test';

/** Del menú a la simulación: Jugar → Escoger escenario → tarjeta del caso → (modo) → Comenzar. */
export async function entrar(raiz: Page | FrameLocator, caso: RegExp = /^Fentanilo/, modo?: RegExp): Promise<void> {
  await raiz.getByRole('button', { name: 'Jugar' }).click();
  await raiz.getByRole('button', { name: 'Escoger escenario' }).click();
  await raiz.getByRole('button', { name: caso }).click();
  if (modo) await raiz.getByLabel(modo).check();
  await raiz.getByRole('button', { name: 'Comenzar' }).click();
}

/** Errores de la consola (incluidas violaciones de la política de seguridad). */
export function vigilarConsola(page: Page): string[] {
  const errores: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  page.on('pageerror', (e) => errores.push(e.message));
  return errores;
}

/** axe-core con las reglas de WCAG 2.0, 2.1 y 2.2, niveles A y AA. */
export async function revisarAccesibilidad(page: Page, donde: string): Promise<void> {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const resumen = r.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`);
  expect(resumen, `axe en ${donde}`).toEqual([]);
}

/** Solo con teclado: Tab hasta el botón (o control) cuyo texto coincida y Enter (o Espacio en radios). */
export async function teclado(page: Page, texto: RegExp, max = 60): Promise<void> {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    const enfocado = await page.evaluate(() => {
      const e = document.activeElement as HTMLElement | null;
      if (!e) return { texto: '', tipo: '' };
      const label = e.closest('label');
      return { texto: (label?.innerText ?? e.innerText ?? '').trim(), tipo: (e as HTMLInputElement).type ?? e.tagName };
    });
    if (texto.test(enfocado.texto)) {
      await page.keyboard.press(enfocado.tipo === 'radio' || enfocado.tipo === 'checkbox' ? 'Space' : 'Enter');
      return;
    }
  }
  throw new Error(`No se llegó con Tab a: ${texto}`);
}

/** El foco quedó en el título del paso (lo anuncia el lector de pantalla). */
export async function focoEnTitulo(page: Page): Promise<string> {
  return page.evaluate(() => {
    const e = document.activeElement;
    return e && /^H[1-4]$/.test(e.tagName) ? (e.textContent ?? '') : `(foco en ${e?.tagName})`;
  });
}

/** Juega con clics hasta el informe, escogiendo las respuestas correctas. */
export async function jugarHastaInforme(page: Page): Promise<void> {
  const PREF = [/otra dosis/, /^Empezar la RCP/, /RCP de inmediato/, /inclinarle la cabeza/, /respiraciones de rescate/, /Mantenerle la barbilla/,
    /^Ponerla de lado, con/, /limpiarle la boca/, /^Quedarte a su lado/, /hasta que llegue la ambulancia/, /^Llamar al 9-1-1 y poner/, /^Llamar al 9-1-1 en altavoz$/,
    /frotarle el centro/, /mirar el pecho/, /Mirar rápido/, /Seguir ayudándole/, /naloxona rápido/];
  const BUENAS = /^Pulgar en el émbolo|^Nada: viene|^Introduzco|Hablarle bajo|Eso que sientes|Te entiendo|Don Ramón, mire|Eso es por el medicamento|No es molestia|Estás a salvo|Es normal sentirse/;
  for (let i = 0; i < 80; i++) {
    if (await page.locator('.informe').count()) return;
    const botones = page.locator('main button');
    const textos = await botones.allInnerTexts();
    const pick = (re: RegExp) => textos.findIndex((t) => re.test(t.trim()));
    let k = pick(/^Omitir demostración$/);
    if (k < 0) k = pick(/^(Siguiente|Dar la naloxona|Usar un dispositivo nuevo|Seguir|Continuar)$/);
    if (k < 0) k = pick(BUENAS);
    if (k < 0) for (const re of PREF) { k = pick(re); if (k >= 0) break; }
    if (k < 0) throw new Error(`Sin opción conocida: ${textos.join(' / ')}`);
    await botones.nth(k).click();
  }
  throw new Error('No llegó al informe');
}
````

---

## Archivo: `eslint.config.js`

````js
// ESLint: reglas recomendadas para el código nuevo en TypeScript (con React Hooks) y para el JavaScript clásico.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['dist/**', 'dist-arbol/**', 'dist-web/**', 'test-results/**', 'playwright-report/**', 'node_modules/**', 'prototipo/**', 'blender/**', 'modelos/**'] },
  {
    files: ['e2e/**/*.ts', 'playwright.config.ts'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...globals.node, ...globals.browser } },
  },
  {
    files: ['src/**/*.js', 'scripts/**/*.js', '*.config.js'],
    extends: [js.configs.recommended],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...globals.browser, ...globals.node } },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    plugins: { 'react-hooks': reactHooks },
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: globals.browser },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
);
````

---

## Archivo: `index.html`

````html
<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Simulador de Respuesta a Sobredosis</title>
<link rel="icon" href="data:,">
<meta name="description" content="Simulador educativo de respuesta a sobredosis por opioides. División de Salud Pública para la Prevención de Sobredosis por Sustancias Psicoactivas, Departamento de Salud de Puerto Rico.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600;700&family=Poppins:wght@400;500;600;700&display=swap">
</head>
<body>
<!-- Solo se ve si src/main.js no cargó (este archivo abierto con doble clic). styles.css lo oculta. -->
<div id="src-warning" style="background:#e5bc44;color:#1C2854;font:600 16px/1.4 Poppins,sans-serif;padding:14px 16px;text-align:center">
  Este es el archivo fuente del simulador y no funciona con doble clic.
  Abre <b>dist/index.html</b>, el archivo para compartir, o corre <b>npm run dev</b>.
</div>
<header class="band gut">
  <div class="wrap">
    <img src="./src/assets/logo_blanco.webp" alt="Departamento de Salud, Gobierno de Puerto Rico" width="124" height="54">
    <div class="div-name"><small>Programa de opioides y sustancias</small>División de Salud Pública para la Prevención de Sobredosis por Sustancias Psicoactivas</div>
  </div>
</header>

<main class="wrap gut">

<!-- ================= INICIO ================= -->
<section id="screen-intro">
  <div class="hero">
    <div class="hero-text">
      <span class="eyebrow">Simulador de respuesta a sobredosis</span>
      <h1>Identifica, actúa y salva una vida</h1>
      <p class="lead">Encuentras a una persona que no responde. Tú decides qué hacer y en qué orden. Cada decisión cambia lo que le pasa a su cuerpo, segundo a segundo. Al final verás el resultado, la gráfica de su oxígeno y qué pudiste hacer distinto.</p>
    </div>
    <div class="panel">
      <h3>Tríada de la sobredosis por opioides</h3>
      <div class="triad">
        <div><svg viewBox="0 0 52 40" width="52" height="40"><path d="M3 20 Q26 -2 49 20 Q26 42 3 20Z" fill="#fff" stroke="#1C2854" stroke-width="2.5"/><circle cx="26" cy="20" r="9" fill="#6b4a2f"/><circle cx="26" cy="20" r="2" fill="#111"/></svg>Pupilas contraídas o pequeñas</div>
        <div><svg viewBox="0 0 52 40" width="52" height="40"><path d="M26 6 V20 M26 20 Q18 14 12 18 Q6 26 9 34 Q14 37 20 33 Q24 30 24 22 M26 20 Q34 14 40 18 Q46 26 43 34 Q38 37 32 33 Q28 30 28 22" fill="none" stroke="#1C2854" stroke-width="2.5" stroke-linecap="round"/></svg>Problemas para respirar</div>
        <div><svg viewBox="0 0 52 40" width="52" height="40"><circle cx="10" cy="28" r="6" fill="#1C2854"/><rect x="17" y="24" width="30" height="9" rx="4.5" fill="#1C2854"/><text x="34" y="16" font-size="12" font-weight="700" fill="#e5bc44" font-family="Poppins, sans-serif">Z z</text></svg>No responde</div>
      </div>
      <p class="triad-cap">Otros síntomas: uñas y labios violeta, piel fría y cuerpo flojo.</p>
    </div>
  </div>

  <div class="intro-grid">
    <div class="agroup">
      <h3>1. Escoge el caso</h3>
      <div class="cases" id="cases"></div>
    </div>
    <div class="agroup">
      <h3>2. Ajustes</h3>
      <div class="settings">
        <label class="toggle"><input type="checkbox" id="opt-realtime">
          <span><b>Tiempo real</b><small>El reloj sigue corriendo mientras piensas. Apagado, el reloj se detiene entre decisiones.</small></span></label>
        <label class="toggle"><input type="checkbox" id="opt-o2" checked>
          <span><b>Mostrar oxígeno y gráficas</b><small>Ayuda de adiestramiento. En la vida real no puedes ver el oxígeno.</small></span></label>
      </div>
    </div>
    <div class="row">
      <button class="btn primary" id="btn-start" disabled>Comenzar</button>
      <span class="note" id="start-hint">Escoge un caso para comenzar.</span>
    </div>

    <div class="division" id="division-intro"></div>

    <p class="note">Basado en los materiales educativos del Departamento de Salud (cápsula "Administración correcta de la naloxona", afiche "Identifica, actúa y salva una vida" y folleto de naloxona) y en las guías de SAMHSA, la American Heart Association y los CDC. Los tiempos y signos están simplificados para el adiestramiento. No sustituye un curso certificado de RCP. En una emergencia real, llama al 9-1-1.</p>
  </div>
</section>

<!-- ================= SIMULACIÓN ================= -->
<section id="screen-sim" hidden>
  <div class="topbar">
    <div>
      <span class="eyebrow" id="sim-tag">Caso</span>
      <h2 id="sim-title">—</h2>
    </div>
    <div class="clocks">
      <div class="clock"><span class="lbl">Tiempo transcurrido</span><span class="val" id="clk">00:00</span></div>
      <div class="clock"><span class="lbl">Ambulancia</span><span class="val off" id="ems">Sin llamar</span></div>
    </div>
  </div>

  <div class="grid">
    <div class="panel">
      <div class="stage" id="stage">
        <span class="chip place" id="scene-caption">—</span>
        <div class="cams">
          <button type="button" id="cam-wide" aria-pressed="true">Vista general</button>
          <button type="button" id="cam-face" aria-pressed="false">Cara</button>
        </div>
        <span class="chip doing" id="doing" hidden></span>
        <div class="alarm" id="alarm"></div>
      </div>
      <div class="charts" id="live-charts">
        <div class="chart"><div class="ttl"><b>Oxígeno en sangre (%)</b><span>Zona de peligro bajo 85 %</span></div><svg id="ch-o2"></svg></div>
        <div class="chart"><div class="ttl"><b>Respiraciones por minuto</b><span>Normal: 12 a 20</span></div><svg id="ch-rr"></svg></div>
      </div>
      <h3>Lo que pasa</h3>
      <div class="feed" id="feed" aria-live="polite"></div>
    </div>

    <div class="panel">
      <div class="agroup">
        <h3>Lo que observas</h3>
        <div class="signs">
          <div class="sign"><span class="k">Pupilas<span class="triad-tag">TRÍADA</span></span><span class="v unknown" id="s-pupil">Sin evaluar</span></div>
          <div class="sign"><span class="k">Respiración<span class="triad-tag">TRÍADA</span></span><span class="v unknown" id="s-breath">Sin evaluar</span></div>
          <div class="sign"><span class="k">¿Responde?<span class="triad-tag">TRÍADA</span></span><span class="v unknown" id="s-resp">Sin evaluar</span></div>
          <div class="sign"><span class="k">Labios y uñas</span><span class="v" id="s-color">—</span></div>
          <div class="sign"><span class="k">Piel y cuerpo</span><span class="v" id="s-body">—</span></div>
          <div class="sign"><span class="k">Sonidos</span><span class="v" id="s-sound">—</span></div>
          <div class="sign"><span class="k">Posición</span><span class="v" id="s-pos">Boca arriba</span></div>
        </div>
      </div>
      <div class="o2" id="o2box">
        <div class="r"><span>Oxígeno en sangre (solo adiestramiento)</span><span class="num" id="o2num">—</span></div>
        <div class="track"><div class="fill" id="o2fill"></div><div class="danger"></div></div>
      </div>
      <div class="kit">Tu kit de naloxona (Narcan 4 mg nasal): <span class="dose" id="dose1"></span><span class="dose" id="dose2"></span></div>
      <div class="progress"><i id="prog"></i></div>
      <div class="actions" id="actions"></div>
    </div>
  </div>
</section>

<!-- ================= RESULTADO ================= -->
<section id="screen-result" class="result" hidden></section>

</main>

<footer class="wrap gut">
  <img src="./src/assets/logo_color.webp" alt="Departamento de Salud, Gobierno de Puerto Rico" width="133" height="58">
  <p>División de Salud Pública para la Prevención de Sobredosis por Sustancias Psicoactivas · opioides@salud.pr.gov · www.salud.pr.gov/opioides · Herramienta educativa; en una emergencia llama al 9-1-1.</p>
</footer>

<div class="modal" id="modal" hidden><div class="card" id="modal-card"></div></div>

<script type="module" src="./src/main.js"></script>
</body>
</html>
````

---

## Archivo: `playwright.config.ts`

````ts
// Pruebas de interfaz (Playwright + axe-core) sobre el build web (dist-web/). `npm run test:e2e` construye y prueba.
// Usan el Microsoft Edge instalado (channel 'msedge'): no hace falta bajar los navegadores de Playwright.
import { defineConfig, devices } from '@playwright/test';

const PUERTO = 4180;

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  fullyParallel: true,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PUERTO}/`, channel: 'msedge', trace: 'off' },
  webServer: {
    command: `node node_modules/vite/bin/vite.js preview --config vite.web.config.js --port ${PUERTO} --strictPort`,
    url: `http://localhost:${PUERTO}/arbol.html`,
    reuseExistingServer: true,
    timeout: 60_000,
  },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Edge'], channel: 'msedge' }, testIgnore: /sin-webgl|movil/ },
    { name: 'telefono', use: { channel: 'msedge', viewport: { width: 400, height: 800 }, isMobile: false, hasTouch: true }, testMatch: /movil/ },
    { name: 'sin-webgl', use: { channel: 'msedge', launchOptions: { args: ['--disable-webgl', '--disable-3d-apis'] } }, testMatch: /sin-webgl/ },
  ],
});
````

---

## Archivo: `scripts/calibrar.js`

````js
// Imprime los desenlaces de calibración con el mismo formato que el test.js de la v2.
// Uso: npm run calibrar
import { SCENARIOS, run, line } from '../src/escenarios.js';

let group = null;
for (const sc of SCENARIOS) {
  if (sc.caseId !== group) { group = sc.caseId; console.log('--', group); }
  console.log(line(run(sc.caseId, sc.plan, sc.verbose ? console.log : null)));
}
````

---

## Archivo: `scripts/comprimir.js`

````js
// Comprime la geometría de modelos/persona_*.glb y modelos/escenario_*.glb con meshopt (EXT_meshopt_compression).
// Uso: npm run comprimir   (después de regenerar personas o escenarios en Blender)
//
// Cuantiza posiciones, normales, UV, pesos, colores de vértice y claves de forma, y las comprime. No toca las texturas
// (ya son WebP) ni los nombres de nodos, huesos, materiales y claves de forma, que scene.js necesita.
// No usa prune(): borraría el COLOR_0 (máscaras de cianosis) porque ningún material lo usa.
// Los archivos que ya están comprimidos se saltan, para no cuantizar dos veces.
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const dir = 'modelos';
const kb = (b) => Math.round(b / 1024);
let total0 = 0, total1 = 0;
for (const f of readdirSync(dir).filter((x) => /^(persona_|escenario_).+\.glb$/.test(x))) {
  const ruta = join(dir, f), antes = statSync(ruta).size;
  const doc = await io.read(ruta);
  if (doc.getRoot().listExtensionsUsed().some((e) => e.extensionName === 'EXT_meshopt_compression')) {
    console.log(f.padEnd(26), 'ya comprimido', kb(antes), 'KB');
    continue;
  }
  await doc.transform(dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(ruta, doc);
  const despues = statSync(ruta).size;
  total0 += antes; total1 += despues;
  console.log(f.padEnd(26), kb(antes), 'KB ->', kb(despues), 'KB');
}
if (total0) console.log('total', kb(total0), 'KB ->', kb(total1), 'KB');
````

---

## Archivo: `src/ambiente.js`

````js
// ================= Ambiente: superficies, escenarios, sombra de contacto y vómito =================
// Todo se genera en el navegador, sin archivos de imagen: cada superficie tiene mapa de color, de relieve
// (normal) y de rugosidad, para que los pisos y paredes reflejen la luz como material real.
import * as THREE from 'three';

// ---------- Ruido ----------
function hash(x, y, s) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// Ruido de valor periódico (período p celdas) para que las texturas se repitan sin costura.
function vnoise(x, y, p, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = (i) => ((i % p) + p) % p;
  const a = hash(w(xi), w(yi), s), b = hash(w(xi + 1), w(yi), s), c = hash(w(xi), w(yi + 1), s), d = hash(w(xi + 1), w(yi + 1), s);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}
// Ruido fractal con u, v en [0, 1) y f celdas en la primera octava.
function fbm(u, v, f, s, oct = 3) {
  let a = 0, amp = 0.5, n = 0;
  for (let o = 0; o < oct; o++) { a += amp * vnoise(u * f, v * f, f, s + o * 17); n += amp; amp *= 0.5; f *= 2; }
  return a / n;
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
function hsl(h, s, l) {
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

// ---------- Superficies ----------
// fn(u, v, o) llena o.c (color sRGB 0-255), o.h (altura 0-1) y o.r (rugosidad 0-1). Se guardan en caché.
const cache = {};
function surface(key, size, fn, bump = 2.5) {
  if (cache[key]) return cache[key];
  const n = size * size, col = new Uint8Array(n * 4), rough = new Uint8Array(n * 4), nor = new Uint8Array(n * 4), h = new Float32Array(n);
  const o = { c: [0, 0, 0], h: 0, r: 1 };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    fn(x / size, y / size, o);
    const i = y * size + x;
    col[i * 4] = o.c[0]; col[i * 4 + 1] = o.c[1]; col[i * 4 + 2] = o.c[2]; col[i * 4 + 3] = 255;
    rough[i * 4 + 1] = o.r * 255; rough[i * 4 + 3] = 255; // three lee la rugosidad del canal verde
    h[i] = o.h;
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const at = (xx, yy) => h[((yy + size) % size) * size + ((xx + size) % size)];
    let nx = (at(x - 1, y) - at(x + 1, y)) * bump, ny = (at(x, y - 1) - at(x, y + 1)) * bump;
    const l = Math.hypot(nx, ny, 1), i = (y * size + x) * 4;
    nor[i] = (nx / l * 0.5 + 0.5) * 255; nor[i + 1] = (ny / l * 0.5 + 0.5) * 255; nor[i + 2] = (1 / l * 0.5 + 0.5) * 255; nor[i + 3] = 255;
  }
  const tex = (data, srgb) => {
    const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8;
    t.needsUpdate = true; return t;
  };
  return (cache[key] = { map: tex(col, true), normalMap: tex(nor, false), roughnessMap: tex(rough, false) });
}

// Losas con junta: n × n por textura.
function tiles(base, junta, n = 4) {
  const b = rgb(base), j = rgb(junta);
  return surface('tiles' + base + n, 512, (u, v, o) => {
    const gu = u * n, gv = v * n, iu = Math.floor(gu), iv = Math.floor(gv), fu = gu - iu, fv = gv - iv;
    const e = Math.min(fu, 1 - fu, fv, 1 - fv), t = smooth(0.012, 0.03, e);
    const k = 1 + (hash(iu, iv, 7) - 0.5) * 0.06 + (fbm(u, v, 8, 3) - 0.5) * 0.05, kj = 0.85 + 0.3 * fbm(u, v, 32, 5);
    for (let c = 0; c < 3; c++) o.c[c] = b[c] * k * t + j[c] * kj * (1 - t);
    o.h = smooth(0.012, 0.05, e) * 0.9 + fbm(u, v, 64, 9) * 0.05;
    o.r = 0.14 + 0.08 * fbm(u, v, 16, 11) + (1 - t) * 0.75;
  }, 3);
}
// Madera: n tablas a lo ancho, juntas escalonadas y veta que sigue la tabla.
function wood(tono, luz, n = 8) {
  return surface('wood' + tono + luz + n, 512, (u, v, o) => {
    const pu = u * n, ip = Math.floor(pu), fu = pu - ip;
    const lv = v * 2 + hash(ip, 0, 11), ib = Math.floor(lv), fv = lv - ib, id = hash(ip, ib, 13);
    const veta = 0.5 + 0.5 * Math.sin(2 * Math.PI * (u * n * 12 + fbm(u, v, 6, 21 + ip) * 3 + id * 5));
    const nudo = fbm(u, v, 16, 31);
    const junta = (fu < 0.025 || fu > 0.975 || fv < 0.006) ? 1 : 0;
    const c = hsl(tono + id * 6, 0.42, luz + (id - 0.5) * 0.1 - veta * 0.05 - (nudo > 0.72 ? 0.06 : 0));
    o.c[0] = c[0] * (1 - junta * 0.6); o.c[1] = c[1] * (1 - junta * 0.6); o.c[2] = c[2] * (1 - junta * 0.6);
    o.h = junta ? 0 : 0.9 - veta * 0.12;
    o.r = 0.42 + veta * 0.12 + junta * 0.4;
  }, 2.5);
}
// Concreto con manchas, puntos y una junta de dilatación.
function concrete() {
  return surface('concrete', 512, (u, v, o) => {
    let g = 0.56 + (fbm(u, v, 4, 31) - 0.5) * 0.2 + (fbm(u, v, 32, 41) - 0.5) * 0.08;
    if (fbm(u, v, 2, 51) > 0.6) g -= 0.07;
    if (hash(Math.floor(u * 512), Math.floor(v * 512), 3) > 0.985) g -= 0.12;
    const junta = Math.abs(v - 0.5) < 0.004;
    if (junta) g -= 0.18;
    o.c[0] = g * 255; o.c[1] = g * 252; o.c[2] = g * 246;
    o.h = junta ? 0 : 0.6 + fbm(u, v, 64, 61) * 0.4;
    o.r = 0.86 + 0.1 * fbm(u, v, 16, 71);
  }, 2);
}
// Ladrillos: 4 por fila, 8 filas, hiladas alternadas y mortero hundido.
function bricks() {
  const m = rgb('#c4bdb2');
  return surface('bricks', 512, (u, v, o) => {
    const fila = Math.floor(v * 8), x = u * 4 + (fila % 2) * 0.5, col = Math.floor(x), fx = x - col, fy = v * 8 - fila;
    const e = Math.min(fx * 2, (1 - fx) * 2, fy, 1 - fy), t = smooth(0.04, 0.08, e), id = hash(((col % 4) + 4) % 4, fila, 17);
    const c = hsl(10 + id * 12, 0.45 + id * 0.1, 0.34 + id * 0.1 + (fbm(u, v, 32, 19) - 0.5) * 0.08);
    const km = 0.85 + 0.25 * fbm(u, v, 64, 23);
    for (let k = 0; k < 3; k++) o.c[k] = c[k] * t + m[k] * km * (1 - t);
    o.h = smooth(0.04, 0.12, e) * 0.85 + fbm(u, v, 32, 29) * 0.15;
    o.r = 0.9;
  }, 3);
}
// Pared pintada: textura leve de repello.
function plaster(color) {
  const b = rgb(color);
  return surface('plaster' + color, 256, (u, v, o) => {
    const k = 1 + (fbm(u, v, 8, 71) - 0.5) * 0.05 + (fbm(u, v, 64, 81) - 0.5) * 0.04;
    for (let c = 0; c < 3; c++) o.c[c] = b[c] * k;
    o.h = fbm(u, v, 64, 81) * 0.6;
    o.r = 0.82 + 0.1 * fbm(u, v, 16, 91);
  }, 1.2);
}
// Alfombra de rayas con borde, con textura de fibra.
function rug(colores) {
  const cs = colores.map(rgb);
  return surface('rug' + colores.join(), 256, (u, v, o) => {
    const borde = u < 0.06 || u > 0.94 || v < 0.08 || v > 0.92;
    const i = borde ? 0 : 1 + Math.floor(v * 7) % (cs.length - 1);
    const k = 0.85 + 0.3 * vnoise(u * 256, v * 256, 256, 5);
    for (let c = 0; c < 3; c++) o.c[c] = cs[i][c] * k;
    o.h = k - 0.85; o.r = 1;
  }, 1.5);
}

function surf(s, repeat, extra = {}) {
  const m = new THREE.MeshStandardMaterial(Object.assign({ roughness: 1, metalness: 0 }, extra));
  for (const k of ['map', 'normalMap', 'roughnessMap']) { m[k] = s[k].clone(); m[k].repeat.set(...repeat); m[k].needsUpdate = true; }
  return m;
}
function mat(color, rough = 0.75, extra = {}) { return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: 0 }, extra)); }
function mesh(geo, m, parent, pos, scale, rot, sombra = true) {
  const o = new THREE.Mesh(geo, m); o.castShadow = sombra; o.receiveShadow = true;
  if (pos) o.position.set(...pos); if (scale) o.scale.set(...scale); if (rot) o.rotation.set(...rot);
  parent.add(o); return o;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, s = 24, abierto = false) => new THREE.CylinderGeometry(rt, rb, h, s, 1, abierto);

// Sombra suave (degradado) para rincones y para el contacto del cuerpo con el piso.
let _grad = null;
function gradTex() {
  if (_grad) return _grad;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(0.55, 'rgba(0,0,0,0.55)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return (_grad = new THREE.CanvasTexture(c));
}
let _edge = null;
function edgeTex() {
  if (_edge) return _edge;
  const c = document.createElement('canvas'); c.width = 4; c.height = 64;
  const g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 0, 64);
  l.addColorStop(0, 'rgba(0,0,0,1)'); l.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = l; g.fillRect(0, 0, 4, 64);
  return (_edge = new THREE.CanvasTexture(c));
}
// Negro con la transparencia del degradado (canal alfa del canvas).
const shade = (tex, opacity) => new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false, color: 0x000000 });

// Oscurece el encuentro de pared y piso (oclusión aproximada).
function rincon(scene, largo, pos, rotY, enPared) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(largo, 0.45), shade(edgeTex(), 0.32));
  if (enPared) { m.position.set(pos[0], 0.225, pos[2]); m.rotation.set(0, rotY, Math.PI); }
  else { m.position.set(pos[0], 0.002, pos[2]); m.rotation.set(-Math.PI / 2, 0, rotY); }
  m.renderOrder = 1; scene.add(m);
}

// ---------- Escenarios ----------
// Cuarto de 7 × 7 m con pared de fondo en z = -1.75 y pared izquierda en x = -1.45; la persona queda en el centro.
export const ESCENARIOS = {
  fentanilo: { bg: '#b9c6cf', env: 0.25, hemi: [0xf4f7ff, 0x6b6257, 0.34], key: [0xfff4e6, 1.05] },
  pastillas: { bg: '#d2c6b4', env: 0.22, hemi: [0xfff2df, 0x6b5a47, 0.34], key: [0xffe9cc, 1.0] },
  xilazina: { bg: '#8e979e', env: 0.2, hemi: [0xdfe8f2, 0x55504a, 0.32], key: [0xeef3ff, 0.95] },
  tardio: { bg: '#c3cad6', env: 0.22, hemi: [0xf2f4ff, 0x655a50, 0.34], key: [0xfff0dd, 1.0] },
};

export function buildSet(scene, id) {
  scene.background = new THREE.Color(ESCENARIOS[id].bg);
  const wall = (m) => {
    const back = mesh(new THREE.PlaneGeometry(7, 2.6), m, scene, [0, 1.3, -1.75], null, null, false);
    const left = mesh(new THREE.PlaneGeometry(7, 2.6), m, scene, [-1.45, 1.3, 0], null, [0, Math.PI / 2, 0], false);
    return [back, left];
  };
  const floor = (m) => mesh(new THREE.PlaneGeometry(7, 7), m, scene, [0, 0, 0], null, [-Math.PI / 2, 0, 0], false);
  const zocalo = (m) => {
    mesh(box(7, 0.09, 0.02), m, scene, [0, 0.045, -1.74], null, null, false);
    mesh(box(0.02, 0.09, 7), m, scene, [-1.44, 0.045, 0], null, null, false);
  };
  const rincones = () => {
    rincon(scene, 7, [0, 0, -1.52], 0, false); rincon(scene, 7, [-1.22, 0, 0], Math.PI / 2, false);
    rincon(scene, 7, [0, 0, -1.74], 0, true); rincon(scene, 7, [-1.44, 0, 0], Math.PI / 2, true);
  };
  const white = mat('#f7f8f8', 0.12), hidden = new THREE.MeshBasicMaterial({ visible: false }), metal = mat('#c9ced3', 0.18, { metalness: 1 });

  if (id === 'fentanilo') {
    floor(surf(tiles('#d3d9dc', '#8f989e', 4), [6, 6]));
    wall(surf(plaster('#bfd3de'), [5, 2]));
    // Enchapado de losa hasta 1.2 m
    const enchape = surf(tiles('#e8eef1', '#aeb8be', 4), [5.8, 1]);
    mesh(new THREE.PlaneGeometry(7, 1.2), enchape, scene, [0, 0.6, -1.745], null, null, false);
    mesh(new THREE.PlaneGeometry(7, 1.2), enchape, scene, [-1.445, 0.6, 0], null, [0, Math.PI / 2, 0], false);
    mesh(box(7, 0.03, 0.03), white, scene, [0, 1.2, -1.735], null, null, false);
    mesh(box(0.03, 0.03, 7), white, scene, [-1.435, 1.2, 0], null, null, false);
    // Bañera: caja sin tapa por fuera y por dentro (BackSide), con borde
    const tub = new THREE.Group(); tub.position.set(-1.06, 0, -0.6); scene.add(tub);
    mesh(box(0.72, 0.55, 1.6), [white, white, hidden, white, white, white], tub, [0, 0.275, 0]);
    mesh(box(0.6, 0.42, 1.48), [white, white, hidden, white, white, white].map((m) => m === hidden ? m : mat('#eef3f6', 0.1, { side: THREE.BackSide })), tub, [0, 0.34, 0], null, null, false);
    for (const [w, d, x, z] of [[0.72, 0.06, 0, 0.77], [0.72, 0.06, 0, -0.77], [0.06, 1.6, 0.33, 0], [0.06, 1.6, -0.33, 0]]) mesh(box(w, 0.03, d), white, tub, [x, 0.565, z]);
    mesh(cyl(0.012, 0.012, 0.16, 12), metal, tub, [-0.22, 0.64, -0.74]);
    mesh(cyl(0.01, 0.01, 0.12, 12), metal, tub, [-0.22, 0.71, -0.68], null, [Math.PI / 2, 0, 0]);
    mesh(box(0.34, 0.012, 0.5), mat('#e5bc44', 0.95), tub, [0.3, 0.57, 0.35], null, [0, 0, -0.25]); // toalla
    // Inodoro
    const wc = new THREE.Group(); wc.position.set(0.9, 0, -1.42); scene.add(wc);
    mesh(cyl(0.13, 0.16, 0.36), white, wc, [0, 0.18, 0.05]);
    mesh(cyl(0.2, 0.15, 0.06), white, wc, [0, 0.39, 0.07], [1, 1, 1.25]);
    mesh(new THREE.TorusGeometry(0.16, 0.025, 10, 28), white, wc, [0, 0.43, 0.07], [1, 1.25, 1], [Math.PI / 2, 0, 0]);
    mesh(box(0.42, 0.38, 0.17), white, wc, [0, 0.62, -0.2]);
    mesh(box(0.44, 0.03, 0.19), white, wc, [0, 0.82, -0.2]);
    // Lavamanos con gabinete y espejo
    const gabinete = mat('#6f8796', 0.55);
    mesh(box(0.7, 0.8, 0.45), gabinete, scene, [0.05, 0.4, -1.52]);
    for (const x of [-0.12, 0.22]) mesh(box(0.3, 0.66, 0.012), mat('#7d94a3', 0.5), scene, [x, 0.42, -1.292]);
    for (const x of [0.02, 0.08]) mesh(box(0.012, 0.1, 0.02), metal, scene, [x, 0.55, -1.28]);
    mesh(box(0.74, 0.04, 0.49), white, scene, [0.05, 0.82, -1.5]);
    mesh(cyl(0.012, 0.012, 0.14, 12), metal, scene, [0.05, 0.9, -1.66]);
    mesh(box(0.62, 0.8, 0.02), mat('#d9e2e6', 0.04, { metalness: 1, envMapIntensity: 4 }), scene, [0.05, 1.55, -1.735], null, null, false);
    mesh(box(0.66, 0.84, 0.015), mat('#8a6a4a', 0.6), scene, [0.05, 1.55, -1.742], null, null, false);
    // Alfombra de baño
    mesh(box(0.55, 0.012, 0.8), surf(rug(['#2f6f7f', '#3f8796', '#e9eef0']), [1, 1]), scene, [-0.48, 0.006, -0.55], null, null, false);
    zocalo(white); rincones();
  } else if (id === 'pastillas') {
    floor(surf(wood(30, 0.5, 8), [4, 4]));
    wall(surf(plaster('#efe6d6'), [5, 2]));
    // Sofá con cojines
    const tela = mat('#4f6a87', 0.95), sofa = new THREE.Group(); sofa.position.set(-0.1, 0, -1.3); scene.add(sofa);
    mesh(box(2.1, 0.26, 0.85), tela, sofa, [0, 0.17, 0]);
    for (const x of [-0.66, 0, 0.66]) mesh(box(0.64, 0.14, 0.7), tela, sofa, [x, 0.37, 0.05]);
    mesh(box(2.1, 0.5, 0.22), tela, sofa, [0, 0.55, -0.32]);
    for (const x of [-1.0, 1.0]) mesh(box(0.2, 0.58, 0.85), tela, sofa, [x, 0.29, 0]);
    mesh(box(0.38, 0.32, 0.1), mat('#e5bc44', 0.95), sofa, [-0.6, 0.6, -0.15], null, [-0.2, 0.25, 0]);
    mesh(box(0.36, 0.3, 0.1), mat('#d9684a', 0.95), sofa, [0.55, 0.6, -0.15], null, [-0.2, -0.2, 0]);
    for (const x of [-0.95, 0.95]) for (const z of [-0.35, 0.35]) mesh(cyl(0.02, 0.015, 0.06, 8), mat('#2b2018', 0.6), sofa, [x, 0.03, z]);
    // Alfombra, mesa de centro y vasos
    mesh(box(1.7, 0.01, 1.2), surf(rug(['#7a3b2e', '#c9683f', '#efe0c4', '#2f6f7f']), [1, 1]), scene, [0.85, 0.005, -0.2], null, null, false);
    const madera = surf(wood(24, 0.36, 12), [1, 1]);
    mesh(box(0.9, 0.04, 0.5), madera, scene, [0.95, 0.4, -0.2]);
    for (const [x, z] of [[0.55, -0.4], [1.35, -0.4], [0.55, 0], [1.35, 0]]) mesh(cyl(0.02, 0.02, 0.38, 8), mat('#3e2b1e', 0.6), scene, [x, 0.19, z]);
    mesh(cyl(0.035, 0.028, 0.1, 16), mat('#d7392f', 0.35), scene, [0.8, 0.47, -0.25]);
    mesh(cyl(0.035, 0.028, 0.1, 16), mat('#2f6fd7', 0.35), scene, [1.05, 0.47, -0.1]);
    mesh(cyl(0.08, 0.05, 0.05, 20), mat('#efe9df', 0.3), scene, [1.2, 0.445, -0.3]);
    // Planta y bocina
    mesh(cyl(0.14, 0.11, 0.3), mat('#b0603c', 0.8), scene, [1.25, 0.15, -1.5]);
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2;
      mesh(new THREE.SphereGeometry(0.12, 10, 8), mat(i % 2 ? '#3f7a3a' : '#4f8c45', 0.8), scene, [1.25 + Math.cos(a) * 0.12, 0.45 + (i % 3) * 0.08, -1.5 + Math.sin(a) * 0.12], [0.7, 1.3, 0.7]);
    }
    mesh(box(0.28, 0.6, 0.28), mat('#1c1e22', 0.5), scene, [1.3, 0.3, -0.95]);
    mesh(cyl(0.08, 0.08, 0.01, 20), mat('#3a3d44', 0.4), scene, [1.3, 0.38, -0.81], null, [Math.PI / 2, 0, 0]);
    // Luces de fiesta
    const bombillas = new THREE.Group(); scene.add(bombillas);
    for (let i = 0; i < 18; i++) {
      const x = -1.3 + i * 0.16, y = 2.15 - Math.sin(i / 17 * Math.PI) * 0.18;
      const c = ['#ffd36b', '#ff9a6b', '#9fd8ff', '#ffe9a8'][i % 4];
      mesh(new THREE.SphereGeometry(0.022, 10, 8), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2.2 }), bombillas, [x, y, -1.7], null, null, false);
    }
    const calida = new THREE.PointLight(0xffc98a, 1.2, 4, 2); calida.position.set(0, 2, -1.3); scene.add(calida);
    zocalo(mat('#f4efe6', 0.5)); rincones();
  } else if (id === 'xilazina') {
    floor(surf(concrete(), [3, 3]));
    wall(surf(bricks(), [5, 2.2]));
    // Contenedor de basura con tapa y ruedas
    const verde = mat('#2f5a44', 0.55, { metalness: 0.3 }), cont = new THREE.Group(); cont.position.set(0.75, 0, -1.3); cont.rotation.y = -0.08; scene.add(cont);
    mesh(box(1.4, 0.85, 0.75), verde, cont, [0, 0.5, 0]);
    mesh(box(1.44, 0.05, 0.8), mat('#244636', 0.6, { metalness: 0.3 }), cont, [0, 0.96, 0.02], null, [0.12, 0, 0]);
    for (const x of [-0.6, 0.6]) for (const z of [-0.28, 0.28]) mesh(cyl(0.05, 0.05, 0.04, 14), mat('#1a1a1a', 0.7), cont, [x, 0.05, z], null, [0, 0, Math.PI / 2]);
    // Cajas de cartón, cartón en el piso y bolsa
    const carton = mat('#a58b62', 0.95);
    mesh(box(0.45, 0.35, 0.4), carton, scene, [-1.1, 0.175, -1.35], null, [0, 0.3, 0]);
    mesh(box(0.35, 0.28, 0.32), mat('#9a7f57', 0.95), scene, [-1.12, 0.49, -1.36], null, [0, -0.2, 0]);
    mesh(box(0.55, 0.012, 0.42), carton, scene, [-0.9, 0.006, 0.9], null, [0, 0.3, 0]);
    mesh(new THREE.SphereGeometry(0.22, 16, 12), mat('#15171a', 0.25), scene, [-0.1, 0.16, -1.48], [1, 0.75, 0.9]);
    // Tubo en la pared y charco de agua
    mesh(cyl(0.035, 0.035, 2.6, 14), mat('#7d858c', 0.4, { metalness: 0.7 }), scene, [-0.55, 1.3, -1.7]);
    const agua = puddle(0.32, 7, new THREE.MeshPhysicalMaterial({ color: '#3d4449', roughness: 0.04, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.55 }));
    agua.position.set(0.7, 0.001, 0.9); scene.add(agua);
    rincones();
  } else if (id === 'tardio') {
    floor(surf(wood(22, 0.44, 7), [4, 4]));
    wall(surf(plaster('#e3e7ef'), [5, 2]));
    // Cama con cabecera, sábana, frisa y almohada
    const madera = surf(wood(22, 0.33, 12), [1, 1]), cama = new THREE.Group(); cama.position.set(-0.95, 0, 0.05); scene.add(cama);
    mesh(box(1.1, 0.3, 2.0), madera, cama, [0, 0.15, 0]);
    mesh(box(1.12, 0.9, 0.06), madera, cama, [0, 0.45, -1.02]);
    mesh(box(1.04, 0.18, 1.92), mat('#eef2f7', 0.95), cama, [0, 0.39, 0]);
    mesh(box(1.08, 0.06, 1.25), mat('#4f6f9c', 0.95), cama, [0, 0.5, 0.35]);
    mesh(box(0.06, 0.32, 1.25), mat('#4f6f9c', 0.95), cama, [0.54, 0.36, 0.35]);
    mesh(box(0.62, 0.12, 0.34), mat('#ffffff', 0.95), cama, [0, 0.54, -0.75]);
    // Mesa de noche con lámpara encendida
    mesh(box(0.42, 0.5, 0.4), madera, scene, [0.75, 0.25, -1.45]);
    mesh(cyl(0.05, 0.07, 0.04, 16), mat('#3a3d44', 0.4), scene, [0.75, 0.52, -1.45]);
    mesh(cyl(0.012, 0.012, 0.22, 8), mat('#3a3d44', 0.4), scene, [0.75, 0.65, -1.45]);
    mesh(cyl(0.08, 0.13, 0.16, 20, true), new THREE.MeshStandardMaterial({ color: '#f5e6c8', emissive: '#ffd99a', emissiveIntensity: 1.2, side: THREE.DoubleSide }), scene, [0.75, 0.8, -1.45]);
    const lampara = new THREE.PointLight(0xffc98a, 0.8, 3, 2); lampara.position.set(0.75, 0.78, -1.4); scene.add(lampara);
    // Alfombra y cuadro
    mesh(box(1.5, 0.01, 1.0), surf(rug(['#5a4a6b', '#c9b38a', '#8a5a4a', '#e8dcc4']), [1, 1]), scene, [0.3, 0.005, 0.2], null, null, false);
    mesh(box(0.7, 0.5, 0.02), mat('#6b5442', 0.6), scene, [0.05, 1.55, -1.735], null, null, false);
    mesh(new THREE.PlaneGeometry(0.62, 0.42), mat('#8ab0c9', 0.9), scene, [0.05, 1.55, -1.723], null, null, false);
    zocalo(mat('#f2f4f7', 0.5)); rincones();
  }
}

// ---------- Sombra de contacto del cuerpo ----------
export function contactShadow() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shade(gradTex(), 0.42));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.003; m.renderOrder = 2;
  return m;
}

// ---------- Charco (vómito y agua) ----------
// Disco con borde irregular y domo bajo. R es el radio medio y s la semilla.
function puddle(R, s, material, alto = 0.0015) {
  const seg = 56, rings = 6, pos = [], col = [], idx = [];
  const fase = [hash(s, 1, 1), hash(s, 2, 1), hash(s, 3, 1)].map((x) => x * Math.PI * 2);
  const borde = (a) => 1 + 0.22 * Math.sin(3 * a + fase[0]) + 0.13 * Math.sin(5 * a + fase[1]) + 0.07 * Math.sin(9 * a + fase[2]);
  pos.push(0, alto, 0); col.push(1, 1, 1);
  for (let r = 1; r <= rings; r++) for (let i = 0; i < seg; i++) {
    const a = i / seg * Math.PI * 2, t = r / rings, rr = R * t * borde(a);
    const y = alto * Math.sqrt(Math.max(0, 1 - t * t)) * (0.85 + 0.3 * hash(r, i, s));
    pos.push(Math.cos(a) * rr * 1.25, y, Math.sin(a) * rr * 0.85);
    const k = 0.92 + 0.16 * hash(i, r, s + 9) - t * 0.06; col.push(k, k, k);
  }
  for (let i = 0; i < seg; i++) idx.push(0, 1 + ((i + 1) % seg), 1 + i);
  for (let r = 1; r < rings; r++) for (let i = 0; i < seg; i++) {
    const a = 1 + (r - 1) * seg + i, b = 1 + (r - 1) * seg + ((i + 1) % seg), c = a + seg, d = b + seg;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  material.vertexColors = true;
  const m = new THREE.Mesh(g, material); m.receiveShadow = true;
  return m;
}

// Vómito: charco amarillento brillante con grumos y salpicaduras. Se coloca junto a la boca en scene.js.
export function vomitPuddle() {
  const g = new THREE.Group();
  const liquido = () => new THREE.MeshPhysicalMaterial({ color: '#b7a443', roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.06, transparent: true, opacity: 0.94 });
  g.add(puddle(0.11, 3, liquido(), 0.006));
  for (const [x, z, r, s] of [[0.16, 0.05, 0.028, 5], [-0.14, 0.07, 0.022, 6], [0.07, -0.12, 0.018, 8]]) { const p = puddle(r, s, liquido(), 0.002); p.position.set(x, 0, z); g.add(p); }
  const grumo = [mat('#d5bf73', 0.45), mat('#8f7b38', 0.5), mat('#c9a95a', 0.45)];
  for (let i = 0; i < 11; i++) {
    const a = hash(i, 4, 2) * Math.PI * 2, r = 0.075 * Math.sqrt(hash(i, 5, 2)), s = 0.005 + 0.007 * hash(i, 6, 2);
    mesh(new THREE.DodecahedronGeometry(1, 0), grumo[i % 3], g, [Math.cos(a) * r * 1.2, 0.005, Math.sin(a) * r * 0.85], [s, s * 0.55, s * 0.9], [hash(i, 7, 2) * 3, hash(i, 8, 2) * 3, 0], false);
  }
  g.visible = false;
  return g;
}
````

---

## Archivo: `src/analitica.ts`

````ts
// Adaptador de analítica, desacoplado y DESACTIVADO por omisión: la aplicación funciona igual sin él.
// Solo eventos agregados y datos no identificables (caso, perfil, desenlace, id de una acción). Nunca nombres,
// ubicación, información médica personal ni el texto de las decisiones.
export type EventoAnalitica =
  | 'scenario_started'
  | 'scenario_completed'
  | 'scenario_repeated'
  | 'naloxone_demo_started'
  | 'naloxone_demo_completed'
  | 'critical_action_missed'
  | 'accessibility_mode_enabled';

export type DatosAnalitica = Record<string, string | number | boolean>;

export interface AdaptadorAnalitica {
  enviar(evento: EventoAnalitica, datos?: DatosAnalitica): void;
}

const desactivada: AdaptadorAnalitica = { enviar: () => {} };
let actual: AdaptadorAnalitica = desactivada;

/** Para conectar un servicio (por ejemplo, uno del Departamento). Sin llamarla, no se envía nada. */
export function configurarAnalitica(a: AdaptadorAnalitica | null): void {
  actual = a ?? desactivada;
}

export function registrar(evento: EventoAnalitica, datos?: DatosAnalitica): void {
  try {
    actual.enviar(evento, datos);
  } catch {
    // La analítica nunca interrumpe la simulación.
  }
}
````

---

## Archivo: `src/arbol/App.tsx`

````tsx
// Aplicación del simulador por pasos. Flujo: menú → (tutorial) → escenarios → modo y perfil → simulación → informe.
import { useEffect, useMemo, useRef, useState } from 'react';
import { registrar } from '../analitica';
import miniFentanilo from '../assets/escena_fentanilo.webp';
import miniPastillas from '../assets/escena_pastillas.webp';
import miniTardio from '../assets/escena_tardio.webp';
import miniXilazina from '../assets/escena_xilazina.webp';
import { idiomasDisponibles } from '../i18n/i18n';
import type { Idioma } from '../i18n/i18n';
import { CASOS_ARBOL, FENTANILO } from '../sim/casos/casos';
import { crearPartida } from '../sim/interprete';
import { calcularResultado } from '../sim/retro';
import { PERFILES } from '../sim/tipos';
import type { Modo, Partida, TrainingProfile } from '../sim/tipos';
import { Contactos, Informe } from './componentes/Informe';
import { DemoNaloxona } from './componentes/DemoNaloxona';
import { Simulacion } from './componentes/Simulacion';
import { crearContexto, leccionesDe } from './contexto';
import { IdiomaContexto, crearTraductor } from './idioma';

type Pantalla = 'menu' | 'pregunta_tutorial' | 'tutorial' | 'controles' | 'escenarios' | 'modo' | 'sim' | 'repaso';

// Miniaturas de los escenarios, renderizadas en Blender (blender/miniaturas_escenarios.py).
const MINIATURAS: Record<string, string> = { fentanilo: miniFentanilo, pastillas: miniPastillas, xilazina: miniXilazina, tardio: miniTardio };
const MODOS: Modo[] = ['guiado', 'sin_guia'];
const PASOS_TUTORIAL = [1, 2, 3, 4, 5];
const CONTROLES = ['raton', 'tactil', 'teclado'];
const params = new URLSearchParams(location.search);

export function App() {
  const [idioma, setIdioma] = useState<Idioma>('es-PR');
  const traductor = useMemo(() => crearTraductor(idioma), [idioma]);
  const { t } = traductor;
  const [casoId, setCasoId] = useState('fentanilo');
  // Perfil predeterminado: con capacitación en RCP. Modo predeterminado: guiado (recomendado la primera vez).
  const [perfil, setPerfil] = useState<TrainingProfile>('cpr_trained');
  const [modo, setModo] = useState<Modo>('guiado');
  const [pantalla, setPantalla] = useState<Pantalla>('menu');
  const [partida, setPartida] = useState<Partida | null>(null);
  const [intento, setIntento] = useState(0);
  const [tutorialVisto, setTutorialVisto] = useState(false);
  const caso = CASOS_ARBOL[casoId] ?? FENTANILO;
  const ctx = useMemo(() => crearContexto(caso, { emocionFija: params.get('emocion') }), [caso]);
  const titulo = useRef<HTMLHeadingElement>(null);

  useEffect(() => { document.documentElement.lang = idioma === 'es-PR' ? 'es' : 'en'; }, [idioma]);
  // Al cambiar de pantalla, el foco va a su título (teclado y lectores de pantalla).
  useEffect(() => { if (pantalla !== 'sim' && pantalla !== 'repaso') titulo.current?.focus(); }, [pantalla]);

  const comenzar = () => {
    registrar(partida ? 'scenario_repeated' : 'scenario_started', { caso: caso.id, perfil, modo });
    setPartida(crearPartida(ctx, perfil));
    setIntento((x) => x + 1);
    setPantalla('sim');
  };
  const alMenu = () => { setPartida(null); setPantalla('menu'); };
  // Al terminar: desenlace y acciones críticas que faltaron (solo identificadores, nada que identifique a nadie).
  const terminada = partida?.terminada ?? false;
  useEffect(() => {
    if (!terminada || !partida) return;
    const r = calcularResultado(caso, partida);
    registrar('scenario_completed', { caso: caso.id, perfil: partida.perfil, desenlace: r.desenlace });
    for (const x of r.reforzar) if (x.textKey.startsWith('retro.falta.')) registrar('critical_action_missed', { caso: caso.id, accion: x.id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [terminada]);

  const botonMenu = <button type="button" className="btn" onClick={alMenu}>{t('menu.volver')}</button>;

  return (
    <IdiomaContexto.Provider value={traductor}>
      <div className="arbol-app">
        {idiomasDisponibles().length > 1 && (
          <label className="idioma">{t('app.idioma')}{' '}
            <select value={idioma} onChange={(e) => setIdioma(e.target.value as Idioma)}>
              {idiomasDisponibles().map((i) => <option key={i} value={i}>{t(`app.idioma.${i}`)}</option>)}
            </select>
          </label>
        )}

        {pantalla === 'menu' && (
          <section className="pantalla menu" aria-labelledby="pantalla-titulo">
            <span className="eyebrow">{t('app.subtitulo')}</span>
            <h1 id="pantalla-titulo" ref={titulo} tabIndex={-1}>{t('inicio.titulo')}</h1>
            <p className="lead">{t('inicio.lead')}</p>
            <div className="menu-botones">
              <button type="button" className="btn primary" onClick={() => setPantalla(tutorialVisto ? 'escenarios' : 'pregunta_tutorial')}>{t('menu.jugar')}</button>
              <button type="button" className="btn" onClick={() => setPantalla('tutorial')}>{t('menu.tutorial')}</button>
              <button type="button" className="btn" onClick={() => setPantalla('controles')}>{t('menu.controles')}</button>
              <button type="button" className="btn" onClick={() => setPantalla('repaso')}>{t('menu.naloxona')}</button>
            </div>
            <p className="note">{t('inicio.aviso')}</p>
            <Contactos />
            <p className="note"><a href="./index.html">{t('app.clasico')}</a></p>
          </section>
        )}

        {pantalla === 'pregunta_tutorial' && (
          <section className="pantalla" aria-labelledby="pantalla-titulo">
            <h1 id="pantalla-titulo" ref={titulo} tabIndex={-1}>{t('tutorial.pregunta.titulo')}</h1>
            <p className="lead">{t('tutorial.pregunta.texto')}</p>
            <div className="menu-botones">
              <button type="button" className="btn primary" onClick={() => setPantalla('tutorial')}>{t('tutorial.ver')}</button>
              <button type="button" className="btn" onClick={() => { setTutorialVisto(true); setPantalla('escenarios'); }}>{t('tutorial.saltar')}</button>
              {botonMenu}
            </div>
          </section>
        )}

        {pantalla === 'tutorial' && (
          <section className="pantalla" aria-labelledby="pantalla-titulo">
            <h1 id="pantalla-titulo" ref={titulo} tabIndex={-1}>{t('tutorial.titulo')}</h1>
            <ol className="tutorial">{PASOS_TUTORIAL.map((k) => <li key={k}>{t(`tutorial.paso.${k}`)}</li>)}</ol>
            <div className="menu-botones">
              <button type="button" className="btn primary" onClick={() => { setTutorialVisto(true); setPantalla('escenarios'); }}>{t('tutorial.saltar')}</button>
              <button type="button" className="btn" onClick={() => setPantalla('controles')}>{t('menu.controles')}</button>
              {botonMenu}
            </div>
          </section>
        )}

        {pantalla === 'controles' && (
          <section className="pantalla" aria-labelledby="pantalla-titulo">
            <h1 id="pantalla-titulo" ref={titulo} tabIndex={-1}>{t('controles.titulo')}</h1>
            <dl className="controles">
              {CONTROLES.map((c) => (<div key={c}><dt>{t(`controles.${c}`)}</dt><dd>{t(`controles.${c}.texto`)}</dd></div>))}
            </dl>
            <div className="menu-botones">{botonMenu}</div>
          </section>
        )}

        {pantalla === 'escenarios' && (
          <section className="pantalla" aria-labelledby="pantalla-titulo">
            <h1 id="pantalla-titulo" ref={titulo} tabIndex={-1}>{t('escenarios.titulo')}</h1>
            <p className="lead">{t('escenarios.texto')}</p>
            <ul className="escenarios">
              {Object.values(CASOS_ARBOL).map((c) => (
                <li key={c.id}>
                  <button type="button" className="escenario" onClick={() => { setCasoId(c.id); setPantalla('modo'); }}>
                    <img src={MINIATURAS[c.id]} alt="" width={640} height={400} />
                    <span className="escenario-texto">
                      <b>{t(c.tituloKey)}</b>
                      <span>{t(`caso.${c.id}.corto`)}</span>
                      <small>{t(c.lugarKey)}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="menu-botones">{botonMenu}</div>
          </section>
        )}

        {pantalla === 'modo' && (
          <section className="pantalla" aria-labelledby="pantalla-titulo">
            <span className="eyebrow">{t(caso.tituloKey)} · {t(caso.lugarKey)}</span>
            <h1 id="pantalla-titulo" ref={titulo} tabIndex={-1}>{t('modo.titulo')}</h1>
            <fieldset className="panel">
              <legend>{t('modo.texto')}</legend>
              {MODOS.map((m) => (
                <label key={m} className="opcion-radio">
                  <input type="radio" name="modo" value={m} checked={modo === m} onChange={() => setModo(m)} aria-describedby={`ayuda-modo-${m}`} />
                  <span><b>{t(`modo.${m}`)}</b><small id={`ayuda-modo-${m}`}>{t(`modo.${m}.ayuda`)}</small></span>
                </label>
              ))}
            </fieldset>
            <fieldset className="panel">
              <legend>{t('inicio.perfil.pregunta')}</legend>
              {PERFILES.map((p) => (
                <label key={p} className="opcion-radio">
                  <input type="radio" name="perfil" value={p} checked={perfil === p} onChange={() => setPerfil(p)} aria-describedby={`ayuda-${p}`} />
                  <span><b>{t(`inicio.perfil.${p}`)}</b><small id={`ayuda-${p}`}>{t(`inicio.perfil.ayuda.${p}`)}</small></span>
                </label>
              ))}
            </fieldset>
            <div className="menu-botones">
              <button type="button" className="btn primary" onClick={comenzar}>{t('inicio.comenzar')}</button>
              <button type="button" className="btn" onClick={() => setPantalla('escenarios')}>{t('escenarios.volver')}</button>
              {botonMenu}
            </div>
          </section>
        )}

        {pantalla === 'sim' && partida && !partida.terminada && (
          <Simulacion key={intento} ctx={ctx} partida={partida} modo={modo} setPartida={setPartida} onReiniciar={comenzar} onMenu={alMenu} />
        )}
        {pantalla === 'sim' && partida?.terminada && (
          <Informe
            resultado={calcularResultado(caso, partida)}
            lecciones={leccionesDe(caso.motor)}
            onRepetir={comenzar}
            onOtro={() => { setPartida(null); setPantalla('escenarios'); }}
            onRepasar={() => setPantalla('repaso')}
          />
        )}
        {pantalla === 'repaso' && (
          <DemoNaloxona textoFin={t('demo.volver')} onFin={() => setPantalla(partida ? 'sim' : 'menu')} />
        )}
      </div>
    </IdiomaContexto.Provider>
  );
}
````

---

## Archivo: `src/arbol/arbol.css`

````css
/* Estilos de la prueba vertical del árbol. Usa los tokens y componentes de styles.css (marca DSPR). */
.saltar { position: absolute; left: 8px; top: -60px; background: var(--gold); color: var(--navy); padding: 10px 14px; border-radius: 6px; font-weight: 600; z-index: 30; }
.saltar:focus { top: 8px; }
.arbol-app { display: grid; gap: 18px; padding-block: 22px 40px; }
.arbol-app h1 { font-size: clamp(1.6rem, 4vw, 2.4rem); }
.arbol-app h2 { font-size: clamp(1.15rem, 2.6vw, 1.5rem); }
.arbol-app h2:focus, .arbol-app h1:focus, .arbol-app h3:focus, .arbol-app h4:focus { outline: 3px solid var(--sky); outline-offset: 4px; border-radius: 4px; }
.arbol-app .lead { font-size: 1.05rem; max-width: 70ch; }

/* Objetivos táctiles grandes (WCAG 2.2: mínimo 24 px; aquí 44 px) */
.arbol-app .btn { min-height: 44px; }
.arbol-app .opts { display: grid; gap: 8px; }
.arbol-app .btn.opcion { text-align: left; font-weight: 500; }
.arbol-app .btn.ghost { border-style: dashed; }

fieldset.panel { margin: 0; }
fieldset.panel legend { font-weight: 600; color: var(--navy); padding: 0 6px; }
.opcion-radio { display: grid; grid-template-columns: 24px minmax(0, 1fr); gap: 10px; align-items: start; padding: 10px; border: 1px solid var(--line); border-radius: 8px; cursor: pointer; min-height: 44px; }
.opcion-radio input { width: 20px; height: 20px; margin: 2px 0 0; accent-color: var(--navy); }
.opcion-radio small { display: block; color: var(--muted); }
.opcion-radio:has(input:checked) { border-color: var(--navy); background: var(--sky-soft); }

.estado { display: flex; flex-wrap: wrap; gap: 8px 22px; font-size: .92rem; padding: 10px 14px; background: var(--surface-2); border-radius: 8px; }
.ultimo { display: grid; gap: 10px; }
.observa ul { margin: 0; padding-left: 20px; }
.paso { gap: 12px; }
/* Las preguntas de cada paso son oraciones: Cinzel (solo mayúsculas) es para títulos cortos. */
.paso h2 { font-family: var(--font-body); font-weight: 600; letter-spacing: 0; line-height: 1.3; }
.revision { display: inline-block; justify-self: start; font-size: .78rem; font-weight: 600; color: var(--warn); border: 1px solid var(--warn); border-radius: 999px; padding: 2px 10px; margin: 0; }
.reiniciar { justify-self: start; }

/* ---------- Menús ---------- */
.pantalla { display: grid; gap: 16px; max-width: 880px; margin-inline: auto; width: 100%; }
.menu-botones { display: flex; flex-wrap: wrap; gap: 10px; }
.menu .menu-botones { display: grid; gap: 10px; max-width: 420px; }
.menu .menu-botones .btn { font-size: 1.05rem; padding-block: 12px; }
.tutorial { display: grid; gap: 10px; padding-left: 22px; margin: 0; font-size: 1.02rem; }
.controles { display: grid; gap: 12px; margin: 0; }
.controles dt { font-weight: 700; color: var(--navy); }
.controles dd { margin: 2px 0 0; }
.escenarios { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.escenario { display: grid; width: 100%; padding: 0; border: 2px solid var(--navy); border-radius: 12px; overflow: hidden; background: var(--surface); cursor: pointer; text-align: left; font: inherit; color: inherit; }
.escenario img { width: 100%; height: auto; display: block; aspect-ratio: 16 / 10; object-fit: cover; }
.escenario-texto { display: grid; gap: 2px; padding: 10px 14px 12px; }
.escenario-texto b { color: var(--navy); font-size: 1.05rem; }
.escenario-texto small { color: var(--muted); }
.escenario:hover, .escenario:focus-visible { border-color: var(--gold); box-shadow: 0 0 0 3px var(--gold-soft); }

/* ---------- Escena 3D con iconos ---------- */
.sim-grid { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 16px; align-items: start; }
.sim-grid > .sim-col:only-child { grid-column: 1 / -1; } /* sin WebGL: solo la columna de texto */
.sim-col { display: grid; gap: 12px; min-width: 0; }
.escena3d { position: sticky; top: 8px; aspect-ratio: 16 / 11; border-radius: 12px; overflow: hidden; background: #dfe5ee; border: 1px solid var(--line); }
.escena3d .lienzo { position: absolute; inset: 0; }
.escena3d canvas { width: 100%; height: 100%; display: block; touch-action: none; }
.escena3d .chip { position: absolute; left: 10px; top: 10px; background: rgba(255, 255, 255, .92); color: var(--navy); font-size: .8rem; font-weight: 600; padding: 4px 10px; border-radius: 999px; }
.escena3d .chip.haciendo { top: 44px; background: var(--navy); color: #fff; }
/* Las cámaras van abajo a la derecha: arriba chocaban con el lugar (en teléfono) y con los iconos de la cabeza. */
.escena3d .camaras { position: absolute; right: 10px; bottom: 10px; display: flex; gap: 6px; }
.escena3d .camaras button { min-height: 44px; padding: 4px 14px; border-radius: 999px; border: 1px solid var(--navy); background: rgba(255, 255, 255, .92); color: var(--navy); font: inherit; font-size: .8rem; font-weight: 600; cursor: pointer; }
.escena3d .camaras button[aria-pressed="true"] { background: var(--navy); color: #fff; }
/* Icono de una opción sobre el cuerpo o un objeto. Lo coloca Escena3D con transform en cada cuadro. */
.marca { position: absolute; left: 0; top: 0; width: 44px; height: 44px; border-radius: 50%; border: 3px solid #fff; background: var(--navy); color: #fff; display: grid; place-items: center; cursor: pointer; padding: 0; box-shadow: 0 2px 8px rgba(23, 32, 63, .45); visibility: hidden; animation: latir 1.8s ease-in-out infinite; }
.marca:hover { background: var(--gold); color: var(--navy); }
/* Mientras se ve una acción (RCP, respiraciones), los iconos del paso siguiente se atenúan para no taparla. */
.escena3d.haciendo .marca:not(:hover) { opacity: .45; animation: none; }
@keyframes latir { 0%, 100% { box-shadow: 0 2px 8px rgba(23, 32, 63, .45), 0 0 0 0 rgba(229, 188, 68, .7); } 50% { box-shadow: 0 2px 8px rgba(23, 32, 63, .45), 0 0 0 9px rgba(229, 188, 68, 0); } }
.pista { margin: 0; padding: 8px 12px; border-radius: 8px; background: var(--sky-soft); color: var(--navy); font-size: .92rem; }
.solo-lector { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0; }

.demo { display: grid; gap: 12px; }
.demo-paso { display: grid; grid-template-columns: minmax(0, 260px) minmax(0, 1fr); gap: 16px; align-items: center; }
.demo-num { margin: 0; font-size: .82rem; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
.demo-texto { font-size: 1.1rem; font-weight: 500; color: var(--navy); margin: 6px 0 0; }
.ilustracion { width: 100%; height: auto; display: block; }
.demo-controles { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.toggle-inline { display: inline-flex; gap: 8px; align-items: center; min-height: 44px; }
.toggle-inline input { width: 20px; height: 20px; }

.practica, .dialogo { display: grid; gap: 12px; }
.informe { display: grid; gap: 16px; }
.tiempos { display: grid; grid-template-columns: auto auto; gap: 6px 16px; margin: 0; }
.tiempos dd { margin: 0; font-weight: 600; }
.acciones-fin { gap: 10px; }
.contactos ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.contactos li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; }
.contactos a { color: var(--navy); font-weight: 600; }
.idioma { justify-self: end; font-size: .9rem; }
.idioma select { min-height: 36px; }

@media (max-width: 900px) {
  .sim-grid { grid-template-columns: minmax(0, 1fr); }
  .escena3d { position: relative; top: 0; }
}
@media (max-width: 640px) {
  .escenarios { grid-template-columns: minmax(0, 1fr); }
  .demo-paso { grid-template-columns: minmax(0, 1fr); }
  .ilustracion { max-width: 220px; margin-inline: auto; }
  .two { grid-template-columns: minmax(0, 1fr); }
}
@media (prefers-reduced-motion: reduce) {
  .arbol-app *, .arbol-app *::before, .arbol-app *::after { transition: none !important; animation: none !important; scroll-behavior: auto !important; }
}
````

---

## Archivo: `src/arbol/componentes/DemoNaloxona.tsx`

````tsx
// Demostración paso a paso de la naloxona nasal: ilustración, texto visible, narración opcional y controles
// Anterior, Siguiente, Repetir y Omitir. Funciona sin 3D; si algún día hay modelos (ASSET_NALOXONA), el
// adaptador de visual/naloxona3d.ts los mostrará encima de esta misma secuencia.
import { useEffect, useRef, useState } from 'react';
import { registrar } from '../../analitica';
import { ASSET_NALOXONA, PASOS_NALOXONA } from '../../content/recursos';
import { hayModelos3D } from '../../visual/naloxona3d';
import { useT } from '../idioma';
import { IlustracionNaloxona } from './IlustracionNaloxona';

interface Props {
  /** Se llama al terminar los pasos (vista = true) o al omitir (vista = false). */
  onFin: (vista: boolean) => void;
  textoFin?: string;
}

function narrar(texto: string, idioma: string): void {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(texto);
  u.lang = idioma;
  window.speechSynthesis.speak(u);
}

export function DemoNaloxona({ onFin, textoFin }: Props) {
  const { t, idioma } = useT();
  const [i, setI] = useState(0);
  const [voz, setVoz] = useState(false);
  const titulo = useRef<HTMLHeadingElement>(null);
  const paso = PASOS_NALOXONA[i] ?? PASOS_NALOXONA[0];
  const total = PASOS_NALOXONA.length;
  const ultimo = i === total - 1;

  useEffect(() => { titulo.current?.focus(); }, [i]);
  useEffect(() => {
    if (voz && paso) narrar(t(paso.textKey), idioma);
  }, [voz, paso, t, idioma]);
  useEffect(() => {
    registrar('naloxone_demo_started');
    return () => { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); };
  }, []);

  if (!paso) return null;
  return (
    <section className="demo" aria-labelledby="demo-titulo">
      <h3 id="demo-titulo">{t('demo.titulo')}</h3>
      {!hayModelos3D(ASSET_NALOXONA) && <p className="note">{t('demo.sin3d')}</p>}
      <div className="demo-paso">
        <IlustracionNaloxona id={paso.ilustracion} alt={t(paso.altKey)} />
        <div>
          <h4 ref={titulo} tabIndex={-1} className="demo-num">{t('demo.paso', { n: i + 1, total })}</h4>
          <p className="demo-texto" aria-live="polite">{t(paso.textKey)}</p>
          {paso.requiereRevisionClinica && <p className="revision">{t('sim.revision')}</p>}
        </div>
      </div>
      <div className="demo-controles">
        <button type="button" className="btn" onClick={() => setI(i - 1)} disabled={i === 0}>{t('demo.anterior')}</button>
        {ultimo
          ? <button type="button" className="btn primary" onClick={() => { registrar('naloxone_demo_completed'); onFin(true); }}>{textoFin ?? t('demo.terminar')}</button>
          : <button type="button" className="btn primary" onClick={() => setI(i + 1)}>{t('demo.siguiente')}</button>}
        <button type="button" className="btn" onClick={() => setI(0)}>{t('demo.repetir')}</button>
        <button type="button" className="btn ghost" onClick={() => onFin(false)}>{t('demo.omitir')}</button>
        <label className="toggle-inline">
          <input type="checkbox" checked={voz} onChange={(e) => {
            setVoz(e.target.checked);
            if (e.target.checked) registrar('accessibility_mode_enabled', { modo: 'narracion' });
          }} />
          {t('demo.narrar')}
        </label>
      </div>
    </section>
  );
}
````

---

## Archivo: `src/arbol/componentes/Escena3D.tsx`

````tsx
// Escena 3D del simulador por pasos. Carga three.js y los modelos solo cuando hace falta (import diferido) y
// dibuja encima los iconos de las opciones del paso, anclados a partes del cuerpo y objetos.
//
// Accesibilidad: la escena es un apoyo visual. Los iconos repiten las opciones de la lista en HTML, que es la que
// usan el teclado y los lectores de pantalla; por eso los iconos van con aria-hidden y fuera del orden de Tab.
// Si no hay WebGL o la escena no carga, el componente no muestra nada y el simulador sigue igual con la lista.
import { useEffect, useRef, useState } from 'react';
import type { CaseId } from '../../engine';
import type { Ancla, Icono as TipoIcono } from '../../sim/tipos';
import type { EstadoEscena } from '../estadoEscena';
import { useT } from '../idioma';
import { Icono } from './Iconos';

interface Punto { x: number; y: number; visible: boolean }
interface Escena {
  init(contenedor: HTMLElement, caso: string): void;
  update(estado: Partial<EstadoEscena>): void;
  setView(vista: 'wide' | 'face', alInstante?: boolean): void;
  checkPupils(): void;
  anclas(): Record<string, Punto> | null;
  darNaloxona(fijo?: number): void;
}
// `?nalox=0.62` en la dirección deja la animación de la naloxona quieta en ese punto (capturas y talleres).
const naloxFija = Number(new URLSearchParams(location.search).get('nalox')) || undefined;

export interface Marca { id: string; ancla: Ancla; icono: TipoIcono; etiqueta: string; onClick: () => void }

interface Props {
  motor: CaseId;
  estado: EstadoEscena;
  marcas: Marca[];
  lugar: string;
  /** Descripción en texto de lo que se ve (para lectores de pantalla). */
  descripcion: string;
  /** Sube cada vez que se revisan las pupilas: acerca la cámara a la cara y abre un párpado. */
  pupilas: number;
  haciendo?: string;
}

/** Separación mínima entre dos iconos, en píxeles (44 px del icono + margen). */
const SEPARA = 52;
const movimientoReducido =() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

export function Escena3D({ motor, estado, marcas, lugar, descripcion, pupilas, haciendo }: Props) {
  const { t } = useT();
  const lienzo = useRef<HTMLDivElement>(null);
  const api = useRef<Escena | null>(null);
  const botones = useRef(new Map<string, HTMLButtonElement>());
  const marcasRef = useRef(marcas);
  const estadoRef = useRef(estado);
  const [lista, setLista] = useState(false);
  const [fallo, setFallo] = useState(false);
  // Cámara escogida con los botones; revisar las pupilas después de eso acerca la cámara a la cara.
  const [camara, setCamara] = useState<{ v: 'wide' | 'face'; pupilas: number }>({ v: 'wide', pupilas: 0 });
  const vista = pupilas > camara.pupilas ? 'face' : camara.v;
  useEffect(() => { marcasRef.current = marcas; estadoRef.current = estado; });

  // Carga diferida de la escena (three.js + modelos del caso).
  useEffect(() => {
    let vivo = true;
    import('../../scene.js').then((m) => {
      if (!vivo || !lienzo.current) return;
      try {
        const escena = m.Scene3D as unknown as Escena;
        escena.init(lienzo.current, motor);
        lienzo.current.querySelector('canvas')?.setAttribute('aria-hidden', 'true');
        escena.update(estadoRef.current);
        api.current = escena;
        setLista(true);
      } catch {
        setFallo(true); // sin WebGL: el simulador sigue con la lista de opciones
      }
    }).catch(() => setFallo(true));
    return () => { vivo = false; api.current = null; };
  }, [motor]);

  // Estado del cuerpo. Una dosis nueva se ve: la mano lleva el dispositivo a la nariz.
  const dosisVistas = useRef(estado.dosesUsed);
  useEffect(() => {
    if (!lista) return;
    api.current?.update(estado);
    if (estado.dosesUsed > dosisVistas.current && !movimientoReducido()) api.current?.darNaloxona(naloxFija);
    dosisVistas.current = estado.dosesUsed;
  }, [estado, lista]);

  useEffect(() => {
    if (!lista || pupilas === 0) return;
    api.current?.setView('face');
    api.current?.checkPupils();
  }, [pupilas, lista]);

  // Los iconos siguen a su parte del cuerpo en cada cuadro (sin volver a dibujar React).
  useEffect(() => {
    if (!lista) return;
    let id = 0;
    const paso = () => {
      const a = api.current?.anclas();
      if (a) {
        const ancho = lienzo.current?.clientWidth ?? 0, alto = lienzo.current?.clientHeight ?? 0;
        const puestas: { x: number; y: number }[] = [];
        for (const m of marcasRef.current) {
          const el = botones.current.get(m.id), p = a[m.ancla];
          if (!el || !p) continue;
          // Dos opciones en el mismo sitio (o en sitios que la cámara junta, como ojos y boca): una al lado de la otra.
          let x = p.x, y = p.y;
          for (let n = 0; n < 6 && puestas.some((q) => Math.abs(q.x - x) < SEPARA && Math.abs(q.y - y) < SEPARA); n++) x += SEPARA;
          if (ancho && x > ancho - 26) { x = p.x; y += SEPARA; }
          x = Math.min(Math.max(x, 26), Math.max(26, ancho - 26));
          y = Math.min(Math.max(y, 26), Math.max(26, alto - 26));
          puestas.push({ x, y });
          el.style.transform = `translate(${Math.round(x - 22)}px, ${Math.round(y - 22)}px)`;
          el.style.visibility = p.visible ? 'visible' : 'hidden';
        }
      }
      id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, [lista]);

  if (fallo) return null;
  const ver = (v: 'wide' | 'face') => { api.current?.setView(v); setCamara({ v, pupilas }); };
  return (
    <div className={haciendo ? 'escena3d haciendo' : 'escena3d'}>
      <div className="lienzo" ref={lienzo} />
      <p className="solo-lector">{descripcion}</p>
      <span className="chip lugar">{lugar}</span>
      {haciendo && <span className="chip haciendo">{haciendo}</span>}
      <div className="camaras">
        <button type="button" aria-pressed={vista === 'wide'} onClick={() => ver('wide')}>{t('escena.vista_general')}</button>
        <button type="button" aria-pressed={vista === 'face'} onClick={() => ver('face')}>{t('escena.cara')}</button>
      </div>
      {lista && marcas.map((m) => (
        <button
          key={m.id} type="button" className="marca" aria-hidden="true" tabIndex={-1} title={m.etiqueta}
          ref={(el) => { if (el) botones.current.set(m.id, el); else botones.current.delete(m.id); }}
          onClick={m.onClick}
        >
          <Icono tipo={m.icono} />
        </button>
      ))}
    </div>
  );
}
````

---

## Archivo: `src/arbol/componentes/Iconos.tsx`

````tsx
// Iconos de las acciones sobre la escena 3D. Dibujos propios y simples (SVG en código, sin imágenes externas).
import type { ReactElement } from 'react';
import type { Icono as TipoIcono } from '../../sim/tipos';

const T = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const DIBUJOS: Record<TipoIcono, ReactElement> = {
  // Mano abierta: tocar, frotar el pecho
  mano: <g {...T}><path d="M8 13V6a1.5 1.5 0 0 1 3 0v5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v8c0 4-2.5 6.5-6 6.5-2.6 0-4-1.2-5.2-3.4L4 14.2c-.6-1.2 1-2.3 2-1.2l2 2.2" /></g>,
  voz: <g {...T}><path d="M4 5h16v10H10l-4 4v-4H4z" /></g>,
  ojo: <g {...T}><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></g>,
  // Aire que entra y sale: mirar o ayudar a respirar
  respirar: <g {...T}><path d="M3 9h10a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7" /></g>,
  telefono: <g {...T}><path d="M6 3h3l1.5 5-2 1.5a12 12 0 0 0 6 6l1.5-2 5 1.5v3a2 2 0 0 1-2 2C10.5 20 4 13.500 4 5a2 2 0 0 1 2-2z" /></g>,
  // Spray nasal: boquilla, aletas, cuerpo y émbolo
  naloxona: <g {...T}><path d="M12 2v5M7 7h10M9 7v10a3 3 0 0 0 6 0V7M10 21h4" /></g>,
  corazon: <g {...T}><path d="M12 20s-7.5-4.6-7.500-10.2A4.3 4.3 0 0 1 12 7a4.300 4.300 0 0 1 7.500 2.800C19.500 15.400 12 20 12 20z" /><path d="M7.500 12.500h2.300l1.200-2.300 1.800 4.300 1.200-2h2.500" /></g>,
  // Girar de lado
  lado: <g {...T}><path d="M4 16h13a3 3 0 0 0 0-6h-2" /><path d="M8 12l-4 4 4 4" /><circle cx="19" cy="5.500" r="2" /></g>,
  reloj: <g {...T}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.500 2" /></g>,
  gota: <g {...T}><path d="M12 3s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z" /></g>,
  // Subir la barbilla: abrir la vía aérea
  via: <g {...T}><circle cx="9" cy="9" r="4.500" /><path d="M9 13.500V20M15 18l4-4M19 18v-4h-4" /></g>,
};

export function Icono({ tipo }: { tipo: TipoIcono }) {
  return <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">{DIBUJOS[tipo]}</svg>;
}
````

---

## Archivo: `src/arbol/componentes/IlustracionNaloxona.tsx`

````tsx
// Esquemas SVG de los pasos de la naloxona nasal. Son provisionales (hechos en código, sin imágenes externas)
// hasta tener ilustraciones o modelos 3D aprobados. Cada uno lleva su texto alternativo como título accesible.
import { useId } from 'react';
import type { ReactElement } from 'react';

const NAVY = '#1C2854', GOLD = '#e5bc44', SKY = '#8ACFF3', PIEL = '#c68e6a', GRIS = '#9aa3b5', ROJO = '#b42318';

/** Dispositivo de pie: boquilla arriba, cuerpo y émbolo abajo. (x, y) = punta de la boquilla. */
function Dispositivo({ x, y, rot = 0, embolo = 0 }: { x: number; y: number; rot?: number; embolo?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <rect x={-5} y={0} width={10} height={26} rx={4} fill="#fff" stroke={NAVY} strokeWidth={2} />
      <rect x={-13} y={24} width={26} height={8} rx={3} fill="#fff" stroke={NAVY} strokeWidth={2} />
      <rect x={-9} y={32} width={18} height={30} rx={4} fill="#fff" stroke={NAVY} strokeWidth={2} />
      <rect x={-8} y={62 - embolo} width={16} height={10} rx={3} fill={GRIS} stroke={NAVY} strokeWidth={2} />
    </g>
  );
}

function Pulgar({ x, y }: { x: number; y: number }) {
  return <ellipse cx={x} cy={y} rx={11} ry={7} fill={PIEL} stroke={NAVY} strokeWidth={1.5} />;
}
function Dedos({ x, y }: { x: number; y: number }) {
  return (
    <g fill={PIEL} stroke={NAVY} strokeWidth={1.5}>
      <ellipse cx={x - 20} cy={y} rx={8} ry={13} />
      <ellipse cx={x + 20} cy={y} rx={8} ry={13} />
    </g>
  );
}
/** Perfil de una cabeza acostada boca arriba, mirando al techo; la nariz queda en (nx, ny). */
function Perfil({ inclinada = false }: { inclinada?: boolean }) {
  return (
    <g transform={inclinada ? 'rotate(-12 120 110)' : undefined}>
      <path d="M40 120 Q40 70 90 62 Q112 58 118 66 L126 52 Q130 46 134 54 L136 70 Q150 74 156 92 Q160 108 150 120 Z" fill={PIEL} stroke={NAVY} strokeWidth={2} />
      <path d="M40 120 Q30 98 44 78" fill="none" stroke={NAVY} strokeWidth={6} strokeLinecap="round" />
      <circle cx={104} cy={74} r={3} fill={NAVY} />
    </g>
  );
}
function Flecha({ d }: { d: string }) {
  return <path d={d} fill="none" stroke={GOLD} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" markerEnd="url(#punta)" />;
}

const ESCENAS: Record<string, () => ReactElement> = {
  empaque: () => (
    <g>
      <rect x={50} y={60} width={100} height={60} rx={6} fill={SKY} stroke={NAVY} strokeWidth={2} />
      <path d="M50 60 L100 40 L150 60" fill="#fff" stroke={NAVY} strokeWidth={2} />
      <Dispositivo x={100} y={18} rot={-20} />
    </g>
  ),
  no_probar: () => (
    <g>
      <Dispositivo x={70} y={40} />
      <g fill={SKY} opacity={0.8}><circle cx={70} cy={28} r={8} /><circle cx={60} cy={18} r={7} /><circle cx={80} cy={16} r={6} /></g>
      <path d="M110 30 L170 110 M170 30 L110 110" stroke={ROJO} strokeWidth={9} strokeLinecap="round" />
    </g>
  ),
  pulgar: () => (<g><Dispositivo x={100} y={30} /><Pulgar x={100} y={108} /></g>),
  dedos: () => (<g><Dispositivo x={100} y={30} /><Dedos x={100} y={56} /><Pulgar x={100} y={108} /></g>),
  cabeza: () => (<g><Perfil inclinada /><Flecha d="M70 40 Q50 50 52 70" /></g>),
  introducir: () => (<g><Perfil /><Dispositivo x={130} y={58} rot={180} /><Dedos x={130} y={22} /></g>),
  presionar: () => (<g><Perfil /><Dispositivo x={130} y={58} rot={180} embolo={6} /><Dedos x={130} y={22} /><Flecha d="M170 10 L170 -2" /></g>),
  retirar: () => (<g><Perfil /><Dispositivo x={150} y={30} rot={200} /><Flecha d="M160 40 Q175 20 180 6" /></g>),
  continuar: () => (
    <g>
      <rect x={20} y={100} width={160} height={14} rx={7} fill={NAVY} opacity={0.15} />
      <circle cx={40} cy={92} r={12} fill={PIEL} stroke={NAVY} strokeWidth={2} />
      <rect x={52} y={84} width={110} height={18} rx={9} fill={SKY} stroke={NAVY} strokeWidth={2} />
      <path d="M40 66 q8 -8 16 0 M36 56 q12 -12 24 0" fill="none" stroke={GOLD} strokeWidth={3} strokeLinecap="round" />
    </g>
  ),
  nuevo: () => (
    <g>
      <circle cx={60} cy={70} r={34} fill="#fff" stroke={NAVY} strokeWidth={3} />
      <path d="M60 70 L60 46 M60 70 L76 78" stroke={NAVY} strokeWidth={4} strokeLinecap="round" />
      <text x={60} y={124} textAnchor="middle" fontSize={16} fontWeight={700} fill={NAVY}>3 min</text>
      <rect x={118} y={48} width={64} height={70} rx={6} fill={SKY} stroke={NAVY} strokeWidth={2} />
      <Dispositivo x={150} y={36} />
    </g>
  ),
};

export function IlustracionNaloxona({ id, alt }: { id: string; alt: string }) {
  const tituloId = useId();
  const Escena = ESCENAS[id];
  return (
    <svg className="ilustracion" viewBox="0 -10 200 150" role="img" aria-labelledby={tituloId}>
      <title id={tituloId}>{alt}</title>
      <defs>
        <marker id="punta" viewBox="0 0 10 10" refX={5} refY={5} markerWidth={4} markerHeight={4} orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 Z" fill={GOLD} />
        </marker>
      </defs>
      <rect x={0} y={-10} width={200} height={150} rx={10} fill="#f1f3f7" />
      {Escena ? <Escena /> : null}
    </svg>
  );
}
````

---

## Archivo: `src/arbol/componentes/Informe.tsx`

````tsx
// Informe final: acciones críticas completadas, acciones a reforzar, perfil y habilidades practicadas, tiempos,
// mensaje central, recursos de ayuda, fecha de revisión clínica y aviso. No es una puntuación.
import { useEffect, useRef } from 'react';
import { CONTACTOS } from '../../content/recursos';
import type { SimulationResult } from '../../sim/tipos';
import { mmss, useT } from '../idioma';

interface Props {
  resultado: SimulationResult;
  lecciones: string[];
  onRepetir: () => void;
  onOtro: () => void;
  onRepasar: () => void;
}

export function Contactos() {
  const { t } = useT();
  return (
    <section className="panel contactos" aria-labelledby="contactos-titulo">
      <h3 id="contactos-titulo">{t('contacto.titulo')}</h3>
      <ul>
        {CONTACTOS.map((c) => (
          <li key={c.id}>
            <span>{t(c.labelKey)}{c.availabilityKey ? ` (${t(c.availabilityKey)})` : ''}</span>
            <a href={c.href} {...(c.type === 'url' ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{c.value}</a>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Informe({ resultado: r, lecciones, onRepetir, onOtro, onRepasar }: Props) {
  const { t } = useT();
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => { titulo.current?.focus(); }, []);
  const tiempo = (x: number | null) => (x === null ? t('resultado.no_ocurrio') : mmss(x));
  const tono = r.desenlace === 'sobrevive' ? '' : r.desenlace === 'muerte' ? 'muerte' : 'riesgo';
  return (
    <div className="informe">
      <h2 ref={titulo} tabIndex={-1}>{t('resultado.titulo')}</h2>
      <div className={`verdict ${tono}`}>
        <h3>{t(`resultado.desenlace.${r.desenlace}`)}</h3>
        <p><b>{t(r.mensajeCentralKey)}</b></p>
      </div>

      <div className="two">
        <section className="panel" aria-labelledby="inf-criticas">
          <h3 id="inf-criticas">{t('resultado.criticas')}</h3>
          {r.completadas.length
            ? <ul className="checklist">{r.completadas.map((x) => <li key={x.id}><span className="mark ok" aria-hidden="true">✓</span><span>{t(x.textKey, x.vars)}</span></li>)}</ul>
            : <p>{t('resultado.ninguna')}</p>}
        </section>
        <section className="panel" aria-labelledby="inf-reforzar">
          <h3 id="inf-reforzar">{t('resultado.reforzar')}</h3>
          {r.reforzar.length
            ? <ul className="checklist">{r.reforzar.map((x) => <li key={x.id}><span className="mark mid" aria-hidden="true">!</span><span>{t(x.textKey, x.vars)}</span></li>)}</ul>
            : <p>{t('resultado.ninguna')}</p>}
        </section>
      </div>

      <div className="two">
        <section className="panel" aria-labelledby="inf-practicado">
          <h3 id="inf-practicado">{t('resultado.practicado')}</h3>
          <p><b>{t('resultado.perfil')}:</b> {t(`retro.perfil.${r.perfil}`)}</p>
          <ul className="lessons">{r.practicadas.filter((x) => x.id !== 'perfil').map((x) => <li key={x.id}>{t(x.textKey)}</li>)}</ul>
        </section>
        <section className="panel" aria-labelledby="inf-tiempos">
          <h3 id="inf-tiempos">{t('resultado.tiempos')}</h3>
          <dl className="tiempos">
            <dt>{t('resultado.t_llamada')}</dt><dd>{tiempo(r.tiempos.llamada)}</dd>
            <dt>{t('resultado.t_dosis')}</dt><dd>{tiempo(r.tiempos.primeraDosis)}</dd>
            <dt>{t('resultado.t_apoyo')}</dt><dd>{tiempo(r.tiempos.primerApoyo)}</dd>
            <dt>{t('resultado.t_total')}</dt><dd>{mmss(r.tiempos.total)}</dd>
          </dl>
        </section>
      </div>

      {lecciones.length > 0 && (
        <section className="panel" aria-labelledby="inf-lecciones">
          <h3 id="inf-lecciones">{t('resultado.lecciones')}</h3>
          <ul className="lessons">{lecciones.map((l, i) => <li key={i}>{l}</li>)}</ul>
        </section>
      )}

      <div className="row acciones-fin">
        <button type="button" className="btn primary" onClick={onRepetir}>{t('resultado.repetir')}</button>
        <button type="button" className="btn" onClick={onOtro}>{t('resultado.otro')}</button>
        <button type="button" className="btn" onClick={onRepasar}>{t('resultado.repasar')}</button>
      </div>

      <h3>{t('resultado.recursos')}</h3>
      <Contactos />
      <p className="note">
        {t('resultado.revision', {
          estado: t(`resultado.revision.${r.revision.estado}`),
          fecha: r.revision.fecha ?? t('resultado.revision.sin_fecha'),
        })}
      </p>
      <p className="note">{t('resultado.aviso')}</p>
    </div>
  );
}
````

---

## Archivo: `src/arbol/componentes/Simulacion.tsx`

````tsx
// Pantalla de la simulación: muestra el nodo actual del árbol en HTML semántico. Toda la información crítica
// (signos, opciones, retroalimentación) está en texto, no en un canvas. El tiempo solo avanza al decidir.
import { useEffect, useRef, useState } from 'react';
import { EMS_DELAY } from '../../engine';
import { CLINICA } from '../../sim/config/clinica';
import {
  avanzarInformacion, elegir, llamarEnDialogo, marcarDemoVista, nodo, opcionesDisponibles, perfilDialogo, practicarNaloxona,
  quedanDispositivos, responderDialogo, seguirDialogo,
} from '../../sim/interprete';
import type { Contexto } from '../../sim/interprete';
import type { AccionMotor } from '../../engine';
import { faltaParaDosis } from '../../sim/observaciones';
import { FASES } from '../../sim/tipos';
import type { DecisionOption, EntradaRegistro, Fase, Modo, Partida } from '../../sim/tipos';
import { estadoEscena, poseDe } from '../estadoEscena';
import { mmss, useT } from '../idioma';
import { DemoNaloxona } from './DemoNaloxona';
import { Escena3D } from './Escena3D';
import type { Marca } from './Escena3D';

interface Props { ctx: Contexto; partida: Partida; modo: Modo; setPartida: (p: Partida) => void; onReiniciar: () => void; onMenu: () => void }
/** Cambia de partida. conRetro: mostrar la explicación de la decisión que se acaba de tomar. */
type Ir = (p: Partida, conRetro: boolean) => void;
interface PropsHijo { ctx: Contexto; partida: Partida; ir: Ir; modo: Modo }

/** Segundos reales que se ve la RCP o las respiraciones en la escena después de escogerlas. */
const VER_ACCION_MS = 6000;

export function Simulacion({ ctx, partida, modo, setPartida, onReiniciar, onMenu }: Props) {
  const { t } = useT();
  const n = nodo(ctx, partida.nodo);
  const titulo = useRef<HTMLHeadingElement>(null);
  const s = partida.sim;
  const guiado = modo === 'guiado';
  // Qué mostrar como "lo último que pasó": las observaciones nuevas y la explicación de la última decisión.
  const [desde, setDesde] = useState({ obs: 0, retro: -1 });
  // Resumen al terminar una fase (evaluación, pedir ayuda y naloxona, apoyo): lo que se hizo y su explicación.
  const [resumen, setResumen] = useState<{ fase: Fase; entradas: EntradaRegistro[] } | null>(null);
  const faseMax = useRef(0);
  const resumidas = useRef(0);
  const [anim, setAnim] = useState<AccionMotor>('none');
  const [pupilas, setPupilas] = useState(0);
  const reloj = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(reloj.current), []);

  const ordenFase = (id: string) => Math.max(0, FASES.indexOf(nodo(ctx, id).fase ?? 'evaluar'));
  const ir: Ir = (p, conRetro) => {
    const f = ordenFase(p.nodo);
    if (f > faseMax.current && !p.terminada) {
      const entradas = p.registro.slice(resumidas.current);
      if (entradas.length) setResumen({ fase: FASES[faseMax.current] ?? 'evaluar', entradas });
      resumidas.current = p.registro.length;
      faseMax.current = f;
    }
    setDesde({ obs: partida.observaciones.length, retro: conRetro ? p.registro.length : -1 });
    setPartida(p);
  };
  const escoger = (o: DecisionOption) => {
    const accion = o.effects?.accionMotor;
    window.clearTimeout(reloj.current);
    if (accion && accion !== 'none') {
      setAnim(accion);
      reloj.current = window.setTimeout(() => setAnim('none'), VER_ACCION_MS);
    } else setAnim('none');
    if (o.effects?.flags?.includes('vio_pupilas')) setPupilas((x) => x + 1);
    ir(elegir(ctx, partida, o.id), true);
  };
  const enfoque = `${partida.nodo}|${partida.registro.length}|${partida.dialogo?.turno ?? ''}|${partida.dialogo?.ultima ? 1 : 0}|${resumen ? 1 : 0}`;
  useEffect(() => { titulo.current?.focus(); }, [enfoque]);

  const ultima = desde.retro === partida.registro.length ? partida.registro[partida.registro.length - 1] : undefined;
  const nuevas = partida.observaciones.slice(desde.obs);
  const prompt = n.promptKeyPorPerfil?.[partida.perfil] ?? n.promptKey;
  const quedan = CLINICA.dispositivosEnKit - s.doses.length;
  const opciones = resumen || !(n.type === 'choice' || n.type === 'cpr_practice') ? [] : opcionesDisponibles(ctx, partida);
  // Iconos sobre la escena: las opciones del paso que tienen un lugar en el cuerpo o en un objeto.
  const marcas: Marca[] = opciones.filter((o) => o.ancla && o.icono).map((o) => ({
    id: `${n.id}.${o.id}`, ancla: o.ancla as Marca['ancla'], icono: o.icono as Marca['icono'], etiqueta: t(o.labelKey), onClick: () => escoger(o),
  }));
  if (!resumen && n.type === 'naloxone_practice') marcas.push({
    id: 'kit', ancla: 'kit', icono: 'naloxona', etiqueta: t('escena.kit'),
    onClick: () => document.getElementById('paso-titulo')?.scrollIntoView({ block: 'start' }),
  });
  // En un paro la naloxona se da durante la RCP, así que el resumen de "pedir ayuda" todavía no la incluye.
  const faseDelResumen = resumen?.fase === 'ayuda' && !resumen.entradas.some((e) => e.nodo === 'naloxona') ? 'fase.ayuda_sola' : `fase.${resumen?.fase ?? 'evaluar'}`;
  const pose = poseDe(partida, anim);
  const etiquetaDe = (e: EntradaRegistro) =>
    e.texto?.opcion ?? t(nodo(ctx, e.nodo).options?.find((o) => o.id === e.opcion)?.labelKey ?? e.feedbackKey ?? e.opcion);

  return (
    <div className="sim-arbol">
      <div className="estado" role="status">
        <span><b>{t('sim.tiempo')}:</b> {mmss(s.t)}</span>
        <span><b>{t('sim.ambulancia')}:</b> {s.called911 === null ? t('sim.sin_llamar')
          : s.t >= s.called911 + EMS_DELAY ? t('sim.llego') : t('sim.llega_en', { tiempo: mmss(s.called911 + EMS_DELAY - s.t) })}</span>
        <span>{t('sim.dispositivos', { quedan, total: CLINICA.dispositivosEnKit })}</span>
        <span>{t('sim.perfil', { perfil: t(`inicio.perfil.${partida.perfil}`) })}</span>
      </div>

      <div className="sim-grid">
      <Escena3D
        motor={ctx.caso.motor}
        estado={estadoEscena(partida, anim, ctx.dialogos[ctx.caso.dialogo])}
        marcas={marcas}
        lugar={t(ctx.caso.lugarKey)}
        descripcion={t('escena.alt', { lugar: t(ctx.caso.lugarKey), posicion: t(`escena.pos.${pose}`) })}
        pupilas={pupilas}
        haciendo={anim === 'none' ? undefined : t(`escena.haciendo.${anim}`)}
      />
      <div className="sim-col">
      {/* Lo último que pasó: retroalimentación de la decisión y lo que se observa. Se anuncia sin mover el foco.
          En el modo sin guía la explicación no sale aquí: llega en el resumen de la fase y en el informe. */}
      <div aria-live="polite" className="ultimo">
        {guiado && !resumen && ultima?.feedbackKey && (
          <div className={`feedback ${ultima.calidad === 'correcta' ? 'ok' : ultima.calidad === 'aceptable' ? 'mid' : 'no'}`}>
            <b>{t('sim.tu_decision')}:</b> {t(ultima.feedbackKey)}
          </div>
        )}
        {nuevas.length > 0 && (
          <div className="panel observa">
            <h3>{t('obs.titulo')}</h3>
            <ul>{nuevas.map((o, k) => <li key={`${o.clave}-${k}`}>{t(o.clave, o.vars)}</li>)}</ul>
          </div>
        )}
      </div>

      {resumen ? (
        <section className="panel paso" aria-labelledby="paso-titulo">
          <h2 id="paso-titulo" ref={titulo} tabIndex={-1}>{t('resumen.titulo', { fase: t(faseDelResumen) })}</h2>
          <ul className="checklist">
            {resumen.entradas.map((e, k) => {
              const c = e.calidad === 'correcta' ? 'ok' : e.calidad === 'aceptable' ? 'mid' : 'no';
              const fb = e.texto?.fb ?? (e.feedbackKey ? t(e.feedbackKey) : '');
              return (
                <li key={k}>
                  <span className={`mark ${c}`} aria-hidden="true">{c === 'ok' ? '✓' : c === 'mid' ? '!' : '✕'}</span>
                  <span><b><span className="solo-lector">{t(`resumen.${e.calidad}`)}: </span>{etiquetaDe(e)}</b>{fb && <small>{fb}</small>}</span>
                </li>
              );
            })}
          </ul>
          <button type="button" className="btn primary" onClick={() => setResumen(null)}>{t('sim.continuar')}</button>
        </section>
      ) : (
      <section className="panel paso" aria-labelledby="paso-titulo">
        <h2 id="paso-titulo" ref={titulo} tabIndex={-1}>{t(prompt)}</h2>
        {n.requiereRevisionClinica && <p className="revision">{t('sim.revision')}</p>}
        {guiado && n.pistaKey && <p className="pista"><b>{t('sim.pista')}:</b> {t(n.pistaKey)}</p>}

        {n.type === 'information' && (
          <>
            {n.id === 'encontrar' && <p className="lead">{t(ctx.caso.introKey)}</p>}
            {n.id === 'aviso' && (
              <>
                <p className="lead">{t('nodo.aviso.texto')}</p>
                <h3>{t('objetivo.titulo')}</h3>
                <ul className="lessons">{ctx.caso.objetivos.map((o) => <li key={o.id}>{t(o.textKey)}</li>)}</ul>
              </>
            )}
            <button type="button" className="btn primary" onClick={() => ir(avanzarInformacion(ctx, partida), false)}>{t('sim.continuar')}</button>
          </>
        )}

        {(n.type === 'choice' || n.type === 'cpr_practice') && (
          <>
            {n.id === 'decidir' && s.doses.length > 0 && quedanDispositivos(s) && faltaParaDosis(s) > 0 && (
              <p className="note">{t('sim.falta_dosis', { seg: Math.ceil(faltaParaDosis(s)) })}</p>
            )}
            {n.id === 'decidir' && !quedanDispositivos(s) && <p className="note">{t('sim.sin_dispositivos', { total: CLINICA.dispositivosEnKit })}</p>}
            <div className="opts" role="group" aria-label={t('sim.opciones')}>
              {opciones.map((o) => (
                <button key={o.id} type="button" className="btn opcion" onClick={() => escoger(o)}>{t(o.labelKey)}</button>
              ))}
            </div>
          </>
        )}

        {n.type === 'naloxone_practice' && <PracticaNaloxona ctx={ctx} partida={partida} ir={ir} modo={modo} />}
        {n.type === 'dialogue' && <Dialogo ctx={ctx} partida={partida} ir={ir} modo={modo} />}
      </section>
      )}
      </div>
      </div>

      <div className="row">
        <button type="button" className="btn ghost reiniciar" onClick={onReiniciar}>{t('sim.reiniciar')}</button>
        <button type="button" className="btn ghost" onClick={onMenu}>{t('menu.volver')}</button>
      </div>
    </div>
  );
}

// ---------- Práctica de naloxona ----------
function PracticaNaloxona({ ctx, partida, ir }: PropsHijo) {
  const { t } = useT();
  const yaVio = partida.flags.includes('vio_demo') || partida.sim.doses.length > 0;
  const [demo, setDemo] = useState(!yaVio);
  const [resp, setResp] = useState<number[]>([]);
  const [vista, setVista] = useState<number | null>(null);
  const foco = useRef<HTMLHeadingElement>(null);
  const retro = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!demo) foco.current?.focus(); }, [demo, resp.length]);
  // Al escoger, los botones se reemplazan por la explicación: el foco pasa a la explicación para no perderse.
  useEffect(() => { if (vista !== null) retro.current?.focus(); }, [vista]);

  if (demo) {
    return <DemoNaloxona textoFin={t('demo.terminar')} onFin={(vio) => {
      setDemo(false);
      if (vio) ir(marcarDemoVista(partida), false);
    }} />;
  }
  // Si se pierde esta dosis, ¿queda otro dispositivo para intentarlo de nuevo?
  const quedaOtro = partida.sim.doses.length + 1 < CLINICA.dispositivosEnKit;
  const i = resp.length;
  const paso = ctx.practica[i];
  const elegida = vista !== null ? paso?.o[vista] : undefined;
  const perdio = elegida?.wasted === true;
  const termina = perdio || i === ctx.practica.length - 1;

  if (!paso) return null;
  return (
    <div className="practica">
      <h3 ref={foco} tabIndex={-1}>{t('practica.titulo')} · {t('practica.paso', { n: i + 1, total: ctx.practica.length })}</h3>
      <p>{paso.q}</p>
      {elegida ? (
        <>
          <div ref={retro} tabIndex={-1} className={`feedback ${elegida.ok ? 'ok' : perdio ? 'no' : 'mid'}`} aria-live="polite">{elegida.fb}</div>
          <button type="button" className="btn primary" onClick={() => {
            const todas = [...resp, vista as number];
            setVista(null);
            if (termina) { setResp([]); ir(practicarNaloxona(ctx, partida, todas), true); }
            else setResp(todas);
          }}>{termina ? (perdio && quedaOtro ? t('practica.nuevo') : t('practica.dar')) : t('practica.siguiente')}</button>
        </>
      ) : (
        <div className="opts" role="group" aria-label={t('sim.opciones')}>
          {paso.o.map((o, k) => <button key={k} type="button" className="btn opcion" onClick={() => setVista(k)}>{o.t}</button>)}
        </div>
      )}
      <button type="button" className="btn ghost" onClick={() => setDemo(true)}>{t('practica.ver_demo')}</button>
    </div>
  );
}

// ---------- Conversación al despertar ----------
function Dialogo({ ctx, partida, ir, modo }: PropsHijo) {
  const { t, tg } = useT();
  const d = partida.dialogo;
  const perfil = perfilDialogo(ctx);
  if (!d) return null;
  const v = perfil.variantes[d.variante];
  const turno = perfil.turnos[d.turno];
  if (!v || !turno) return null;
  const C = CLINICA.dialogo;
  const genero = perfil.lo === 'la' ? 'f' : 'm';
  const nivel = d.agitacion >= C.etiquetaMuyAlta ? 'dialogo.muy_alta' : d.agitacion >= C.etiquetaBaja ? 'dialogo.alta' : 'dialogo.baja';
  const linea = d.turno === 0 ? v.dice : (d.agitacion >= C.lineaAlta ? turno.alta : turno.baja) ?? v.dice;
  const elegida = d.ultima ? turno.o[d.ultima.opcion] : undefined;
  const texto = (o: { t: string; accion?: string }) =>
    o.accion === 'cancelar' && partida.sim.called911 === null ? t('dialogo.cancelar_sin_911') : o.t;

  return (
    <div className="dialogo">
      <p className="eyebrow">{t('dialogo.turno', { n: d.turno + 1, total: perfil.turnos.length })}</p>
      {d.turno === 0 && <p>{v.escena}</p>}
      <p className="dice">{linea}</p>
      <div className="agit" role="meter" aria-label={t('dialogo.agitacion')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(d.agitacion)} aria-valuetext={tg(nivel, genero)}>
        <span>{t('dialogo.agitacion')}</span>
        <span className="bar"><i className={nivel === 'dialogo.muy_alta' ? 'alta' : nivel === 'dialogo.baja' ? 'baja' : ''} style={{ width: `${d.agitacion}%` }} /></span>
        <b>{tg(nivel, genero)}</b>
      </div>
      {elegida ? (
        <>
          {/* Sin guía: se ve cómo reacciona la persona (agitación), pero la explicación queda para el informe. */}
          {modo === 'guiado' && <div className={`feedback ${elegida.ok}`} aria-live="polite">{elegida.fb}</div>}
          {d.ultima?.seVa && <p className="dice">{perfil.fin.seVa}</p>}
          {d.fin === 'calma' && <p className="dice">{d.cancelo && perfil.fin.calmaSinAmbulancia ? perfil.fin.calmaSinAmbulancia : perfil.fin.calma}</p>}
          {d.fin === 'malaGana' && <p className="dice">{perfil.fin.malaGana}</p>}
          <button type="button" className="btn primary" onClick={() => ir(seguirDialogo(ctx, partida), false)}>{t('dialogo.seguir')}</button>
        </>
      ) : (
        <>
          <p className="note">{t('dialogo.que_dices')}</p>
          <div className="opts" role="group" aria-label={t('sim.opciones')}>
            {d.orden.map((k) => {
              const o = turno.o[k];
              return o ? <button key={k} type="button" className="btn opcion" onClick={() => ir(responderDialogo(ctx, partida, k), false)}>{texto(o)}</button> : null;
            })}
          </div>
          {partida.sim.called911 === null && (
            <button type="button" className="btn ghost" onClick={() => ir(llamarEnDialogo(ctx, partida), false)}>{t('dialogo.llamar')}</button>
          )}
        </>
      )}
    </div>
  );
}
````

---

## Archivo: `src/arbol/contexto.ts`

````ts
// Arma el contexto del intérprete con el contenido existente. DESPERTAR, NARC_STEPS y LLAMAR siguen en
// content.js (los comparte el simulador clásico); aquí se validan con Zod antes de usarlos.
import { CASE_INFO, DESPERTAR, LLAMAR, NARC_STEPS } from '../content.js';
import { ARBOL } from '../sim/arbol/arbol';
import { EsquemaDialogo } from '../sim/arbol/esquemas';
import type { Contexto, PasoPractica } from '../sim/interprete';
import type { CaseDefinition, DialogueProfile } from '../sim/tipos';

export const DIALOGOS: Record<string, DialogueProfile> = Object.fromEntries(
  Object.entries(DESPERTAR as Record<string, unknown>).map(([k, v]) => [k, EsquemaDialogo.parse(v)]),
);

export const PRACTICA: PasoPractica[] = NARC_STEPS as PasoPractica[];

/** "Para recordar en este caso": las mismas lecciones del simulador clásico (CASE_INFO en content.js). */
export function leccionesDe(motor: string): string[] {
  const info = (CASE_INFO as Record<string, { lessons?: unknown }>)[motor];
  return Array.isArray(info?.lessons) ? info.lessons.filter((x): x is string => typeof x === 'string') : [];
}

export function crearContexto(caso: CaseDefinition, extra: Partial<Contexto> = {}): Contexto {
  return { arbol: ARBOL, caso, dialogos: DIALOGOS, practica: PRACTICA, llamarEnDialogo: { d: (LLAMAR as { d: number }).d }, ...extra };
}
````

---

## Archivo: `src/arbol/estadoEscena.ts`

````ts
// Traduce la partida al estado que dibuja la escena 3D (Scene3D.update). Las mismas reglas del simulador clásico
// (render y poseName en ui.js): pose, respiración, cianosis, pupilas, teléfono, dosis usadas y conducta al despertar.
import { derived } from '../engine';
import type { AccionMotor } from '../engine';
import type { DialogueProfile, Partida } from '../sim/tipos';

export type Pose = 'supine' | 'open' | 'side' | 'sitting';

export interface EstadoEscena {
  pose: Pose;
  anim: AccionMotor;
  rr: number;
  arrest: boolean;
  cyan: number;
  cons: number;
  vomit: boolean;
  phone: boolean;
  dosesUsed: number;
  pupil: number;
  agit: number;
  emocion: string | null;
}

export function poseDe(p: Partida, anim: AccionMotor): Pose {
  const s = p.sim;
  if (derived(s).cons === 3 && !s.arrest) return 'sitting';
  if (s.position === 'lado') return 'side';
  if (s.airwayOpen || anim !== 'none') return 'open';
  return 'supine';
}

export function estadoEscena(p: Partida, anim: AccionMotor, dialogo: DialogueProfile | undefined): EstadoEscena {
  const s = p.sim, d = derived(s);
  const variante = p.dialogo ? dialogo?.variantes[p.dialogo.variante] : undefined;
  return {
    pose: poseDe(p, anim),
    anim,
    rr: s.arrest ? 0 : d.rr,
    arrest: s.arrest,
    cyan: Math.max(0, Math.min(1, (92 - s.o2) / 42)),
    cons: d.cons,
    vomit: s.vomitAt !== null && s.t - s.vomitAt < 600,
    phone: s.called911 !== null,
    dosesUsed: s.doses.length,
    pupil: d.pupil,
    agit: (p.dialogo?.agitacion ?? 0) / 100,
    emocion: p.dialogo ? (p.dialogo.fin === 'calma' ? 'gratitud' : variante?.emocion ?? null) : null,
  };
}
````

---

## Archivo: `src/arbol/idioma.tsx`

````tsx
// Contexto de idioma para los componentes: t(clave, vars) y tg(clave, género, vars).
import { createContext, useContext } from 'react';
import { traducir, traducirGenero } from '../i18n/i18n';
import type { Idioma, Variables } from '../i18n/i18n';
import type { Genero } from '../sim/tipos';

export interface Traductor {
  idioma: Idioma;
  t: (clave: string, vars?: Variables) => string;
  tg: (clave: string, genero: Genero, vars?: Variables) => string;
}

export function crearTraductor(idioma: Idioma): Traductor {
  return {
    idioma,
    t: (clave, vars) => traducir(idioma, clave, vars),
    tg: (clave, genero, vars) => traducirGenero(idioma, clave, genero, vars),
  };
}

export const IdiomaContexto = createContext<Traductor>(crearTraductor('es-PR'));
export const useT = (): Traductor => useContext(IdiomaContexto);

export function mmss(seg: number): string {
  const s = Math.max(0, Math.round(seg));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
````

---

## Archivo: `src/arbol/main.tsx`

````tsx
// Punto de entrada de arbol.html. Antes de mostrar la aplicación, valida el árbol y su contenido: si hay errores,
// los muestra y no arranca (nodos sin destino, ramas inalcanzables, textos faltantes, etc.).
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles.css';
import './arbol.css';
import en from '../content/locales/en-US.json';
import es from '../content/locales/es-PR.json';
import { ARBOL } from '../sim/arbol/arbol';
import { validateDecisionTree } from '../sim/arbol/validar';
import { CASOS_ARBOL } from '../sim/casos/casos';
import { App } from './App';
import { DIALOGOS } from './contexto';

const raiz = document.getElementById('raiz');
if (!raiz) throw new Error('Falta el elemento #raiz');

// Dentro de un iframe: avisa a la página que lo contiene la altura del contenido para que ajuste el marco
// (docs/despliegue.md). Solo envía un número; nada de lo que la persona escoge.
if (window.self !== window.top) {
  const avisar = () => window.parent.postMessage({ tipo: 'dspr-simulador-altura', altura: document.documentElement.scrollHeight }, '*');
  new ResizeObserver(avisar).observe(document.body);
}

const problemas = Object.values(CASOS_ARBOL).map((caso) =>
  validateDecisionTree(ARBOL, { caso, dialogos: DIALOGOS, textos: es, otrosIdiomas: { 'en-US': en } }));
const errores = problemas.flatMap((p) => p.errores);
if (import.meta.env.DEV) for (const a of problemas.flatMap((p) => p.advertencias)) console.warn(`[árbol] ${a.codigo}: ${a.mensaje}`);

createRoot(raiz).render(
  <StrictMode>
    {errores.length
      ? (
        <div className="panel" role="alert">
          <h1>{(es as Record<string, string>)['app.error_contenido']}</h1>
          <ul>{errores.map((e, i) => <li key={i}><code>{e.codigo}</code> {e.mensaje}</li>)}</ul>
        </div>
      )
      : <App />}
  </StrictMode>,
);
````

---

## Archivo: `src/charts.js`

````js
// Gráficas SVG de oxígeno y respiraciones.
import { fmt } from './util.js';

function drawChart(svg, o) {
  const W = Math.max(280, Math.round(svg.getBoundingClientRect().width || svg.parentNode.clientWidth || 600));
  const H = o.h, L = 34, Rm = 10, T = (o.events.length && o.labels) ? 30 : 8, B = 20;
  const tMax = Math.max(120, Math.ceil(o.tEnd / 60) * 60);
  const x = (t) => L + (t / tMax) * (W - L - Rm);
  const y = (v) => T + (1 - v / o.yMax) * (H - T - B);
  let g = '';
  if (o.band) g += `<rect x="${L}" y="${y(o.band[1])}" width="${W - L - Rm}" height="${y(o.band[0]) - y(o.band[1])}" fill="${o.bandColor}"/>`;
  for (const v of o.yTicks) g += `<line x1="${L}" x2="${W - Rm}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-width="1"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="10.5" fill="var(--muted)">${v}</text>`;
  const step = tMax <= 480 ? 60 : tMax <= 960 ? 120 : 240;
  for (let t = 0; t <= tMax; t += step) g += `<text x="${x(t)}" y="${H - 5}" text-anchor="middle" font-size="10.5" fill="var(--muted)">${t / 60} min</text>`;
  let lastX = -99, lane = 0;
  for (const e of o.events) {
    const ex = x(e.t);
    lane = ex - lastX < 52 ? (lane + 1) % 2 : 0; lastX = ex;
    g += `<line x1="${ex}" x2="${ex}" y1="${T - 2}" y2="${H - B}" stroke="${e.color}" stroke-width="1.5" stroke-dasharray="3 3"/>`;
    if (o.labels) g += `<text x="${Math.min(ex + 3, W - Rm - 46)}" y="${10 + lane * 11}" font-size="10" font-weight="600" fill="var(--ink)">${e.label}</text>`;
  }
  const pts = o.data.map(([t, v]) => `${x(t).toFixed(1)},${y(Math.min(o.yMax, v)).toFixed(1)}`);
  g += `<polyline points="${pts.join(' ')}" fill="none" stroke="var(--navy)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  const last = o.data[o.data.length - 1];
  if (last) g += `<circle cx="${x(last[0])}" cy="${y(Math.min(o.yMax, last[1]))}" r="4" fill="var(--navy)" stroke="var(--surface)" stroke-width="2"/>`;
  g += `<g class="hover" style="display:none"><line class="hl" y1="${T}" y2="${H - B}" stroke="var(--muted)" stroke-width="1"/><circle class="hc" r="4.5" fill="var(--gold)" stroke="var(--surface)" stroke-width="2"/></g>`;
  g += `<rect x="${L}" y="0" width="${W - L - Rm}" height="${H}" fill="transparent" class="hit"/>`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = g;
  if (!o.hover) return;
  const tip = svg.parentNode.querySelector('.tip') || Object.assign(svg.parentNode.appendChild(document.createElement('div')), { className: 'tip', hidden: true });
  const hov = svg.querySelector('.hover'), hit = svg.querySelector('.hit');
  const move = (ev) => {
    const r = svg.getBoundingClientRect(), sx = (ev.clientX - r.left) * (W / r.width);
    const t = ((sx - L) / (W - L - Rm)) * tMax;
    let best = o.data[0]; for (const p of o.data) if (Math.abs(p[0] - t) < Math.abs(best[0] - t)) best = p;
    const px = x(best[0]), py = y(Math.min(o.yMax, best[1]));
    hov.style.display = ''; hov.querySelector('.hl').setAttribute('x1', px); hov.querySelector('.hl').setAttribute('x2', px);
    hov.querySelector('.hc').setAttribute('cx', px); hov.querySelector('.hc').setAttribute('cy', py);
    tip.hidden = false; tip.style.left = (px / W) * r.width + 'px'; tip.style.top = ((py / H) * r.height + 18) + 'px';
    tip.textContent = `${fmt(best[0])} · ${o.fmtV(best[1])}`;
  };
  hit.addEventListener('pointermove', move);
  hit.addEventListener('pointerleave', () => { hov.style.display = 'none'; tip.hidden = true; });
}

export { drawChart };
````

---

## Archivo: `src/content/locales/en-US.json`

````json
{}
````

---

## Archivo: `src/content/locales/es-PR.json`

````json
{
  "app.titulo": "Simulador de respuesta a sobredosis",
  "app.subtitulo": "Simulador por pasos con árbol de decisiones",
  "app.idioma": "Idioma",
  "app.idioma.es-PR": "Español (Puerto Rico)",
  "app.idioma.en-US": "English (pendiente)",
  "app.error_contenido": "El contenido del simulador tiene errores y no se puede usar todavía.",
  "app.clasico": "Abrir el simulador clásico",

  "menu.jugar": "Jugar",
  "menu.tutorial": "Tutorial",
  "menu.controles": "Controles",
  "menu.naloxona": "Cómo usar la naloxona",
  "menu.volver": "Menú principal",

  "tutorial.pregunta.titulo": "¿Ver el tutorial primero?",
  "tutorial.pregunta.texto": "Se recomienda completar el tutorial antes de tu primer escenario.",
  "tutorial.ver": "Ver el tutorial",
  "tutorial.saltar": "Escoger escenario",
  "tutorial.titulo": "Tutorial",
  "tutorial.paso.1": "Vas a encontrar a una persona que no responde. En cada paso decides qué hacer.",
  "tutorial.paso.2": "Toca un icono sobre la escena para actuar sobre esa parte: la cabeza, el pecho, el teléfono o el kit de naloxona. Las mismas opciones están en una lista junto a la escena.",
  "tutorial.paso.3": "Arrastra sobre la escena para girarla. Usa los botones «Vista general» y «Cara» para cambiar la cámara.",
  "tutorial.paso.4": "El reloj solo avanza cuando decides. Cada decisión toma tiempo y el cuerpo de la persona responde.",
  "tutorial.paso.5": "Al terminar cada fase verás un resumen, y al final un informe con lo que hiciste bien y lo que debes reforzar.",

  "controles.titulo": "Controles",
  "controles.raton": "Ratón",
  "controles.raton.texto": "Haz clic en un icono o en una opción para escoger. Arrastra sobre la escena para girarla y usa la rueda para acercarte.",
  "controles.tactil": "Pantalla táctil",
  "controles.tactil.texto": "Toca un icono o una opción para escoger. Arrastra con un dedo para girar la escena y pellizca para acercarte.",
  "controles.teclado": "Teclado",
  "controles.teclado.texto": "Usa Tab para moverte entre las opciones y Enter o la barra espaciadora para escoger. Todo el simulador se puede usar solo con el teclado.",

  "escenarios.titulo": "Escenarios",
  "escenarios.texto": "Escoge un escenario para continuar.",
  "escenarios.volver": "Cambiar de escenario",

  "modo.titulo": "Escoge el modo",
  "modo.texto": "El modo guiado se recomienda la primera vez.",
  "modo.guiado": "Modo guiado",
  "modo.guiado.ayuda": "Verás pistas y la explicación después de cada decisión.",
  "modo.sin_guia": "Modo sin guía",
  "modo.sin_guia.ayuda": "Sin pistas. Las explicaciones llegan al terminar cada fase y en el informe final.",

  "escena.vista_general": "Vista general",
  "escena.cara": "Cara",
  "escena.kit": "Kit de naloxona",
  "escena.alt": "Escena 3D: {lugar}. {posicion}",
  "escena.pos.supine": "La persona está boca arriba en el piso.",
  "escena.pos.open": "La persona está boca arriba, con la cabeza inclinada hacia atrás.",
  "escena.pos.side": "La persona está de lado, en posición de rescate.",
  "escena.pos.sitting": "La persona está sentada y despierta.",
  "escena.haciendo.cpr": "Haciendo RCP",
  "escena.haciendo.breaths": "Dando respiraciones de rescate",

  "fase.evaluar": "Evaluación",
  "fase.ayuda": "Pedir ayuda y naloxona",
  "fase.ayuda_sola": "Pedir ayuda",
  "fase.apoyo": "Apoyo a la respiración",
  "fase.despertar": "Al despertar",
  "resumen.titulo": "Resumen: {fase}",
  "resumen.correcta": "Bien",
  "resumen.aceptable": "Mejorable",
  "resumen.incorrecta": "A reforzar",
  "sim.pista": "Pista",

  "inicio.titulo": "Identifica, actúa y salva una vida",
  "inicio.lead": "Encuentras a una persona que no responde. En cada paso escoges qué hacer. El tiempo solo avanza cuando decides, así que puedes pensar con calma.",
  "inicio.caso": "1. Escoge el caso",
  "inicio.casos_nota": "Los cuatro casos usan el mismo árbol de decisiones. También puedes usar el simulador clásico, con escena 3D y acciones libres.",
  "inicio.perfil.pregunta": "En esta simulación, ¿quieres practicar la respuesta con conocimientos de RCP?",
  "inicio.perfil.cpr_trained": "Sí, asumir que tengo capacitación en RCP",
  "inicio.perfil.basic_responder": "No, practicar una respuesta básica",
  "inicio.perfil.unsure": "No estoy seguro",
  "inicio.perfil.ayuda.cpr_trained": "Practicarás respiraciones de rescate y RCP con 30 compresiones y 2 respiraciones.",
  "inicio.perfil.ayuda.basic_responder": "Practicarás llamar al 9-1-1, dar la naloxona rápido y seguir las instrucciones del operador. No hace falta un certificado para ayudar.",
  "inicio.perfil.ayuda.unsure": "Practicarás la respuesta básica. Recuerda: el operador del 9-1-1 te puede guiar paso a paso.",
  "inicio.comenzar": "Comenzar",
  "inicio.aviso": "Basado en los materiales educativos del Departamento de Salud y en las guías de la American Heart Association y los CDC. Los tiempos y signos están simplificados para el adiestramiento. No sustituye un curso certificado de RCP. En una emergencia real, llama al 9-1-1.",

  "caso.fentanilo.titulo": "Fentanilo",
  "caso.fentanilo.lugar": "Baño · Bayamón",
  "caso.fentanilo.intro": "Llegas a casa de tu primo y lo encuentras tirado en el piso del baño. No contesta cuando lo llamas. Cerca hay una jeringuilla y un papelito doblado.",
  "caso.fentanilo.corto": "Tu primo no responde en el piso del baño.",
  "caso.pastillas.titulo": "Pastilla falsa",
  "caso.pastillas.lugar": "Sala · fiesta en Carolina",
  "caso.pastillas.corto": "Una joven de 16 años se tomó una pastilla en una fiesta.",
  "caso.pastillas.intro": "Celebras en tu casa el cumpleaños 16 de tu hija. Sus amigos te buscan asustados: Valeria, una compañera de la escuela, se tomó una pastilla que alguien le vendió como \"Percocet\". Está en el piso de la sala, ronca muy fuerte y no se despierta cuando la llamas. Sus amigos te piden que no llames a nadie.",
  "caso.xilazina.titulo": "Xilazina + fentanilo",
  "caso.xilazina.lugar": "Callejón · Santurce",
  "caso.xilazina.corto": "Un hombre inconsciente con heridas en las piernas.",
  "caso.xilazina.intro": "Camino al trabajo ves a un hombre tirado contra una pared. No responde. Tiene heridas abiertas en las piernas, algo que se ve cuando hay xilazina (\"anestesia de caballo\") mezclada con fentanilo.",
  "caso.tardio.titulo": "Adulto mayor",
  "caso.tardio.lugar": "Cuarto · Ponce",
  "caso.tardio.corto": "Don Ramón, de 72 años, tomó de más sus pastillas para el dolor.",
  "caso.tardio.intro": "Don Ramón, tu vecino de 72 años, vive solo y toma pastillas recetadas para el dolor. Su hija no ha podido comunicarse con él desde la mañana. Entras con ella y lo encuentran en el piso del cuarto. En la mesa de noche hay un frasco abierto y pastillas regadas. Tiene los labios morados y cada tanto hace un ruido corto, como un jadeo.",

  "objetivo.titulo": "Lo que vas a practicar",
  "objetivo.reconocer": "Reconocer una posible sobredosis por opioides: no responde y no respira normalmente.",
  "objetivo.llamar": "Llamar al 9-1-1 en altavoz y seguir las instrucciones del operador.",
  "objetivo.naloxona": "Administrar la naloxona nasal correctamente y saber cuándo usar un dispositivo nuevo.",
  "objetivo.respirar": "Ayudar a respirar o hacer RCP, según tu capacitación y lo que indique el operador.",
  "objetivo.quedarse": "Poner a la persona de lado cuando respire por su cuenta, quedarte y vigilar su respiración.",
  "objetivo.xilazina": "Saber que la naloxona no revierte la xilazina, pero se da igual: puede volver a respirar y seguir dormida.",
  "objetivo.rcp_inmediata": "Empezar la RCP de inmediato si no respira o solo jadea, sin esperar por la naloxona.",

  "nodo.aviso.prompt": "Antes de empezar",
  "nodo.aviso.texto": "Aviso de contenido: esta simulación muestra a una persona con una sobredosis por opioides. Es un adiestramiento y no sustituye un curso certificado de RCP. El tiempo solo avanza cuando decides, y puedes reiniciar el caso cuando quieras.",
  "nodo.encontrar.prompt": "Esto es lo que encuentras",
  "nodo.seguridad.prompt": "Antes de acercarte, ¿qué haces?",
  "nodo.responde.prompt": "La persona está en el piso y no se mueve. ¿Qué haces primero?",
  "nodo.eval_respuesta.prompt": "Compruebas si responde.",
  "nodo.respiracion.prompt": "No responde. ¿Qué revisas ahora?",
  "nodo.eval_respiracion.prompt": "Revisas cómo respira.",
  "nodo.llamar.prompt": "No responde y no respira normalmente. ¿Qué haces ahora?",
  "nodo.llamar_paro.prompt": "No respira; solo jadea de vez en cuando. ¿Qué haces?",
  "nodo.operador.prompt": "El operador del 9-1-1 te escucha en altavoz.",
  "nodo.operador.cpr_trained": "El operador del 9-1-1 te escucha en altavoz. Te pide que le des la naloxona y que, como tienes capacitación en RCP, ayudes a respirar a la persona o hagas RCP si hace falta.",
  "nodo.operador.basic_responder": "El operador del 9-1-1 te escucha en altavoz y te va a guiar paso a paso. Lo primero: dale la naloxona. Aunque no sepas RCP, dar la naloxona rápido puede salvar una vida.",
  "nodo.operador.unsure": "El operador del 9-1-1 te escucha en altavoz. Si tienes dudas sobre qué hacer, no importa: el operador te guía paso a paso. Lo primero: dale la naloxona.",
  "nodo.naloxona.prompt": "Administra la naloxona (Narcan 4 mg nasal)",
  "nodo.via_aerea.prompt": "Ya le diste la naloxona. Tarda de 2 a 3 minutos en hacer efecto. ¿Qué haces mientras tanto?",
  "nodo.apoyo.prompt": "Revisas si respira.",
  "nodo.ventilar.prompt": "Sigue sin despertar y respira muy lento. ¿Qué haces?",
  "nodo.rcp.prompt": "No respira o solo jadea. ¿Qué haces?",
  "nodo.reevaluar.prompt": "Vuelves a revisar la respiración.",
  "nodo.decidir.prompt": "Sigue sin despertar y respira muy poco. ¿Qué haces?",
  "nodo.lateral.prompt": "Respira por su cuenta, pero sigue sin despertar del todo. ¿Qué haces?",
  "nodo.vigilar.prompt": "¿Qué haces ahora?",
  "nodo.eval_vigilar.prompt": "Vigilas su respiración.",
  "nodo.vomito.prompt": "La naloxona empieza a hacer efecto y la persona vomita mientras sigue boca arriba y medio inconsciente.",
  "nodo.paro.prompt": "La persona deja de respirar. Solo jadea de vez en cuando y no se mueve. Su corazón se detuvo.",
  "nodo.pulso.prompt": "Con la RCP y la naloxona vuelve a tener pulso y empieza a respirar por su cuenta, todavía lento.",
  "nodo.despierta.prompt": "Despertó",
  "nodo.esperar.prompt": "¿Qué haces mientras llega la ayuda?",
  "nodo.resultado.prompt": "Resultado de tu intervención",

  "op.seguridad.mirar": "Mirar rápido que el lugar sea seguro para ti (agujas u otros peligros) y acercarte",
  "fb.seguridad.mirar": "Bien. Un vistazo de unos segundos basta: fíjate si hay agujas u otros peligros antes de arrodillarte.",
  "op.seguridad.correr": "Acercarte de inmediato sin mirar alrededor",
  "fb.seguridad.correr": "Ayudar rápido es importante, pero un vistazo de unos segundos te protege de agujas u otros peligros.",

  "op.responde.llamar_frotar": "Llamar a la persona fuerte por su nombre y frotarle el centro del pecho con los nudillos",
  "fb.responde.llamar_frotar": "Correcto: así compruebas si responde. Es uno de los signos de la tríada.",
  "op.responde.agua": "Echarle agua fría",
  "fb.responde.agua": "Es un mito: el agua fría no revierte una sobredosis, hace perder tiempo y puede causar que se ahogue o se enfríe.",
  "op.responde.dormir": "Dejar que \"duerma la nota\"",
  "fb.responde.dormir": "Roncar o no despertar es una emergencia, no un sueño profundo. Cada minuto cuenta.",

  "op.respiracion.mirar_pecho": "Acercar la cara a su boca y mirar el pecho durante 10 segundos",
  "fb.respiracion.mirar_pecho": "Correcto: así sabes si respira normalmente, muy lento o nada.",
  "op.respiracion.pupilas": "Abrirle un párpado y mirarle las pupilas",
  "fb.respiracion.pupilas": "Las pupilas muy pequeñas son parte de la tríada. Ahora revisa cómo respira.",

  "op.llamar.altavoz": "Llamar al 9-1-1 y poner el teléfono en altavoz",
  "fb.llamar.altavoz": "Correcto. Con el altavoz tienes las manos libres y el operador te puede guiar mientras ayudas.",
  "op.llamar.esperar": "Esperar un poco a ver si reacciona",
  "fb.llamar.esperar": "Esperar hace perder tiempo con poco oxígeno. Llama al 9-1-1 de inmediato.",
  "op.llamar.no_llamar": "No llamar, para que nadie se meta en problemas",
  "fb.llamar.no_llamar": "Aunque te pidan que no llames, llama al 9-1-1: la vida de la persona va primero.",

  "op.llamar_paro.altavoz_rcp": "Llamar al 9-1-1 en altavoz y empezar la RCP de inmediato",
  "fb.llamar_paro.altavoz_rcp": "Correcto. Si no respira o solo jadea, la RCP no se demora por la naloxona. Jadear de vez en cuando no es respirar.",
  "op.llamar_paro.altavoz_compresiones": "Llamar al 9-1-1 en altavoz y empezar las compresiones que te indique el operador",
  "fb.llamar_paro.altavoz_compresiones": "Correcto. No necesitas un certificado: el operador te guía para hacer compresiones en el centro del pecho.",
  "op.llamar_paro.naloxona_primero": "Llamar al 9-1-1 y darle la naloxona antes de empezar la RCP",
  "fb.llamar_paro.naloxona_primero": "Si no respira o solo jadea, la RCP va primero. Si hay otra persona, que dé la naloxona mientras tú sigues con las compresiones.",

  "op.via_aerea.abrir": "Poner a la persona boca arriba, inclinarle la cabeza hacia atrás y subirle la barbilla",
  "fb.via_aerea.abrir": "Correcto: así la lengua no tapa el paso del aire.",
  "op.via_aerea.esperar": "Esperar a que la naloxona haga efecto",
  "fb.via_aerea.esperar": "Mientras la naloxona hace efecto, el cerebro sigue sin suficiente oxígeno. Abre la vía aérea y ayuda a la persona a respirar.",

  "op.ventilar.respiraciones": "Dar respiraciones de rescate: una cada 5 segundos durante 1 minuto",
  "fb.ventilar.respiraciones": "Correcto: las respiraciones llevan oxígeno al cerebro mientras la naloxona hace efecto.",
  "op.ventilar.operador": "Mantenerle la barbilla arriba y hacer lo que te indique el operador del 9-1-1 (1 min)",
  "fb.ventilar.operador": "Bien. Mantener la vía aérea abierta y seguir al operador es lo que puedes hacer sin capacitación. Si te guía para dar respiraciones o compresiones, hazlo.",
  "op.ventilar.esperar": "Solo esperar a su lado (1 min)",
  "fb.ventilar.esperar": "Respira tan lento que el oxígeno sigue bajando. Ayúdale a respirar o sigue las instrucciones del operador.",

  "op.rcp.rcp_30_2": "Empezar la RCP: 30 compresiones fuertes y rápidas en el centro del pecho y 2 respiraciones, sin parar (2 min)",
  "fb.rcp.rcp_30_2": "Correcto. Si no respira o solo jadea, la RCP mueve la sangre y el oxígeno mientras la naloxona hace efecto.",
  "op.rcp.compresiones_guiadas": "Hacer compresiones en el centro del pecho como te indica el operador del 9-1-1 (2 min)",
  "fb.rcp.compresiones_guiadas": "Bien. No necesitas un certificado para ayudar: el operador te dice dónde y qué tan rápido presionar.",
  "op.rcp.naloxona": "Darle la naloxona rápido y volver a la RCP",
  "fb.rcp.naloxona": "Bien: la naloxona ayuda a que vuelva a respirar. Dásela rápido y no detengas la RCP más de lo necesario. Si hay otra persona, que la dé ella.",
  "op.rcp.de_lado": "Ponerla de lado",
  "fb.rcp.de_lado": "La posición de rescate es para quien respira por su cuenta. Si no respira, hace falta RCP.",

  "op.decidir.segunda_dosis": "Darle otra dosis de naloxona con un dispositivo nuevo, en la otra fosa nasal",
  "fb.decidir.segunda_dosis": "Correcto. Pasaron 3 minutos y no responde. Cada dispositivo tiene una sola dosis, así que se usa uno nuevo.",
  "op.decidir.seguir_apoyo": "Seguir ayudándole a respirar",
  "fb.decidir.seguir_apoyo": "Bien: el apoyo respiratorio no se detiene mientras esperas que la naloxona haga efecto.",

  "op.lateral.de_lado": "Ponerla de lado, con la rodilla de arriba doblada y la mano bajo la mejilla",
  "fb.lateral.de_lado": "Correcto: de lado, la vía aérea queda abierta y no se ahoga si vomita.",
  "op.lateral.boca_arriba": "Dejarla boca arriba",
  "fb.lateral.boca_arriba": "Boca arriba, si vomita se puede ahogar. Ponla de lado cuando respire por su cuenta.",

  "op.vigilar.quedarse": "Quedarte a su lado y vigilar su respiración (1 min)",
  "fb.vigilar.quedarse": "Correcto. La naloxona dura de 30 a 90 minutos y la droga puede durar más: sigue vigilando.",
  "op.vigilar.segunda_dosis": "Sigue sin responder: darle otra dosis con un dispositivo nuevo, en la otra fosa nasal",
  "fb.vigilar.segunda_dosis": "Correcto. Pasaron 3 minutos y no responde: se usa un dispositivo nuevo. Sigue vigilando su respiración.",
  "op.vigilar.llamar":"Llamar al 9-1-1 en altavoz",
  "fb.vigilar.llamar": "Correcto: aunque respire, necesita que la revise personal médico.",
  "op.vigilar.irse": "Irte del lugar",
  "fb.vigilar.irse": "Si te vas, nadie la vigila. La Ley 35 de Puerto Rico protege a quien, de buena fe, administra naloxona: llama al 9-1-1 y quédate.",

  "op.vomito.de_lado": "Ponerla de lado y limpiarle la boca",
  "fb.vomito.de_lado": "Correcto: así el vómito sale de la boca y no pasa a los pulmones.",
  "op.vomito.seguir": "Seguir con lo que estabas haciendo",
  "fb.vomito.seguir": "El vómito pasó a los pulmones (broncoaspiración). Si vomita, ponla de lado de inmediato.",

  "op.esperar.quedarse": "Quedarte con la persona hasta que llegue la ambulancia",
  "fb.esperar.quedarse": "Correcto: no la dejes sola hasta que la revise personal médico.",
  "op.esperar.llamar": "Llamar al 9-1-1 en altavoz",
  "fb.esperar.llamar": "Correcto: aunque haya despertado, necesita que la revisen. La naloxona puede pasarse antes que la droga.",

  "obs.titulo": "Lo que observas",
  "obs.respuesta.nada": "No responde a la voz ni al dolor",
  "obs.respuesta.dolor": "Solo se queja cuando le frotas el pecho",
  "obs.respuesta.somnolienta": "Abre los ojos y se vuelve a dormir",
  "obs.respuesta.despierta": "Despierta y habla",
  "obs.respiracion.jadea": "No respira; solo jadea de vez en cuando",
  "obs.respiracion.casi_nada": "Casi no respira",
  "obs.respiracion.muy_lenta": "Respira muy lento: {n} por minuto",
  "obs.respiracion.lenta": "Respira lento: {n} por minuto",
  "obs.respiracion.normal": "Respira normalmente: {n} por minuto",
  "obs.sonido.jadeos": "Jadeos aislados",
  "obs.sonido.gorgoteo": "Tos y gorgoteo",
  "obs.sonido.debil": "Respiración muy débil",
  "obs.sonido.ronca": "Ronca fuerte o hace ruido de gárgara",
  "obs.sonido.normal": "Sin ruidos anormales",
  "obs.pupilas.puntiformes": "Pupilas puntiformes ({mm} mm)",
  "obs.pupilas.pequenas": "Pupilas pequeñas ({mm} mm)",
  "obs.pupilas.normales": "Pupilas normales ({mm} mm)",
  "obs.color.morado": "Labios y uñas violeta o azules",
  "obs.color.palido": "Labios pálidos, algo morados",
  "obs.color.normal": "Color normal",
  "obs.evento.vomito_de_lado": "Vomita. Como está de lado, el vómito sale de la boca y no se ahoga.",
  "obs.evento.ambulancia_cancelada": "Llamas al 9-1-1 y cancelas la ambulancia.",
  "obs.naloxona.perdida": "El spray se perdió en el aire. Ese dispositivo ya no sirve: cada uno tiene una sola dosis.",
  "obs.naloxona.parcial": "Le das la naloxona, pero no entró toda la dosis en una sola fosa nasal.",
  "obs.naloxona.completa": "Le das 4 mg de naloxona en una fosa nasal. Tarda de 2 a 3 minutos en hacer efecto.",

  "sim.tiempo": "Tiempo",
  "sim.ambulancia": "Ambulancia",
  "sim.sin_llamar": "Sin llamar",
  "sim.llega_en": "Llega en {tiempo}",
  "sim.llego": "Llegó",
  "sim.dispositivos": "Te quedan {quedan} de {total} dispositivos de naloxona",
  "sim.continuar": "Continuar",
  "sim.reiniciar": "Reiniciar el caso",
  "sim.tu_decision": "Tu decisión",
  "sim.revision": "Requiere revisión clínica",
  "sim.falta_dosis": "Si sigue sin responder, podrás dar otra dosis en {seg} segundos.",
  "sim.sin_dispositivos": "Ya usaste los {total} dispositivos del kit.",
  "sim.perfil": "Perfil: {perfil}",
  "sim.opciones": "Opciones",

  "demo.titulo": "Cómo usar la naloxona nasal",
  "demo.paso": "Paso {n} de {total}",
  "demo.anterior": "Anterior",
  "demo.siguiente": "Siguiente",
  "demo.repetir": "Repetir",
  "demo.omitir": "Omitir demostración",
  "demo.terminar": "Terminar demostración",
  "demo.narrar": "Narrar en voz alta",
  "demo.sin3d": "La demostración en 3D todavía no está disponible. Esta secuencia ilustrada muestra lo mismo.",
  "demo.volver": "Volver",

  "naloxona.paso.empaque": "Saca el dispositivo del empaque.",
  "naloxona.paso.no_probar": "No lo pruebes ni lo rocíes al aire: cada dispositivo tiene una sola dosis.",
  "naloxona.paso.pulgar": "Coloca el pulgar sobre el émbolo.",
  "naloxona.paso.dedos": "Coloca los dedos índice y del corazón a cada lado de la boquilla.",
  "naloxona.paso.cabeza": "Con la persona boca arriba, inclínale suavemente la cabeza hacia atrás.",
  "naloxona.paso.introducir": "Introduce la boquilla en una fosa nasal hasta que tus dedos rocen la nariz.",
  "naloxona.paso.presionar": "Presiona el émbolo rápido y firme. Toda la dosis va en una sola fosa nasal.",
  "naloxona.paso.retirar": "Retira el dispositivo.",
  "naloxona.paso.continuar": "Sigue con las respiraciones, la RCP o la vigilancia, según cómo esté la persona.",
  "naloxona.paso.nuevo": "Si después de 3 minutos no responde, usa un dispositivo nuevo para otra dosis, en la otra fosa nasal.",
  "naloxona.alt.empaque": "Dos manos abren el empaque de papel y sacan un dispositivo blanco de spray nasal.",
  "naloxona.alt.no_probar": "Un dispositivo de spray nasal con una X roja encima de una nube de spray: no se prueba al aire.",
  "naloxona.alt.pulgar": "Una mano sostiene el dispositivo con el pulgar apoyado en el émbolo, la parte de abajo.",
  "naloxona.alt.dedos": "Los dedos índice y del corazón quedan a cada lado de la boquilla, arriba del dispositivo.",
  "naloxona.alt.cabeza": "Perfil de una persona acostada boca arriba con la cabeza inclinada hacia atrás y la barbilla hacia arriba.",
  "naloxona.alt.introducir": "La boquilla entra en una fosa nasal hasta que los dedos tocan la nariz.",
  "naloxona.alt.presionar": "El pulgar empuja el émbolo hasta el fondo; una flecha indica un movimiento rápido y firme.",
  "naloxona.alt.retirar": "La mano saca el dispositivo de la nariz.",
  "naloxona.alt.continuar": "Persona boca arriba con la vía aérea abierta mientras otra persona la vigila.",
  "naloxona.alt.nuevo": "Un reloj marca 3 minutos junto a un segundo dispositivo nuevo, todavía en su empaque.",

  "practica.titulo": "Ahora hazlo tú",
  "practica.paso": "Decisión {n} de {total}",
  "practica.siguiente": "Siguiente",
  "practica.dar": "Dar la naloxona",
  "practica.nuevo": "Usar un dispositivo nuevo",
  "practica.ver_demo": "Ver la demostración",

  "dialogo.turno": "Conversación · {n} de {total}",
  "dialogo.agitacion": "Agitación",
  "dialogo.muy_alta.m": "Muy alterado",
  "dialogo.muy_alta.f": "Muy alterada",
  "dialogo.alta.m": "Alterado",
  "dialogo.alta.f": "Alterada",
  "dialogo.baja.m": "Más tranquilo",
  "dialogo.baja.f": "Más tranquila",
  "dialogo.seguir": "Seguir",
  "dialogo.llamar": "Llamar al 9-1-1 en altavoz sin dejar de hablarle",
  "dialogo.que_dices": "¿Qué le dices o qué haces?",
  "dialogo.cancelar_sin_911": "\"Bueno, si usted no quiere, no llamamos a nadie.\"",

  "resultado.titulo": "Resultado de tu intervención",
  "resultado.desenlace.sobrevive": "Sobrevivió",
  "resultado.desenlace.dano": "Sobrevivió con posible daño cerebral",
  "resultado.desenlace.muerte": "La persona murió",
  "resultado.desenlace.riesgo": "Sobrevivió por ahora, pero quedó en riesgo",
  "resultado.criticas": "Acciones críticas completadas",
  "resultado.reforzar": "Acciones a reforzar",
  "resultado.ninguna": "Ninguna.",
  "resultado.perfil": "Perfil practicado",
  "resultado.practicado": "Lo que practicaste",
  "resultado.tiempos": "Tus tiempos",
  "resultado.t_llamada": "Llamada al 9-1-1",
  "resultado.t_dosis": "Primera dosis de naloxona",
  "resultado.t_apoyo": "Primer apoyo respiratorio o RCP",
  "resultado.t_total": "Duración del caso",
  "resultado.no_ocurrio": "No ocurrió",
  "resultado.repetir": "Repetir este caso",
  "resultado.otro": "Practicar otro caso",
  "resultado.repasar": "Repasar cómo usar naloxona",
  "resultado.recursos": "Recursos de ayuda en Puerto Rico",
  "resultado.lecciones": "Para recordar en este caso",
  "resultado.revision": "Contenido clínico: {estado}. Fecha de revisión: {fecha}.",
  "resultado.revision.pendiente": "pendiente de revisión",
  "resultado.revision.aprobado": "aprobado",
  "resultado.revision.sin_fecha": "sin fecha",
  "resultado.aviso": "Esta simulación no sustituye una capacitación médica certificada. En una emergencia real, llama al 9-1-1.",

  "retro.mensaje_central": "La naloxona administrada rápidamente puede salvar una vida. Llama al 9-1-1, sigue vigilando la respiración y permanece con la persona.",
  "retro.hecho.comprobar_respuesta": "Comprobaste que la persona no respondía.",
  "retro.falta.comprobar_respuesta": "Comprueba primero si responde: llámala fuerte y frótale el pecho.",
  "retro.hecho.evaluar_respiracion": "Revisaste cómo respiraba.",
  "retro.falta.evaluar_respiracion": "Revisa la respiración durante 10 segundos: respirar muy lento o roncar no es dormir.",
  "retro.hecho.llamar_911": "Llamaste al 9-1-1.",
  "retro.falta.llamar_911": "Llama al 9-1-1 y pon el altavoz: el operador te guía y la ambulancia viene en camino.",
  "retro.hecho.naloxona": "Administraste la naloxona.",
  "retro.falta.naloxona": "Administra la naloxona: si sospechas una sobredosis por opioides, no esperes.",
  "retro.hecho.abrir_via_aerea": "Abriste la vía aérea.",
  "retro.falta.abrir_via_aerea": "Abre la vía aérea antes: boca arriba, cabeza hacia atrás y barbilla arriba.",
  "retro.hecho.apoyo_respiratorio": "Ayudaste a la persona a respirar.",
  "retro.falta.apoyo_respiratorio": "Mientras la naloxona hace efecto, ayuda a respirar o sigue las instrucciones del operador.",
  "retro.hecho.rcp": "Hiciste RCP cuando no respiraba.",
  "retro.falta.rcp": "Si no respira o solo jadea, empieza la RCP o las compresiones que indique el operador.",
  "retro.hecho.posicion_lateral": "La pusiste de lado cuando respiraba por su cuenta.",
  "retro.falta.posicion_lateral": "Cuando respire por su cuenta, ponla de lado para que no se ahogue si vomita.",
  "retro.hecho.vigilar": "Vigilaste su respiración.",
  "retro.falta.vigilar": "Sigue vigilando su respiración: la naloxona puede pasarse antes que la droga.",
  "retro.hecho.no_dejar_sola": "Te quedaste con la persona.",
  "retro.falta.no_dejar_sola": "La persona no debe quedarse sola hasta que la revise personal médico.",
  "retro.hecho.segunda_dosis": "Diste otra dosis con un dispositivo nuevo.",
  "retro.falta.segunda_dosis": "Si después de 3 minutos no responde, da otra dosis con un dispositivo nuevo.",
  "retro.reforzar.no_probar": "No pruebes el dispositivo al aire: cada uno tiene una sola dosis y se pierde.",
  "retro.reforzar.dosis_despierto": "Si ya despertó y respira bien, otra dosis no hace falta y empeora la abstinencia.",
  "retro.reforzar.cancelar": "No canceles la ambulancia: la naloxona puede pasarse antes que la droga.",
  "retro.reforzar.vomito": "Si vomita, ponla de lado de inmediato para que no pase a los pulmones.",
  "retro.reforzar.se_fue": "Al despertar, habla con calma, explica qué pasó y no regañes ni amenaces: así es más probable que se quede.",
  "retro.reforzar.mitos": "El agua fría o dejarla \"dormir la nota\" solo hacen perder tiempo.",
  "retro.reforzar.tecnica": "Repasa la técnica: pulgar en el émbolo, boquilla en una sola fosa nasal y presión rápida y firme.",
  "retro.perfil.cpr_trained": "RCP con capacitación.",
  "retro.perfil.basic_responder": "Respuesta básica.",
  "retro.perfil.unsure": "Capacitación no confirmada (respuesta básica guiada por el operador).",
  "retro.practica.demo": "Viste la demostración paso a paso de la naloxona.",
  "retro.practica.naloxona": "Practicaste cómo sostener y administrar la naloxona.",
  "retro.practica.respiraciones": "Practicaste las respiraciones de rescate.",
  "retro.practica.operador": "Practicaste seguir las instrucciones del operador del 9-1-1.",
  "retro.practica.rcp": "Practicaste la RCP con 30 compresiones y 2 respiraciones.",
  "retro.practica.compresiones": "Practicaste las compresiones guiadas por el operador.",
  "retro.practica.conversacion": "Practicaste cómo hablar con la persona al despertar.",

  "contacto.titulo": "Programa de Navegadores (NaPro) y recursos de la División",
  "contacto.napro": "Navegadores (NaPro)",
  "contacto.educacion": "Educación, talleres y naloxona",
  "contacto.correo": "Correo electrónico",
  "contacto.web": "Más información",
  "contacto.pas": "Línea PAS (ASSMCA)",
  "contacto.pas.disponible": "24 horas, 7 días"
}
````

---

## Archivo: `src/content/recursos.ts`

````ts
// Recursos de ayuda de la División (los de CLAUDE.md; no se inventan otros). Reemplaza a DIVISION_HTML en el
// simulador con árbol: son datos y los muestra un componente con enlaces reales, sin innerHTML.
import type { ContactResource, NaloxoneStep, NaloxoneVisualAsset } from '../sim/tipos';

export const CONTACTOS: ContactResource[] = [
  { id: 'napro', labelKey: 'contacto.napro', value: '787-765-2929, ext. 2253', href: 'tel:+17877652929,2253', type: 'phone' },
  { id: 'educacion', labelKey: 'contacto.educacion', value: '787-765-2929, ext. 3777 o 3682', href: 'tel:+17877652929,3777', type: 'phone' },
  { id: 'correo', labelKey: 'contacto.correo', value: 'opioides@salud.pr.gov', href: 'mailto:opioides@salud.pr.gov', type: 'email' },
  { id: 'web', labelKey: 'contacto.web', value: 'www.salud.pr.gov/opioides', href: 'https://www.salud.pr.gov/opioides', type: 'url' },
  { id: 'pas', labelKey: 'contacto.pas', value: '1-800-981-0023 o 988', href: 'tel:+18009810023', type: 'phone', availabilityKey: 'contacto.pas.disponible' },
];

// Demostración de la naloxona nasal, paso a paso. Sigue el protocolo DSPR (pasos 4 a 7) y la guía de NARCAN.
// El paso "inclinar la cabeza" no está en la lista de naloxona del protocolo DSPR: el texto aprobado lo
// menciona al abrir la vía aérea. Se marca para revisión.
export const PASOS_NALOXONA: NaloxoneStep[] = [
  { id: 'empaque', textKey: 'naloxona.paso.empaque', altKey: 'naloxona.alt.empaque', ilustracion: 'empaque' },
  { id: 'no_probar', textKey: 'naloxona.paso.no_probar', altKey: 'naloxona.alt.no_probar', ilustracion: 'no_probar' },
  { id: 'pulgar', textKey: 'naloxona.paso.pulgar', altKey: 'naloxona.alt.pulgar', ilustracion: 'pulgar' },
  { id: 'dedos', textKey: 'naloxona.paso.dedos', altKey: 'naloxona.alt.dedos', ilustracion: 'dedos' },
  { id: 'cabeza', textKey: 'naloxona.paso.cabeza', altKey: 'naloxona.alt.cabeza', ilustracion: 'cabeza', requiereRevisionClinica: true },
  { id: 'introducir', textKey: 'naloxona.paso.introducir', altKey: 'naloxona.alt.introducir', ilustracion: 'introducir' },
  { id: 'presionar', textKey: 'naloxona.paso.presionar', altKey: 'naloxona.alt.presionar', ilustracion: 'presionar' },
  { id: 'retirar', textKey: 'naloxona.paso.retirar', altKey: 'naloxona.alt.retirar', ilustracion: 'retirar' },
  { id: 'continuar', textKey: 'naloxona.paso.continuar', altKey: 'naloxona.alt.continuar', ilustracion: 'continuar' },
  { id: 'nuevo', textKey: 'naloxona.paso.nuevo', altKey: 'naloxona.alt.nuevo', ilustracion: 'nuevo' },
];

// Modelos 3D de la demostración: todavía no hay GLB del dispositivo, la cabeza ni la mano. Sin URLs, la interfaz
// usa la secuencia ilustrada (fallbackImages son los id de las ilustraciones SVG de components/IlustracionNaloxona).
export const ASSET_NALOXONA: NaloxoneVisualAsset = {
  fallbackImages: PASOS_NALOXONA.map((p) => p.ilustracion),
};
````

---

## Archivo: `src/content.js`

````js
// Contenido educativo: casos, acciones, pasos de Narcan y datos de la División.
const CASE_INFO = {
  fentanilo: {
    tag: 'Caso 1', title: 'Fentanilo', short: 'Tu primo no responde en el piso del baño.', place: 'Baño · Bayamón', despertar: 'nota',
    intro: 'Llegas a casa de tu primo y lo encuentras tirado en el piso del baño. No contesta cuando lo llamas. Cerca hay una jeringuilla y un papelito doblado.',
    lessons: [
      'El fentanilo es muy potente: puede hacer falta más de una dosis de naloxona. Espera 3 minutos antes de dar la segunda.',
      'Mientras la naloxona hace efecto, abrir la vía aérea y dar respiraciones de rescate es lo que lleva oxígeno al cerebro.',
      'Cuando despierte puede sentirse mal y querer irse. No la dejes sola: la naloxona dura de 30 a 90 minutos y el fentanilo puede durar más.'
    ]
  },
  // Caso 2: adolescente. El motor no cambia (mismos valores de "pastillas"); cambian la persona y el texto.
  // Fuentes: DEA, campaña "One Pill Can Kill" (pastillas falsas con fentanilo); hoja de datos de NARCAN en español
  // (venta sin receta, sin límite de edad ni identificación). Pendiente de revisión de la persona a cargo.
  pastillas: {
    tag: 'Caso 2', title: 'Pastilla falsa', short: 'Una joven de 16 años se tomó una pastilla en una fiesta.', place: 'Sala · fiesta en Carolina', despertar: 'joven',
    intro: 'Celebras en tu casa el cumpleaños 16 de tu hija. Sus amigos te buscan asustados: Valeria, una compañera de la escuela, se tomó una pastilla que alguien le vendió como "Percocet". Está en el piso de la sala, ronca muy fuerte y no se despierta cuando la llamas. Sus amigos te piden que no llames a nadie.',
    lessons: [
      'Las pastillas que se compran en la calle o por redes sociales pueden tener fentanilo, aunque parezcan de farmacia. En una persona joven que no usa opioides, una sola puede causar una sobredosis.',
      'Si ves la tríada, da naloxona aunque no sepas qué tomó. Si no era una sobredosis por opioides, la naloxona no le hace daño.',
      'Roncar fuerte o hacer ruido de gárgara no es dormir: la vía aérea está bloqueada y la respiración está fallando.',
      'Aunque te pidan que no llames, llama al 9-1-1: su vida va primero. El Narcan se compra en la farmacia sin receta, sin límite de edad y sin identificación.'
    ]
  },
  xilazina: {
    tag: 'Caso 3', title: 'Xilazina + fentanilo', short: 'Un hombre inconsciente con heridas en las piernas.', place: 'Callejón · Santurce', despertar: 'nota',
    intro: 'Camino al trabajo ves a un hombre tirado contra una pared. No responde. Tiene heridas abiertas en las piernas, algo que se ve cuando hay xilazina ("anestesia de caballo") mezclada con fentanilo.',
    lessons: [
      'La naloxona no revierte la xilazina, pero hay que darla igual: casi siempre viene mezclada con fentanilo. En Puerto Rico se usan muchas sustancias a la vez.',
      'La persona puede volver a respirar bien y seguir dormida. No busques más dosis: ponla en posición de rescate, vigila su respiración y espera la ambulancia.',
      'Las heridas por xilazina necesitan atención médica. Díselo a los paramédicos.'
    ]
  },
  // Caso 4: adulto mayor con pastillas recetadas. El motor no cambia (mismos valores de "tardio", en paro).
  // Fuentes: hoja de datos de NARCAN en español (la mayoría de las emergencias por opioides ocurren en el hogar;
  // sobredosis por analgésicos recetados); FDA, advertencia de recuadro de 2016 sobre opioides con benzodiacepinas;
  // CDC, guía de 2022 para recetar opioides (ofrecer naloxona a pacientes con más riesgo). Pendiente de revisión.
  tardio: {
    tag: 'Caso 4', title: 'Adulto mayor', short: 'Don Ramón, de 72 años, tomó de más sus pastillas para el dolor.', place: 'Cuarto · Ponce', despertar: 'mayor',
    intro: 'Don Ramón, tu vecino de 72 años, vive solo y toma pastillas recetadas para el dolor. Su hija no ha podido comunicarse con él desde la mañana. Entras con ella y lo encuentran en el piso del cuarto. En la mesa de noche hay un frasco abierto y pastillas regadas. Tiene los labios morados y cada tanto hace un ruido corto, como un jadeo.',
    lessons: [
      'Jadear de vez en cuando no es respirar. Si no respira o solo jadea, empieza la RCP de inmediato.',
      'En un paro por sobredosis, la RCP con respiraciones mantiene vivo el cerebro mientras la naloxona hace efecto y llega la ambulancia.',
      'Si hay otra persona, que llame al 9-1-1 y busque el Narcan mientras tú sigues con las compresiones.',
      'En personas mayores, la sobredosis suele ser un accidente: una pastilla de más porque el dolor no se va, confundirse con las dosis, o mezclar el opioide con pastillas para dormir o para los nervios, o con alcohol. Si en la casa hay opioides recetados, tengan Narcan a la mano. Guarda el frasco para los paramédicos.'
    ]
  }
};

const DIVISION_HTML = `
  <div class="a">
    <span class="eyebrow" style="color:#8ACFF3">Enlace a tratamiento</span>
    <h2>Programa de Navegadores (NaPro)</h2>
    <p>El Programa de Navegadores para el Manejo de Casos y Referido a Tratamiento facilita el enlace a tratamiento y servicios de apoyo para:</p>
    <ul>
      <li>Personas con trastornos por uso de sustancias (SUD)</li>
      <li>Personas que usan sustancias (PWUD)</li>
      <li>Sobrevivientes de sobredosis</li>
      <li>Población con mayor riesgo de sobredosis</li>
    </ul>
  </div>
  <div class="b">
    <div class="contact"><span>Navegadores (NaPro)</span><b>787-765-2929, ext. 2253</b></div>
    <div class="contact"><span>Educación, talleres y naloxona</span><b>787-765-2929, ext. 3777 o 3682</b></div>
    <div class="contact"><span>Correo electrónico</span><b>opioides@salud.pr.gov</b></div>
    <div class="contact"><span>Más información</span><b>www.salud.pr.gov/opioides</b></div>
    <div class="contact"><span>Línea PAS (ASSMCA), 24/7</span><b>1-800-981-0023 o 988</b></div>
  </div>`;

const ACTIONS = [
  { group: 'Identificar', items: [
    { id: 'resp', label: 'Llamarla fuerte y frotarle el pecho', hint: '10 s' },
    { id: 'pupils', label: 'Mirarle las pupilas', hint: '5 s' },
    { id: 'breath', label: 'Mirar si respira', hint: 'Mira el pecho 10 s' },
  ]},
  { group: 'Pedir ayuda', items: [
    { id: 'call', label: 'Llamar al 9-1-1', hint: 'En altavoz', key: true },
  ]},
  { group: 'Ayudar', items: [
    { id: 'airway', label: 'Abrir las vías aéreas', hint: 'Boca arriba, subir la barbilla' },
    { id: 'nalox', label: 'Darle Narcan', hint: '4 mg en una fosa nasal', key: true },
    { id: 'breaths', label: 'Respiraciones de rescate', hint: '1 cada 5 s · 1 min' },
    { id: 'cpr', label: 'RCP', hint: '30 compresiones y 2 respiraciones · 2 min' },
    { id: 'lado', label: 'Posición de rescate', hint: 'De lado, rodilla doblada' },
    { id: 'observe', label: 'Quedarte y vigilarla', hint: '1 min' },
  ]},
  { group: 'Otras cosas que la gente hace', items: [
    { id: 'water', label: 'Echarle agua fría o meterla en la ducha' },
    { id: 'sleep', label: 'Dejar que "duerma la nota"' },
    { id: 'leave', label: 'Irte del lugar' },
  ]},
];
const DOING = { breaths: 'Dando respiraciones de rescate', cpr: 'Haciendo RCP', none: '' };

const NARC_STEPS = [
  { q: 'Sacas el dispositivo del empaque. ¿Cómo lo sostienes?', o: [
    { t: 'Pulgar en el émbolo; dedo índice y del corazón a cada lado de la boquilla.', ok: true, fb: 'Así se sostiene: los dedos a cada lado de la boquilla y el pulgar listo para presionar.' },
    { t: 'Con el pulgar en la boquilla y los dedos en el émbolo.', sec: 5, fb: 'Al revés. El pulgar va en el émbolo (la parte que se presiona) y los dedos a cada lado de la boquilla.' },
  ]},
  { q: 'Antes de usarlo, ¿qué haces?', o: [
    { t: 'Nada: viene listo para usarse.', ok: true, fb: 'Correcto. No hay que probarlo ni batirlo.' },
    { t: 'Lo pruebas apretándolo una vez al aire.', wasted: true, fb: 'Cada dispositivo tiene una sola dosis. Al probarlo, la perdiste.' },
    { t: 'Lo bates como un aerosol.', sec: 10, fb: 'No hace falta batirlo. Perdiste unos segundos.' },
  ]},
  { q: '¿Cómo se lo administras?', o: [
    { t: 'Introduzco la boquilla en una fosa nasal hasta que mis dedos rocen la nariz y presiono el émbolo rápido y firme.', ok: true, fb: 'Correcto. Toda la dosis va en una sola fosa nasal.' },
    { t: 'Rocío un poco en cada fosa nasal.', f: 0.6, fb: 'No es necesario usar las dos fosas nasales. Al dividirla, parte de la dosis se pierde.' },
    { t: 'Lo pongo en la entrada de la nariz y presiono despacio.', f: 0.6, fb: 'La boquilla debe entrar hasta que los dedos rocen la nariz, y el émbolo se presiona rápido y firme.' },
  ]},
];

// ---------- Despertar y conversación para calmar ----------
// Al despertar con naloxona, la persona puede tener síntomas de abstinencia: temblor, sudor, náuseas, vómitos y
// enojo. Son esperables (hoja de datos de NARCAN en español: "algunas personas pueden experimentar síntomas al
// despertarse"). La guía de inicio rápido de NARCAN pide quedarse a su lado hasta que llegue la ambulancia, aunque
// despierte, y dar otra dosis solo si vuelve a tener mucho sueño.
// Las respuestas siguen prácticas generales de cuidado después de la naloxona: hablar bajo y despacio, decir qué
// pasó, no regañar ni sujetar, ofrecer algo concreto, explicar el riesgo de quedarse sola o usar otra vez.
// Pendiente de revisión de la persona a cargo del proyecto.
//
// Cada caso tiene un perfil (CASE_INFO[id].despertar). Al despertar se escoge al azar una de sus variantes
// (cómo despierta, qué dice y su emoción) y siguen tres turnos. La emoción (enojo, miedo, confusion, asco, gratitud
// o verguenza) escoge los gestos de la escena 3D (CONDUCTAS en scene.js); si se calma, pasa a gratitud.
// Cada respuesta tiene:
//   d: cuánto sube o baja la agitación (0 a 100); ok: 'ok', 'mid' o 'no' (si es buena práctica); fb: explicación.
//   accion (opcional): 'dosis' (otra dosis de Narcan), 'llamar' (9-1-1), 'irse' (se va) o 'cancelar' (cancela la ambulancia).
// En cada turno, la persona dice "alta" si la agitación va en 60 o más, y "baja" si no.
// Si la agitación llega a 100 desde el segundo turno, se va (una sola mala respuesta no basta). Al final de los
// tres turnos se queda: tranquila si la agitación quedó en 35 o menos, de mala gana si no.
const DOSIS_EXTRA = { t: 'Darle otra dosis de Narcan por si acaso.', accion: 'dosis', d: 30, ok: 'no',
  fb: 'Ya respira bien: otra dosis no hace falta y empeora la abstinencia (vómitos, temblores y más enojo). Se da otra solo si vuelve a tener mucho sueño.' };
const LLAMAR = { t: 'Llamar al 9-1-1 en altavoz, sin dejar de hablarle: "Voy a pedir que te revisen. Me quedo aquí contigo."', accion: 'llamar', d: 5, ok: 'ok',
  fb: 'Aunque haya despertado, hay que llamar: la naloxona puede pasarse antes que la droga y necesita que la revisen.' };

const DESPERTAR = {
  // Adulto que usa sustancias (casos 1 y 3): se enoja porque "le quitaron la nota".
  nota: {
    lo: 'lo',
    variantes: [
      { emocion: 'enojo', agit: 70, escena: 'Se sienta de golpe, sudando y temblando, y te empuja la mano.', dice: '"¡¿Qué me hiciste?! ¡Me tumbaste la nota!"' },
      { emocion: 'enojo', agit: 60, escena: 'Abre los ojos, ve el dispositivo de Narcan en el piso y se pone furioso.', dice: '"¿Me echaste Narcan? ¡Eso me costó chavos! Ahora me siento malísimo."' },
      { emocion: 'enojo', agit: 75, escena: 'Se incorpora a medias, mareado, y busca sus cosas con la mirada.', dice: '"Déjame quieto. Yo estoy bien. Me voy."' },
      { emocion: 'asco', agit: 55, escena: 'Se sienta con arcadas, se limpia la boca con la mano y te mira de mala gana.', dice: '"¡Qué asco! ¿Qué me echaste en la nariz? Me siento horrible."' },
      { emocion: 'gratitud', agit: 35, escena: 'Abre los ojos despacio, tose y se queda mirándote, asustado.', dice: '"¿Qué pasó?… Pensé que me moría. Gracias, de verdad."' },
      { emocion: 'verguenza', agit: 45, escena: 'Se sienta, baja la cabeza y evita mirarte.', dice: '"Ay, no… No le digas a nadie, por favor. Qué vergüenza."' },
    ],
    turnos: [
      { o: [
        { t: 'Hablarle bajo y despacio: "Estás a salvo. Dejaste de respirar y te di Narcan. Estoy aquí contigo."', d: -25, ok: 'ok',
          fb: 'Decir con calma qué pasó y que está a salvo baja la tensión. Habla bajo y no te le pegues mucho.' },
        { t: '"Tranquilo, cálmate, cálmate."', d: -5, ok: 'mid', fb: 'Pedir calma sin explicar nada casi nunca calma. Primero dile qué pasó.' },
        { t: '"¡Casi te mueres por andar usando esa porquería!"', d: 25, ok: 'no', fb: 'Regañar o avergonzar en ese momento sube el enojo. Ya habrá tiempo para hablar.' },
        { t: 'Agarrarlo por los brazos para que no se levante.', d: 30, ok: 'no', fb: 'Sujetar a alguien que acaba de despertar confundido puede hacer que se defienda. Dale espacio y quédate a su lado.' },
        DOSIS_EXTRA,
      ]},
      { alta: '"¡Me siento malísimo! Tengo frío, me duele todo y tengo ganas de vomitar. ¡Por tu culpa!"', baja: '"Me siento malísimo… Tengo frío y me duele todo."', o: [
        { t: '"Eso que sientes es por el Narcan y se va pasando. ¿Quieres agua o algo para taparte? Siéntate aquí conmigo."', d: -25, ok: 'ok',
          fb: 'Explicarle por qué se siente así y ofrecerle algo concreto (agua, una frisa, sentarse) ayuda a que se calme.' },
        { t: '"Ahorita se te pasa."', d: -5, ok: 'mid', fb: 'Está bien, pero dile por qué se siente así y ofrécele algo.' },
        { t: '"Te lo buscaste."', d: 25, ok: 'no', fb: 'Culparlo lo pone a la defensiva. La abstinencia es muy incómoda: muestra empatía.' },
      ]},
      { alta: '"¡Me voy! Tengo que conseguir algo para que se me quite esto."', baja: '"Necesito conseguir algo para que se me quite esto…"', o: [
        { t: '"Te entiendo. Pero el Narcan dura menos que lo que usaste: si usas ahora o te quedas solo, te puede volver la sobredosis. Quédate conmigo hasta que te revisen."', d: -30, ok: 'ok',
          fb: 'Explicar el riesgo sin juzgar y ofrecerle compañía es lo que más ayuda a que se quede.' },
        { t: '"No te vas. Te lo prohíbo."', d: 20, ok: 'no', fb: 'Darle órdenes a un adulto suele empeorar las cosas. Explícale el riesgo y quédate con él.' },
        { t: 'Dejar que se vaya; ya está bien.', accion: 'irse', d: 0, ok: 'no', fb: 'La naloxona dura de 30 a 90 minutos y el fentanilo puede durar más.' },
      ]},
    ],
    fin: {
      calma: 'Respira hondo, se sienta contigo y te dice: "Gracias por no dejarme solo." Todavía tiembla, pero acepta esperar a que lo revisen.',
      malaGana: 'Se queda, pero sigue molesto y mirando la puerta. No le quites el ojo de encima.',
      seVa: 'Se levanta, te grita que lo dejes quieto y se va. Si vuelve a usar, puede caer otra vez sin nadie cerca.',
    },
  },
  // Adolescente (caso 2): miedo a meterse en problemas, enojo con quien la ayudó.
  joven: {
    lo: 'la',
    variantes: [
      { emocion: 'miedo', agit: 65, escena: 'Se despierta asustada y con náuseas. Ve a sus amigos alrededor y se tapa la cara.', dice: '"¿Qué pasó? ¡¿Llamaron a mi mamá?! ¡Me van a matar!"' },
      { emocion: 'enojo', agit: 70, escena: 'Se sienta de golpe, temblando, y se enoja con todos.', dice: '"¡¿Por qué me echaron eso?! ¡Yo estaba bien! ¡Déjenme quieta!"' },
      { emocion: 'asco', agit: 50, escena: 'Tiene arcadas, ve que vomitó y se limpia la cara con asco.', dice: '"¡Qué asco! ¿Vomité delante de todos? ¿Qué me pasó?"' },
      { emocion: 'gratitud', agit: 40, escena: 'Se echa a llorar y te agarra el brazo.', dice: '"Gracias… Tenía mucho miedo. No sabía que esa pastilla me iba a hacer esto."' },
    ],
    turnos: [
      { o: [
        { t: '"Estás a salvo. La pastilla tenía algo muy fuerte y dejaste de respirar. Te di Narcan. No estás en problemas conmigo."', d: -25, ok: 'ok',
          fb: 'Decirle qué pasó, sin regaños, y que está a salvo le baja el miedo.' },
        { t: '"Tus papás se van a enterar de esto."', d: 25, ok: 'no', fb: 'Amenazarla la asusta más y la empuja a irse. Ahora lo importante es su salud.' },
        { t: '"¿Quién te vendió eso? Dímelo ahora mismo."', d: 20, ok: 'no', fb: 'Interrogarla ahora no ayuda. Eso puede esperar: primero que se calme y que la revisen.' },
        { t: '"Cálmate, que no es para tanto."', d: -5, ok: 'mid', fb: 'Sí fue para tanto: dejó de respirar. Explícale con calma lo que pasó.' },
        DOSIS_EXTRA,
      ]},
      { alta: '"¡Me siento horrible! Tengo ganas de vomitar y me tiemblan las manos."', baja: '"Me siento mal… Tengo ganas de vomitar."', o: [
        { t: '"Es normal sentirse así después del Narcan, y se va pasando. Si vas a vomitar, te pongo de lado; aquí estoy. ¿Quieres agua?"', d: -25, ok: 'ok',
          fb: 'Explicarle los síntomas y quedarte cerca le da seguridad. Si vomita, de lado para que no se ahogue.' },
        { t: '"Eso te pasa por tomarte cosas de la calle."', d: 20, ok: 'no', fb: 'El regaño puede esperar. Ahora necesita sentirse segura para quedarse.' },
        { t: '"Ahorita se te pasa."', d: -5, ok: 'mid', fb: 'Está bien, pero dile por qué se siente así y que no la vas a dejar sola.' },
      ]},
      { alta: '"¡Me quiero ir a mi casa ahora! Nadie se puede enterar de esto."', baja: '"Quiero irme a mi casa… ¿Tengo que ir al hospital?"', o: [
        { t: '"Te entiendo. Pero lo que tenía la pastilla puede durar más que el Narcan y podrías volver a dejar de respirar. Quédate conmigo hasta que te revisen. Yo te acompaño."', d: -30, ok: 'ok',
          fb: 'Explicar el riesgo sin juzgar y acompañarla es lo que más ayuda a que se quede.' },
        { t: '"Si no te quedas, llamo a la policía."', d: 25, ok: 'no', fb: 'Amenazar con la policía rompe la confianza y hace que la próxima vez no pidan ayuda.' },
        { t: 'Dejar que se vaya con sus amigos.', accion: 'irse', d: 0, ok: 'no', fb: 'La naloxona puede pasarse antes que lo que tenía la pastilla. Si vuelve a caer, puede que nadie se dé cuenta a tiempo.' },
      ]},
    ],
    fin: {
      calma: 'Se seca las lágrimas, se sienta a tu lado y te dice bajito: "Gracias por quedarte." Acepta esperar a que la revisen.',
      malaGana: 'Se queda, pero de brazos cruzados y sin hablar. No la dejes sola.',
      seVa: 'Agarra el celular y se va con dos amigos. Nadie se queda vigilando su respiración.',
    },
  },
  // Adulto mayor (caso 4): despierta confundido e irritable; no buscaba una "nota".
  mayor: {
    lo: 'lo',
    variantes: [
      { emocion: 'confusion', agit: 60, escena: 'Abre los ojos confundido y trata de levantarse agarrándose de la cama.', dice: '"¿Quién es usted? ¿Qué hace en mi cuarto?"' },
      { emocion: 'enojo', agit: 55, escena: 'Despierta molesto, sudando y con dolor en todo el cuerpo.', dice: '"¡¿Qué me hicieron?! ¡Me duele todo! Yo solo me tomé mis pastillas."' },
      { emocion: 'gratitud', agit: 35, escena: 'Busca con la mirada a su hija, le aprieta la mano y se le aguan los ojos.', dice: '"Ay, mija… Gracias. Yo no sé qué me pasó."' },
      { emocion: 'verguenza', agit: 45, escena: 'Se tapa la cara con la mano, avergonzado.', dice: '"Qué vergüenza con ustedes… Yo nunca hago estas cosas."' },
    ],
    turnos: [
      { o: [
        { t: '"Don Ramón, mire: aquí está su hija, y yo soy de al lado. Usted tomó más pastillas de la cuenta, dejó de respirar y le dimos un medicamento. Ya está a salvo."', d: -25, ok: 'ok',
          fb: 'Usar su nombre, hablar despacio y decirle quién está con él lo orienta. Una persona mayor que despierta confundida necesita saber dónde está y qué pasó.' },
        { t: '"¿Cuántas se tomó? ¿Cuáles? ¿A qué hora?"', d: 15, ok: 'mid',
          fb: 'Muchas preguntas a la vez lo confunden más. Esas respuestas son para los paramédicos: guarda el frasco y dáselo cuando lleguen.' },
        { t: '"Usted no puede estar tomando pastillas así. ¿Está loco?"', d: 25, ok: 'no', fb: 'Regañarlo lo avergüenza y lo pone a la defensiva. Casi siempre fue un accidente.' },
        DOSIS_EXTRA,
      ]},
      { alta: '"¡Me duele todo y tengo náuseas! ¡Déjenme acostarme!"', baja: '"Me duele todo… Tengo náuseas."', o: [
        { t: '"Eso es por el medicamento que le dimos, y se va pasando. Quédese sentado con nosotros. Si va a vomitar, lo ponemos de lado."', d: -25, ok: 'ok',
          fb: 'Explicarle por qué se siente así y quedarse con él lo calma. Si vomita, de lado para que no se ahogue.' },
        { t: '"Tómese otra pastilla para el dolor, para que se le pase."', d: -10, ok: 'no',
          fb: 'Nunca le des más de esas pastillas: fueron las que causaron la sobredosis. Lo calma un momento, pero lo pone en peligro.' },
        { t: '"Aguante, ya mismo se le pasa."', d: -5, ok: 'mid', fb: 'Está bien, pero dile por qué se siente así y que no lo van a dejar solo.' },
      ]},
      { alta: '"¡No quiero ambulancia! No quiero molestar a nadie."', baja: '"No hace falta ambulancia… Ya estoy bien, ¿verdad?"', o: [
        { t: '"No es molestia. Lo tienen que revisar: las pastillas pueden durar más que el medicamento que le dimos. Su hija y yo nos quedamos con usted."', d: -30, ok: 'ok',
          fb: 'Explicarle el riesgo con respeto y acompañarlo ayuda a que acepte que lo revisen.' },
        { t: '"Bueno, si usted no quiere, cancelo la ambulancia."', accion: 'cancelar', d: -15, ok: 'no',
          fb: 'Lo calma, pero no es seguro: la naloxona puede pasarse antes que las pastillas y puede volver a dejar de respirar.' },
        { t: 'Dejarlo solo para que descanse.', accion: 'irse', d: 0, ok: 'no', fb: 'La naloxona puede pasarse antes que las pastillas. No lo dejes solo.' },
      ]},
    ],
    fin: {
      calma: 'Le agarra la mano a su hija, les da las gracias a los dos y se queda tranquilo. Acepta que lo revisen.',
      calmaSinAmbulancia: 'Le agarra la mano a su hija, les da las gracias a los dos y se queda tranquilo, pero ya nadie viene a revisarlo. Todavía puedes llamar al 9-1-1.',
      malaGana: 'Se queda sentado, refunfuñando. Su hija y tú siguen a su lado.',
      seVa: 'Les pide que se vayan de su casa y se encierra en el cuarto. Nadie está vigilando su respiración.',
    },
  },
};

export { CASE_INFO, DIVISION_HTML, ACTIONS, DOING, NARC_STEPS, DESPERTAR, DOSIS_EXTRA, LLAMAR };
````

---

## Archivo: `src/engine.d.ts`

````ts
// Tipos del motor fisiológico (engine.js). El motor sigue en JavaScript y sus 44 pruebas no cambian;
// este archivo solo le da tipos al código TypeScript que lo usa.

export type CaseId = 'fentanilo' | 'pastillas' | 'xilazina' | 'tardio';
export type AccionMotor = 'none' | 'breaths' | 'cpr';
export type EventoMotor = 'arrest' | 'rosc' | 'vomit' | 'awake' | 'ems' | 'death' | 'timeout';
export type Desenlace = 'sobrevive' | 'dano' | 'muerte';

export interface Dosis { t: number; f: number }

export interface Sim {
  caseId: CaseId;
  t: number;
  o2: number;
  opioid: number;
  rise: number;
  cap: number;
  xyl: number;
  damage: number;
  lowO2: number;
  doses: Dosis[];
  position: 'espalda' | 'lado';
  airwayOpen: boolean;
  hist: [number, number, number, boolean][];
  called911: number | null;
  checkedResp: number | null;
  checkedBreath: number | null;
  firstVent: number | null;
  arrest: boolean;
  arrestAt: number | null;
  arrestNoCpr: number;
  cprInArrest: number;
  rosc: number | null;
  vomitAt: number | null;
  vomitHandled: boolean;
  aspirated: boolean;
  awakeAt: number | null;
  awakeChoice: string | null;
  left: boolean;
  myths: number;
  unneeded: string[];
  log: unknown[];
  ended: boolean;
  outcome: Desenlace | null;
  critSeconds: number;
}

export interface Derivados {
  eff: number;
  rr: number;
  /** 0 no responde, 1 responde al dolor, 2 somnolienta, 3 despierta */
  cons: 0 | 1 | 2 | 3;
  pupil: number;
  block: number;
}

export interface ParametrosCaso {
  o2: number; opioid: number; rise: number; cap: number; xyl: number; damage: number; arrest?: boolean; label: string;
}

export const CASES: Record<CaseId, ParametrosCaso>;
export const EMS_DELAY: number;
export const T_LIMIT: number;
export const DOSES: number;
export function createSim(caseId: CaseId): Sim;
export function derived(s: Sim): Derivados;
export function step(s: Sim, action: AccionMotor): void;
export function advance(s: Sim, n: number, action: AccionMotor): EventoMotor[];
export function outcome(s: Sim): Desenlace;
export function naloxBlock(s: Sim, t: number): number;
````

---

## Archivo: `src/engine.js`

````js
// Motor fisiológico simplificado para entrenamiento comunitario (no clínico).
// Tiempo en segundos simulados.
const CASES = {
  fentanilo:  { o2: 82, opioid: 0.74, rise: 0.00055, cap: 0.97, xyl: 0,    damage: 0,  label: 'Fentanilo' },
  pastillas:  { o2: 86, opioid: 0.66, rise: 0.00045, cap: 0.90, xyl: 0,    damage: 0,  label: 'Pastillas' },
  xilazina:   { o2: 80, opioid: 0.62, rise: 0.00040, cap: 0.85, xyl: 0.55, damage: 0,  label: 'Xilazina + fentanilo' },
  tardio:     { o2: 40, opioid: 0.95, rise: 0.00020, cap: 0.99, xyl: 0,    damage: 15, arrest: true, label: 'Hallazgo tardío' },
};

const EMS_DELAY = 480;       // 8 min desde la llamada
const T_LIMIT = 1200;        // 20 min
const DOSES = 2;

function createSim(caseId) {
  const c = CASES[caseId];
  return {
    caseId, t: 0, o2: c.o2, opioid: c.opioid, rise: c.rise, cap: c.cap, xyl: c.xyl,
    damage: c.damage, lowO2: 0,
    doses: [], position: 'espalda', airwayOpen: false, hist: [[0, c.o2, 0, !!c.arrest]],
    called911: null, checkedResp: null, checkedBreath: null, firstVent: null,
    arrest: !!c.arrest, arrestAt: c.arrest ? 0 : null, arrestNoCpr: 0, cprInArrest: 0, rosc: null,
    vomitAt: null, vomitHandled: false, aspirated: false,
    awakeAt: null, awakeChoice: null, left: false,
    myths: 0, unneeded: [], log: [], ended: false, outcome: null,
    critSeconds: 0,
  };
}

function naloxBlock(s, t) {
  let b = 0;
  for (const d of s.doses) {
    const dt = typeof d === 'number' ? d : d.t;
    const f = typeof d === 'number' ? 1 : d.f;
    const x = (t - dt - 30) / 90; // efecto comienza a los 30 s, completo a los 2 min
    b += 0.62 * f * Math.max(0, Math.min(1, x));
  }
  return Math.min(0.96, b);
}

function derived(s) {
  const eff = s.opioid * (1 - naloxBlock(s, s.t));
  const dResp = eff + s.xyl * 0.35;
  const dCons = eff + s.xyl;
  let rr = s.arrest ? 0 : Math.max(0, 16 * (1 - dResp));
  if (!s.arrest && s.o2 < 45) rr = Math.min(rr, 2);
  let cons;
  if (s.arrest) cons = 0;
  else if (dCons < 0.2 && s.o2 > 70) cons = 3;      // despierto
  else if (dCons < 0.45 && s.o2 > 65) cons = 2;     // somnoliento
  else if (dCons < 0.65 && s.o2 > 60) cons = 1;     // responde al dolor
  else cons = 0;
  // Pupilas: puntiformes con efecto opioide alto; se agrandan al revertirse
  const pupil = 1.1 + 2.9 * (1 - Math.min(1, eff / 0.55));
  return { eff, rr, cons, pupil, block: naloxBlock(s, s.t) };
}

// action: 'none' | 'breaths' | 'cpr'
function step(s, action) {
  const d = derived(s);
  // Ventilación
  let v;
  if (s.arrest) {
    v = action === 'cpr' ? 0.66 : 0;
  } else {
    const airway = (s.position === 'lado' || s.airwayOpen || d.cons >= 2) ? 1.0 : 0.72;
    v = Math.min(1, d.rr / 12) * airway;
    if (action === 'breaths') v = Math.max(v, 0.88);
    if (action === 'cpr') v = Math.max(v, 0.7);
  }
  const target = s.arrest && action !== 'cpr' ? 5 : 24 + 74 * v;
  const k = target < s.o2 ? 0.013 : 0.045;
  s.o2 += (target - s.o2) * k;
  s.o2 = Math.max(0, Math.min(99, s.o2));
  // Daño por hipoxia
  if (s.o2 < 75) s.damage += 1.5 * (75 - s.o2) / 75;
  if (s.arrest && action !== 'cpr') { s.damage += 0.5; s.arrestNoCpr += 1; }
  if (s.arrest && action === 'cpr') {
    s.cprInArrest += 1;
    // Retorno de pulso: RCP sostenida + naloxona en efecto (paro de origen respiratorio)
    if (s.cprInArrest >= 120 && naloxBlock(s, s.t) >= 0.5) { s.arrest = false; s.rosc = s.t; s.lowO2 = 0; s.o2 = Math.max(s.o2, 60); }
  }
  if (s.o2 < 85) s.critSeconds += 1;
  // Paro cardíaco por hipoxia sostenida
  if (!s.arrest) {
    if (s.o2 < 40) s.lowO2 += 1; else s.lowO2 = Math.max(0, s.lowO2 - 2);
    if (s.lowO2 >= 45) { s.arrest = true; s.arrestAt = s.t; }
  }
  // Absorción continua del opioide
  s.opioid = Math.min(s.cap, s.opioid + s.rise);
  s.t += 1;
  if (s.t % 5 === 0) { const dd = derived(s); s.hist.push([s.t, Math.round(s.o2), Math.round(dd.rr * 10) / 10, s.arrest]); }
}

// Avanza n segundos con una acción; se detiene si ocurre un evento.
function advance(s, n, action) {
  const events = [];
  for (let i = 0; i < n; i++) {
    const before = derived(s);
    const wasArrest = s.arrest;
    step(s, action);
    const after = derived(s);
    if (!wasArrest && s.arrest) { events.push('arrest'); break; }
    if (wasArrest && !s.arrest) { events.push('rosc'); break; }
    if (s.vomitAt === null && s.doses.length && before.cons === 0 && after.cons >= 1) {
      s.vomitAt = s.t;
      if (s.position === 'lado') s.vomitHandled = true;
      events.push('vomit'); break;
    }
    if (s.awakeAt === null && after.cons === 3) { s.awakeAt = s.t; events.push('awake'); break; }
    if (s.called911 !== null && s.t >= s.called911 + EMS_DELAY) { events.push('ems'); break; }
    if (s.arrest && s.arrestNoCpr >= 240) { events.push('death'); break; }
    if (s.damage >= 300) { events.push('death'); break; }
    if (s.t >= T_LIMIT) { events.push('timeout'); break; }
  }
  return events;
}

function outcome(s) {
  // Llamado al final
  if (s.arrest) {
    if (s.called911 !== null && s.t >= s.called911 + EMS_DELAY && s.arrestNoCpr < 180 && s.damage < 300)
      return s.damage > 85 ? 'dano' : 'sobrevive';
    return 'muerte';
  }
  if (s.damage >= 300) return 'muerte';
  if (s.damage > 85) return 'dano';
  return 'sobrevive';
}

export { CASES, createSim, derived, advance, step, outcome, naloxBlock, EMS_DELAY, T_LIMIT, DOSES };
````

---

## Archivo: `src/engine.propiedades.test.js`

````js
// Propiedades del motor. A diferencia de engine.test.js, no fijan números: revisan que la lógica tenga sentido
// para cualquier momento y combinación de acciones. Si una falla después de cambiar engine.js, el modelo dejó de
// premiar lo que enseña el protocolo DSPR: revisar el cambio con su fuente antes de tocar la prueba.
import { describe, it, expect } from 'vitest';
import * as E from './engine.js';

const FIN = ['ems', 'death', 'timeout'];
const RANK = { sobrevive: 0, dano: 1, muerte: 2 };
const MODO = { esperar: 'none', respiraciones: 'breaths', rcp: 'cpr' };

// Juega una lista de pasos ([acción, segundos]) y luego espera hasta el final. Como la interfaz, se detiene en la
// muerte, la llegada de la ambulancia o el límite de tiempo (el motor por sí solo seguiría avanzando).
function jugar(caseId, pasos) {
  const s = E.createSim(caseId);
  let fin = false;
  const avanzar = (n, modo) => {
    for (let quedan = n; quedan > 0 && !fin;) {
      const t0 = s.t, ev = E.advance(s, quedan, modo);
      quedan -= s.t - t0;
      if (ev.some((e) => FIN.includes(e))) fin = true;
    }
  };
  for (const [accion, n] of pasos) {
    if (fin) break;
    if (accion === 'llamar' && s.called911 === null) s.called911 = s.t;
    else if (accion === 'naloxona' && s.doses.length < E.DOSES) s.doses.push({ t: s.t, f: 1 });
    else if (accion === 'lado') s.position = 'lado';
    else if (MODO[accion]) avanzar(n, MODO[accion]);
  }
  avanzar(E.T_LIMIT, 'none');
  return { rank: RANK[E.outcome(s)], t: s.t, dmg: s.damage };
}

// a es peor que b: peor desenlace; si ambos mueren, a muere antes; si no, a tiene más daño.
const peor = (a, b) => (a.rank !== b.rank ? a.rank > b.rank : a.rank === RANK.muerte ? a.t < b.t : a.dmg > b.dmg + 1e-9);
const serie = (desde, hasta, paso) => Array.from({ length: Math.floor((hasta - desde) / paso) + 1 }, (_, i) => desde + i * paso);
// Valores de x donde el resultado mejora al crecer x (por ejemplo, esperar más antes de dar naloxona).
function mejoraAlCrecer(xs, f) {
  const malos = []; let prev = f(xs[0]);
  for (const x of xs.slice(1)) { const r = f(x); if (peor(prev, r)) malos.push(x); prev = r; }
  return malos;
}
// Valores de x donde el resultado empeora al crecer x (por ejemplo, más segundos de RCP).
function empeoraAlCrecer(xs, f) {
  const malos = []; let prev = f(xs[0]);
  for (const x of xs.slice(1)) { const r = f(x); if (peor(r, prev)) malos.push(x); prev = r; }
  return malos;
}

const CASOS_OPIOIDE = ['fentanilo', 'pastillas', 'xilazina'];

describe('Determinismo', () => {
  it('el mismo plan da siempre el mismo resultado', () => {
    for (const c of Object.keys(E.CASES)) {
      const plan = [['llamar'], ['respiraciones', 60], ['naloxona'], ['rcp', 30], ['lado'], ['esperar', 120]];
      expect(jugar(c, plan)).toEqual(jugar(c, plan));
    }
  });

  it('el resultado no depende del tamaño de los bloques en que se avanza (la interfaz avanza por bloques)', () => {
    for (const c of Object.keys(E.CASES)) for (const modo of ['none', 'breaths', 'cpr']) {
      const estados = [1, 7, 37, 120].map((bloque) => {
        const s = E.createSim(c); s.called911 = 0; s.doses.push({ t: 30, f: 1 });
        while (s.t < 600) {
          const ev = E.advance(s, Math.min(bloque, 600 - s.t), modo);
          if (ev.some((e) => FIN.includes(e))) break;
        }
        return [s.t, s.o2, s.damage, s.arrest, s.vomitAt, s.awakeAt];
      });
      for (const e of estados) expect(e).toEqual(estados[0]);
    }
  });
});

describe('Límites', () => {
  it('con 300 planes al azar, los signos quedan dentro de rango en cada segundo', () => {
    let semilla = 12345;
    const azar = () => ((semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648);
    const acciones = ['none', 'breaths', 'cpr', 'naloxona', 'lado', 'abrir', 'llamar'];
    let violaciones = 0;
    for (let p = 0; p < 300; p++) {
      const s = E.createSim(Object.keys(E.CASES)[p % 4]);
      for (let i = 0; i < 25 && s.t < E.T_LIMIT; i++) {
        const a = acciones[Math.floor(azar() * acciones.length)];
        if (a === 'naloxona' && s.doses.length < E.DOSES) s.doses.push({ t: s.t, f: [1, 0.6, 0][Math.floor(azar() * 3)] });
        if (a === 'lado') s.position = 'lado';
        if (a === 'abrir') { s.position = 'espalda'; s.airwayOpen = true; }
        if (a === 'llamar' && s.called911 === null) s.called911 = s.t;
        const n = 1 + Math.floor(azar() * 90);
        for (let k = 0; k < n; k++) {
          E.step(s, ['none', 'breaths', 'cpr'].includes(a) ? a : 'none');
          const d = E.derived(s);
          const dentro = s.o2 >= 0 && s.o2 <= 99 && d.rr >= 0 && [0, 1, 2, 3].includes(d.cons)
            && d.pupil >= 1.1 - 1e-9 && d.pupil <= 4.0 + 1e-9 && d.block <= 0.96 + 1e-12
            && s.opioid <= s.cap + 1e-12 && Number.isFinite(s.damage) && s.damage >= 0;
          const paroCoherente = !s.arrest || (d.rr === 0 && d.cons === 0);
          if (!dentro || !paroCoherente) violaciones++;
        }
      }
    }
    expect(violaciones).toBe(0);
  });
});

describe('Protocolo: actuar antes o más tiempo nunca empeora el desenlace', () => {
  it('naloxona antes (con 9-1-1 al inicio)', () => {
    for (const c of CASOS_OPIOIDE)
      expect(mejoraAlCrecer(serie(0, 600, 10), (td) => jugar(c, [['llamar'], ['esperar', td], ['naloxona']])), c).toEqual([]);
  });

  it('9-1-1 antes', () => {
    for (const c of Object.keys(E.CASES))
      expect(mejoraAlCrecer(serie(0, 600, 10), (tc) => jugar(c, [['esperar', tc], ['llamar']])), c).toEqual([]);
  });

  it('respiraciones de rescate más largas (sin naloxona, con 9-1-1)', () => {
    for (const c of CASOS_OPIOIDE)
      expect(empeoraAlCrecer(serie(0, 480, 10), (d) => jugar(c, [['llamar'], ['respiraciones', d]])), c).toEqual([]);
  });

  it('más RCP en un paro (hallazgo tardío, con 9-1-1 y naloxona)', () => {
    expect(empeoraAlCrecer(serie(0, 480, 10), (d) => jugar('tardio', [['llamar'], ['naloxona'], ['rcp', d]]))).toEqual([]);
  });

  it('una segunda dosis de naloxona no empeora', () => {
    for (const c of CASOS_OPIOIDE) for (const t2 of [60, 180, 300]) {
      const una = jugar(c, [['llamar'], ['naloxona'], ['esperar', t2]]);
      const dos = jugar(c, [['llamar'], ['naloxona'], ['esperar', t2], ['naloxona']]);
      expect(peor(dos, una), `${c} segunda dosis a los ${t2} s`).toBe(false);
    }
  });

  it('la posición de rescate no empeora', () => {
    for (const c of CASOS_OPIOIDE) {
      const boca = jugar(c, [['llamar'], ['naloxona'], ['esperar', 60]]);
      const lado = jugar(c, [['llamar'], ['naloxona'], ['esperar', 60], ['lado']]);
      expect(peor(lado, boca), c).toBe(false);
    }
  });
});
````

---

## Archivo: `src/engine.test.js`

````js
// Calibración del motor. Los valores esperados son la salida de `node src/test.js` de la v2;
// si cambian, el modelo clínico cambió y necesita fuente y revisión (ver CLAUDE.md).
import { describe, expect, test } from 'vitest';
import { SCENARIOS, run, line } from './escenarios.js';
import { createSim, derived, naloxBlock } from './engine.js';

const EXPECTED = [
  'fentanilo => sobrevive t 500 dmg 8 o2 98 events vomit,awake,ems',
  'fentanilo => muerte t 354 dmg 300 o2 12 events ',
  'fentanilo => sobrevive t 500 dmg 3 o2 89 events ems',
  'fentanilo => sobrevive t 490 dmg 40 o2 98 events vomit,awake',
  'fentanilo => sobrevive t 1200 dmg 2 o2 98 events vomit,awake',
  'fentanilo => dano t 655 dmg 99 o2 98 events vomit,awake',
  'pastillas => sobrevive t 500 dmg 4 o2 98 events vomit,awake,ems',
  'pastillas => muerte t 419 dmg 300 o2 13 events ',
  'pastillas => sobrevive t 500 dmg 1 o2 89 events ems',
  'pastillas => sobrevive t 490 dmg 25 o2 98 events vomit,awake',
  'pastillas => sobrevive t 1200 dmg 0 o2 98 events vomit,awake',
  'pastillas => sobrevive t 655 dmg 74 o2 98 events vomit,awake',
  'xilazina => sobrevive t 500 dmg 11 o2 98 events vomit,ems',
  'xilazina => muerte t 329 dmg 301 o2 11 events ',
  'xilazina => sobrevive t 500 dmg 6 o2 89 events ems',
  'xilazina => sobrevive t 490 dmg 73 o2 77 events vomit,ems',
  'xilazina => sobrevive t 1200 dmg 4 o2 98 events vomit',
  'xilazina => muerte t 329 dmg 301 o2 11 events arrest,death',
  'tardio => dano t 620 dmg 107 o2 98 events rosc,awake,ems',
  'tardio => muerte t 176 dmg 302 o2 8 events death',
  'tardio => dano t 500 dmg 114 o2 86 events rosc,ems',
  'tardio => muerte t 176 dmg 302 o2 8 events ',
  'tardio => sobrevive t 600 dmg 77 o2 98 events rosc,awake',
  'tardio => dano t 610 dmg 92 o2 86 events rosc',
];

describe('calibración (igual que la v2)', () => {
  SCENARIOS.forEach((sc, i) => {
    test(sc.name, () => { expect(line(run(sc.caseId, sc.plan))).toBe(EXPECTED[i]); });
  });
});

describe('reglas de CLAUDE.md', () => {
  const outcomeOf = (name) => { const sc = SCENARIOS.find((s) => s.name === name); return run(sc.caseId, sc.plan).outcome; };
  test.each(['fentanilo', 'pastillas', 'xilazina'])('%s: buena respuesta = sobrevive', (c) => {
    expect(outcomeOf(`${c}: buena respuesta`)).toBe('sobrevive');
  });
  test.each(['fentanilo', 'pastillas', 'xilazina', 'tardio'])('%s: no hacer nada = muerte', (c) => {
    expect(outcomeOf(`${c}: no hacer nada`)).toBe('muerte');
  });
  test('tardío sin RCP = muerte', () => { expect(outcomeOf('tardio: solo respiraciones')).toBe('muerte'); });
});

describe('naloxona', () => {
  test('empieza a los 30 s y llega a su efecto completo a los 2 min', () => {
    const s = createSim('fentanilo');
    s.doses.push({ t: 0, f: 1 });
    expect(naloxBlock(s, 30)).toBe(0);
    expect(naloxBlock(s, 120)).toBeCloseTo(0.62);
    expect(naloxBlock(s, 600)).toBeCloseTo(0.62);
  });
  test('dos dosis no pasan del 96 % de bloqueo', () => {
    const s = createSim('fentanilo');
    s.doses.push({ t: 0, f: 1 }, { t: 0, f: 1 });
    expect(naloxBlock(s, 600)).toBe(0.96);
  });
  test('no revierte la xilazina: la persona sigue sin despertar', () => {
    const s = createSim('xilazina');
    s.doses.push({ t: -600, f: 1 }, { t: -600, f: 1 });
    expect(derived(s).cons).toBeLessThan(3);
  });
});
````

---

## Archivo: `src/escenarios.js`

````js
// Escenarios de calibración del motor. Los usan engine.test.js (Vitest) y scripts/calibrar.js.
import * as E from './engine.js';

export const COST = { resp: 10, breath: 10, call: 20, nalox: 15, breaths: 60, cpr: 120, observe: 60, lado: 15, water: 45, sleep: 120 };

// Corre un plan de acciones y devuelve el desenlace. `log` recibe una línea por acción (modo detallado).
export function run(caseId, plan, log) {
  const s = E.createSim(caseId); const evs = [];
  for (const a of plan) {
    if (s.ended) break;
    let mode = 'none';
    if (a === 'call') s.called911 = s.t;
    if (a === 'nalox' && s.doses.length < 2) s.doses.push(s.t);
    if (a === 'lado') s.position = 'lado';
    if (a === 'breaths') mode = 'breaths';
    if (a === 'cpr') mode = 'cpr';
    const ev = E.advance(s, COST[a], mode);
    const d = E.derived(s);
    if (log) log([a.padEnd(8), 't', s.t, 'o2', s.o2.toFixed(0), 'rr', d.rr.toFixed(1), 'cons', d.cons, 'dmg', s.damage.toFixed(0), s.arrest ? 'PARO' : '', ev.join(',')].join(' '));
    if (ev.some((e) => ['ems', 'death', 'timeout'].includes(e))) s.ended = true;
    evs.push(...ev);
  }
  // Si no terminó, sigue observando hasta el final
  let guard = 0;
  while (!s.ended && guard++ < 40) { const ev = E.advance(s, 60, 'none'); if (ev.some((e) => ['ems', 'death', 'timeout'].includes(e))) s.ended = true; }
  return { caseId, outcome: E.outcome(s), t: s.t, damage: Number(s.damage.toFixed(0)), o2: Number(s.o2.toFixed(0)), events: evs.join(',') };
}

export function line(r) {
  return [r.caseId, '=>', r.outcome, 't', r.t, 'dmg', r.damage, 'o2', r.o2, 'events', r.events].join(' ');
}

const good = ['resp', 'breath', 'call', 'nalox', 'breaths', 'breaths', 'nalox', 'breaths', 'lado', 'observe', 'observe', 'observe', 'observe', 'observe', 'observe'];
const nothing = [];
const noNalox = ['resp', 'breath', 'call', 'breaths', 'breaths', 'breaths', 'breaths', 'breaths', 'breaths', 'breaths', 'breaths'];
const naloxOnly = ['resp', 'call', 'nalox', 'observe', 'observe', 'nalox', 'observe', 'observe', 'observe', 'observe', 'observe', 'observe'];
const noCall = ['resp', 'breath', 'nalox', 'breaths', 'breaths', 'nalox', 'breaths', 'lado', 'observe'];
const late911 = ['resp', 'water', 'sleep', 'call', 'nalox', 'breaths', 'breaths', 'nalox', 'breaths', 'lado', 'observe', 'observe', 'observe', 'observe'];

// Mismo orden que el test.js original de la v2.
export const SCENARIOS = [];
for (const c of ['fentanilo', 'pastillas', 'xilazina']) {
  SCENARIOS.push(
    { name: `${c}: buena respuesta`, caseId: c, plan: good },
    { name: `${c}: no hacer nada`, caseId: c, plan: nothing },
    { name: `${c}: sin naloxona`, caseId: c, plan: noNalox },
    { name: `${c}: solo naloxona`, caseId: c, plan: naloxOnly },
    { name: `${c}: sin llamar`, caseId: c, plan: noCall },
    { name: `${c}: 9-1-1 tarde`, caseId: c, plan: late911 },
  );
}
SCENARIOS.push(
  { name: 'tardio: RCP inmediata', caseId: 'tardio', plan: ['resp', 'breath', 'cpr', 'call', 'nalox', 'cpr', 'cpr', 'nalox', 'cpr', 'cpr', 'observe', 'observe', 'observe'], verbose: true },
  { name: 'tardio: solo respiraciones', caseId: 'tardio', plan: ['resp', 'breath', 'call', 'nalox', 'breaths', 'breaths', 'nalox', 'breaths', 'observe', 'observe'], verbose: true },
  { name: 'tardio: RCP tras llamar', caseId: 'tardio', plan: ['resp', 'breath', 'call', 'cpr', 'nalox', 'cpr', 'cpr', 'cpr', 'observe'], verbose: true },
  { name: 'tardio: no hacer nada', caseId: 'tardio', plan: nothing },
  { name: 'tardio: RCP primero', caseId: 'tardio', plan: ['cpr', 'call', 'nalox', 'cpr', 'cpr', 'nalox', 'cpr', 'observe'] },
  { name: 'tardio: RCP corta', caseId: 'tardio', plan: ['resp', 'cpr', 'call', 'nalox', 'cpr', 'cpr', 'observe'] },
);
````

---

## Archivo: `src/i18n/i18n.ts`

````ts
// Textos por clave. Español de Puerto Rico es el idioma principal. Inglés queda preparado, pero sin traducción
// aprobada: en desarrollo una clave sin traducir se marca como pendiente; en producción no se ofrece el inglés
// hasta que esté completo, para no mostrar traducciones a medias.
import es from '../content/locales/es-PR.json';
import en from '../content/locales/en-US.json';
import type { Genero } from '../sim/tipos';

export type Idioma = 'es-PR' | 'en-US';
export const TEXTOS: Record<Idioma, Record<string, string>> = { 'es-PR': es, 'en-US': en };
const ES: Record<string, string> = es;

export type Variables = Record<string, string | number>;

/** Reemplaza {nombre} por su valor. No arma oraciones con pedazos: cada mensaje está completo en el JSON. */
export function interpolar(texto: string, vars?: Variables): string {
  if (!vars) return texto;
  return texto.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

export function traducir(idioma: Idioma, clave: string, vars?: Variables, dev = import.meta.env.DEV): string {
  const v = TEXTOS[idioma][clave];
  if (v !== undefined) return interpolar(v, vars);
  const base = ES[clave];
  if (base === undefined) {
    if (dev) console.error(`Falta el texto "${clave}" en es-PR`);
    return clave;
  }
  return idioma !== 'es-PR' && dev ? `⟦pendiente ${idioma}⟧ ${interpolar(base, vars)}` : interpolar(base, vars);
}

/** Texto con variante de género: busca "clave.m" o "clave.f". */
export function traducirGenero(idioma: Idioma, clave: string, genero: Genero, vars?: Variables): string {
  return traducir(idioma, `${clave}.${genero}`, vars);
}

export function idiomaCompleto(idioma: Idioma): boolean {
  return Object.keys(ES).every((k) => TEXTOS[idioma][k] !== undefined);
}

export function idiomasDisponibles(dev = import.meta.env.DEV): Idioma[] {
  return (['es-PR', 'en-US'] as Idioma[]).filter((i) => i === 'es-PR' || dev || idiomaCompleto(i));
}
````

---

## Archivo: `src/main.js`

````js
// Punto de entrada: estilos e interfaz.
import './styles.css';
import { initUI } from './ui.js';

initUI();
````

---

## Archivo: `src/scene.js`

````js
// ================= Escena 3D (Three.js moderno, ES modules) =================
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
// Geometría comprimida con scripts/comprimir.js. Sin useWorkers(): decodifica en el hilo principal, sin Worker ni blob:.
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ESCENARIOS, buildSet, contactShadow, vomitPuddle } from './ambiente.js';

// Desde r155 las luces son físicas: se multiplica por PI para conservar la iluminación de la v2 (r147).
const LI = Math.PI;

export const Scene3D = (() => {
  let R, scene, cam, controls, clock, person, props = {}, ready = false, setGroup = null;
  let contenedor = null, observador = null; // dónde está el lienzo ahora
  let nalox = null; // animación de la naloxona en curso
  let camGoal = null; // { pos, target }
  let view = 'wide';
  const state = { pose: 'supine', anim: 'none', rr: 0, arrest: false, cyan: 0, cons: 0, vomit: false, phone: false, dosesUsed: 0, t: 0, pupil: 3.8, agit: 0, emocion: null };
  const D = Math.PI / 180;
  let envMap = null; // luz de entorno (RoomEnvironment), se crea una vez por renderer

  const SKIN = new THREE.Color('#9a6647'), SKIN_CY = new THREE.Color('#8b8798');
  const LIPS = new THREE.Color('#9b4d47'), LIPS_CY = new THREE.Color('#4a5689');

  // Pisos, paredes, muebles y luces de cada caso: ambiente.js.
  const SET = {
    // persona: primera letra de las variantes que sirven al texto del caso (content.js): 'h' hombre adulto,
    // 'm' mujer adulta, 'a' adolescente, 'v' adulto mayor. shirt y pants son para el maniquí.
    fentanilo: { shirt: '#3e6f91', pants: '#2e3a48', persona: 'h' },
    pastillas: { shirt: '#9c3d5a', pants: '#3b4b6b', persona: 'a' },
    xilazina: { shirt: '#5b6b3a', pants: '#3f3a35', persona: 'h' },
    tardio:   { shirt: '#4b4f63', pants: '#2b3140', persona: 'v' },
  };

  function mat(color, rough = 0.75, extra = {}) { return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: 0 }, extra)); }
  function mesh(geo, m, parent, pos, scale, rot) {
    const o = new THREE.Mesh(geo, m); o.castShadow = true; o.receiveShadow = true;
    if (pos) o.position.set(...pos); if (scale) o.scale.set(...scale); if (rot) o.rotation.set(...rot);
    parent.add(o); return o;
  }
  function joint(parent, pos) { const g = new THREE.Group(); g.position.set(...pos); parent.add(g); return g; }

  // ---------- Personaje articulado ----------
  function buildPerson(cfg) {
    const M = {
      skin: mat(SKIN.clone(), 0.62), lips: mat(LIPS.clone(), 0.45), shirt: mat(cfg.shirt, 0.88), pants: mat(cfg.pants, 0.9),
      shoe: mat('#1d1f24', 0.55), hair: mat('#1b1512', 0.8), lid: mat('#3a2418', 0.7), sole: mat('#e8e4dc', 0.7),
    };
    const sph = new THREE.SphereGeometry(1, 32, 22);
    const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 8, 20);
    const J = {};
    const root = new THREE.Group();
    // Pelvis
    mesh(sph, M.pants, root, [0, 0, 0], [0.165, 0.12, 0.115]);
    J.spine = joint(root, [0, 0.06, 0]);
    J.chest = joint(J.spine, [0, 0, 0]);
    mesh(cap(0.135, 0.25), M.shirt, J.chest, [0, 0.215, 0], [1.24, 1, 0.78]);
    mesh(sph, M.shirt, J.chest, [0, 0.05, 0.01], [0.16, 0.1, 0.11]);
    // Cuello y cabeza
    J.neck = joint(J.spine, [0, 0.47, 0]);
    mesh(new THREE.CylinderGeometry(0.047, 0.052, 0.11, 18), M.skin, J.neck, [0, 0.03, 0]);
    J.head = joint(J.neck, [0, 0.08, 0.005]);
    mesh(sph, M.skin, J.head, [0, 0.1, 0], [0.095, 0.118, 0.105]);
    mesh(sph, M.skin, J.head, [0, 0.045, 0.03], [0.072, 0.06, 0.075]); // mandíbula
    const hair = new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.56);
    mesh(hair, M.hair, J.head, [0, 0.115, -0.012], [0.1, 0.112, 0.112], [-0.42, 0, 0]);
    mesh(sph, M.skin, J.head, [0.096, 0.1, -0.005], [0.014, 0.026, 0.018]);
    mesh(sph, M.skin, J.head, [-0.096, 0.1, -0.005], [0.014, 0.026, 0.018]);
    mesh(sph, M.skin, J.head, [0, 0.09, 0.104], [0.016, 0.022, 0.02]); // nariz
    const lid = cap(0.0085, 0.03);
    mesh(lid, M.lid, J.head, [0.036, 0.118, 0.094], null, [0, 0, Math.PI / 2]);
    mesh(lid, M.lid, J.head, [-0.036, 0.118, 0.094], null, [0, 0, Math.PI / 2]);
    mesh(cap(0.005, 0.03), M.hair, J.head, [0.037, 0.142, 0.094], null, [0, 0, Math.PI / 2 + 0.08]);
    mesh(cap(0.005, 0.03), M.hair, J.head, [-0.037, 0.142, 0.094], null, [0, 0, Math.PI / 2 - 0.08]);
    J.lips = mesh(sph, M.lips, J.head, [0, 0.05, 0.095], [0.03, 0.011, 0.014]);
    // Brazos
    for (const [s, x] of [['R', -1], ['L', 1]]) {
      const sh = J['sh' + s] = joint(J.spine, [0.2 * x, 0.395, 0]);
      mesh(sph, M.shirt, sh, [0, 0, 0], [0.062, 0.06, 0.06]);
      mesh(cap(0.047, 0.19), M.shirt, sh, [0, -0.125, 0]);
      const el = J['el' + s] = joint(sh, [0, -0.275, 0]);
      mesh(cap(0.039, 0.19), M.skin, el, [0, -0.12, 0]);
      mesh(sph, M.skin, el, [0, -0.27, 0.005], [0.04, 0.068, 0.023]);
      mesh(cap(0.011, 0.04), M.skin, el, [0.035 * x, -0.25, 0.02], null, [0.2, 0, -0.5 * x]);
      // Piernas
      const hp = J['hip' + s] = joint(root, [0.088 * x, -0.06, 0]);
      mesh(cap(0.068, 0.29), M.pants, hp, [0, -0.21, 0]);
      const kn = J['knee' + s] = joint(hp, [0, -0.43, 0]);
      mesh(cap(0.053, 0.3), M.pants, kn, [0, -0.2, 0]);
      const an = J['ankle' + s] = joint(kn, [0, -0.41, 0]);
      mesh(cap(0.046, 0.13), M.shoe, an, [0, -0.03, 0.055], [1, 1, 0.82], [Math.PI / 2, 0, 0]);
    }
    return { root, J, M, hands: rescuerHands(root), counter: [], faceUp: 0.1 };
  }

  // Manos del rescatista (RCP), en el espacio de la raíz: sobre el esternón, a 0.3 m de la pelvis.
  function rescuerHands(root) {
    const hands = new THREE.Group(), sph = new THREE.SphereGeometry(1, 32, 22), glove = mat('#e5bc44', 0.6);
    mesh(sph, glove, hands, [0, 0, 0], [0.05, 0.03, 0.085]);
    mesh(sph, glove, hands, [0, 0.03, 0], [0.048, 0.028, 0.08]);
    hands.visible = false;
    root.add(hands);
    return hands;
  }

  // ---------- Personajes GLB (modelos/persona_*.glb, generados con blender/generar_personajes_mpfb.py) ----------
  // Cada caso pide un género (SET[id].persona) y se escoge al azar una de sus variantes: así ningún caso queda
  // atado a un tono de piel. Mientras carga, o si no carga, se usa el maniquí de figuras de buildPerson.
  // En el build, vite-plugin-singlefile los embebe en dist/index.html como data URL.
  // Las mujeres adultas (persona_m*) no las pide ningún caso desde que el caso 2 es de una adolescente: se dejan
  // fuera del build para no sumarle 1.1 MB. Siguen en modelos/ por si un caso nuevo las necesita.
  const MODELOS = import.meta.glob(['../modelos/persona_*.glb', '!../modelos/persona_m*.glb'], { query: '?url', import: 'default', eager: true });
  const VARIANTES = Object.entries(MODELOS).map(([ruta, url]) => ({ id: ruta.match(/persona_(\w+)\.glb$/)[1], url }));
  const cargados = {}; // url -> promesa de gltf.scene preparada
  let elegida = null;   // { caseId, url }

  // ?persona=h2 en la dirección fija la variante (si es del tipo que pide el caso), p. ej. para capturas o talleres.
  function elegir(id) {
    const g = SET[id].persona, opciones = VARIANTES.filter((v) => v.id[0] === g);
    const fija = opciones.find((v) => v.id === new URLSearchParams(location.search).get('persona'));
    elegida = { caseId: id, url: (fija || opciones[Math.floor(Math.random() * opciones.length)]).url };
    return elegida.url;
  }
  // En el build el GLB viene como data URL y se decodifica aquí, sin fetch: algunos visores de archivos locales
  // interceptan fetch (DataCloneError) y reescriben las URL blob: (blob-request://), y fallan con lo embebido.
  // Por eso las texturas del GLB pasan a data URL antes de armar la escena y se cargan con TextureLoader
  // (elemento <img>), no con ImageBitmapLoader, que usa fetch.
  function aBase64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  const listos = {}; // url -> modelo ya cargado (para usarlo sin esperar)
  function cargar(url, preparar = prepararModelo) {
    if (!cargados[url]) {
      const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      loader.register((parser) => {
        parser.textureLoader = new THREE.TextureLoader(parser.options.manager);
        return {
          name: 'texturas_img',
          beforeRoot: () => Promise.all((parser.json.images || []).map(async (img) => {
            if (img.bufferView === undefined) return;
            const bytes = new Uint8Array(await parser.getDependency('bufferView', img.bufferView));
            img.uri = `data:${img.mimeType};base64,${aBase64(bytes)}`;
            delete img.bufferView;
          })),
        };
      });
      let g;
      if (url.startsWith('data:')) {
        const bin = atob(url.slice(url.indexOf(',') + 1)), buf = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
        g = loader.parseAsync(buf.buffer, '');
      } else g = loader.loadAsync(url);
      cargados[url] = g.then((r) => (listos[url] = preparar(r.scene)));
    }
    return cargados[url];
  }

  // ---------- Escenarios horneados (modelos/escenario_*.glb, generados con blender/generar_escenarios.py) ----------
  // Los materiales horneados vienen negros con la luz de Cycles como emisión: el navegador solo agrega reflejos.
  // Si el escenario no ha cargado todavía, o no carga, se arma el escenario procedural de ambiente.js.
  const ESCENAS_GLB = import.meta.glob('../modelos/escenario_*.glb', { query: '?url', import: 'default', eager: true });
  const escenaURL = (id) => (Object.entries(ESCENAS_GLB).find(([ruta]) => ruta.endsWith(`escenario_${id}.glb`)) || [])[1];
  function prepararEscenario(model) {
    model.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      if (m.emissiveMap) { m.color.set(0x000000); m.emissive.set(0xffffff); o.castShadow = false; o.receiveShadow = false; }
      else {
        o.castShadow = true; o.receiveShadow = true;
        if (m.metalness > 0.5) m.envMapIntensity = 4; // espejo y grifos: reflejan la luz de entorno
      }
    });
    return model;
  }
  function ponerEscenario(id) {
    if (setGroup) scene.remove(setGroup);
    setGroup = new THREE.Group(); scene.add(setGroup);
    const url = escenaURL(id), listo = url && listos[url];
    if (listo) {
      setGroup.add(listo.clone());
      // El piso horneado no recibe sombras en vivo: este plano invisible muestra solo la sombra de la persona.
      const sombra = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 5), new THREE.ShadowMaterial({ opacity: 0.3 }));
      sombra.rotation.x = -Math.PI / 2; sombra.position.set(0.98, 0.002, 0.72); sombra.receiveShadow = true;
      setGroup.add(sombra);
      return true;
    }
    buildSet(setGroup, id);
    if (url) {
      const sceneNow = scene;
      cargar(url, prepararEscenario).then(() => { if (scene === sceneNow) ponerEscenario(id); },
        (e) => console.warn('No se pudo cargar el escenario GLB; se usa el procedural.', e));
    }
    return false;
  }

  // Ajustes que se hacen una vez por modelo (la geometría se comparte entre clones).
  function prepararModelo(model) {
    model.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      // Zonas de cianosis en COLOR_0 (ver generar_personajes_mpfb.py): r = labios, g = uñas, b = dedos.
      const c = o.geometry.attributes.color;
      if (c) {
        const z = new Float32Array(c.count * 3);
        for (let i = 0; i < c.count; i++) { z[i * 3] = c.getX(i); z[i * 3 + 1] = c.getY(i); z[i * 3 + 2] = c.getZ(i); }
        o.geometry.setAttribute('cyMask', new THREE.BufferAttribute(z, 3));
        o.geometry.deleteAttribute('color');
      }
    });
    return model;
  }

  // Cianosis de labios, uñas y dedos (protocolo DSPR: "cianosis en labios y uñas"). Labios y uñas se mezclan
  // hacia un morado grisáceo; los dedos se enfrían con un tinte azulado más leve. Solo el material de la piel la lleva.
  function cyanosisShader(m) {
    const u = { uCyan: { value: 0 }, uCy: { value: new THREE.Color('#5a6390') } };
    m.vertexColors = false;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = 'attribute vec3 cyMask;\nvarying vec3 vCy;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vCy = cyMask;');
      sh.fragmentShader = 'uniform float uCyan;\nuniform vec3 uCy;\nvarying vec3 vCy;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  vec3 morado = uCy * (0.6 + dot(diffuseColor.rgb, vec3(0.7)));
  diffuseColor.rgb = mix(diffuseColor.rgb, morado, clamp(uCyan * vCy.r, 0.0, 1.0) * 0.65);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(morado, vec3(dot(diffuseColor.rgb, vec3(0.33))), 0.3), clamp(uCyan * vCy.g, 0.0, 1.0) * 0.55);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.76, 0.83, 1.1), clamp(uCyan * vCy.b, 0.0, 1.0) * 0.6);`);
    };
    m.customProgramCacheKey = () => 'cianosis';
    return u.uCyan;
  }

  // Tinte multiplicado sobre la textura de piel cuando falta oxígeno (gris azulado).
  const TINT = new THREE.Color(1, 1, 1), TINT_CY = new THREE.Color(0.74, 0.8, 1.05);

  function buildPersonGLB(template) {
    const root = new THREE.Group(), model = cloneSkinned(template);
    root.add(model); root.updateMatrixWorld(true);
    const J = {}, M = {}, blink = [];
    model.traverse((o) => {
      if (o.isBone) J[o.name] = o;
      if (!o.isSkinnedMesh) return;
      const m = o.material = o.material.clone(), name = m.name;
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; // la caja de reposo no sigue las poses
      // Blender exporta todo como BLEND. El pelo va recortado por alfa; cejas y pestañas, que tienen bordes
      // suaves, con transparencia (son mallas pequeñas pegadas a la piel y no tienen problemas de orden).
      m.transparent = false; m.depthWrite = true;
      if (name === 'Pelo') { m.alphaTest = 0.35; m.side = THREE.DoubleSide; }
      if (name === 'Cejas' || name === 'Pestanas') { m.transparent = true; m.depthWrite = false; o.renderOrder = 1; }
      if (name === 'Piel') M.skin = m;
      if (name === 'Ojos') M.eyes = m;
      if (o.morphTargetDictionary && 'eyeBlinkLeft' in o.morphTargetDictionary) blink.push(o);
    });
    const lips = cyanosisShader(M.skin), pupil = M.eyes ? pupilShader(M.eyes) : null;
    // El hueso spine (pelvis) queda en el origen, como en el maniquí.
    model.position.y = -J.spine.getWorldPosition(new THREE.Vector3()).y;
    root.updateMatrixWorld(true);

    // POSES está escrito para articulaciones sin rotación de reposo y con brazos y piernas rectos hacia abajo.
    // MakeHuman deja los brazos abiertos (pose A) y los codos doblados, y cada hueso tiene su propia rotación.
    // Se corrige el reposo de brazos y piernas para que apunten hacia abajo (Cw) y se aplica la pose en el marco
    // del cuerpo: local = (reposo del padre)⁻¹ · pose · (reposo del hueso).
    const wq = (b) => b.getWorldQuaternion(new THREE.Quaternion()), wp = (b) => b.getWorldPosition(new THREE.Vector3());
    const restQ = {}, Cw = new Map(), down = new THREE.Vector3(0, -1, 0);
    for (const [a, b] of [['shL', 'elL'], ['shR', 'elR'], ['hipL', 'kneeL'], ['hipR', 'kneeR']]) {
      let c = new THREE.Quaternion();
      for (const k of [a, b]) {
        const child = J[k].children.find((x) => x.isBone);
        const dir = wp(child).sub(wp(J[k])).normalize().applyQuaternion(c);
        c = new THREE.Quaternion().setFromUnitVectors(dir, down).multiply(c);
        J[k].traverse((x) => { if (x.isBone) Cw.set(x, c); });
      }
    }
    const corrected = (b) => (Cw.get(b) || new THREE.Quaternion()).clone().multiply(wq(b));
    const parentInv = {};
    for (const [n, b] of Object.entries(J)) { restQ[n] = corrected(b); parentInv[n] = corrected(b.parent).invert(); }
    const toLocal = (k, q) => parentInv[k].clone().multiply(q).multiply(restQ[k]);

    // Respiración: chest se escala en el ancho y la profundidad del cuerpo. Se busca qué eje local del hueso
    // corresponde a cada eje del cuerpo, y sus hijos (cuello y clavículas) se escalan al revés para no inflarse.
    const axisOf = (q) => [0, 1, 2].map((i) => {
      const v = new THREE.Vector3().setComponent(i, 1).applyQuaternion(q);
      const a = [Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)]; return a.indexOf(Math.max(...a));
    });
    const chestAxes = axisOf(wq(J.chest));
    const counter = J.chest.children.filter((x) => x.isBone).map((b) => ({ b, axes: axisOf(wq(b)) }));

    // Cámara de cara: altura de los ojos sobre el hueso head, y el frente y arriba del modelo en ejes del hueso.
    const eyes = model.getObjectByName('Ojos');
    const faceUp = eyes ? new THREE.Box3().setFromObject(eyes).getCenter(new THREE.Vector3()).y - wp(J.head).y : 0.07;
    const headInv = wq(J.head).invert();
    const headFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(headInv), headUp = new THREE.Vector3(0, 1, 0).applyQuaternion(headInv);

    const p = { glb: true, root, J, M, hands: rescuerHands(root), toLocal, blink, lips, pupil, faceUp, headFwd, headUp,
      eyeOpen: EYE_REST, eyeRight: EYE_REST, pupilCheck: -1,
      chestAxes, counter, tint: TINT, tintCy: TINT_CY };
    p.ground = groundPoses(p);
    return p;
  }

  // Ojos: 0 cerrados, 1 abiertos (claves de forma eyeBlinkLeft/Right de MPFB en piel, cejas y pestañas).
  // Sin responder quedan entreabiertos (EYE_REST), como suele verse en una sobredosis.
  const EYE_REST = 0.12;
  function setLids(p, izq, der = izq) {
    for (const o of p.blink) {
      const d = o.morphTargetDictionary;
      o.morphTargetInfluences[d.eyeBlinkLeft] = 1 - izq;
      o.morphTargetInfluences[d.eyeBlinkRight] = 1 - der;
    }
  }

  // Pupila: el shader agranda o achica el disco negro de la textura del ojo de MakeHuman. La textura trae los dos
  // ojos; centros (UV, origen arriba a la izquierda) y radios medidos sobre brown_eye.png: pupila 0.037, iris 0.114.
  // El iris real mide unos 11.7 mm, así que el radio en la textura es mm / 11.7 × 0.114.
  const OJO = { c: [[0.708, 0.298], [0.290, 0.708]], rp: 0.037, ri: 0.114, irisMM: 11.7 };
  const pupilRadius = (mm) => Math.min(OJO.ri * 0.8, Math.max(0.006, mm / OJO.irisMM * OJO.ri));
  function pupilShader(m) {
    const u = { value: OJO.rp }, f = (x) => x.toFixed(4);
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uPupil = u;
      sh.fragmentShader = `uniform float uPupil;
vec2 pupila(vec2 uv, vec2 c) {
  vec2 d = uv - c; float r = length(d);
  if (r >= ${f(OJO.ri)} || r < 1e-5) return uv;
  float r0 = r < uPupil ? r * ${f(OJO.rp)} / uPupil : ${f(OJO.rp)} + (r - uPupil) * ${f(OJO.ri - OJO.rp)} / (${f(OJO.ri)} - uPupil);
  return c + d / r * r0;
}
` + sh.fragmentShader.replace('#include <map_fragment>', `#ifdef USE_MAP
  diffuseColor *= texture2D(map, pupila(pupila(vMapUv, vec2(${OJO.c[0].map(f)})), vec2(${OJO.c[1].map(f)})));
#endif`);
    };
    m.customProgramCacheKey = () => 'pupila';
    return u;
  }

  // Vómito: aparece en el piso junto a la boca (de lado, frente a la cara; boca arriba, al lado de la cabeza).
  function placeVomit() {
    const hq = person.J.head.getWorldQuaternion(new THREE.Quaternion()), h = headWorld();
    const fwd = (person.headFwd || new THREE.Vector3(0, 0, 1)).clone().applyQuaternion(hq);
    const flat = new THREE.Vector3(fwd.x, 0, fwd.z);
    let p;
    // Boca arriba se pone del lado al que se gira en la posición de rescate (+x), para que no lo tape el brazo.
    if (flat.length() < 0.35) { p = h.clone().add(new THREE.Vector3(0.27, 0, -0.03)); flat.set(1, 0, 0); }
    else { flat.normalize(); p = h.clone().addScaledVector(flat, 0.2); }
    props.vomit.position.set(p.x, 0.001, p.z);
    props.vomit.rotation.y = Math.atan2(flat.x, flat.z);
    props.vomit.scale.setScalar(0.2);
  }

  // Sombra de contacto: elipse oscura bajo el cuerpo, de la cabeza a los tobillos.
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
  function updateShadow() {
    const J = person.J;
    J.head.getWorldPosition(_a); J.ankleL.getWorldPosition(_b); J.ankleR.getWorldPosition(_c); J.spine.getWorldPosition(_d);
    _b.add(_c).multiplyScalar(0.5);
    const ax = _a.x - _b.x, az = _a.z - _b.z, len = Math.hypot(ax, az);
    const s = props.shadow;
    s.position.set((_a.x + _b.x + 2 * _d.x) / 4, 0.003, (_a.z + _b.z + 2 * _d.z) / 4);
    s.rotation.set(-Math.PI / 2, 0, Math.atan2(-ax, -az));
    s.scale.set(0.62, Math.max(0.7, len + 0.45), 1);
  }

  // Escala de respiración en ejes del cuerpo (x ancho, y largo, z profundidad) → ejes locales del hueso.
  const _bodyScale = [1, 1, 1];
  function breathe(p, sx, sz) {
    _bodyScale[0] = sx; _bodyScale[2] = sz;
    if (!p.chestAxes) { p.J.chest.scale.set(sx, 1, sz); return; }
    const s = p.chestAxes.map((i) => _bodyScale[i]);
    p.J.chest.scale.set(...s);
    for (const c of p.counter) c.b.scale.set(...c.axes.map((i) => 1 / _bodyScale[i]));
  }

  // Altura de la raíz en cada pose para que el punto más bajo del cuerpo toque el piso.
  function groundPoses(p) {
    const out = {}, v = new THREE.Vector3(), meshes = [];
    p.root.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
    for (const name of Object.keys(POSES)) {
      const T = poseTargets(name, p);
      applyPoseInstant(p, T); p.root.updateMatrixWorld(true);
      let min = Infinity;
      for (const m of meshes) {
        m.skeleton.update();
        for (let i = 0, n = m.geometry.attributes.position.count; i < n; i++) min = Math.min(min, m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).y);
      }
      out[name] = T._rootP.y - min + 0.004;
    }
    return out;
  }

  function setPerson(p) {
    if (person) scene.remove(person.root);
    conducta.base = null; // los giros guardados eran de la persona anterior
    person = p; scene.add(p.root);
    const name = targets ? targets._name : 'supine';
    targets = poseTargets(name); targets._name = name;
    applyPoseInstant();
    if (p.blink) setLids(p, p.eyeOpen);
  }

  // Poses: rotaciones (rad) por articulación + raíz
  const POSES = {
    supine: {
      root: { p: [0, 0.135, 0], r: [-90, 0, 0] },
      neck: [10, 0, 0], head: [12, 0, 0], shR: [0, 0, -14], shL: [0, 0, 14], elR: [-10, 0, 0], elL: [-10, 0, 0],
      hipR: [0, 0, -5], hipL: [0, 0, 5], kneeR: [4, 0, 0], kneeL: [4, 0, 0], ankleR: [20, 0, 0], ankleL: [20, 0, 0],
    },
    open: {
      root: { p: [0, 0.135, 0], r: [-90, 0, 0] },
      neck: [-14, 0, 0], head: [-22, 0, 0], shR: [0, 0, -14], shL: [0, 0, 14], elR: [-10, 0, 0], elL: [-10, 0, 0],
      hipR: [0, 0, -5], hipL: [0, 0, 5], kneeR: [4, 0, 0], kneeL: [4, 0, 0], ankleR: [20, 0, 0], ankleL: [20, 0, 0],
    },
    side: {
      root: { p: [0, 0.205, 0], r: 'side' },
      neck: [-8, 0, -14], head: [-14, 0, -8],
      shR: [-62, 0, 34], elR: [-112, 0, 0],   // mano de arriba bajo la mejilla
      shL: [-80, 0, -30], elL: [-20, 0, 0],   // brazo de abajo hacia el frente, apoyado en el piso
      hipR: [-78, 0, 24], kneeR: [96, 0, 0], ankleR: [10, 0, 0],
      hipL: [-12, 0, 0], kneeL: [22, 0, 0], ankleL: [10, 0, 0],
    },
    sitting: {
      root: { p: [0, 0.13, -0.28], r: [-12, 0, 0] },
      neck: [18, 0, 0], head: [16, 0, 0], shR: [-38, 0, -8], shL: [-38, 0, 8], elR: [-62, 0, 0], elL: [-62, 0, 0],
      // rodillas arriba y pies en el piso (en la v2 las piernas atravesaban el piso)
      hipR: [-130, 0, -10], hipL: [-130, 0, 10], kneeR: [112, 0, 0], kneeL: [112, 0, 0], ankleR: [0, 0, 0], ankleL: [0, 0, 0],
    },
  };
  const qSide = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -108 * D))
    .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-90 * D, 0, 0)));
  function poseTargets(name, p = person) {
    const P = POSES[name], out = {};
    for (const k of Object.keys(P)) {
      if (k === 'root') continue;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(P[k][0] * D, P[k][1] * D, P[k][2] * D));
      out[k] = p.toLocal ? p.toLocal(k, q) : q;
    }
    out._rootQ = P.root.r === 'side' ? qSide.clone() : new THREE.Quaternion().setFromEuler(new THREE.Euler(P.root.r[0] * D, P.root.r[1] * D, P.root.r[2] * D));
    out._rootP = new THREE.Vector3(...P.root.p);
    if (p.ground) out._rootP.y = p.ground[name];
    return out;
  }
  let targets = null;

  // ---------- Conducta al despertar ----------
  // Equivalente web del Random Behavior System de Unity: cada emoción (state.emocion, la pone la conversación de
  // ui.js) es un contenedor de bloques de conducta con su porcentaje. Cada pocos segundos se escoge un bloque al
  // azar según esos porcentajes. La agitación (state.agit, 0 a 1) acorta la espera, agranda los gestos y suma un
  // temblor fino, que es parte de la abstinencia.
  // Los giros se escriben como en POSES (grados, sin rotación de reposo) y se convierten con toLocal, así que
  // sirven igual para el GLB y para el maniquí. Se suman a la pose después del slerp y se quitan antes del
  // siguiente, para no acumularse.
  const EMOCIONES = {
    enojo:     { negar: 30, mirar: 30, mecer: 20, quieta: 20 },
    miedo:     { mirar: 35, manoCara: 25, mecer: 20, cabizbaja: 20 },
    confusion: { mirar: 50, quieta: 25, cabizbaja: 25 },
    asco:      { apartar: 35, manoBoca: 30, cabizbaja: 20, quieta: 15 },
    gratitud:  { asentir: 40, quieta: 35, cabizbaja: 25 },
    verguenza: { cabizbaja: 45, manoCara: 30, mirar: 10, quieta: 15 },
    _:         { quieta: 50, mirar: 30, cabizbaja: 20 },
  };
  // Mano derecha a la mejilla (vergüenza, miedo) o a la boca (asco): giro extra de hombro (z lleva el brazo hacia
  // el centro del cuerpo) y codo sobre la pose sentada. Medidos a ojo con persona_a1; sirven para todo el rig.
  const MANO = { cara: { shR: [0, 0, 38], elR: [-85, 0, 0] }, boca: { shR: [-15, 0, 42], elR: [-88, 0, 0] } };
  const conducta = { id: 'quieta', hasta: 0, yaw: 0, pitch: 0, mecer: 0, mano: 0, gy: 0, gp: 0, base: null };
  function nuevaConducta(a) {
    const bloques = Object.entries(EMOCIONES[state.emocion] || EMOCIONES._);
    let r = Math.random() * 100, i = 0;
    while (r > bloques[i][1] && i < bloques.length - 1) r -= bloques[i++][1];
    conducta.id = bloques[i][0];
    conducta.hasta = state.t + 1.8 + Math.random() * (2.8 - 1.4 * a);
    const lado = Math.random() < 0.5 ? -1 : 1, amp = 0.6 + 0.6 * a;
    conducta.gy = conducta.id === 'mirar' ? lado * (20 + 20 * Math.random()) * amp
      : conducta.id === 'apartar' ? lado * 38 : 0;
    conducta.gp = conducta.id === 'cabizbaja' ? 22 : conducta.id === 'mirar' ? -4 : conducta.id === 'apartar' ? -10
      : conducta.id === 'manoCara' ? 14 : conducta.id === 'manoBoca' ? 8 : 0;
  }
  const JC = ['chest', 'neck', 'head', 'shR', 'elR', 'elL'];
  function quitarConducta() {
    if (!conducta.base) return;
    for (const k of JC) if (person.J[k] && conducta.base[k]) person.J[k].quaternion.copy(conducta.base[k]);
    conducta.base = null;
  }
  function ponerConducta(dt) {
    if (targets._name !== 'sitting' || state.cons < 3) { conducta.yaw = conducta.pitch = conducta.mecer = conducta.mano = 0; return; }
    const a = state.agit;
    if (state.t > conducta.hasta) nuevaConducta(a);
    const s = 1 - Math.exp(-dt * 4);
    conducta.yaw += (conducta.gy - conducta.yaw) * s;
    conducta.pitch += (conducta.gp - conducta.pitch) * s;
    conducta.mecer += ((conducta.id === 'mecer' ? 1 : 0) - conducta.mecer) * s;
    const quiereMano = conducta.id === 'manoCara' || conducta.id === 'manoBoca';
    conducta.mano += ((quiereMano ? 1 : 0) - conducta.mano) * (1 - Math.exp(-dt * 3));
    if (quiereMano) conducta.cualMano = conducta.id === 'manoBoca' ? 'boca' : 'cara';
    const negar = conducta.id === 'negar' ? (10 + 10 * a) * Math.sin(state.t * 7) : 0;
    const asentir = conducta.id === 'asentir' ? 9 * Math.max(0, Math.sin(state.t * 4.5)) : 0;
    // Al limpiarse la boca, la mano va y viene un poco.
    const limpiar = conducta.cualMano === 'boca' ? 6 * Math.sin(state.t * 5) * conducta.mano : 0;
    const temblor = (0.4 + 1.6 * a) * Math.sin(state.t * 61) * Math.sin(state.t * 3.7);
    const M = MANO[conducta.cualMano || 'cara'], m = conducta.mano;
    const off = {
      chest: [6 * conducta.mecer * Math.sin(state.t * 2.6), 0, 0],
      neck: [conducta.pitch * 0.4 + asentir * 0.4, (conducta.yaw + negar) * 0.35, 0],
      head: [conducta.pitch * 0.6 + asentir * 0.6 + temblor * 0.5, (conducta.yaw + negar) * 0.65 + temblor, 0],
      shR: [M.shR[0] * m, limpiar, M.shR[2] * m],
      elR: [M.elR[0] * m + temblor * 1.5, 0, 0], elL: [-temblor * 1.5, 0, 0],
    };
    conducta.base = {};
    const P = POSES.sitting;
    for (const k of JC) {
      const j = person.J[k]; if (!j) continue;
      conducta.base[k] = j.quaternion.clone();
      const e = P[k] || [0, 0, 0]; // chest no está en POSES: su pose es la de reposo
      const qP = new THREE.Quaternion().setFromEuler(new THREE.Euler(e[0] * D, e[1] * D, e[2] * D));
      const qO = qP.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(off[k][0] * D, off[k][1] * D, off[k][2] * D)));
      const lP = person.toLocal ? person.toLocal(k, qP) : qP, lO = person.toLocal ? person.toLocal(k, qO) : qO;
      // Rotación que lleva la pose a la pose con el giro, aplicada sobre lo que el slerp dejó este cuadro.
      j.quaternion.premultiply(lO.multiply(lP.invert()));
    }
  }

  // ---------- Utilería ----------
  function narcan(x, z) {
    const g = new THREE.Group();
    const body = mat('#f4f4f2', 0.5), red = mat('#c8312b', 0.5);
    mesh(new THREE.BoxGeometry(0.05, 0.016, 0.1), body, g, [0, 0.008, 0]);
    mesh(new THREE.BoxGeometry(0.052, 0.017, 0.03), red, g, [0, 0.009, 0.025]);
    mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.04, 14), body, g, [0, 0.01, -0.07], null, [Math.PI / 2, 0, 0]);
    g.position.set(x, 0, z); g.rotation.y = 0.5;
    scene.add(g); return g;
  }
  function phone() {
    const g = new THREE.Group();
    mesh(new THREE.BoxGeometry(0.075, 0.01, 0.15), mat('#15171c', 0.4), g, [0, 0.005, 0]);
    mesh(new THREE.BoxGeometry(0.066, 0.002, 0.135), mat('#1b7a4a', 0.3, { emissive: new THREE.Color('#2fd27f'), emissiveIntensity: 0.9 }), g, [0, 0.011, 0]);
    g.position.set(0.47, 0, -0.82); g.rotation.y = -0.4; g.visible = false; // del lado de la cámara, junto al hombro
    scene.add(g); return g;
  }

  // ---------- Naloxona a la vista ----------
  // Dispositivo de spray nasal en la mano enguantada del rescatista. La boquilla apunta a +z para poder usar
  // lookAt hacia la nariz. Es un dispositivo genérico (cuerpo blanco, émbolo gris), sin marca.
  function dispositivoEnMano() {
    const g = new THREE.Group();
    const blanco = mat('#f4f4f2', 0.45), gris = mat('#9aa3b5', 0.5), guante = mat('#6fb4de', 0.55);
    mesh(new THREE.CylinderGeometry(0.0045, 0.007, 0.03, 14), blanco, g, [0, 0, -0.015], null, [Math.PI / 2, 0, 0]); // boquilla
    mesh(new THREE.BoxGeometry(0.05, 0.012, 0.012), blanco, g, [0, 0, -0.034]);                                      // aletas para los dedos
    mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.045, 16), blanco, g, [0, 0, -0.062], null, [Math.PI / 2, 0, 0]); // cuerpo
    g.userData.embolo = mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.022, 14), gris, g, [0, 0, -0.094], null, [Math.PI / 2, 0, 0]);
    // Mano con guante: pulgar en el émbolo, índice y dedo del corazón a cada lado de la boquilla (protocolo DSPR, paso 5).
    const sph = new THREE.SphereGeometry(1, 20, 14);
    const dedo = (largo, r, pos, rot) => mesh(new THREE.CapsuleGeometry(r, largo, 6, 12), guante, g, pos, null, rot);
    dedo(0.036, 0.0075, [0.017, -0.014, -0.026], [0.25, 0, 0.1]);    // índice, por delante de la aleta
    dedo(0.036, 0.0075, [-0.017, -0.014, -0.026], [0.25, 0, -0.1]);  // dedo del corazón
    dedo(0.03, 0.0085, [0.004, -0.014, -0.112], [-0.5, 0, 0.15]);    // pulgar, sobre el émbolo
    dedo(0.03, 0.0075, [0.012, -0.046, -0.04], [0, 0, Math.PI / 2]); // anular y meñique recogidos
    dedo(0.026, 0.007, [0.012, -0.056, -0.054], [0, 0, Math.PI / 2]);
    mesh(sph, guante, g, [0, -0.046, -0.074], [0.03, 0.02, 0.042]);  // palma
    dedo(0.09, 0.021, [0, -0.085, -0.135], [0.95, 0, 0]);            // muñeca y antebrazo
    g.userData.rocio = mesh(sph, new THREE.MeshBasicMaterial({ color: '#dff2fb', transparent: true, opacity: 0, depthWrite: false }), g, [0, 0, 0.012], [0.01, 0.01, 0.01]);
    g.userData.rocio.castShadow = false;
    g.visible = false;
    scene.add(g); return g;
  }
  // Punto de una fosa nasal en el mundo (lado: -1 derecha de la persona, 1 izquierda) y hacia dónde mira la cara.
  function nariz(lado) {
    const hq = new THREE.Quaternion(); person.J.head.getWorldQuaternion(hq);
    const fwd = (person.headFwd || new THREE.Vector3(0, 0, 1)).clone().applyQuaternion(hq);
    const up = (person.headUp || new THREE.Vector3(0, 1, 0)).clone().applyQuaternion(hq);
    const lat = new THREE.Vector3().crossVectors(up, fwd);
    const p = headWorld().addScaledVector(up, person.faceUp - 0.022).addScaledVector(fwd, 0.1).addScaledVector(lat, 0.012 * lado);
    return { p, fwd, up };
  }
  // "Le das la naloxona": la mano lleva el dispositivo a una fosa nasal, presiona el émbolo y sale el rocío.
  // La segunda dosis va en la otra fosa nasal. Dura unos 4.5 s (la cámara tarda cerca de 1 s en llegar a la cara);
  // con movimiento reducido no se llama.
  // fijo (0 a 1) deja la animación quieta en ese punto, para capturas y pruebas.
  function darNaloxona(fijo) {
    if (!ready || !person) return;
    nalox = { t0: state.t, dur: 4.5, lado: state.dosesUsed >= 2 ? 1 : -1, vista: nalox ? nalox.vista : view, fijo };
    // Cámara de perfil y algo desde arriba, mirando la nariz: es donde mejor se ve entrar la boquilla. La vista
    // 'face' no sirve aquí: en la posición de rescate la mano de la persona queda entre la cámara y la cara.
    const n = nariz(nalox.lado), lat = new THREE.Vector3().crossVectors(n.up, n.fwd), Y = new THREE.Vector3(0, 1, 0);
    const haciaVista = new THREE.Vector3(1.5, 1.5, 1.15).sub(n.p).normalize();
    if (lat.dot(haciaVista) < 0) lat.negate(); // el perfil que da hacia la vista general
    // De lado (posición de rescate) la cara queda hacia el piso y detrás del brazo: de cerca no se ve nada, así
    // que se acerca un poco la vista general, desde más arriba, y se ve la mano llegar a la cara.
    const bocaArriba = n.fwd.y > 0.5;
    const d = bocaArriba ? lat.multiplyScalar(0.75).addScaledVector(n.fwd, 0.3).addScaledVector(Y, 0.3).addScaledVector(n.up, -0.15).normalize()
      : haciaVista.multiplyScalar(0.5).add(Y).normalize();
    const pos = n.p.clone().addScaledVector(d, bocaArriba ? 0.5 : 1.25);
    if (pos.y < 0.15) pos.y = 0.15;
    camGoal = { pos, target: n.p.clone() };
  }
  function animarNaloxona() {
    const m = props.mano, u = nalox.fijo ?? (state.t - nalox.t0) / nalox.dur;
    if (u >= 1) { m.visible = false; const v = nalox.vista; nalox = null; setView(v); return; }
    const n = nariz(nalox.lado);
    // Llega desde abajo y al frente de la cara, en línea con la fosa nasal.
    // De lado (posición de rescate) llega más desde arriba, para no chocar con la mano que la persona tiene
    // frente a la cara.
    const dir = n.fwd.clone().multiplyScalar(0.62).addScaledVector(n.up, -0.78)
      .addScaledVector(new THREE.Vector3(0, 1, 0), 0.7 * (1 - Math.max(0, n.fwd.y))).normalize();
    // Los dos dedos quedan a los lados de la nariz y la palma hacia afuera de la cara: la mano llega desde arriba
    // y el antebrazo no atraviesa el pecho.
    m.up.copy(n.fwd).multiplyScalar(-0.78).addScaledVector(n.up, -0.62);
    // 0.2-0.5 llega a la nariz · 0.58 presiona el émbolo · 0.6-0.78 rocío · se queda hasta 0.88 · se retira.
    const a = Math.max(0, Math.min(1, (u - 0.2) / 0.3)), suave = a * a * (3 - 2 * a);
    const sale = u > 0.88 ? (u - 0.88) / 0.12 : 0;
    m.position.copy(n.p).addScaledVector(dir, 0.22 * (1 - suave) + 0.004 + 0.12 * sale);
    m.lookAt(n.p);
    m.visible = true;
    const presion = Math.max(0, Math.min(1, (u - 0.55) / 0.05));
    m.userData.embolo.position.z = -0.094 + 0.012 * presion;
    const r = Math.max(0, Math.min(1, (u - 0.6) / 0.18));
    m.userData.rocio.material.opacity = r > 0 && r < 1 ? 0.55 * (1 - r) : 0;
    m.userData.rocio.scale.setScalar(0.008 + 0.03 * r);
  }

  // ---------- Puntos de anclaje para los iconos de la interfaz ----------
  // Devuelve dónde caen en la pantalla (px dentro del lienzo) partes del cuerpo y objetos. El simulador por pasos
  // pone ahí botones redondos con las opciones del paso; la lista de opciones en HTML sigue siendo la equivalente
  // accesible. frente = hacia dónde mira el pecho; arriba = hacia la cabeza.
  function anclas() {
    if (!ready || !person) return null;
    const w = R.domElement.clientWidth, h = R.domElement.clientHeight;
    const rq = new THREE.Quaternion(); person.root.getWorldQuaternion(rq);
    const frente = new THREE.Vector3(0, 0, 1).applyQuaternion(rq), arriba = new THREE.Vector3(0, 1, 0).applyQuaternion(rq);
    const de = (j) => { const v = new THREE.Vector3(); (person.J[j] || person.root).getWorldPosition(v); return v; };
    const n = nariz(0);
    const P = {
      cabeza: headWorld().addScaledVector(n.up, person.faceUp + 0.1).addScaledVector(n.fwd, 0.03),
      ojos: headWorld().addScaledVector(n.up, person.faceUp + 0.035).addScaledVector(n.fwd, 0.09),
      boca: headWorld().addScaledVector(n.up, person.faceUp - 0.055).addScaledVector(n.fwd, 0.09),
      pecho: de('chest').addScaledVector(frente, 0.11).addScaledVector(arriba, 0.14),
      cadera: de('spine').addScaledVector(frente, 0.1),
      mano: de('elR').addScaledVector(frente, 0.05),
      piernas: de('kneeL').addScaledVector(frente, 0.08),
      telefono: props.phone.position.clone().setY(0.06),
      kit: props.n1.position.clone().lerp(props.n2.position, 0.5).setY(0.06),
    };
    const out = {};
    for (const [k, v] of Object.entries(P)) {
      const p = v.project(cam);
      out[k] = { x: (p.x * 0.5 + 0.5) * w, y: (-p.y * 0.5 + 0.5) * h, visible: p.z < 1 && Math.abs(p.x) < 0.98 && Math.abs(p.y) < 0.98 };
    }
    return out;
  }

  function init(container, id) {
    if (!R) {
      R = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
      R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
      R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 0.95;
      cam = new THREE.PerspectiveCamera(36, 16 / 10, 0.05, 30);
      controls = new OrbitControls(cam, R.domElement);
      controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 0.3; controls.maxDistance = 4.5;
      controls.maxPolarAngle = 1.48; controls.enablePan = false;
      controls.addEventListener('start', () => { camGoal = null; });
      clock = new THREE.Timer(); clock.connect(document);
      R.setAnimationLoop(loop);
      // Luz de entorno: un cuarto genérico que da reflejos y luz rebotada a pisos, losas, piel y líquidos.
      const pmrem = new THREE.PMREMGenerator(R);
      envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
    }
    // El lienzo se muda si el contenedor cambió (el simulador por pasos lo crea de nuevo en cada partida).
    if (contenedor !== container) {
      container.prepend(R.domElement);
      if (observador) observador.disconnect();
      observador = new ResizeObserver(() => resize(container));
      observador.observe(container);
      contenedor = container;
    }
    nalox = null;
    scene = new THREE.Scene();
    const E = ESCENARIOS[id];
    scene.environment = envMap; scene.environmentIntensity = E.env;
    const hemi = new THREE.HemisphereLight(E.hemi[0], E.hemi[1], E.hemi[2] * LI); scene.add(hemi);
    const key = new THREE.DirectionalLight(E.key[0], E.key[1] * LI); key.position.set(1.6, 3.4, 1.4); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048); key.shadow.camera.left = -2; key.shadow.camera.right = 2; key.shadow.camera.top = 2; key.shadow.camera.bottom = -2;
    key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 5; scene.add(key);
    const fill = new THREE.DirectionalLight(0x8acff3, 0.3 * LI); fill.position.set(-2.5, 1.8, 2); scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffffff, 0.3 * LI); rim.position.set(0, 2, -3); scene.add(rim);
    scene.background = new THREE.Color(E.bg);
    setGroup = null; ponerEscenario(id);
    props.n1 = narcan(0.32, -0.55); props.n2 = narcan(0.4, -0.42);
    props.phone = phone();
    props.mano = dispositivoEnMano();
    props.vomit = vomitPuddle(); scene.add(props.vomit);
    props.shadow = contactShadow(); scene.add(props.shadow);
    state.pose = 'supine';
    person = null; targets = null;
    setPerson(buildPerson(SET[id]));
    // El personaje GLB reemplaza al maniquí apenas carga (con el archivo embebido tarda una fracción de segundo).
    const url = elegida && elegida.caseId === id ? elegida.url : elegir(id);
    elegida = null; // la próxima corrida escoge otra variante
    const sceneNow = scene;
    cargar(url).then((m) => { if (scene === sceneNow) setPerson(buildPersonGLB(m)); },
      (e) => console.warn('No se pudo cargar el personaje GLB; se usa el maniquí.', e));
    setView('wide', true);
    resize(container);
    ready = true;
  }

  function applyPoseInstant(p = person, T = targets) {
    for (const k of Object.keys(T)) if (p.J[k]) p.J[k].quaternion.copy(T[k]);
    p.root.quaternion.copy(T._rootQ); p.root.position.copy(T._rootP);
  }
  function resize(container) {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  }

  function headWorld() { const v = new THREE.Vector3(); person.J.head.getWorldPosition(v); return v; }
  function setView(v, instant) {
    view = v;
    let pos, target;
    if (v === 'face') {
      const h = headWorld(), hq = new THREE.Quaternion(); person.J.head.getWorldQuaternion(hq);
      const fwd = (person.headFwd || new THREE.Vector3(0, 0, 1)).clone().applyQuaternion(hq);
      const up = (person.headUp || new THREE.Vector3(0, 1, 0)).clone().applyQuaternion(hq);
      const side = new THREE.Vector3().crossVectors(up, fwd).multiplyScalar(0.12);
      target = h.clone().addScaledVector(up, person.faceUp).addScaledVector(fwd, 0.04); // centro de la cara
      pos = target.clone().addScaledVector(fwd, 0.5).addScaledVector(up, -0.16).add(side);
      if (pos.y < 0.12) pos.y = 0.12;
    } else { target = new THREE.Vector3(0, 0.1, -0.05); pos = new THREE.Vector3(1.5, 1.5, 1.15); }
    if (instant) { cam.position.copy(pos); controls.target.copy(target); controls.update(); camGoal = null; }
    else camGoal = { pos, target };
  }

  function loop(timestamp) {
    if (!ready) return;
    clock.update(timestamp);
    const dt = Math.min(0.05, clock.getDelta());
    state.t += dt;
    // Pose
    const k = 1 - Math.exp(-dt * 5);
    quitarConducta();
    for (const j of Object.keys(targets)) if (person.J[j]) person.J[j].quaternion.slerp(targets[j], k);
    person.root.quaternion.slerp(targets._rootQ, k);
    person.root.position.lerp(targets._rootP, k);
    ponerConducta(dt);
    // Respiración
    let amp = 0, sq = 0;
    if (state.anim === 'cpr') {
      const ph = (state.t * 110 / 60) % 1;
      sq = ph < 0.5 ? Math.sin(ph * 2 * Math.PI) : 0;
      person.hands.visible = true;
      person.hands.position.set(0, 0.3, 0.13 + 0.035 * (1 - sq));
    } else person.hands.visible = false;
    if (state.anim === 'breaths') {
      const ph = (state.t % 5) / 5; amp = ph < 0.35 ? Math.sin(ph / 0.35 * Math.PI) * 1.1 : 0;
    } else if (state.arrest) {
      const ph = state.t % 7; amp = ph < 0.5 ? Math.sin(ph / 0.5 * Math.PI) * 0.45 : 0; // jadeo agónico
    } else if (state.rr >= 0.8) {
      const ph = (state.t * state.rr / 60) % 1;
      amp = Math.pow(Math.sin(ph * Math.PI), 2) * Math.min(1, 0.35 + state.rr / 14);
    }
    breathe(person, 1 + 0.025 * amp, 1 + 0.07 * amp - 0.12 * sq);
    // Ojos: cerrados si no responde; entreabiertos si está somnolienta; abiertos si despertó
    // Al revisar las pupilas, el rescatista le abre el párpado derecho unos segundos.
    if (person.blink) {
      const want = state.arrest ? EYE_REST * 0.6 : ([EYE_REST, EYE_REST, 0.5, 1][state.cons] ?? EYE_REST);
      person.eyeOpen += (want - person.eyeOpen) * (1 - Math.exp(-dt * 3));
      const der = state.t < person.pupilCheck ? 1 : person.eyeOpen;
      person.eyeRight += (der - person.eyeRight) * (1 - Math.exp(-dt * 6));
      setLids(person, person.eyeOpen, person.eyeRight);
    }
    if (person.pupil) person.pupil.value += (pupilRadius(state.pupil) - person.pupil.value) * (1 - Math.exp(-dt * 4));
    // Color (cianosis)
    if (person.glb) {
      person.M.skin.color.copy(person.tint).lerp(person.tintCy, state.cyan * 0.55);
      person.lips.value = state.cyan;
    } else {
      person.M.skin.color.copy(SKIN).lerp(SKIN_CY, state.cyan * 0.55);
      person.M.lips.color.copy(LIPS).lerp(LIPS_CY, state.cyan);
    }
    // Utilería
    props.n1.visible = state.dosesUsed < 1; props.n2.visible = state.dosesUsed < 2;
    props.phone.visible = state.phone;
    if (state.vomit && !props.vomit.visible) placeVomit();
    props.vomit.visible = state.vomit;
    if (props.vomit.visible && props.vomit.scale.x < 1) props.vomit.scale.setScalar(Math.min(1, props.vomit.scale.x + dt * 0.7));
    updateShadow();
    if (nalox) animarNaloxona();
    // Cámara
    if (camGoal) {
      cam.position.lerp(camGoal.pos, 1 - Math.exp(-dt * 4));
      controls.target.lerp(camGoal.target, 1 - Math.exp(-dt * 4));
      if (cam.position.distanceTo(camGoal.pos) < 0.01) camGoal = null;
    }
    controls.update();
    R.render(scene, cam);
  }

  function update(o) {
    if (!ready) return;
    Object.assign(state, o);
    const want = o.pose || state.pose;
    if (targets && want !== targets._name) { targets = poseTargets(want); targets._name = want; if (view === 'face') setTimeout(() => setView('face'), 450); }
  }

  // Al escoger un caso: elige la variante y empieza a cargarla antes de "Comenzar".
  function prepare(id) {
    cargar(elegir(id)).catch(() => {});
    const url = escenaURL(id);
    if (url) cargar(url, prepararEscenario).catch(() => {});
  }

  // "Le abres un párpado con el pulgar": abre el ojo derecho unos segundos para ver la pupila.
  function checkPupils() { if (ready && person) person.pupilCheck = state.t + 5; }

  return { init, update, setView, prepare, checkPupils, anclas, darNaloxona, get view() { return view; } };
})();
````

---

## Archivo: `src/sim/arbol/arbol.ts`

````ts
// Árbol de decisiones único para todos los casos. Cada caso (sim/casos) solo cambia el motor, los textos de la
// escena, el perfil de diálogo y las acciones críticas. Los nodos "assessment" no los escoge la persona usuaria:
// el intérprete los resuelve con el estado del motor (sim/observaciones.ts) y sigue la ruta que corresponde.
//
// Claves de texto: nodo.<id>.prompt, op.<nodo>.<opcion> (botón) y fb.<nodo>.<opcion> (explicación).
import { CLINICA } from '../config/clinica';
import type { Ancla, DecisionNode, DecisionOption, DecisionTree, Fase, Icono } from '../tipos';

const T = CLINICA.tiempos;

function op(nodo: string, id: string, next: string, calidad: DecisionOption['calidad'], extra: Partial<DecisionOption> = {}): DecisionOption {
  return { id, labelKey: `op.${nodo}.${id}`, feedbackKey: `fb.${nodo}.${id}`, next, calidad, ...extra };
}

const nodos: DecisionNode[] = [
  { id: 'aviso', type: 'information', promptKey: 'nodo.aviso.prompt', next: 'encontrar' },
  { id: 'encontrar', type: 'information', promptKey: 'nodo.encontrar.prompt', next: 'seguridad' },

  {
    id: 'seguridad', type: 'choice', promptKey: 'nodo.seguridad.prompt', requiereRevisionClinica: true,
    options: [
      op('seguridad', 'mirar', 'responde', 'correcta', { effects: { elapsedSeconds: T.seguridadEscena } }),
      op('seguridad', 'correr', 'responde', 'aceptable'),
    ],
  },

  {
    id: 'responde', type: 'choice', promptKey: 'nodo.responde.prompt',
    options: [
      op('responde', 'llamar_frotar', 'eval_respuesta', 'correcta', { effects: { elapsedSeconds: T.comprobarRespuesta, requiredActions: ['comprobar_respuesta'] } }),
      op('responde', 'agua', 'responde', 'incorrecta', { effects: { elapsedSeconds: T.aguaFria, mito: true, clinicalSafety: -1 } }),
      op('responde', 'dormir', 'responde', 'incorrecta', { effects: { elapsedSeconds: T.dejarDormir, mito: true, clinicalSafety: -2 } }),
    ],
  },
  { id: 'eval_respuesta', type: 'assessment', promptKey: 'nodo.eval_respuesta.prompt', evalua: 'respuesta', routes: { responde: 'vigilar', no_responde: 'respiracion' } },

  {
    id: 'respiracion', type: 'choice', promptKey: 'nodo.respiracion.prompt',
    options: [
      op('respiracion', 'mirar_pecho', 'eval_respiracion', 'correcta', { effects: { elapsedSeconds: T.evaluarRespiracion, requiredActions: ['evaluar_respiracion'] } }),
      op('respiracion', 'pupilas', 'respiracion', 'aceptable', { effects: { elapsedSeconds: T.mirarPupilas, flags: ['vio_pupilas'] } }),
    ],
  },
  { id: 'eval_respiracion', type: 'assessment', promptKey: 'nodo.eval_respiracion.prompt', evalua: 'respiracion', routes: { respira_normal: 'lateral', respira_anormal: 'llamar', no_respira: 'llamar_paro' } },

  {
    id: 'llamar', type: 'choice', promptKey: 'nodo.llamar.prompt',
    options: [
      op('llamar', 'altavoz', 'operador', 'correcta', { effects: { elapsedSeconds: T.llamar911, llamar911: true, requiredActions: ['llamar_911'] } }),
      op('llamar', 'esperar', 'llamar', 'incorrecta', { effects: { elapsedSeconds: T.esperarSinActuar, clinicalSafety: -1 } }),
      op('llamar', 'no_llamar', 'llamar', 'incorrecta', { effects: { elapsedSeconds: T.esperarSinActuar, clinicalSafety: -1 } }),
    ],
  },

  // No respira o solo jadea (AHA 2025): llamar en altavoz y empezar la RCP sin demorarla por la naloxona.
  {
    id: 'llamar_paro', type: 'choice', promptKey: 'nodo.llamar_paro.prompt',
    options: [
      op('llamar_paro', 'altavoz_rcp', 'rcp', 'correcta', { perfiles: ['cpr_trained'], effects: { elapsedSeconds: T.llamar911, llamar911: true, requiredActions: ['llamar_911'] } }),
      op('llamar_paro', 'altavoz_compresiones', 'rcp', 'correcta', { perfiles: ['basic_responder', 'unsure'], effects: { elapsedSeconds: T.llamar911, llamar911: true, requiredActions: ['llamar_911'] } }),
      op('llamar_paro', 'naloxona_primero', 'naloxona', 'incorrecta', { effects: { elapsedSeconds: T.llamar911, llamar911: true, requiredActions: ['llamar_911'], clinicalSafety: -1 } }),
    ],
  },
  {
    id: 'operador', type: 'information', promptKey: 'nodo.operador.prompt', next: 'naloxona',
    promptKeyPorPerfil: { cpr_trained: 'nodo.operador.cpr_trained', basic_responder: 'nodo.operador.basic_responder', unsure: 'nodo.operador.unsure' },
  },

  // Demostración paso a paso (se puede omitir) y práctica de las tres decisiones de NARC_STEPS.
  { id: 'naloxona', type: 'naloxone_practice', promptKey: 'nodo.naloxona.prompt', next: 'via_aerea', esPrimeraDosis: true },

  {
    id: 'via_aerea', type: 'choice', promptKey: 'nodo.via_aerea.prompt',
    options: [
      op('via_aerea', 'abrir', 'apoyo', 'correcta', { effects: { elapsedSeconds: T.abrirViaAerea, abrirViaAerea: true, posicion: 'espalda', requiredActions: ['abrir_via_aerea'] } }),
      op('via_aerea', 'esperar', 'apoyo', 'incorrecta', { effects: { elapsedSeconds: T.esperarSinActuar, clinicalSafety: -1 } }),
    ],
  },
  { id: 'apoyo', type: 'assessment', promptKey: 'nodo.apoyo.prompt', evalua: 'respiracion_propia', routes: { no_respira: 'rcp', respira_anormal: 'ventilar', respira_normal: 'lateral' } },

  {
    id: 'ventilar', type: 'choice', promptKey: 'nodo.ventilar.prompt',
    options: [
      op('ventilar', 'respiraciones', 'reevaluar', 'correcta', { perfiles: ['cpr_trained'], effects: { elapsedSeconds: T.respiracionesRescate, accionMotor: 'breaths', abrirViaAerea: true, requiredActions: ['apoyo_respiratorio'] } }),
      op('ventilar', 'operador', 'reevaluar', 'correcta', { perfiles: ['basic_responder', 'unsure'], effects: { elapsedSeconds: T.vigilar, abrirViaAerea: true, requiredActions: ['apoyo_respiratorio'] } }),
      op('ventilar', 'esperar', 'reevaluar', 'incorrecta', { effects: { elapsedSeconds: T.vigilar, clinicalSafety: -1 } }),
    ],
  },

  {
    id: 'rcp', type: 'cpr_practice', promptKey: 'nodo.rcp.prompt',
    options: [
      op('rcp', 'rcp_30_2', 'reevaluar', 'correcta', { perfiles: ['cpr_trained'], effects: { elapsedSeconds: T.rcp, accionMotor: 'cpr', requiredActions: ['rcp'] } }),
      op('rcp', 'compresiones_guiadas', 'reevaluar', 'correcta', { perfiles: ['basic_responder', 'unsure'], effects: { elapsedSeconds: T.rcp, accionMotor: CLINICA.rutaBasica.accionMotorCompresionesGuiadas, requiredActions: ['rcp'] } }),
      // Todavía sin naloxona: darla rápido y volver a la RCP (si hay otra persona, que la dé ella).
      op('rcp', 'naloxona', 'naloxona', 'correcta', { requiere: ['sin_naloxona'] }),
      op('rcp', 'de_lado', 'reevaluar', 'incorrecta', { effects: { elapsedSeconds: T.posicionLateral, posicion: 'lado', clinicalSafety: -2 } }),
    ],
  },

  { id: 'reevaluar', type: 'assessment', promptKey: 'nodo.reevaluar.prompt', evalua: 'respiracion_propia', routes: { no_respira: 'rcp', respira_anormal: 'decidir', respira_normal: 'lateral' } },

  {
    id: 'decidir', type: 'choice', promptKey: 'nodo.decidir.prompt',
    options: [
      op('decidir', 'segunda_dosis', 'reevaluar', 'correcta', {
        requiere: ['intervalo_dosis_cumplido', 'quedan_dispositivos'],
        effects: { elapsedSeconds: T.administrarNaloxona, dosisNueva: true, requiredActions: ['segunda_dosis'] },
      }),
      op('decidir', 'seguir_apoyo', 'ventilar', 'correcta'),
    ],
  },

  {
    id: 'lateral', type: 'choice', promptKey: 'nodo.lateral.prompt',
    options: [
      op('lateral', 'de_lado', 'vigilar', 'correcta', { effects: { elapsedSeconds: T.posicionLateral, posicion: 'lado', requiredActions: ['posicion_lateral'] } }),
      op('lateral', 'boca_arriba', 'vigilar', 'incorrecta', { effects: { clinicalSafety: -1 } }),
    ],
  },

  {
    id: 'vigilar', type: 'choice', promptKey: 'nodo.vigilar.prompt',
    options: [
      op('vigilar', 'quedarse', 'eval_vigilar', 'correcta', { effects: { elapsedSeconds: T.vigilar, requiredActions: ['vigilar', 'no_dejar_sola'] } }),
      // Respira por su cuenta, pero no responde: otra dosis después del intervalo (guía de NARCAN). REQUIERE REVISIÓN CLÍNICA.
      op('vigilar', 'segunda_dosis', 'eval_vigilar', 'correcta', {
        requiere: ['intervalo_dosis_cumplido', 'quedan_dispositivos', 'no_responde', 'dosis_extra_si_respira'],
        effects: { elapsedSeconds: T.administrarNaloxona, dosisNueva: true, requiredActions: ['segunda_dosis'] },
      }),
      op('vigilar', 'llamar', 'vigilar', 'correcta', { requiere: ['sin_911'], effects: { elapsedSeconds: T.llamar911, llamar911: true, requiredActions: ['llamar_911'] } }),
      op('vigilar', 'irse', 'resultado', 'incorrecta', { effects: { irse: true, clinicalSafety: -3 } }),
    ],
  },
  { id: 'eval_vigilar', type: 'assessment', promptKey: 'nodo.eval_vigilar.prompt', evalua: 'respiracion_propia', routes: { no_respira: 'rcp', respira_anormal: 'decidir', respira_normal: 'vigilar' } },

  // Interrupciones del motor
  {
    id: 'vomito', type: 'choice', promptKey: 'nodo.vomito.prompt',
    options: [
      op('vomito', 'de_lado', 'reevaluar', 'correcta', { effects: { elapsedSeconds: 10, posicion: 'lado', flags: ['vomito_de_lado'] } }),
      op('vomito', 'seguir', 'reevaluar', 'incorrecta', { effects: { flags: ['broncoaspiro'], clinicalSafety: -2 } }),
    ],
  },
  { id: 'paro', type: 'information', promptKey: 'nodo.paro.prompt', next: 'rcp' },
  { id: 'pulso', type: 'information', promptKey: 'nodo.pulso.prompt', next: 'reevaluar' },

  // Al despertar: conversación (DESPERTAR en content.js). Si se queda, se espera la ambulancia.
  { id: 'despierta', type: 'dialogue', promptKey: 'nodo.despierta.prompt', next: 'esperar' },

  {
    id: 'esperar', type: 'choice', promptKey: 'nodo.esperar.prompt', requiere911: true,
    options: [
      op('esperar', 'quedarse', 'resultado', 'correcta', { requiere: ['con_911'], effects: { esperarEms: true, requiredActions: ['vigilar', 'no_dejar_sola'] } }),
      op('esperar', 'llamar', 'esperar', 'correcta', { requiere: ['sin_911'], effects: { elapsedSeconds: T.llamar911, llamar911: true, requiredActions: ['llamar_911'] } }),
    ],
  },

  { id: 'resultado', type: 'outcome', promptKey: 'nodo.resultado.prompt' },
];

// ---------- Presentación: fases, pistas e iconos sobre la escena 3D ----------
// Fase de cada paso (para el resumen al terminar una fase).
const FASE_DE: Record<Fase, string[]> = {
  evaluar: ['aviso', 'encontrar', 'seguridad', 'responde', 'respiracion'],
  ayuda: ['llamar', 'llamar_paro', 'operador', 'naloxona'],
  apoyo: ['via_aerea', 'ventilar', 'rcp', 'decidir', 'lateral', 'vigilar', 'vomito', 'paro', 'pulso'],
  despertar: ['despierta', 'esperar', 'resultado'],
};
// Pista del modo guiado: textos de "retro.falta.*" que ya usa el informe.
const PISTA_DE: Record<string, string> = {
  responde: 'retro.falta.comprobar_respuesta', respiracion: 'retro.falta.evaluar_respiracion', llamar: 'retro.falta.llamar_911',
  llamar_paro: 'retro.falta.rcp', naloxona: 'retro.falta.naloxona', via_aerea: 'retro.falta.abrir_via_aerea',
  ventilar: 'retro.falta.apoyo_respiratorio', rcp: 'retro.falta.rcp', decidir: 'retro.falta.segunda_dosis',
  lateral: 'retro.falta.posicion_lateral', vigilar: 'retro.falta.vigilar', vomito: 'retro.reforzar.vomito', esperar: 'retro.falta.no_dejar_sola',
};
// Icono de cada opción y sobre qué va en la escena. Las correctas y las incorrectas llevan icono por igual, para
// que el icono no delate la respuesta. Las que no tienen un lugar natural quedan solo en la lista.
const VISUAL: Record<string, [Ancla, Icono]> = {
  'responde.llamar_frotar': ['pecho', 'mano'], 'responde.agua': ['cabeza', 'gota'], 'responde.dormir': ['piernas', 'reloj'],
  'respiracion.mirar_pecho': ['boca', 'respirar'], 'respiracion.pupilas': ['ojos', 'ojo'],
  'llamar.altavoz': ['telefono', 'telefono'], 'llamar.esperar': ['piernas', 'reloj'],
  'llamar_paro.altavoz_rcp': ['telefono', 'telefono'], 'llamar_paro.altavoz_compresiones': ['telefono', 'telefono'], 'llamar_paro.naloxona_primero': ['kit', 'naloxona'],
  'via_aerea.abrir': ['cabeza', 'via'], 'via_aerea.esperar': ['piernas', 'reloj'],
  'ventilar.respiraciones': ['boca', 'respirar'], 'ventilar.operador': ['telefono', 'telefono'], 'ventilar.esperar': ['piernas', 'reloj'],
  'rcp.rcp_30_2': ['pecho', 'corazon'], 'rcp.compresiones_guiadas': ['pecho', 'corazon'], 'rcp.naloxona': ['kit', 'naloxona'], 'rcp.de_lado': ['cadera', 'lado'],
  'decidir.segunda_dosis': ['kit', 'naloxona'], 'decidir.seguir_apoyo': ['boca', 'respirar'],
  'lateral.de_lado': ['cadera', 'lado'], 'lateral.boca_arriba': ['piernas', 'reloj'],
  'vigilar.quedarse': ['pecho', 'ojo'], 'vigilar.segunda_dosis': ['kit', 'naloxona'], 'vigilar.llamar': ['telefono', 'telefono'],
  'vomito.de_lado': ['cadera', 'lado'], 'vomito.seguir': ['piernas', 'reloj'],
  'esperar.quedarse': ['pecho', 'ojo'], 'esperar.llamar': ['telefono', 'telefono'],
};
for (const n of nodos) {
  n.fase = (Object.keys(FASE_DE) as Fase[]).find((f) => FASE_DE[f].includes(n.id));
  if (PISTA_DE[n.id]) n.pistaKey = PISTA_DE[n.id];
  for (const o of n.options ?? []) {
    const v = VISUAL[`${n.id}.${o.id}`];
    if (v) { o.ancla = v[0]; o.icono = v[1]; }
  }
}

export const ARBOL: DecisionTree = {
  id: 'respuesta_sobredosis_v1',
  inicio: 'aviso',
  nodes: nodos,
  interrupciones: {
    arrest: 'paro',
    rosc: 'pulso',
    vomit: 'vomito',
    awake: 'despierta',
    ems: 'resultado',
    death: 'resultado',
    timeout: 'resultado',
  },
};
````

---

## Archivo: `src/sim/arbol/esquemas.ts`

````ts
// Esquemas Zod del contenido: árbol, casos y perfiles de diálogo. validar.ts los usa antes de revisar el grafo.
import { z } from 'zod';

// Sin el modo JIT de Zod (usa new Function): la política de seguridad del sitio (CSP) prohíbe eval.
z.config({ jitless: true });

const id = z.string().regex(/^[a-z0-9_]+$/, 'solo minúsculas, números y _');
const clave = z.string().min(3);
const perfil = z.enum(['cpr_trained', 'basic_responder', 'unsure']);
const accionCritica = z.enum(['comprobar_respuesta', 'evaluar_respiracion', 'llamar_911', 'naloxona', 'abrir_via_aerea', 'apoyo_respiratorio', 'rcp', 'posicion_lateral', 'vigilar', 'no_dejar_sola', 'segunda_dosis']);
const clasificacion = z.enum(['responde', 'no_responde', 'respira_normal', 'respira_anormal', 'no_respira']);

export const EsquemaOpcion = z.object({
  id,
  labelKey: clave,
  next: id,
  feedbackKey: clave.optional(),
  calidad: z.enum(['correcta', 'aceptable', 'incorrecta']),
  perfiles: z.array(perfil).min(1).optional(),
  ancla: z.enum(['cabeza', 'ojos', 'boca', 'pecho', 'cadera', 'mano', 'piernas', 'telefono', 'kit']).optional(),
  icono: z.enum(['mano', 'voz', 'ojo', 'respirar', 'telefono', 'naloxona', 'corazon', 'lado', 'reloj', 'gota', 'via']).optional(),
  requiere: z.array(z.enum(['intervalo_dosis_cumplido', 'quedan_dispositivos', 'sin_911', 'con_911', 'no_responde', 'sin_naloxona', 'dosis_extra_si_respira'])).optional(),
  effects: z.object({
    elapsedSeconds: z.number().int().nonnegative().optional(),
    accionMotor: z.enum(['none', 'breaths', 'cpr']).optional(),
    llamar911: z.boolean().optional(),
    abrirViaAerea: z.boolean().optional(),
    posicion: z.enum(['espalda', 'lado']).optional(),
    dosisNueva: z.boolean().optional(),
    mito: z.boolean().optional(),
    irse: z.boolean().optional(),
    esperarEms: z.boolean().optional(),
    clinicalSafety: z.number().optional(),
    communication: z.number().optional(),
    requiredActions: z.array(accionCritica).optional(),
    flags: z.array(id).optional(),
  }).strict().optional(),
}).strict();

export const EsquemaNodo = z.object({
  id,
  type: z.enum(['information', 'assessment', 'choice', 'naloxone_practice', 'cpr_practice', 'dialogue', 'outcome']),
  promptKey: clave,
  promptKeyPorPerfil: z.partialRecord(perfil, clave).optional(),
  options: z.array(EsquemaOpcion).optional(),
  next: id.optional(),
  evalua: z.enum(['respuesta', 'respiracion', 'respiracion_propia']).optional(),
  routes: z.partialRecord(clasificacion, id).optional(),
  requiere911: z.boolean().optional(),
  esPrimeraDosis: z.boolean().optional(),
  requiereRevisionClinica: z.boolean().optional(),
  fase: z.enum(['evaluar', 'ayuda', 'apoyo', 'despertar']).optional(),
  pistaKey: clave.optional(),
}).strict();

export const EsquemaArbol = z.object({
  id,
  inicio: id,
  nodes: z.array(EsquemaNodo).min(1),
  interrupciones: z.partialRecord(z.enum(['arrest', 'rosc', 'vomit', 'awake', 'ems', 'death', 'timeout']), id),
}).strict();

export const EsquemaCaso = z.object({
  id,
  motor: z.enum(['fentanilo', 'pastillas', 'xilazina', 'tardio']),
  tituloKey: clave,
  introKey: clave,
  lugarKey: clave,
  persona: z.object({ tipo: z.enum(['h', 'm', 'a', 'v']), genero: z.enum(['m', 'f']) }),
  dialogo: id,
  objetivos: z.array(z.object({ id, textKey: clave })),
  accionesCriticas: z.array(accionCritica).min(1),
  dosisExtraSiRespira: z.boolean(),
  revision: z.object({ estado: z.enum(['pendiente', 'aprobado']), fecha: z.string().nullable(), revisadoPor: z.string().nullable(), fuentes: z.array(z.string()) }),
});

const texto = z.string().min(1);
export const EsquemaDialogo = z.object({
  lo: z.enum(['lo', 'la']),
  variantes: z.array(z.object({ emocion: z.string(), agit: z.number().min(0).max(100), escena: texto, dice: texto })).min(1),
  turnos: z.array(z.object({
    alta: texto.optional(),
    baja: texto.optional(),
    o: z.array(z.object({ t: texto, d: z.number(), ok: z.enum(['ok', 'mid', 'no']), fb: texto, accion: z.enum(['dosis', 'llamar', 'irse', 'cancelar']).optional() })).min(2),
  })).min(1),
  fin: z.object({ calma: texto, malaGana: texto, seVa: texto, calmaSinAmbulancia: texto.optional() }),
});
````

---

## Archivo: `src/sim/arbol/validar.test.ts`

````ts
import { describe, expect, it } from 'vitest';
import en from '../../content/locales/en-US.json';
import es from '../../content/locales/es-PR.json';
import { DIALOGOS } from '../../arbol/contexto';
import { CASOS_ARBOL, FENTANILO } from '../casos/casos';
import type { CaseDefinition, DecisionTree } from '../tipos';
import { ARBOL } from './arbol';
import { validateDecisionTree } from './validar';

const copia = (): DecisionTree => structuredClone(ARBOL);
const validar = (tree: DecisionTree, caso: CaseDefinition = FENTANILO, textos: Record<string, string> = es) =>
  validateDecisionTree(tree, { caso, dialogos: DIALOGOS, textos, otrosIdiomas: { 'en-US': en } });
const codigos = (r: ReturnType<typeof validar>) => r.errores.map((e) => e.codigo);

describe('validateDecisionTree: el árbol real', () => {
  it.each(Object.values(CASOS_ARBOL))('no tiene errores con el caso $id', (caso) => {
    const r = validar(ARBOL, caso);
    expect(r.errores).toEqual([]);
  });
  it('avisa que el inglés está pendiente, sin bloquear', () => {
    expect(validar(ARBOL).advertencias.map((a) => a.codigo)).toContain('traduccion_pendiente');
  });
});

describe('validateDecisionTree: detecta problemas', () => {
  it('nodo huérfano (inalcanzable)', () => {
    const t = copia();
    t.nodes.push({ id: 'huerfano', type: 'information', promptKey: 'nodo.aviso.prompt', next: 'resultado' });
    expect(codigos(validar(t))).toContain('inalcanzable');
  });
  it('identificador duplicado', () => {
    const t = copia();
    t.nodes.push({ ...(t.nodes[0] as DecisionTree['nodes'][number]) });
    expect(codigos(validar(t))).toContain('id_duplicado');
  });
  it('destino inexistente', () => {
    const t = copia();
    const n = t.nodes.find((x) => x.id === 'operador');
    if (n) n.next = 'no_existe';
    expect(codigos(validar(t))).toContain('sin_destino');
  });
  it('nodo que no puede llegar a un resultado', () => {
    const t = copia();
    t.nodes.push({ id: 'trampa', type: 'choice', promptKey: 'nodo.aviso.prompt', options: [{ id: 'otra_vez', labelKey: 'op.llamar.esperar', feedbackKey: 'fb.llamar.esperar', next: 'trampa', calidad: 'incorrecta' }] });
    const n = t.nodes.find((x) => x.id === 'seguridad');
    n?.options?.push({ id: 'a_la_trampa', labelKey: 'op.llamar.esperar', feedbackKey: 'fb.llamar.esperar', next: 'trampa', calidad: 'incorrecta' });
    expect(codigos(validar(t))).toContain('sin_salida');
  });
  it('opción sin retroalimentación', () => {
    const t = copia();
    const o = t.nodes.find((x) => x.id === 'llamar')?.options?.[0];
    if (o) delete o.feedbackKey;
    expect(codigos(validar(t))).toContain('sin_retroalimentacion');
  });
  it('texto faltante en es-PR', () => {
    const textos = { ...es } as Record<string, string>;
    delete textos['op.llamar.altavoz'];
    expect(codigos(validar(ARBOL, FENTANILO, textos))).toContain('texto_faltante');
  });
  it('perfil de diálogo inexistente', () => {
    expect(codigos(validar(ARBOL, { ...FENTANILO, dialogo: 'no_existe' }))).toContain('dialogo_inexistente');
  });
  it('caso sin objetivos educativos', () => {
    expect(codigos(validar(ARBOL, { ...FENTANILO, objetivos: [] }))).toContain('sin_objetivos');
  });
  it('terminar el caso sin exigir la llamada al 9-1-1', () => {
    const t = copia();
    const o = t.nodes.find((x) => x.id === 'esperar')?.options?.find((x) => x.id === 'quedarse');
    if (o) o.requiere = [];
    expect(codigos(validar(t))).toContain('termina_sin_911');
  });
  it('dosis adicional sin el criterio configurado', () => {
    const t = copia();
    const o = t.nodes.find((x) => x.id === 'decidir')?.options?.find((x) => x.id === 'segunda_dosis');
    if (o) o.requiere = ['quedan_dispositivos'];
    expect(codigos(validar(t))).toContain('dosis_sin_criterio');
  });
  it('variante de género faltante y pronombre que no coincide', () => {
    const textos = { ...es, 'prueba.algo.m': 'Alterado' } as Record<string, string>;
    expect(codigos(validar(ARBOL, FENTANILO, textos))).toContain('genero');
    expect(codigos(validar(ARBOL, { ...FENTANILO, persona: { tipo: 'h', genero: 'f' } }))).toContain('genero');
  });
  it('evaluación sin ruta para una clasificación', () => {
    const t = copia();
    const n = t.nodes.find((x) => x.id === 'reevaluar');
    if (n?.routes) delete n.routes.no_respira;
    expect(codigos(validar(t))).toContain('evaluacion_incompleta');
  });
});
````

---

## Archivo: `src/sim/arbol/validar.ts`

````ts
// Validación del árbol de decisiones y de su contenido, antes de ejecutarlo. Devuelve errores (el árbol no debe
// usarse) y advertencias (se puede usar, pero hay algo pendiente), con mensajes en español.
import { CLINICA } from '../config/clinica';
import type { CaseDefinition, Clasificacion, DecisionNode, DecisionTree, DialogueProfile } from '../tipos';
import { EsquemaArbol, EsquemaCaso, EsquemaDialogo } from './esquemas';

export interface Problema { codigo: string; mensaje: string; nodo?: string }
export interface ResultadoValidacion { errores: Problema[]; advertencias: Problema[] }

export interface OpcionesValidacion {
  caso?: CaseDefinition;
  dialogos?: Record<string, DialogueProfile>;
  /** Textos del idioma principal (es-PR): una clave que falte es un error. */
  textos?: Record<string, string>;
  /** Textos de otros idiomas: una clave que falte es una advertencia (traducción pendiente). */
  otrosIdiomas?: Record<string, Record<string, string>>;
}

const RUTAS: Record<'respuesta' | 'respiracion' | 'respiracion_propia', Clasificacion[]> = {
  respuesta: ['responde', 'no_responde'],
  respiracion: ['respira_normal', 'respira_anormal', 'no_respira'],
  respiracion_propia: ['respira_normal', 'respira_anormal', 'no_respira'],
};

function destinos(n: DecisionNode): string[] {
  return [
    ...(n.next ? [n.next] : []),
    ...(n.options ?? []).map((o) => o.next),
    ...Object.values(n.routes ?? {}).filter((x): x is string => Boolean(x)),
  ];
}

export function clavesDelArbol(tree: DecisionTree, caso?: CaseDefinition): string[] {
  const k: string[] = [];
  for (const n of tree.nodes) {
    k.push(n.promptKey, ...Object.values(n.promptKeyPorPerfil ?? {}).filter((x): x is string => Boolean(x)), ...(n.pistaKey ? [n.pistaKey] : []));
    for (const o of n.options ?? []) k.push(o.labelKey, ...(o.feedbackKey ? [o.feedbackKey] : []));
  }
  if (caso) {
    k.push(caso.tituloKey, caso.introKey, caso.lugarKey, ...caso.objetivos.map((o) => o.textKey));
    for (const a of caso.accionesCriticas) k.push(`retro.hecho.${a}`, `retro.falta.${a}`);
  }
  return [...new Set(k)];
}

export function validateDecisionTree(tree: DecisionTree, op: OpcionesValidacion = {}): ResultadoValidacion {
  const errores: Problema[] = [];
  const advertencias: Problema[] = [];
  const err = (codigo: string, mensaje: string, nodo?: string) => errores.push({ codigo, mensaje, nodo });
  const adv = (codigo: string, mensaje: string, nodo?: string) => advertencias.push({ codigo, mensaje, nodo });

  // 1. Forma del contenido
  const forma = EsquemaArbol.safeParse(tree);
  if (!forma.success) for (const i of forma.error.issues) err('esquema', `Árbol: ${i.path.join('.')}: ${i.message}`);

  // 2. Identificadores duplicados
  const ids = new Map<string, DecisionNode>();
  for (const n of tree.nodes) {
    if (ids.has(n.id)) err('id_duplicado', `El nodo "${n.id}" está repetido.`, n.id);
    ids.set(n.id, n);
    const vistas = new Set<string>();
    for (const o of n.options ?? []) {
      if (vistas.has(o.id)) err('opcion_duplicada', `La opción "${o.id}" está repetida en "${n.id}".`, n.id);
      vistas.add(o.id);
    }
  }

  // 3. Destinos que no existen
  if (!ids.has(tree.inicio)) err('sin_destino', `El nodo de inicio "${tree.inicio}" no existe.`);
  for (const n of tree.nodes)
    for (const d of destinos(n)) if (!ids.has(d)) err('sin_destino', `"${n.id}" apunta a "${d}", que no existe.`, n.id);
  for (const [ev, d] of Object.entries(tree.interrupciones))
    if (d && !ids.has(d)) err('sin_destino', `La interrupción "${ev}" apunta a "${d}", que no existe.`);

  // 4. Reglas de cada tipo de nodo
  for (const n of tree.nodes) {
    const opciones = n.options ?? [];
    if (['information', 'naloxone_practice', 'dialogue'].includes(n.type) && !n.next)
      err('sin_destino', `El nodo "${n.id}" (${n.type}) no tiene "next".`, n.id);
    if (['choice', 'cpr_practice'].includes(n.type) && opciones.length === 0)
      err('sin_opciones', `El nodo "${n.id}" no tiene opciones.`, n.id);
    if (n.type === 'assessment') {
      if (!n.evalua) err('evaluacion_incompleta', `El nodo "${n.id}" no dice qué evalúa.`, n.id);
      else for (const c of RUTAS[n.evalua]) if (!n.routes?.[c]) err('evaluacion_incompleta', `El nodo "${n.id}" no tiene ruta para "${c}".`, n.id);
      for (const d of Object.values(n.routes ?? {})) if (d && ids.get(d)?.type === 'assessment')
        err('evaluacion_en_cadena', `La evaluación "${n.id}" lleva a otra evaluación ("${d}").`, n.id);
    }
    if (n.type === 'outcome' && (opciones.length || n.next)) err('resultado_con_salida', `El resultado "${n.id}" no debe tener salidas.`, n.id);
    for (const o of opciones) {
      if (!o.feedbackKey) err('sin_retroalimentacion', `La opción "${o.id}" de "${n.id}" no tiene retroalimentación.`, n.id);
      // Dosis adicionales: siempre con dispositivo nuevo y después del intervalo configurado.
      if (o.effects?.dosisNueva && !(o.requiere?.includes('intervalo_dosis_cumplido') && o.requiere.includes('quedan_dispositivos')))
        err('dosis_sin_criterio', `La opción "${o.id}" de "${n.id}" da otra dosis sin exigir el intervalo de ${CLINICA.intervaloSegundaDosisS} s y un dispositivo nuevo.`, n.id);
      // Terminar el caso como respuesta correcta exige haber llamado al 9-1-1.
      const termina = ids.get(o.next)?.type === 'outcome';
      if (termina && o.calidad !== 'incorrecta' && !o.requiere?.includes('con_911'))
        err('termina_sin_911', `La opción "${o.id}" de "${n.id}" termina el caso sin exigir la llamada al 9-1-1.`, n.id);
      if (n.requiere911 && termina && o.calidad === 'incorrecta' && !o.effects?.irse)
        adv('termina_sin_911', `La opción incorrecta "${o.id}" de "${n.id}" termina el caso.`, n.id);
    }
  }
  if (tree.nodes.filter((n) => n.esPrimeraDosis).length !== 1)
    err('primera_dosis', 'Debe haber exactamente un nodo de primera dosis de naloxona (esPrimeraDosis).');

  // 5. Alcanzables desde el inicio (las interrupciones se pueden dar desde cualquier nodo)
  const raices = [tree.inicio, ...Object.values(tree.interrupciones).filter((x): x is string => Boolean(x))];
  const alcanzados = new Set<string>();
  const pila = raices.filter((r) => ids.has(r));
  while (pila.length) {
    const x = pila.pop() as string;
    if (alcanzados.has(x)) continue;
    alcanzados.add(x);
    const n = ids.get(x);
    if (n) pila.push(...destinos(n).filter((d) => ids.has(d)));
  }
  for (const n of tree.nodes) if (!alcanzados.has(n.id)) err('inalcanzable', `El nodo "${n.id}" no se puede alcanzar.`, n.id);

  // 6. Todo nodo debe poder llegar a un resultado
  const llegan = new Set(tree.nodes.filter((n) => n.type === 'outcome').map((n) => n.id));
  if (llegan.size === 0) err('sin_resultado', 'El árbol no tiene ningún nodo de resultado.');
  for (let cambio = true; cambio;) {
    cambio = false;
    for (const n of tree.nodes)
      if (!llegan.has(n.id) && destinos(n).some((d) => llegan.has(d))) { llegan.add(n.id); cambio = true; }
  }
  for (const n of tree.nodes) if (!llegan.has(n.id)) err('sin_salida', `Desde "${n.id}" no se puede llegar a un resultado.`, n.id);

  // 7. Caso, diálogo, textos y género
  const caso = op.caso;
  if (caso) {
    const c = EsquemaCaso.safeParse(caso);
    if (!c.success) for (const i of c.error.issues) err('esquema', `Caso: ${i.path.join('.')}: ${i.message}`);
    if (caso.objetivos.length === 0) err('sin_objetivos', `El caso "${caso.id}" no tiene objetivos educativos.`);
    const d = op.dialogos?.[caso.dialogo];
    if (!d) err('dialogo_inexistente', `El caso "${caso.id}" usa el perfil de diálogo "${caso.dialogo}", que no existe.`);
    else {
      const dd = EsquemaDialogo.safeParse(d);
      if (!dd.success) for (const i of dd.error.issues) err('esquema', `Diálogo ${caso.dialogo}: ${i.path.join('.')}: ${i.message}`);
      if (d.turnos.length !== CLINICA.dialogo.turnos) adv('turnos', `El diálogo "${caso.dialogo}" tiene ${d.turnos.length} turnos; la configuración dice ${CLINICA.dialogo.turnos}.`);
      if ((d.lo === 'la') !== (caso.persona.genero === 'f'))
        err('genero', `El diálogo "${caso.dialogo}" usa "${d.lo}" y la persona del caso "${caso.id}" es de género "${caso.persona.genero}".`);
    }
  }
  if (op.textos) {
    const textos = op.textos;
    for (const k of clavesDelArbol(tree, caso)) if (!textos[k]) err('texto_faltante', `Falta el texto "${k}" en es-PR.`);
    for (const k of Object.keys(textos)) {
      const m = /^(.*)\.(m|f)$/.exec(k);
      if (m && !textos[`${m[1]}.${m[2] === 'm' ? 'f' : 'm'}`]) err('genero', `El texto "${k}" no tiene su variante de ${m[2] === 'm' ? 'femenino' : 'masculino'}.`);
    }
    for (const [idioma, otros] of Object.entries(op.otrosIdiomas ?? {})) {
      const faltan = clavesDelArbol(tree, caso).filter((k) => !otros[k]);
      if (faltan.length) adv('traduccion_pendiente', `${idioma}: faltan ${faltan.length} textos (traducción pendiente de aprobación).`);
    }
  }
  return { errores, advertencias };
}
````

---

## Archivo: `src/sim/casos/casos.ts`

````ts
// Los cuatro casos del simulador con árbol. Cada caso es solo configuración del mismo árbol y del mismo motor:
// los valores fisiológicos están en engine.js (CASES) y no cambiaron. Las lecciones de cada caso se muestran
// desde CASE_INFO (content.js), igual que en el simulador clásico.
import { CLINICA } from '../config/clinica';
import type { CaseDefinition, LearningObjective } from '../tipos';

const OBJETIVOS: LearningObjective[] = [
  { id: 'reconocer', textKey: 'objetivo.reconocer' },
  { id: 'llamar', textKey: 'objetivo.llamar' },
  { id: 'naloxona', textKey: 'objetivo.naloxona' },
  { id: 'respirar', textKey: 'objetivo.respirar' },
  { id: 'quedarse', textKey: 'objetivo.quedarse' },
];

const textos = (id: string) => ({ tituloKey: `caso.${id}.titulo`, introKey: `caso.${id}.intro`, lugarKey: `caso.${id}.lugar` });

export const FENTANILO: CaseDefinition = {
  id: 'fentanilo', motor: 'fentanilo', ...textos('fentanilo'),
  persona: { tipo: 'h', genero: 'm' },
  dialogo: 'nota',
  objetivos: OBJETIVOS,
  accionesCriticas: ['comprobar_respuesta', 'evaluar_respiracion', 'llamar_911', 'naloxona', 'abrir_via_aerea', 'apoyo_respiratorio', 'posicion_lateral', 'no_dejar_sola'],
  dosisExtraSiRespira: true,
  revision: CLINICA.revision,
};

export const PASTILLAS: CaseDefinition = {
  id: 'pastillas', motor: 'pastillas', ...textos('pastillas'),
  persona: { tipo: 'a', genero: 'f' },
  dialogo: 'joven',
  objetivos: OBJETIVOS,
  accionesCriticas: ['comprobar_respuesta', 'evaluar_respiracion', 'llamar_911', 'naloxona', 'abrir_via_aerea', 'apoyo_respiratorio', 'posicion_lateral', 'no_dejar_sola'],
  dosisExtraSiRespira: true,
  revision: CLINICA.revision,
};

// Xilazina: la naloxona no revierte la xilazina, pero se da igual (CDC). La persona puede respirar bien y seguir
// dormida: no se buscan más dosis; posición de rescate y vigilar (lección del caso en content.js).
export const XILAZINA: CaseDefinition = {
  id: 'xilazina', motor: 'xilazina', ...textos('xilazina'),
  persona: { tipo: 'h', genero: 'm' },
  dialogo: 'nota',
  objetivos: [...OBJETIVOS, { id: 'xilazina', textKey: 'objetivo.xilazina' }],
  accionesCriticas: ['comprobar_respuesta', 'evaluar_respiracion', 'llamar_911', 'naloxona', 'abrir_via_aerea', 'apoyo_respiratorio', 'posicion_lateral', 'no_dejar_sola'],
  dosisExtraSiRespira: false,
  revision: CLINICA.revision,
};

// Adulto mayor en paro: no respira, solo jadea. La RCP va de inmediato (AHA 2025).
export const TARDIO: CaseDefinition = {
  id: 'tardio', motor: 'tardio', ...textos('tardio'),
  persona: { tipo: 'v', genero: 'm' },
  dialogo: 'mayor',
  objetivos: [...OBJETIVOS, { id: 'rcp_inmediata', textKey: 'objetivo.rcp_inmediata' }],
  accionesCriticas: ['comprobar_respuesta', 'evaluar_respiracion', 'llamar_911', 'rcp', 'naloxona', 'posicion_lateral', 'no_dejar_sola'],
  dosisExtraSiRespira: true,
  revision: CLINICA.revision,
};

export const CASOS_ARBOL: Record<string, CaseDefinition> = { fentanilo: FENTANILO, pastillas: PASTILLAS, xilazina: XILAZINA, tardio: TARDIO };
````

---

## Archivo: `src/sim/config/clinica.ts`

````ts
// Configuración clínica central y revisable. Todo número que cambie lo que se enseña vive aquí.
// REQUIERE REVISIÓN CLÍNICA: ningún valor de este archivo está aprobado todavía por la persona a cargo.
// Cada valor dice de dónde sale. Los que ya existían en el simulador conservan el mismo número.
import type { ClinicalConfig } from '../tipos';

export const CLINICA: ClinicalConfig = {
  revision: {
    estado: 'pendiente',
    fecha: null,
    revisadoPor: null,
    fuentes: [
      'DSPR: cápsula "Administración correcta de la naloxona", afiche "Identifica, actúa y salva una vida" y folleto de naloxona',
      'NARCAN, guía de inicio rápido y hoja de datos en español (Emergent, 2025-2026)',
      'AHA 2025: si no respira o solo jadea, RCP sin demorarla por la naloxona',
      'CDC: la naloxona no revierte la xilazina, pero se administra igual',
    ],
  },

  // DSPR: esperar 3 minutos antes de una segunda dosis. La guía de NARCAN dice 2 a 3 minutos.
  // El simulador clásico avisaba antes de 170 s; aquí se usa el valor del protocolo DSPR. REQUIERE REVISIÓN CLÍNICA.
  intervaloSegundaDosisS: 180,

  // El kit del simulador tiene 2 dispositivos (DOSES en engine.js). NARCAN dice que es seguro seguir dando dosis.
  dispositivosEnKit: 2,

  // Clasificación de la respiración, tomada de breathingText en ui.js: 12 o más por minuto es "normal";
  // menos de 8 es "muy lenta". REQUIERE REVISIÓN CLÍNICA como regla de decisión del árbol.
  respiracionNormalMinRpm: 12,
  respiracionMuyLentaRpm: 8,
  // Reevaluación después de la naloxona: "respira por su cuenta" (ponerla de lado y vigilar) desde 8 por minuto,
  // el mismo límite de ui.js entre "muy lenta" y "lenta pero presente". Con 12 la ruta de la posición lateral
  // era casi inalcanzable: la persona despierta antes de llegar a 12. REQUIERE REVISIÓN CLÍNICA.
  respiracionPropiaMinRpm: 8,

  // Segundos simulados de cada acción: los mismos de doAction en ui.js, salvo los nuevos marcados.
  tiempos: {
    seguridadEscena: 5, // nuevo: el protocolo DSPR no incluye este paso. REQUIERE REVISIÓN CLÍNICA
    comprobarRespuesta: 10,
    mirarPupilas: 5,
    evaluarRespiracion: 10,
    llamar911: 20,
    administrarNaloxona: 15,
    abrirViaAerea: 10,
    respiracionesRescate: 60,
    rcp: 120,
    posicionLateral: 15,
    vigilar: 60,
    vigilarDespierta: 120,
    aguaFria: 45,
    dejarDormir: 120,
    esperarSinActuar: 60, // nuevo: opción incorrecta "esperar a ver si reacciona"
    pasoEsperaEms: 30,
  },

  // Ruta sin capacitación en RCP: el operador del 9-1-1 guía las compresiones. El motor no tiene un modelo de
  // RCP solo con compresiones, así que por ahora se simula como la RCP del motor. REQUIERE REVISIÓN CLÍNICA.
  rutaBasica: { accionMotorCompresionesGuiadas: 'cpr', requiereRevision: true },

  // Conversación al despertar: los mismos umbrales que openAwake en ui.js. REQUIERE REVISIÓN CLÍNICA.
  dialogo: {
    turnos: 3,
    lineaAlta: 60, // con 60 o más, la persona dice su línea "alta"
    etiquetaMuyAlta: 70, // "Muy alterado/a"
    etiquetaBaja: 40, // por debajo: "Más tranquilo/a"
    maxima: 100, // se va si llega aquí...
    turnoMinimoParaIrse: 1, // ...desde el segundo turno (índice 1): una sola mala respuesta no basta
    calma: 35, // al final, 35 o menos: se calma y se queda
  },
};
````

---

## Archivo: `src/sim/interprete.test.ts`

````ts
import { describe, expect, it } from 'vitest';
import { ARBOL } from './arbol/arbol';
import { CASOS_ARBOL, FENTANILO, PASTILLAS, TARDIO, XILAZINA } from './casos/casos';
import { CLINICA } from './config/clinica';
import {
  avanzarInformacion, crearPartida, elegir, llamarEnDialogo, nodo, opcionesDisponibles, practicarNaloxona, responderDialogo, seguirDialogo,
} from './interprete';
import { faltaParaDosis } from './observaciones';
import { alAzar, ctxDe, jugar, mejor, semilla } from './prueba-util';
import { calcularResultado } from './retro';
import { PERFILES } from './tipos';
import type { Partida } from './tipos';

const ctx = ctxDe(FENTANILO);
const ctxT = ctxDe(TARDIO);
const ids = (p: Partida) => opcionesDisponibles(ctx, p).map((o) => o.id);
/** Avanza con la mejor política hasta llegar al nodo pedido. */
const hasta = (nodoId: string, perfil: Partida['perfil'] = 'cpr_trained', c = ctx) => jugar(c, perfil, mejor, (p) => p.nodo === nodoId).p;

describe('transiciones del árbol (caso 1, fentanilo)', () => {
  it('empieza en el aviso y sigue: encontrar, seguridad, responde', () => {
    let p = crearPartida(ctx, 'cpr_trained');
    expect(p.nodo).toBe('aviso');
    p = avanzarInformacion(ctx, p); expect(p.nodo).toBe('encontrar');
    p = avanzarInformacion(ctx, p); expect(p.nodo).toBe('seguridad');
    p = elegir(ctx, p, 'mirar'); expect(p.nodo).toBe('responde');
  });

  it('comprobar respuesta pasa por la evaluación y lleva a la respiración', () => {
    const p = elegir(ctx, hasta('responde'), 'llamar_frotar');
    expect(p.nodo).toBe('respiracion');
    expect(p.observaciones.map((o) => o.clave)).toContain('obs.respuesta.nada');
    expect(p.acciones).toContain('comprobar_respuesta');
  });

  it('respiración anormal lleva a llamar al 9-1-1', () => {
    const p = elegir(ctx, hasta('respiracion'), 'mirar_pecho');
    expect(p.nodo).toBe('llamar');
    expect(p.flags).toContain('hubo_respiracion_anormal');
    expect(p.observaciones.map((o) => o.clave)).toContain('obs.respiracion.muy_lenta');
  });

  it('una decisión incorrecta no bloquea: se explica, pasa el tiempo y se puede escoger otra vez', () => {
    const antes = hasta('responde');
    const p = elegir(ctx, antes, 'agua');
    expect(p.nodo).toBe('responde');
    expect(p.sim.t - antes.sim.t).toBe(CLINICA.tiempos.aguaFria);
    expect(p.sim.myths).toBe(1);
    expect(p.registro.at(-1)).toMatchObject({ calidad: 'incorrecta', feedbackKey: 'fb.responde.agua' });
    expect(antes.sim.myths).toBe(0); // la partida anterior no cambia
  });

  it('llamar al 9-1-1 registra la hora y lleva al operador', () => {
    const antes = hasta('llamar');
    const p = elegir(ctx, antes, 'altavoz');
    expect(p.sim.called911).toBe(antes.sim.t);
    expect(p.nodo).toBe('operador');
  });

  it('una opción que no está disponible da error', () => {
    expect(() => elegir(ctx, hasta('llamar'), 'segunda_dosis')).toThrow();
  });
});

describe('perfiles de capacitación', () => {
  it('el operador dice algo distinto en cada perfil', () => {
    const n = nodo(ctx, 'operador');
    const textos = PERFILES.map((p) => n.promptKeyPorPerfil?.[p]);
    expect(new Set(textos).size).toBe(3);
  });

  it('ventilar: respiraciones de rescate solo con capacitación; los otros siguen al operador', () => {
    expect(ids(hasta('ventilar', 'cpr_trained'))).toEqual(expect.arrayContaining(['respiraciones']));
    expect(ids(hasta('ventilar', 'cpr_trained'))).not.toContain('operador');
    for (const perfil of ['basic_responder', 'unsure'] as const) {
      expect(ids(hasta('ventilar', perfil))).toContain('operador');
      expect(ids(hasta('ventilar', perfil))).not.toContain('respiraciones');
    }
  });

  it('RCP 30:2 con capacitación; compresiones guiadas por el operador sin ella (caso de paro)', () => {
    const op = (perfil: Partida['perfil']) => opcionesDisponibles(ctxT, hasta('rcp', perfil, ctxT)).map((o) => o.id);
    expect(op('cpr_trained')).toContain('rcp_30_2');
    expect(op('cpr_trained')).not.toContain('compresiones_guiadas');
    expect(op('basic_responder')).toContain('compresiones_guiadas');
    expect(op('unsure')).toContain('compresiones_guiadas');
  });

  it.each(PERFILES)('el perfil %s llega al resultado y todos llaman al 9-1-1 y dan naloxona', (perfil) => {
    const { p } = jugar(ctx, perfil, mejor);
    expect(p.terminada).toBe(true);
    expect(p.sim.called911).not.toBeNull();
    expect(p.acciones).toContain('naloxona');
    const r = calcularResultado(FENTANILO, p);
    expect(r.desenlace).toBe('sobrevive');
    expect(r.practicadas.map((x) => x.textKey)).toContain(`retro.perfil.${perfil}`);
  });
});

describe('naloxona', () => {
  it('técnica correcta: una dosis completa y sigue a la vía aérea', () => {
    const p = practicarNaloxona(ctx, hasta('naloxona'), [0, 0, 0]);
    expect(p.sim.doses).toHaveLength(1);
    expect(p.sim.doses[0]?.f).toBe(1);
    expect(p.acciones).toContain('naloxona');
    expect(p.nodo).toBe('via_aerea');
  });

  it('dividir la dosis entre las dos fosas nasales da solo parte de la dosis', () => {
    const p = practicarNaloxona(ctx, hasta('naloxona'), [0, 0, 1]);
    expect(p.sim.doses[0]?.f).toBe(0.6);
  });

  it('probarla al aire pierde el dispositivo; se intenta de nuevo con uno nuevo', () => {
    const p1 = practicarNaloxona(ctx, hasta('naloxona'), [0, 1]);
    expect(p1.sim.doses).toEqual([{ t: p1.sim.t, f: 0 }]);
    expect(p1.flags).toContain('dosis_perdida');
    expect(p1.nodo).toBe('naloxona');
    const p2 = practicarNaloxona(ctx, p1, [0, 0, 0]);
    expect(p2.sim.doses.map((d) => d.f)).toEqual([0, 1]);
    expect(p2.nodo).not.toBe('naloxona');
    expect(calcularResultado(FENTANILO, jugar(ctx, 'cpr_trained', mejor, undefined, p2).p).reforzar.map((x) => x.textKey)).toContain('retro.reforzar.no_probar');
  });

  it('si se pierden los dos dispositivos, sigue sin naloxona', () => {
    const p1 = practicarNaloxona(ctx, hasta('naloxona'), [0, 1]);
    const p2 = practicarNaloxona(ctx, p1, [0, 1]);
    expect(p2.sim.doses.map((d) => d.f)).toEqual([0, 0]);
    expect(p2.nodo).not.toBe('naloxona');
    expect(() => practicarNaloxona(ctx, { ...p2, nodo: 'naloxona' }, [0, 0, 0])).toThrow();
  });

  it(`segunda dosis: solo con un dispositivo nuevo y después de ${CLINICA.intervaloSegundaDosisS} s`, () => {
    // Con una dosis respira por su cuenta pero no despierta: se pone de lado y se vigila.
    let p = hasta('vigilar');
    expect(faltaParaDosis(p.sim)).toBeGreaterThan(0);
    expect(ids(p)).not.toContain('segunda_dosis');
    while (faltaParaDosis(p.sim) > 0 && p.nodo === 'vigilar') p = elegir(ctx, p, 'quedarse');
    expect(p.nodo).toBe('vigilar');
    expect(ids(p)).toContain('segunda_dosis');
    const q = elegir(ctx, p, 'segunda_dosis');
    expect(q.sim.doses).toHaveLength(2);
    expect(q.flags).toContain('dispositivo_nuevo');
    expect(q.acciones).toContain('segunda_dosis');
  });
});

describe('paro: RCP y vuelta a la respiración', () => {
  it('cuando vuelve el pulso deja las compresiones y no vuelve a ofrecer RCP mientras respira', () => {
    const { p } = jugar(ctxT, 'cpr_trained', mejor);
    expect(p.registro.some((r) => r.opcion === 'rcp_30_2')).toBe(true);
    expect(p.sim.rosc).not.toBeNull();
    const rosc = p.sim.rosc as number;
    expect(p.registro.filter((r) => r.t > rosc && r.nodo === 'rcp')).toEqual([]);
    expect(p.flags.includes('llego_lateral') || p.sim.awakeAt !== null).toBe(true);
  });

  it('ponerla de lado en paro es incorrecto y vuelve a la evaluación', () => {
    const p = elegir(ctxT, hasta('rcp', 'cpr_trained', ctxT), 'de_lado');
    expect(p.registro.at(-1)?.calidad).toBe('incorrecta');
    expect(p.nodo).toBe('rcp');
  });

  it.todo('despierta y vuelve a respirar mal (el motor no hace que la naloxona se pase): requiere revisión clínica y un cambio del modelo');
});

describe('conversación al despertar', () => {
  const ctxE = (emocion: string, c = FENTANILO) => ctxDe(c, { emocionFija: emocion, azar: () => 0 });
  const despierta = (c: ReturnType<typeof ctxE>) => jugar(c, 'cpr_trained', mejor, (p) => p.nodo === 'despierta').p;
  /** Responde cada turno con la respuesta que tenga ese "ok" (o la primera disponible). */
  function conversar(c: ReturnType<typeof ctxE>, p0: Partida, tipo: ('ok' | 'mid' | 'no')[]) {
    let p = p0;
    for (const t of tipo) {
      const d = p.dialogo;
      if (!d || d.fin) break;
      const turno = c.dialogos[c.caso.dialogo]?.turnos[d.turno];
      const k = d.orden.find((i) => turno?.o[i]?.ok === t && !turno.o[i]?.accion) ?? d.orden[0];
      p = responderDialogo(c, p, k as number);
      if (!p.dialogo?.fin) p = seguirDialogo(c, p);
    }
    return p;
  }

  it('llega a la conversación cuando despierta', () => {
    const p = despierta(ctxE('enojo'));
    expect(p.nodo).toBe('despierta');
    expect(p.dialogo?.agitacion).toBe(70);
  });

  it('con respuestas buenas se calma y se queda (agitación baja)', () => {
    const c = ctxE('enojo');
    const p = conversar(c, despierta(c), ['ok', 'ok', 'ok']);
    expect(p.dialogo?.fin).toBe('calma');
    expect(p.dialogo?.agitacion).toBeLessThanOrEqual(CLINICA.dialogo.calma);
    expect(seguirDialogo(c, p).nodo).toBe('esperar');
  });

  it('con respuestas regulares se queda de mala gana', () => {
    const c = ctxE('enojo');
    const p = conversar(c, despierta(c), ['mid', 'mid', 'no']);
    expect(p.dialogo?.fin).toBe('malaGana');
    expect(p.dialogo?.agitacion).toBeGreaterThan(CLINICA.dialogo.calma);
  });

  it('con agitación alta y malas respuestas se va (desde el segundo turno, no con una sola)', () => {
    const c = ctxE('enojo');
    const p1 = conversar(c, despierta(c), ['no']);
    expect(p1.dialogo?.fin).toBeUndefined();
    const p = conversar(c, despierta(c), ['no', 'no']);
    expect(p.dialogo?.fin).toBe('seVa');
    const fin = seguirDialogo(c, p);
    expect(fin.terminada).toBe(true);
    expect(calcularResultado(FENTANILO, fin).desenlace).toBe('riesgo');
  });

  it('cancelar la ambulancia es inseguro: quita la llamada y se refuerza en el informe', () => {
    const c = ctxE('gratitud', TARDIO);
    let p = despierta(c);
    if (p.sim.called911 === null) p = llamarEnDialogo(c, p);
    p = conversar(c, p, ['ok', 'ok']);
    const turno = c.dialogos.mayor?.turnos[2];
    const k = p.dialogo?.orden.find((i) => turno?.o[i]?.accion === 'cancelar');
    expect(k).toBeDefined();
    p = responderDialogo(c, p, k as number);
    expect(p.sim.called911).toBeNull();
    expect(p.flags).toContain('cancelo_ambulancia');
    const fin = jugar(c, 'cpr_trained', mejor, undefined, p).p;
    expect(calcularResultado(TARDIO, fin).reforzar.map((x) => x.textKey)).toContain('retro.reforzar.cancelar');
  });
});

describe('los cuatro casos con el mismo árbol y el mismo motor', () => {
  // Caso 4: lleva rato en paro cuando lo encuentran. La calibración del motor (engine.test.js, "tardio: RCP
  // inmediata") ya da posible daño aun con la mejor respuesta después de revisar respuesta y respiración.
  const esperado: Record<string, string[]> = { tardio: ['sobrevive', 'dano'] };
  it.each(Object.values(CASOS_ARBOL))('$id: con las mejores respuestas sobrevive y completa las acciones críticas', (caso) => {
    for (const perfil of PERFILES) {
      const c = ctxDe(caso);
      const { p } = jugar(c, perfil, mejor);
      expect(p.terminada).toBe(true);
      const r = calcularResultado(caso, p);
      expect(esperado[caso.id] ?? ['sobrevive']).toContain(r.desenlace);
      expect(r.reforzar.filter((x) => x.textKey.startsWith('retro.falta.'))).toEqual([]);
    }
  });

  it('caso 4 (paro): llama y empieza la RCP de inmediato, antes de la naloxona', () => {
    const c = ctxDe(TARDIO);
    const p = jugar(c, 'cpr_trained', mejor, (q) => q.nodo === 'llamar_paro').p;
    expect(p.nodo).toBe('llamar_paro');
    expect(p.sim.doses).toHaveLength(0);
    const q = elegir(c, p, 'altavoz_rcp');
    expect(q.nodo).toBe('rcp');
    expect(q.sim.t).toBeLessThanOrEqual(60);
    expect(opcionesDisponibles(c, q).map((o) => o.id)).toEqual(expect.arrayContaining(['rcp_30_2', 'naloxona']));
    const fin = jugar(c, 'cpr_trained', mejor, undefined, q).p;
    const primeraRcp = fin.registro.find((r) => r.opcion === 'rcp_30_2')?.t ?? Infinity;
    expect(primeraRcp).toBeLessThan(fin.sim.doses[0]?.t ?? Infinity);
  });

  it('caso 4: dar la naloxona antes de la RCP en paro se marca como incorrecto', () => {
    const c = ctxDe(TARDIO);
    const p = elegir(c, jugar(c, 'cpr_trained', mejor, (q) => q.nodo === 'llamar_paro').p, 'naloxona_primero');
    expect(p.registro.at(-1)?.calidad).toBe('incorrecta');
    expect(p.nodo).toBe('naloxona');
  });

  it('caso 3 (xilazina): respira por su cuenta pero sigue dormido; no se ofrece otra dosis y no despierta', () => {
    const c = ctxDe(XILAZINA);
    const { p } = jugar(c, 'cpr_trained', mejor);
    expect(p.sim.awakeAt).toBeNull();
    expect(p.sim.doses).toHaveLength(1);
    expect(p.flags).toContain('llego_lateral');
    expect(p.fin).toBe('ems');
    const enVigilar = jugar(c, 'cpr_trained', mejor, (q) => q.nodo === 'vigilar' && q.sim.t > 400).p;
    expect(opcionesDisponibles(c, enVigilar).map((o) => o.id)).not.toContain('segunda_dosis');
  });

  it('caso 2 (adolescente): no llamar "para que nadie se meta en problemas" se explica y no avanza', () => {
    const c = ctxDe(PASTILLAS);
    const p = elegir(c, jugar(c, 'cpr_trained', mejor, (q) => q.nodo === 'llamar').p, 'no_llamar');
    expect(p.nodo).toBe('llamar');
    expect(p.registro.at(-1)?.feedbackKey).toBe('fb.llamar.no_llamar');
    expect(p.sim.called911).toBeNull();
  });

  it('caso 2: al despertar conversa con el perfil de adolescente', () => {
    const c = ctxDe(PASTILLAS);
    const p = jugar(c, 'cpr_trained', mejor, (q) => q.nodo === 'despierta').p;
    expect(p.nodo).toBe('despierta');
    expect(c.dialogos.joven?.variantes[p.dialogo?.variante ?? -1]).toBeDefined();
  });
});

describe('retroalimentación final', () => {
  it('la mejor respuesta completa las acciones críticas y no deja nada que reforzar', () => {
    const r = calcularResultado(FENTANILO, jugar(ctx, 'cpr_trained', mejor).p);
    expect(r.reforzar).toEqual([]);
    expect(r.completadas.map((x) => x.id)).toEqual(expect.arrayContaining(['comprobar_respuesta', 'evaluar_respiracion', 'llamar_911', 'naloxona', 'apoyo_respiratorio', 'no_dejar_sola']));
    expect(r.mensajeCentralKey).toBe('retro.mensaje_central');
    expect(r.revision.estado).toBe('pendiente');
  });

  it('irse del lugar: no se quedó con la persona', () => {
    let p = hasta('vigilar');
    p = elegir(ctx, p, 'irse');
    expect(p.terminada).toBe(true);
    expect(p.fin).toBe('irse');
    const r = calcularResultado(FENTANILO, p);
    expect(r.reforzar.map((x) => x.id)).toContain('no_dejar_sola');
  });

  it('los mitos se refuerzan', () => {
    let p = hasta('responde');
    p = elegir(ctx, p, 'agua');
    const r = calcularResultado(FENTANILO, jugar(ctx, 'cpr_trained', mejor, undefined, p).p);
    expect(r.reforzar.map((x) => x.textKey)).toContain('fb.responde.agua');
    expect(r.reforzar.map((x) => x.textKey)).not.toContain('retro.reforzar.mitos'); // sin repetir lo mismo
  });
});

describe('recorrido al azar', () => {
  it('800 partidas al azar (los cuatro casos) siempre terminan, el tiempo nunca retrocede y se visitan todos los nodos y opciones', () => {
    const nodos = new Set<string>();
    const opciones = new Set<string>();
    const contextos = Object.values(CASOS_ARBOL).map((caso) => ctxDe(caso));
    for (let i = 0; i < 800; i++) {
      const c = contextos[i % contextos.length] as typeof ctx;
      const r = semilla(1000 + i);
      const perfil = PERFILES[i % 3] as Partida['perfil'];
      let p = crearPartida(c, perfil);
      nodos.add(p.nodo);
      const pol = alAzar(r);
      for (let k = 0; k < 400 && !p.terminada; k++) {
        const t0 = p.sim.t;
        p = pol(c, p);
        expect(p.sim.t).toBeGreaterThanOrEqual(t0);
        nodos.add(p.nodo);
      }
      expect(p.terminada).toBe(true);
      for (const x of p.registro) opciones.add(`${x.nodo}.${x.opcion}`);
    }
    const noVisitados = ARBOL.nodes.filter((n) => n.type !== 'assessment' && !nodos.has(n.id)).map((n) => n.id);
    expect(noVisitados).toEqual([]);
    // Las opciones "llamar si nadie ha llamado" casi nunca salen al azar (el árbol exige llamar antes de la
    // naloxona); se prueban aparte, abajo.
    const todas = ARBOL.nodes.flatMap((n) => (n.options ?? []).filter((o) => !o.requiere?.includes('sin_911')).map((o) => `${n.id}.${o.id}`));
    expect(todas.filter((o) => !opciones.has(o))).toEqual([]);
  });

  it.each(['vigilar', 'esperar'])('en "%s", si nadie ha llamado al 9-1-1, se ofrece llamar y queda registrado', (id) => {
    const base = id === 'vigilar' ? hasta('vigilar') : jugar(ctx, 'cpr_trained', mejor, (q) => q.nodo === 'esperar').p;
    expect(base.nodo).toBe(id);
    const sinLlamar: Partida = { ...base, sim: { ...base.sim, called911: null } };
    expect(ids(sinLlamar)).toContain('llamar');
    const p = elegir(ctx, sinLlamar, 'llamar');
    expect(p.sim.called911).toBe(sinLlamar.sim.t);
    if (id === 'esperar') expect(ids(p)).toContain('quedarse');
  });
});
````

---

## Archivo: `src/sim/interprete.ts`

````ts
// Intérprete del árbol de decisiones. Funciones puras: reciben una partida y devuelven otra nueva (la anterior no
// cambia), así cada transición se puede probar sola. El motor fisiológico (engine.js) decide qué le pasa al cuerpo;
// el árbol decide qué se pregunta y qué opciones hay.
import { advance, createSim } from '../engine';
import type { AccionMotor, EventoMotor, Sim } from '../engine';
import { CLINICA } from './config/clinica';
import {
  clasificarRespiracion, clasificarRespuesta, faltaParaDosis, obsColor, obsPupilas, obsRespiracion, obsRespuesta, obsSonido,
} from './observaciones';
import type {
  AccionCritica, CaseDefinition, Condicion, DecisionNode, DecisionOption, DecisionTree, DialogueProfile, EstadoDialogo,
  Partida, TrainingProfile,
} from './tipos';

export interface PasoPractica {
  q: string;
  o: { t: string; ok?: boolean; fb: string; sec?: number; f?: number; wasted?: boolean }[];
}

export interface Contexto {
  arbol: DecisionTree;
  caso: CaseDefinition;
  dialogos: Record<string, DialogueProfile>;
  /** Las tres decisiones de la práctica de naloxona (NARC_STEPS en content.js). */
  practica: PasoPractica[];
  /** Respuesta de "llamar al 9-1-1" durante la conversación (LLAMAR en content.js). */
  llamarEnDialogo: { d: number };
  /** Azar inyectable para pruebas (variante de la conversación y orden de las respuestas). */
  azar?: () => number;
  /** Fija la emoción al despertar (como ?emocion= en el simulador clásico). */
  emocionFija?: string | null;
}

const TERMINAN: EventoMotor[] = ['ems', 'death', 'timeout'];

export function nodo(ctx: Contexto, id: string): DecisionNode {
  const n = ctx.arbol.nodes.find((x) => x.id === id);
  if (!n) throw new Error(`Nodo inexistente: ${id}`);
  return n;
}

function clonar(p: Partida): Partida {
  return structuredClone(p);
}

function sumar<T>(lista: T[], v: T): void {
  if (!lista.includes(v)) lista.push(v);
}

export function quedanDispositivos(s: Sim): boolean {
  return s.doses.length < CLINICA.dispositivosEnKit;
}

export function cumple(ctx: Contexto, p: Partida, c: Condicion): boolean {
  switch (c) {
    case 'sin_naloxona': return p.sim.doses.length === 0;
    case 'dosis_extra_si_respira': return ctx.caso.dosisExtraSiRespira;
    case 'intervalo_dosis_cumplido': return p.sim.doses.length > 0 && faltaParaDosis(p.sim) === 0;
    case 'quedan_dispositivos': return quedanDispositivos(p.sim);
    case 'sin_911': return p.sim.called911 === null;
    case 'con_911': return p.sim.called911 !== null;
    case 'no_responde': return clasificarRespuesta(p.sim) === 'no_responde';
  }
}

export function opcionesDisponibles(ctx: Contexto, p: Partida): DecisionOption[] {
  const n = nodo(ctx, p.nodo);
  return (n.options ?? []).filter((o) =>
    (!o.perfiles || o.perfiles.includes(p.perfil)) && (o.requiere ?? []).every((c) => cumple(ctx, p, c)));
}

export function crearPartida(ctx: Contexto, perfil: TrainingProfile): Partida {
  const p: Partida = {
    casoId: ctx.caso.id, perfil, nodo: ctx.arbol.inicio, sim: createSim(ctx.caso.motor), registro: [], acciones: [], flags: [],
    dispositivosUsados: 0, observaciones: [], ultimoEvento: null, dialogo: null, terminada: false, fin: null,
  };
  return irA(ctx, p, ctx.arbol.inicio, null);
}

// ---------- Efectos ----------
function darDosis(p: Partida, f: number): void {
  p.sim.doses.push({ t: p.sim.t, f });
  p.dispositivosUsados = p.sim.doses.length;
}

function llamar(p: Partida): void {
  if (p.sim.called911 === null) p.sim.called911 = p.sim.t;
  sumar<AccionCritica>(p.acciones, 'llamar_911');
}

/** Avanza el motor; devuelve el primer evento (el motor se detiene ahí, como en el simulador clásico). */
function correr(p: Partida, seg: number, accion: AccionMotor | undefined): EventoMotor | null {
  if (seg <= 0) return null;
  const ev = advance(p.sim, seg, accion ?? 'none');
  return ev[0] ?? null;
}

function esperarHastaEvento(p: Partida): EventoMotor {
  for (;;) {
    const ev = advance(p.sim, CLINICA.tiempos.pasoEsperaEms, 'none');
    if (ev.length) return ev[0] as EventoMotor;
  }
}

/** Va a un nodo. Resuelve evaluaciones con el motor y las interrupciones. */
function irA(ctx: Contexto, p: Partida, destino: string, evento: EventoMotor | null): Partida {
  p.ultimoEvento = evento;
  let id = destino;
  for (let vueltas = 0; vueltas < 20; vueltas++) {
    const n = nodo(ctx, id);
    if (id === 'lateral') sumar(p.flags, 'llego_lateral');
    if (n.type === 'assessment') {
      const clas = n.evalua === 'respuesta' ? clasificarRespuesta(p.sim) : clasificarRespiracion(p.sim, n.evalua === 'respiracion_propia');
      if (n.evalua === 'respuesta') p.observaciones.push(obsRespuesta(p.sim));
      else p.observaciones.push(obsRespiracion(p.sim), obsSonido(p.sim), obsColor(p.sim));
      if (clas === 'respira_anormal') sumar(p.flags, 'hubo_respiracion_anormal');
      if (clas === 'no_respira') sumar(p.flags, 'hubo_paro');
      const sig = n.routes?.[clas];
      if (!sig) throw new Error(`El nodo ${id} no tiene ruta para ${clas}`);
      id = sig;
      continue;
    }
    p.nodo = id;
    if (n.type === 'outcome') {
      p.terminada = true;
      if (!p.fin) p.fin = evento === 'ems' ? 'ems' : evento === 'death' ? 'muerte' : evento === 'timeout' ? 'tiempo' : p.fin;
    }
    if (n.type === 'dialogue' && !p.dialogo) p.dialogo = iniciarDialogo(ctx, p);
    if (p.sim.arrest) sumar(p.flags, 'hubo_paro');
    return p;
  }
  throw new Error('Demasiadas evaluaciones seguidas: revisa las rutas del árbol');
}

/** Después de una acción: si el motor produjo un evento, salta a su nodo; si no, sigue al destino normal. */
function continuar(ctx: Contexto, p: Partida, evento: EventoMotor | null, normal: string): Partida {
  if (evento === 'vomit' && p.sim.position === 'lado') {
    // De lado el vómito sale de la boca: no hace falta decidir nada.
    p.sim.vomitHandled = true;
    sumar(p.flags, 'vomito_de_lado');
    p.observaciones.push({ t: p.sim.t, clave: 'obs.evento.vomito_de_lado' });
    return irA(ctx, p, normal, evento);
  }
  if (evento === 'arrest') sumar(p.flags, 'hubo_paro');
  const destino = evento ? (ctx.arbol.interrupciones[evento] ?? normal) : normal;
  return irA(ctx, p, destino, evento);
}

// ---------- Transiciones ----------
/** "Continuar" en los nodos de información. */
export function avanzarInformacion(ctx: Contexto, p0: Partida): Partida {
  const n = nodo(ctx, p0.nodo);
  if (n.type !== 'information' || !n.next) throw new Error(`El nodo ${n.id} no es de información`);
  return irA(ctx, clonar(p0), n.next, null);
}

export function elegir(ctx: Contexto, p0: Partida, opcionId: string): Partida {
  const n = nodo(ctx, p0.nodo);
  const o = opcionesDisponibles(ctx, p0).find((x) => x.id === opcionId);
  if (!o) throw new Error(`Opción ${opcionId} no disponible en ${n.id}`);
  const p = clonar(p0);
  const e = o.effects ?? {};
  p.registro.push({ t: p.sim.t, nodo: n.id, opcion: o.id, calidad: o.calidad, feedbackKey: o.feedbackKey, perfil: p.perfil });
  if (e.llamar911) llamar(p);
  if (e.abrirViaAerea) p.sim.airwayOpen = true;
  if (e.posicion) p.sim.position = e.posicion;
  if (e.mito) p.sim.myths++;
  if (e.dosisNueva) { darDosis(p, 1); sumar(p.flags, 'dispositivo_nuevo'); }
  for (const f of e.flags ?? []) sumar(p.flags, f);
  for (const a of e.requiredActions ?? []) sumar(p.acciones, a);
  if (e.flags?.includes('vio_pupilas')) p.observaciones.push(obsPupilas(p.sim));
  if (p.flags.includes('broncoaspiro') && !p.sim.aspirated && n.id === 'vomito') {
    // Igual que el simulador clásico (openVomit): el vómito pasa a los pulmones.
    p.sim.aspirated = true; p.sim.damage += 28; p.sim.o2 = Math.max(10, p.sim.o2 - 14);
  }
  if (n.id === 'vomito' && o.id === 'de_lado') p.sim.vomitHandled = true;

  if (e.irse) {
    p.sim.left = true;
    let ev: EventoMotor;
    do { ev = esperarHastaEvento(p); } while (!TERMINAN.includes(ev));
    p.fin = 'irse';
    return irA(ctx, p, o.next, ev);
  }
  if (e.esperarEms) {
    const ev = esperarHastaEvento(p);
    return continuar(ctx, p, ev, o.next);
  }
  const ev = correr(p, e.elapsedSeconds ?? 0, e.accionMotor);
  return continuar(ctx, p, ev, o.next);
}

/**
 * Práctica de naloxona: respuestas = índice escogido en cada paso de ctx.practica (se detiene si se perdió la dosis).
 * Igual que giveDose del simulador clásico: probarla al aire pierde el dispositivo; usar las dos fosas o presionar
 * despacio da solo parte de la dosis.
 */
export function practicarNaloxona(ctx: Contexto, p0: Partida, respuestas: number[]): Partida {
  const n = nodo(ctx, p0.nodo);
  if (n.type !== 'naloxone_practice' || !n.next) throw new Error(`El nodo ${n.id} no es de práctica de naloxona`);
  if (!quedanDispositivos(p0.sim)) throw new Error('No quedan dispositivos');
  const p = clonar(p0);
  let f = 1, sec = 0, perdida = false;
  respuestas.forEach((r, i) => {
    const paso = ctx.practica[i];
    const op = paso?.o[r];
    if (!paso || !op || perdida) return;
    p.registro.push({ t: p.sim.t, nodo: n.id, opcion: `paso${i + 1}.${r}`, calidad: op.ok ? 'correcta' : op.wasted ? 'incorrecta' : 'aceptable', texto: { opcion: op.t, fb: op.fb }, perfil: p.perfil });
    if (!op.ok) sumar(p.flags, `naloxona_error_${i + 1}`);
    if (op.sec) sec += op.sec;
    if (op.f !== undefined) f = Math.min(f, op.f);
    if (op.wasted) perdida = true;
  });
  if (perdida) {
    darDosis(p, 0);
    sumar(p.flags, 'dosis_perdida');
    p.observaciones.push({ t: p.sim.t, clave: 'obs.naloxona.perdida' });
    // Con otro dispositivo se puede intentar de nuevo; sin dispositivos, se sigue sin naloxona.
    if (quedanDispositivos(p.sim)) { p.ultimoEvento = null; return p; }
    const ev = correr(p, sec, 'none');
    return continuar(ctx, p, ev, n.next);
  }
  darDosis(p, f);
  sumar<AccionCritica>(p.acciones, 'naloxona');
  p.observaciones.push({ t: p.sim.t, clave: f < 1 ? 'obs.naloxona.parcial' : 'obs.naloxona.completa' });
  const ev = correr(p, CLINICA.tiempos.administrarNaloxona + sec, 'none');
  return continuar(ctx, p, ev, n.next);
}

/** La demostración de naloxona se vio completa (o hasta el final de los pasos). */
export function marcarDemoVista(p0: Partida): Partida {
  const p = clonar(p0);
  sumar(p.flags, 'vio_demo');
  return p;
}

// ---------- Conversación al despertar ----------
function azar(ctx: Contexto): number {
  return (ctx.azar ?? Math.random)();
}

export function perfilDialogo(ctx: Contexto): DialogueProfile {
  const d = ctx.dialogos[ctx.caso.dialogo];
  if (!d) throw new Error(`Perfil de diálogo inexistente: ${ctx.caso.dialogo}`);
  return d;
}

function ordenTurno(ctx: Contexto, p: Partida, turno: number): number[] {
  const t = perfilDialogo(ctx).turnos[turno];
  if (!t) return [];
  const idx = t.o.map((_, i) => i).filter((i) => t.o[i]?.accion !== 'dosis' || quedanDispositivos(p.sim));
  return idx.map((i) => [azar(ctx), i] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
}

function iniciarDialogo(ctx: Contexto, p: Partida): EstadoDialogo {
  const perfil = perfilDialogo(ctx);
  const fijas = perfil.variantes.map((v, i) => [v, i] as const).filter(([v]) => v.emocion === ctx.emocionFija).map(([, i]) => i);
  const opciones = fijas.length ? fijas : perfil.variantes.map((_, i) => i);
  const variante = opciones[Math.floor(azar(ctx) * opciones.length)] ?? 0;
  const est: EstadoDialogo = { variante, turno: 0, agitacion: perfil.variantes[variante]?.agit ?? 50, orden: [], malas: 0, cancelo: false };
  est.orden = ordenTurno(ctx, p, 0);
  return est;
}

const C = CLINICA.dialogo;
const limitar = (a: number) => Math.max(0, Math.min(C.maxima, a));

/** Escoge una respuesta (índice en el turno, no en el orden mostrado). */
export function responderDialogo(ctx: Contexto, p0: Partida, indice: number): Partida {
  if (!p0.dialogo || p0.dialogo.ultima || p0.dialogo.fin) throw new Error('No se espera una respuesta ahora');
  const p = clonar(p0);
  const d = p.dialogo as EstadoDialogo;
  const turno = perfilDialogo(ctx).turnos[d.turno];
  const o = turno?.o[indice];
  if (!turno || !o || !d.orden.includes(indice)) throw new Error(`Respuesta ${indice} no disponible`);
  p.registro.push({ t: p.sim.t, nodo: 'despierta', opcion: `turno${d.turno + 1}.${indice}`, calidad: o.ok === 'ok' ? 'correcta' : o.ok === 'mid' ? 'aceptable' : 'incorrecta', texto: { opcion: o.t, fb: o.fb }, perfil: p.perfil });
  if (o.ok === 'no') d.malas++;
  if (o.accion === 'dosis') { darDosis(p, 1); sumar(p.flags, 'dosis_despierto'); }
  if (o.accion === 'cancelar') {
    d.cancelo = true; sumar(p.flags, 'cancelo_ambulancia');
    if (p.sim.called911 !== null) p.observaciones.push({ t: p.sim.t, clave: 'obs.evento.ambulancia_cancelada' });
    p.sim.called911 = null;
    p.acciones = p.acciones.filter((a) => a !== 'llamar_911');
  }
  d.agitacion = limitar(d.agitacion + o.d);
  const seVa = o.accion !== 'irse' && d.agitacion >= C.maxima && d.turno >= C.turnoMinimoParaIrse;
  d.ultima = { opcion: indice, seVa };
  if (o.accion === 'irse') d.fin = 'dejar';
  else if (seVa) d.fin = 'seVa';
  else if (d.turno === C.turnos - 1) d.fin = d.agitacion <= C.calma ? 'calma' : 'malaGana';
  return p;
}

/** "Seguir" después de ver la explicación de una respuesta. */
export function seguirDialogo(ctx: Contexto, p0: Partida): Partida {
  if (!p0.dialogo?.ultima) throw new Error('No hay una respuesta que seguir');
  const p = clonar(p0);
  const d = p.dialogo as EstadoDialogo;
  if (d.fin === 'dejar' || d.fin === 'seVa') {
    p.fin = d.fin;
    sumar(p.flags, d.fin === 'seVa' ? 'se_fue' : 'la_dejo_ir');
    return irA(ctx, p, 'resultado', null);
  }
  if (d.fin) {
    if (d.fin === 'calma') sumar(p.flags, 'calmo');
    const n = nodo(ctx, 'despierta');
    return irA(ctx, p, n.next ?? 'esperar', null);
  }
  d.turno++;
  d.ultima = undefined;
  d.orden = ordenTurno(ctx, p, d.turno);
  return p;
}

/** Llamar al 9-1-1 en altavoz sin dejar de hablarle (botón aparte; no gasta el turno). */
export function llamarEnDialogo(ctx: Contexto, p0: Partida): Partida {
  if (!p0.dialogo || p0.sim.called911 !== null) throw new Error('No se puede llamar ahora');
  const p = clonar(p0);
  llamar(p);
  sumar(p.flags, 'llamo_despierto');
  (p.dialogo as EstadoDialogo).agitacion = limitar((p.dialogo as EstadoDialogo).agitacion + ctx.llamarEnDialogo.d);
  return p;
}
````

---

## Archivo: `src/sim/observaciones.ts`

````ts
// Lo que la persona usuaria observa, calculado con el motor. Mismos umbrales que los textos de signos de ui.js.
import { derived } from '../engine';
import type { Sim } from '../engine';
import { CLINICA } from './config/clinica';
import type { Clasificacion, Observacion } from './tipos';

export function clasificarRespuesta(s: Sim): Clasificacion {
  return derived(s).cons === 3 && !s.arrest ? 'responde' : 'no_responde';
}

/** propia = false: ¿respira normalmente? propia = true: ¿respira por su cuenta? (después de la naloxona). */
export function clasificarRespiracion(s: Sim, propia = false): Clasificacion {
  if (s.arrest) return 'no_respira';
  const min = propia ? CLINICA.respiracionPropiaMinRpm : CLINICA.respiracionNormalMinRpm;
  return Math.round(derived(s).rr) >= min ? 'respira_normal' : 'respira_anormal';
}

export function obsRespuesta(s: Sim): Observacion {
  const cons = derived(s).cons;
  return { t: s.t, clave: ['obs.respuesta.nada', 'obs.respuesta.dolor', 'obs.respuesta.somnolienta', 'obs.respuesta.despierta'][cons] ?? 'obs.respuesta.nada' };
}

export function obsRespiracion(s: Sim): Observacion {
  if (s.arrest) return { t: s.t, clave: 'obs.respiracion.jadea' };
  const n = Math.round(derived(s).rr);
  if (n < 2) return { t: s.t, clave: 'obs.respiracion.casi_nada' };
  if (n < CLINICA.respiracionMuyLentaRpm) return { t: s.t, clave: 'obs.respiracion.muy_lenta', vars: { n } };
  if (n < CLINICA.respiracionNormalMinRpm) return { t: s.t, clave: 'obs.respiracion.lenta', vars: { n } };
  return { t: s.t, clave: 'obs.respiracion.normal', vars: { n } };
}

export function obsSonido(s: Sim): Observacion {
  const d = derived(s);
  if (s.arrest) return { t: s.t, clave: 'obs.sonido.jadeos' };
  if (s.aspirated && s.vomitAt !== null && s.t - s.vomitAt < 90) return { t: s.t, clave: 'obs.sonido.gorgoteo' };
  if (d.rr < CLINICA.respiracionMuyLentaRpm && d.cons <= 1)
    return { t: s.t, clave: s.position === 'lado' || s.airwayOpen ? 'obs.sonido.debil' : 'obs.sonido.ronca' };
  return { t: s.t, clave: 'obs.sonido.normal' };
}

export function obsPupilas(s: Sim): Observacion {
  const mm = derived(s).pupil;
  const v = { mm: mm.toFixed(1) };
  if (mm < 1.8) return { t: s.t, clave: 'obs.pupilas.puntiformes', vars: v };
  if (mm < 2.8) return { t: s.t, clave: 'obs.pupilas.pequenas', vars: v };
  return { t: s.t, clave: 'obs.pupilas.normales', vars: v };
}

export function obsColor(s: Sim): Observacion {
  if (s.o2 < 75) return { t: s.t, clave: 'obs.color.morado' };
  if (s.o2 < 88) return { t: s.t, clave: 'obs.color.palido' };
  return { t: s.t, clave: 'obs.color.normal' };
}

/** Segundos que faltan para poder dar otra dosis según el criterio configurado (0 si ya se puede). */
export function faltaParaDosis(s: Sim): number {
  const ultima = s.doses[s.doses.length - 1];
  if (!ultima) return 0;
  return Math.max(0, CLINICA.intervaloSegundaDosisS - (s.t - ultima.t));
}
````

---

## Archivo: `src/sim/prueba-util.ts`

````ts
// Utilidades de las pruebas del árbol: juegan partidas completas con una política (mejor respuesta o al azar).
import { crearContexto } from '../arbol/contexto';
import {
  avanzarInformacion, elegir, nodo, opcionesDisponibles, perfilDialogo, practicarNaloxona, responderDialogo, seguirDialogo,
} from './interprete';
import type { Contexto } from './interprete';
import { crearPartida } from './interprete';
import type { CaseDefinition, Partida, TrainingProfile } from './tipos';

/** Azar reproducible (mulberry32). */
export function semilla(n: number): () => number {
  let a = n >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function ctxDe(caso: CaseDefinition, extra: Partial<Contexto> = {}): Contexto {
  return crearContexto(caso, { azar: semilla(1), ...extra });
}

export type Politica = (ctx: Contexto, p: Partida) => Partida;

/** Siempre la mejor respuesta: opciones correctas, técnica correcta de naloxona y respuestas "ok" al despertar. */
export const mejor: Politica = (ctx, p) => {
  const n = nodo(ctx, p.nodo);
  if (n.type === 'information') return avanzarInformacion(ctx, p);
  if (n.type === 'naloxone_practice') return practicarNaloxona(ctx, p, ctx.practica.map((paso) => Math.max(0, paso.o.findIndex((o) => o.ok))));
  if (n.type === 'dialogue') {
    const d = p.dialogo;
    if (!d) throw new Error('sin diálogo');
    if (d.ultima) return seguirDialogo(ctx, p);
    const turno = perfilDialogo(ctx).turnos[d.turno];
    const k = d.orden.find((i) => turno?.o[i]?.ok === 'ok') ?? d.orden[0];
    return responderDialogo(ctx, p, k as number);
  }
  const ops = opcionesDisponibles(ctx, p);
  // Si ya se puede, la segunda dosis antes que seguir con el apoyo. En paro: un ciclo de RCP y luego la naloxona.
  const naloxonaEnRcp = p.acciones.includes('rcp') ? ops.find((x) => x.id === 'naloxona') : undefined;
  const o = ops.find((x) => x.id === 'segunda_dosis') ?? naloxonaEnRcp ?? ops.find((x) => x.calidad === 'correcta') ?? ops[0];
  if (!o) throw new Error(`Sin opciones en ${p.nodo}`);
  return elegir(ctx, p, o.id);
};

/** Respuestas al azar (para recorrer el árbol completo). */
export function alAzar(r: () => number): Politica {
  const pick = <T,>(xs: T[]): T => xs[Math.floor(r() * xs.length)] as T;
  return (ctx, p) => {
    const n = nodo(ctx, p.nodo);
    if (n.type === 'information') return avanzarInformacion(ctx, p);
    if (n.type === 'naloxone_practice') return practicarNaloxona(ctx, p, ctx.practica.map((paso) => Math.floor(r() * paso.o.length)));
    if (n.type === 'dialogue') {
      const d = p.dialogo;
      if (!d) throw new Error('sin diálogo');
      return d.ultima ? seguirDialogo(ctx, p) : responderDialogo(ctx, p, pick(d.orden));
    }
    return elegir(ctx, p, pick(opcionesDisponibles(ctx, p)).id);
  };
}

/** Juega hasta terminar o hasta que se cumpla `hasta`. Devuelve la partida y los pasos (nodo.opción) recorridos. */
export function jugar(ctx: Contexto, perfil: TrainingProfile, politica: Politica, hasta?: (p: Partida) => boolean, inicial?: Partida) {
  let p = inicial ?? crearPartida(ctx, perfil);
  const nodos = new Set<string>([p.nodo]);
  for (let i = 0; i < 400 && !p.terminada && !(hasta?.(p)); i++) {
    p = politica(ctx, p);
    nodos.add(p.nodo);
  }
  return { p, nodos };
}
````

---

## Archivo: `src/sim/retro.ts`

````ts
// Retroalimentación final: distingue acciones críticas completadas, acciones a reforzar y lo que se practicó.
// No es una puntuación. Todo sale de la partida (registro, acciones y estado del motor).
import { outcome } from '../engine';
import type { AccionCritica, CaseDefinition, FeedbackItem, Partida, SimulationResult } from './tipos';

/** Algunas acciones críticas solo aplican si la situación se dio. */
function aplica(a: AccionCritica, p: Partida): boolean {
  switch (a) {
    case 'posicion_lateral': return p.flags.includes('llego_lateral') || p.flags.includes('vomito_de_lado') || p.sim.vomitAt !== null;
    case 'apoyo_respiratorio': return p.flags.includes('hubo_respiracion_anormal');
    case 'rcp': return p.flags.includes('hubo_paro');
    default: return true;
  }
}

function hecha(a: AccionCritica, p: Partida): boolean {
  if (a === 'posicion_lateral') return p.acciones.includes(a) || p.flags.includes('vomito_de_lado');
  if (a === 'no_dejar_sola') return p.acciones.includes(a) && !['irse', 'dejar'].includes(p.fin ?? '');
  if (a === 'llamar_911') return p.sim.called911 !== null;
  return p.acciones.includes(a);
}

const ITEMS_EXTRA: [string, string][] = [
  ['dosis_perdida', 'retro.reforzar.no_probar'],
  ['dosis_despierto', 'retro.reforzar.dosis_despierto'],
  ['cancelo_ambulancia', 'retro.reforzar.cancelar'],
  ['broncoaspiro', 'retro.reforzar.vomito'],
  ['se_fue', 'retro.reforzar.se_fue'],
];

export function calcularResultado(caso: CaseDefinition, p: Partida): SimulationResult {
  let desenlace: SimulationResult['desenlace'] = outcome(p.sim);
  if ((p.fin === 'dejar' || p.fin === 'seVa') && desenlace !== 'muerte') desenlace = 'riesgo';
  if (p.fin === 'irse' && desenlace !== 'muerte' && p.sim.awakeAt !== null && p.sim.called911 === null) desenlace = 'riesgo';

  const completadas: FeedbackItem[] = [];
  const reforzar: FeedbackItem[] = [];
  for (const a of caso.accionesCriticas) {
    if (!aplica(a, p)) continue;
    if (hecha(a, p)) completadas.push({ id: a, textKey: `retro.hecho.${a}` });
    else reforzar.push({ id: a, textKey: `retro.falta.${a}` });
  }
  // Decisiones incorrectas del árbol (sin repetir) y errores de técnica.
  const vistas = new Set<string>();
  for (const r of p.registro) {
    if (r.calidad !== 'incorrecta' || !r.feedbackKey || vistas.has(r.feedbackKey)) continue;
    vistas.add(r.feedbackKey);
    reforzar.push({ id: `${r.nodo}.${r.opcion}`, textKey: r.feedbackKey });
  }
  if (p.flags.some((f) => f.startsWith('naloxona_error_')) && !p.flags.includes('dosis_perdida'))
    reforzar.push({ id: 'tecnica', textKey: 'retro.reforzar.tecnica' });
  for (const [flag, key] of ITEMS_EXTRA) if (p.flags.includes(flag)) reforzar.push({ id: flag, textKey: key });
  // Mensaje general de mitos solo si ninguna explicación específica ya lo cubre (no repetir lo mismo).
  const mitoExplicado = p.registro.some((r) => r.nodo === 'responde' && r.calidad === 'incorrecta');
  if (p.sim.myths > 0 && !mitoExplicado) reforzar.push({ id: 'mitos', textKey: 'retro.reforzar.mitos' });

  const practicadas: FeedbackItem[] = [{ id: 'perfil', textKey: `retro.perfil.${p.perfil}` }];
  if (p.flags.includes('vio_demo')) practicadas.push({ id: 'demo', textKey: 'retro.practica.demo' });
  if (p.acciones.includes('naloxona') || p.flags.includes('dosis_perdida')) practicadas.push({ id: 'naloxona', textKey: 'retro.practica.naloxona' });
  if (p.acciones.includes('apoyo_respiratorio')) practicadas.push({ id: 'apoyo', textKey: p.perfil === 'cpr_trained' ? 'retro.practica.respiraciones' : 'retro.practica.operador' });
  if (p.acciones.includes('rcp')) practicadas.push({ id: 'rcp', textKey: p.perfil === 'cpr_trained' ? 'retro.practica.rcp' : 'retro.practica.compresiones' });
  if (p.dialogo) practicadas.push({ id: 'dialogo', textKey: 'retro.practica.conversacion' });

  const primeraDosis = p.sim.doses.find((d) => d.f > 0)?.t ?? null;
  const apoyo = p.registro.find((r) => ['respiraciones', 'operador', 'rcp_30_2', 'compresiones_guiadas'].includes(r.opcion) && ['ventilar', 'rcp'].includes(r.nodo));
  return {
    desenlace,
    perfil: p.perfil,
    completadas,
    reforzar,
    practicadas,
    tiempos: { llamada: p.sim.called911, primeraDosis, primerApoyo: apoyo?.t ?? null, total: p.sim.t },
    mensajeCentralKey: 'retro.mensaje_central',
    revision: caso.revision,
  };
}
````

---

## Archivo: `src/sim/tipos.ts`

````ts
// Tipos del simulador con árbol de decisiones (prueba vertical, fase 2).
// Los identificadores internos (id) nunca dependen del texto que se muestra: los textos se buscan por clave
// en src/content/locales/<idioma>.json.
import type { AccionMotor, CaseId, Desenlace, EventoMotor, Sim } from '../engine';

export type TrainingProfile = 'cpr_trained' | 'basic_responder' | 'unsure';
export const PERFILES: readonly TrainingProfile[] = ['cpr_trained', 'basic_responder', 'unsure'];

export type Genero = 'm' | 'f';

/** Acciones críticas que el informe final revisa. */
export type AccionCritica =
  | 'comprobar_respuesta'
  | 'evaluar_respiracion'
  | 'llamar_911'
  | 'naloxona'
  | 'abrir_via_aerea'
  | 'apoyo_respiratorio'
  | 'rcp'
  | 'posicion_lateral'
  | 'vigilar'
  | 'no_dejar_sola'
  | 'segunda_dosis';

/** Clasificaciones que un nodo de evaluación puede devolver. Las calcula sim/observaciones.ts con el motor. */
export type Clasificacion =
  | 'responde' | 'no_responde'
  | 'respira_normal' | 'respira_anormal' | 'no_respira';

export type Condicion =
  | 'intervalo_dosis_cumplido'
  | 'quedan_dispositivos'
  | 'sin_911'
  | 'con_911'
  | 'no_responde'
  /** Todavía no se ha usado ningún dispositivo de naloxona. */
  | 'sin_naloxona'
  /** El caso permite otra dosis a quien ya respira por su cuenta pero no despierta (no en xilazina). */
  | 'dosis_extra_si_respira';

export interface DecisionEffect {
  elapsedSeconds?: number;
  /** Lo que hace el motor mientras pasa ese tiempo. */
  accionMotor?: AccionMotor;
  llamar911?: boolean;
  abrirViaAerea?: boolean;
  posicion?: 'espalda' | 'lado';
  /** Otra dosis con un dispositivo nuevo (la primera se da en el nodo de práctica de naloxona). */
  dosisNueva?: boolean;
  mito?: boolean;
  /** La persona usuaria se va del lugar: el motor sigue solo hasta el final. */
  irse?: boolean;
  /** Esperar a la ambulancia: el motor avanza hasta que llega o hasta otro evento. */
  esperarEms?: boolean;
  clinicalSafety?: number;
  communication?: number;
  requiredActions?: AccionCritica[];
  flags?: string[];
}

export type Calidad = 'correcta' | 'aceptable' | 'incorrecta';

/** Parte del cuerpo u objeto de la escena 3D sobre el que se dibuja el icono de una opción (Scene3D.anclas). */
export type Ancla = 'cabeza' | 'ojos' | 'boca' | 'pecho' | 'cadera' | 'mano' | 'piernas' | 'telefono' | 'kit';
export type Icono = 'mano' | 'voz' | 'ojo' | 'respirar' | 'telefono' | 'naloxona' | 'corazon' | 'lado' | 'reloj' | 'gota' | 'via';
/** Fases del caso: al pasar de una a la siguiente se muestra un resumen de lo que se hizo. */
export type Fase = 'evaluar' | 'ayuda' | 'apoyo' | 'despertar';
export const FASES: readonly Fase[] = ['evaluar', 'ayuda', 'apoyo', 'despertar'];
/** Guiado: pistas y explicación después de cada decisión. Sin guía: las explicaciones llegan al final de cada fase. */
export type Modo = 'guiado' | 'sin_guia';

export interface DecisionOption {
  id: string;
  labelKey: string;
  next: string;
  effects?: DecisionEffect;
  feedbackKey?: string;
  calidad: Calidad;
  /** Si existe, la opción solo aparece en esos perfiles. */
  perfiles?: TrainingProfile[];
  /** Todas deben cumplirse para que la opción aparezca. */
  requiere?: Condicion[];
  /** Dónde va su icono en la escena 3D. Sin ancla, la opción solo aparece en la lista. */
  ancla?: Ancla;
  icono?: Icono;
}

export type TipoNodo =
  | 'information'
  | 'assessment'
  | 'choice'
  | 'naloxone_practice'
  | 'cpr_practice'
  | 'dialogue'
  | 'outcome';

export interface DecisionNode {
  id: string;
  type: TipoNodo;
  promptKey: string;
  /** Texto distinto según el perfil de capacitación (por ejemplo, lo que dice el operador del 9-1-1). */
  promptKeyPorPerfil?: Partial<Record<TrainingProfile, string>>;
  options?: DecisionOption[];
  next?: string;
  /**
   * Solo en nodos assessment. "respiracion": ¿respira normalmente? (evaluación inicial). "respiracion_propia":
   * ¿respira por su cuenta? (reevaluación después de la naloxona); usa las mismas rutas.
   */
  evalua?: 'respuesta' | 'respiracion' | 'respiracion_propia';
  routes?: Partial<Record<Clasificacion, string>>;
  /** Las opciones de este nodo que terminan el caso exigen haber llamado al 9-1-1 (lo revisa el validador). */
  requiere911?: boolean;
  /** Nodo de dosis: el validador revisa que las dosis adicionales cumplan el criterio. */
  esPrimeraDosis?: boolean;
  requiereRevisionClinica?: boolean;
  fase?: Fase;
  /** Pista del modo guiado (un texto que ya existe en el contenido; no agrega información clínica). */
  pistaKey?: string;
}

export interface DecisionTree {
  id: string;
  inicio: string;
  nodes: DecisionNode[];
  /** Nodo al que se salta cuando el motor produce un evento en medio de una acción. */
  interrupciones: Partial<Record<EventoMotor, string>>;
}

export interface LearningObjective { id: string; textKey: string }

export interface RevisionClinica {
  estado: 'pendiente' | 'aprobado';
  fecha: string | null;
  revisadoPor: string | null;
  fuentes: string[];
}

export interface CaseDefinition {
  id: string;
  motor: CaseId;
  tituloKey: string;
  introKey: string;
  lugarKey: string;
  persona: { tipo: 'h' | 'm' | 'a' | 'v'; genero: Genero };
  dialogo: string;
  objetivos: LearningObjective[];
  accionesCriticas: AccionCritica[];
  /**
   * ¿Se ofrece otra dosis a quien ya respira por su cuenta pero no despierta? La guía de NARCAN dice que sí; en
   * xilazina el contenido aprobado dice que no se busquen más dosis. REQUIERE REVISIÓN CLÍNICA.
   */
  dosisExtraSiRespira: boolean;
  revision: RevisionClinica;
}

export interface ClinicalConfig {
  revision: RevisionClinica;
  intervaloSegundaDosisS: number;
  dispositivosEnKit: number;
  respiracionNormalMinRpm: number;
  respiracionMuyLentaRpm: number;
  respiracionPropiaMinRpm: number;
  tiempos: {
    seguridadEscena: number;
    comprobarRespuesta: number;
    mirarPupilas: number;
    evaluarRespiracion: number;
    llamar911: number;
    administrarNaloxona: number;
    abrirViaAerea: number;
    respiracionesRescate: number;
    rcp: number;
    posicionLateral: number;
    vigilar: number;
    vigilarDespierta: number;
    aguaFria: number;
    dejarDormir: number;
    esperarSinActuar: number;
    pasoEsperaEms: number;
  };
  rutaBasica: { accionMotorCompresionesGuiadas: AccionMotor; requiereRevision: true };
  dialogo: {
    turnos: number;
    lineaAlta: number;
    etiquetaMuyAlta: number;
    etiquetaBaja: number;
    maxima: number;
    turnoMinimoParaIrse: number;
    calma: number;
  };
}

// ---------- Diálogo al despertar (estructura de DESPERTAR en content.js) ----------
export type AccionDialogo = 'dosis' | 'llamar' | 'irse' | 'cancelar';
export interface DialogueOption { t: string; d: number; ok: 'ok' | 'mid' | 'no'; fb: string; accion?: AccionDialogo }
export interface DialogueTurn { alta?: string; baja?: string; o: DialogueOption[] }
export interface DialogueVariant { emocion: string; agit: number; escena: string; dice: string }
export interface DialogueProfile {
  lo: 'lo' | 'la';
  variantes: DialogueVariant[];
  turnos: DialogueTurn[];
  fin: { calma: string; malaGana: string; seVa: string; calmaSinAmbulancia?: string };
}

// ---------- Naloxona ----------
export interface NaloxoneStep {
  id: string;
  textKey: string;
  altKey: string;
  ilustracion: string;
  requiereRevisionClinica?: boolean;
}

/** Modelos 3D opcionales de la demostración. Sin URLs se usa la secuencia ilustrada. */
export interface NaloxoneVisualAsset {
  deviceModelUrl?: string;
  headModelUrl?: string;
  handModelUrl?: string;
  fallbackImages: string[];
}

// ---------- Recursos ----------
export interface ContactResource {
  id: string;
  labelKey: string;
  value: string;
  href: string;
  type: 'phone' | 'email' | 'url';
  availabilityKey?: string;
}

// ---------- Partida y resultado ----------
export interface EntradaRegistro {
  t: number;
  nodo: string;
  opcion: string;
  calidad: Calidad;
  feedbackKey?: string;
  /** Respuestas de la conversación y de la práctica de naloxona: su texto viene en los datos (content.js). */
  texto?: { opcion: string; fb: string };
  perfil: TrainingProfile;
}

export interface Observacion { t: number; clave: string; vars?: Record<string, string | number> }

export interface EstadoDialogo {
  variante: number;
  turno: number;
  agitacion: number;
  orden: number[];
  ultima?: { opcion: number; seVa: boolean };
  fin?: 'calma' | 'malaGana' | 'seVa' | 'dejar';
  malas: number;
  cancelo: boolean;
}

export interface Partida {
  casoId: string;
  perfil: TrainingProfile;
  nodo: string;
  sim: Sim;
  registro: EntradaRegistro[];
  acciones: AccionCritica[];
  flags: string[];
  dispositivosUsados: number;
  observaciones: Observacion[];
  /** Evento del motor que interrumpió la última acción, para anunciarlo. */
  ultimoEvento: EventoMotor | null;
  dialogo: EstadoDialogo | null;
  terminada: boolean;
  fin: 'ems' | 'muerte' | 'tiempo' | 'irse' | 'dejar' | 'seVa' | null;
}

export interface FeedbackItem {
  id: string;
  textKey: string;
  vars?: Record<string, string | number>;
}

export interface SimulationResult {
  desenlace: Desenlace | 'riesgo';
  perfil: TrainingProfile;
  completadas: FeedbackItem[];
  reforzar: FeedbackItem[];
  practicadas: FeedbackItem[];
  tiempos: { llamada: number | null; primeraDosis: number | null; primerApoyo: number | null; total: number };
  mensajeCentralKey: string;
  revision: RevisionClinica;
}
````

---

## Archivo: `src/styles.css`

````css
/* Layout: banda institucional azul marino con logo; consola de simulación en dos columnas (escena 3D + gráficas | tríada y decisiones); una columna en teléfono.
   Estilo de marca única (claro), según la identidad del Departamento de Salud. */
:root {
  --navy: #1C2854;
  --gold: #e5bc44;
  --sky: #8ACFF3;
  --gray: #cccccc;
  --bg: #f4f5f8;
  --surface: #ffffff;
  --surface-2: #f1f3f7;
  --ink: #17203f;
  --muted: #59627d;
  --line: #dde1ea;
  --sky-soft: #e6f4fc;
  --gold-soft: #fbf3dc;
  --good: #1b7a4a; --good-soft: #e2f2e9;
  --warn: #9b640a; --warn-soft: #f9eed5;
  --crit: #b42318; --crit-soft: #fbe4e1;
  --font-title: "Trajan Pro", "Trajan Pro 3", "Cinzel", Georgia, "Times New Roman", serif;
  --font-body: "Poppins", "Segoe UI", Arial, sans-serif;
  --radius: 10px;
  color-scheme: light;
}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
/* El aviso de index.html solo hace falta cuando este CSS no cargó. */
#src-warning { display: none !important; }
html, body { background: var(--bg); }
body { color: var(--ink); font-family: var(--font-body); font-size: 15px; line-height: 1.55; }
button { font: inherit; color: inherit; }
:focus-visible { outline: 3px solid var(--sky); outline-offset: 2px; }
h1, h2 { font-family: var(--font-title); font-weight: 700; line-height: 1.12; text-wrap: balance; margin: 0; letter-spacing: 0.02em; color: var(--navy); }
h1 { font-size: clamp(1.9rem, 4.4vw, 3rem); }
h2 { font-size: clamp(1.35rem, 2.6vw, 1.75rem); }
h3 { font-family: var(--font-body); font-size: .78rem; font-weight: 600; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); margin: 0; }
p { margin: 0; }
.gut { padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); }
.wrap { max-width: 1240px; margin: 0 auto; }

/* Banda institucional */
.band { background: var(--navy); color: #fff; border-bottom: 4px solid var(--gold); }
.band .wrap { display: flex; align-items: center; gap: 18px 26px; padding-block: 12px; flex-wrap: wrap; }
.band img { height: 54px; width: auto; display: block; }
.band .div-name { font-family: var(--font-title); font-weight: 600; font-size: .92rem; letter-spacing: .04em; line-height: 1.35; max-width: 46ch; border-left: 1px solid rgba(255,255,255,.3); padding-left: 22px; }
.band .div-name small { display: block; font-family: var(--font-body); font-weight: 500; letter-spacing: .12em; text-transform: uppercase; font-size: .68rem; color: var(--sky); margin-bottom: 2px; }
@media (max-width: 640px) { .band .div-name { border-left: 0; padding-left: 0; } }
main.wrap { padding-block: 26px 46px; }

.eyebrow { font-weight: 600; font-size: .76rem; letter-spacing: .14em; text-transform: uppercase; color: var(--navy); display: inline-flex; align-items: center; gap: 8px; }
.eyebrow::before { content: ""; width: 18px; height: 3px; background: var(--gold); border-radius: 2px; }
.note { color: var(--muted); font-size: .86rem; max-width: 88ch; }
.panel { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 16px; display: grid; gap: 14px; min-width: 0; align-content: start; }
.btn { border: 2px solid var(--navy); background: transparent; color: var(--navy); border-radius: 8px; padding: 10px 18px; cursor: pointer; font-weight: 600; }
.btn:hover { background: var(--sky-soft); }
.btn.primary { background: var(--navy); color: #fff; font-size: 1.02rem; padding: 12px 26px; }
.btn.primary:hover { background: #243570; }
.btn:disabled { opacity: .45; cursor: not-allowed; }
.row { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }

/* ---------- Inicio ---------- */
.hero { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); gap: 28px; align-items: start; }
@media (max-width: 900px) { .hero { grid-template-columns: minmax(0, 1fr); } }
.hero-text { display: grid; gap: 12px; }
.hero-text p.lead { font-size: 1.05rem; color: var(--muted); max-width: 62ch; }
.triad { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.triad div { background: var(--surface); border: 1px solid var(--line); border-top: 4px solid var(--navy); border-radius: 8px; padding: 12px; display: grid; gap: 6px; justify-items: center; text-align: center; font-weight: 600; font-size: .86rem; line-height: 1.3; }
.triad svg { width: 52px; height: 40px; }
.triad-cap { font-size: .82rem; color: var(--muted); }
.intro-grid { display: grid; gap: 26px; margin-top: 30px; }
.cases { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 12px; }
.case { text-align: left; background: var(--surface); border: 2px solid var(--line); border-radius: var(--radius); padding: 14px 16px; cursor: pointer; display: grid; gap: 4px; align-content: start; }
.case:hover { border-color: var(--sky); }
.case[aria-pressed="true"] { border-color: var(--navy); box-shadow: inset 0 -4px 0 var(--gold); }
.case .tag { font-weight: 600; font-size: .72rem; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); }
.case strong { font-family: var(--font-title); font-size: 1.2rem; color: var(--navy); }
.case span.d { color: var(--muted); font-size: .88rem; }
.settings { display: flex; flex-wrap: wrap; gap: 14px 30px; }
.toggle { display: flex; gap: 10px; align-items: flex-start; cursor: pointer; max-width: 50ch; }
.toggle input { width: 19px; height: 19px; margin-top: 3px; accent-color: var(--navy); flex: none; }
.toggle small { display: block; color: var(--muted); }

.division { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 0; border-radius: var(--radius); overflow: hidden; border: 1px solid var(--line); }
@media (max-width: 800px) { .division { grid-template-columns: minmax(0,1fr); } }
.division .a { background: var(--navy); color: #fff; padding: 22px; display: grid; gap: 10px; align-content: start; }
.division .a h2 { color: #fff; font-size: 1.3rem; }
.division .a p { color: #d9def0; font-size: .9rem; }
.division .a ul { margin: 0; padding-left: 18px; display: grid; gap: 2px; font-size: .9rem; }
.division .b { background: var(--surface); padding: 22px; display: grid; gap: 12px; align-content: start; }
.contact { display: grid; gap: 1px; }
.contact span { font-size: .8rem; color: var(--muted); }
.contact b { font-size: 1.05rem; color: var(--navy); user-select: all; font-variant-numeric: tabular-nums; }

/* ---------- Simulación ---------- */
.topbar { display: flex; flex-wrap: wrap; gap: 12px 24px; align-items: end; justify-content: space-between; margin-bottom: 14px; }
.clocks { display: flex; gap: 24px; align-items: end; flex-wrap: wrap; }
.clock { display: grid; }
.clock .lbl { font-size: .7rem; font-weight: 600; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); }
.clock .val { font-weight: 700; font-size: 2.1rem; line-height: 1; font-variant-numeric: tabular-nums; color: var(--navy); }
.clock .val.ems { color: var(--good); }
.clock .val.off { color: var(--muted); font-size: 1.15rem; font-weight: 600; padding-bottom: 4px; }
.grid { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 16px; align-items: start; }
@media (max-width: 900px) { .grid { grid-template-columns: minmax(0, 1fr); } }
.stage { position: relative; border-radius: 8px; overflow: hidden; background: #c9d3dc; aspect-ratio: 16 / 10; max-width: 100%; }
.stage canvas { display: block; width: 100% !important; height: 100% !important; touch-action: none; }
.chip { position: absolute; background: rgba(255,255,255,.92); border-radius: 6px; padding: 4px 10px; font-size: .8rem; color: var(--navy); font-weight: 500; }
.chip.place { left: 10px; top: 10px; }
.cams { position: absolute; right: 10px; top: 10px; display: flex; gap: 6px; }
.cams button { background: rgba(255,255,255,.92); border: 0; border-radius: 6px; padding: 4px 10px; font-size: .8rem; font-weight: 600; color: var(--navy); cursor: pointer; }
.cams button[aria-pressed="true"] { background: var(--navy); color: #fff; }
.chip.doing { left: 10px; bottom: 10px; background: var(--navy); color: #fff; }
.alarm { position: absolute; inset: 0; pointer-events: none; box-shadow: inset 0 0 0 4px var(--crit); opacity: 0; transition: opacity .3s; }
.alarm.on { opacity: 1; animation: pulse 1.2s infinite; }
@keyframes pulse { 50% { opacity: .35; } }
.no3d { position: absolute; inset: 0; display: grid; place-items: center; text-align: center; padding: 20px; color: var(--navy); font-weight: 600; }

.feed { display: grid; gap: 7px; max-height: 230px; overflow-y: auto; padding-right: 4px; }
.feed .item { display: grid; grid-template-columns: 50px minmax(0,1fr); gap: 10px; padding: 8px 10px; border-radius: 6px; background: var(--surface-2); font-size: .92rem; }
.feed .item:first-child { background: var(--sky-soft); }
.feed .item.crit:first-child { background: var(--crit-soft); }
.feed .t { font-weight: 600; font-variant-numeric: tabular-nums; color: var(--muted); }
.feed .item.crit .t { color: var(--crit); }

.signs { display: grid; gap: 0; }
.sign { display: grid; grid-template-columns: 118px minmax(0,1fr); gap: 10px; align-items: center; padding-block: 7px; border-bottom: 1px solid var(--line); }
.sign:last-child { border-bottom: 0; }
.sign .k { display: grid; justify-items: start; gap: 3px; font-size: .74rem; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
.sign .v { font-weight: 600; display: flex; align-items: center; gap: 10px; }
.sign .v.unknown { color: var(--muted); font-weight: 400; font-style: italic; }
.sign .v.bad { color: var(--crit); } .sign .v.mid { color: var(--warn); } .sign .v.ok { color: var(--good); }
.sign .v svg { flex: none; width: 46px; height: 28px; }
.triad-tag { font-size: .6rem; font-weight: 700; letter-spacing: .1em; color: var(--navy); background: var(--gold-soft); border-radius: 4px; padding: 0 6px; }

.o2 { display: grid; gap: 5px; }
.o2 .r { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; }
.o2 .r span:first-child { font-size: .82rem; color: var(--muted); }
.o2 .num { font-weight: 700; font-size: 1.4rem; font-variant-numeric: tabular-nums; white-space: nowrap; }
.o2 .track { position: relative; height: 10px; border-radius: 5px; background: var(--surface-2); overflow: hidden; }
.o2 .fill { position: absolute; inset: 0 auto 0 0; border-radius: 5px; transition: width .25s, background-color .25s; }
.o2 .danger { position: absolute; left: 85%; top: 0; bottom: 0; width: 2px; background: var(--ink); opacity: .35; }

.kit { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font-size: .84rem; color: var(--muted); }
.dose { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px 3px 6px; border-radius: 999px; border: 1px solid var(--line); color: var(--ink); }
.dose svg { width: 12px; height: 24px; }
.dose.used { opacity: .4; text-decoration: line-through; }

.actions { display: grid; gap: 10px; }
.agroup { display: grid; gap: 6px; }
.abtns { display: grid; grid-template-columns: repeat(auto-fit, minmax(165px, 1fr)); gap: 7px; }
.act { text-align: left; border: 1px solid var(--line); background: var(--surface-2); border-radius: 8px; padding: 8px 11px; cursor: pointer; display: grid; gap: 1px; }
.act:hover:not(:disabled) { border-color: var(--navy); background: var(--sky-soft); }
.act b { font-weight: 600; line-height: 1.25; font-size: .92rem; }
.act small { color: var(--muted); font-size: .76rem; }
.act.key { border-color: var(--navy); border-left: 4px solid var(--gold); }
.act:disabled { opacity: .45; cursor: not-allowed; }
.progress { height: 4px; border-radius: 2px; background: var(--surface-2); overflow: hidden; }
.progress i { display: block; height: 100%; width: 0; background: var(--gold); }

/* Gráficas */
.charts { display: grid; gap: 10px; }
.chart { position: relative; display: grid; gap: 2px; }
.chart .ttl { display: flex; justify-content: space-between; gap: 10px; font-size: .8rem; color: var(--muted); }
.chart .ttl b { color: var(--ink); font-weight: 600; }
.chart svg { display: block; width: 100%; height: auto; overflow: visible; }
.chart .tip { position: absolute; pointer-events: none; background: var(--navy); color: #fff; font-size: .78rem; border-radius: 6px; padding: 4px 8px; white-space: nowrap; transform: translate(-50%, -110%); font-variant-numeric: tabular-nums; }
.legend { display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: .78rem; color: var(--muted); }
.legend span { display: inline-flex; align-items: center; gap: 6px; }
.legend i { width: 14px; height: 3px; border-radius: 2px; display: inline-block; }

/* Diálogo */
.modal { position: fixed; inset: 0; background: rgba(23, 32, 63, .6); display: grid; place-items: center; z-index: 20; padding: 16px max(16px, env(safe-area-inset-right, 0px)) 16px max(16px, env(safe-area-inset-left, 0px)); }
.modal .card { background: var(--surface); border-radius: 12px; padding: 22px; max-width: 560px; width: 100%; display: grid; gap: 14px; border-top: 6px solid var(--gold); max-height: 92vh; overflow-y: auto; }
.modal .card.crit { border-top-color: var(--crit); }
.modal .opts { display: grid; gap: 8px; }
.modal .opts .btn { text-align: left; font-weight: 500; }
.steps { display: flex; gap: 6px; }
.steps i { flex: 1; height: 4px; border-radius: 2px; background: var(--line); }
.steps i.on { background: var(--navy); }
.feedback { border-radius: 8px; padding: 10px 12px; font-size: .92rem; }
.feedback.ok { background: var(--good-soft); } .feedback.no { background: var(--crit-soft); } .feedback.mid { background: var(--warn-soft); }
/* Conversación al despertar: lo que dice la persona y su agitación */
.dice { margin: 0; padding: 10px 14px; border-left: 4px solid var(--gold); background: var(--gold-soft); border-radius: 0 8px 8px 0; font-weight: 500; color: var(--navy); }
.agit { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 10px; font-size: .85rem; color: var(--muted); }
.agit .bar { height: 8px; border-radius: 4px; background: var(--line); overflow: hidden; }
.agit .bar i { display: block; height: 100%; background: var(--warn); transition: width .5s; }
.agit .bar i.alta { background: var(--crit); } .agit .bar i.baja { background: var(--good); }
.agit b { color: var(--navy); min-width: 8.5em; text-align: right; }
.btn.ghost { border-style: dashed; font-weight: 500; text-align: left; }
@media (max-width: 480px) { .agit { grid-template-columns: 1fr auto; } .agit .bar { grid-column: 1 / -1; grid-row: 2; } .agit b { min-width: 0; } }

/* Resultado */
.result { display: grid; gap: 18px; }
.verdict { border-radius: var(--radius); padding: 20px 22px; display: grid; gap: 8px; border-left: 8px solid var(--good); background: var(--good-soft); }
.verdict.dano, .verdict.riesgo { border-left-color: var(--warn); background: var(--warn-soft); }
.verdict.muerte { border-left-color: var(--crit); background: var(--crit-soft); }
.verdict h2 { font-size: clamp(1.6rem, 3.6vw, 2.3rem); }
.metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; }
.metric { background: var(--surface); border: 1px solid var(--line); border-radius: 8px; padding: 12px 14px; display: grid; gap: 2px; }
.metric .lbl { font-size: .8rem; color: var(--muted); }
.metric .val { font-weight: 700; font-size: 1.75rem; font-variant-numeric: tabular-nums; line-height: 1.1; color: var(--navy); }
.metric .val.none { color: var(--crit); font-size: 1.15rem; }
.two { display: grid; grid-template-columns: minmax(0,1fr) minmax(0,1fr); gap: 16px; align-items: start; }
@media (max-width: 900px) { .two { grid-template-columns: minmax(0,1fr); } }
.checklist, .timeline, .lessons, .proto { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.checklist li { display: grid; grid-template-columns: 26px minmax(0,1fr); gap: 8px; align-items: start; }
.mark { width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; font-weight: 700; font-size: .8rem; color: #fff; margin-top: 2px; }
.mark.ok { background: var(--good); } .mark.no { background: var(--crit); } .mark.mid { background: var(--warn); }
.checklist small, .timeline small { display: block; color: var(--muted); }
.timeline li { display: grid; grid-template-columns: 50px minmax(0,1fr); gap: 10px; padding-left: 10px; border-left: 4px solid var(--line); }
.timeline li.good { border-left-color: var(--good); } .timeline li.bad { border-left-color: var(--crit); } .timeline li.warn { border-left-color: var(--warn); }
.timeline .t { font-weight: 600; font-variant-numeric: tabular-nums; color: var(--muted); }
.lessons li { padding-left: 16px; position: relative; }
.lessons li::before { content: ""; position: absolute; left: 0; top: .62em; width: 7px; height: 7px; background: var(--gold); border-radius: 2px; }
.proto { counter-reset: p; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 10px; }
.proto li { counter-increment: p; background: var(--surface-2); border-radius: 8px; padding: 12px; display: grid; gap: 4px; font-size: .9rem; }
.proto li::before { content: counter(p); font-family: var(--font-title); font-weight: 700; font-size: 1.5rem; color: var(--navy); line-height: 1; }
.law { background: var(--gold-soft); border-radius: 8px; padding: 12px 14px; font-size: .92rem; }
footer.wrap { padding-block: 22px 32px; border-top: 1px solid var(--line); display: flex; flex-wrap: wrap; gap: 16px 30px; align-items: center; justify-content: space-between; }
footer img { height: 58px; width: auto; display: block; }
footer p { font-size: .8rem; color: var(--muted); max-width: 70ch; }

@media (prefers-reduced-motion: reduce) { .alarm.on { animation: none; } }
@media (max-width: 640px) { .chip.place { display: none; } }
````

---

## Archivo: `src/ui.js`

````js
// Interfaz: estado de la simulación, acciones, diálogos y pantalla de resultado.
import { createSim, derived, advance, outcome, EMS_DELAY } from './engine.js';
import { Scene3D } from './scene.js';
import { CASE_INFO, DIVISION_HTML, ACTIONS, DOING, NARC_STEPS, DESPERTAR, LLAMAR } from './content.js';
import { $, fmt, esc } from './util.js';
import { drawChart } from './charts.js';

// ================= Estado =================
let S = null, cfg = { caseId: null, realtime: false, showO2: true };
let known = {}, feed = [], timeline = [], busy = false, modalOpen = false, rtTimer = null, endReason = null, extra = {}, has3D = false, lastHist = -1;

const doseT = (i) => (S.doses[i] ? S.doses[i].t : null);

// ================= Inicio =================
function buildIntro() {
  const box = $('cases'); box.innerHTML = '';
  for (const id of Object.keys(CASE_INFO)) {
    const c = CASE_INFO[id];
    const b = document.createElement('button');
    b.className = 'case'; b.type = 'button'; b.id = 'case-' + id;
    b.setAttribute('aria-pressed', cfg.caseId === id ? 'true' : 'false');
    b.innerHTML = `<span class="tag">${c.tag}</span><strong>${c.title}</strong><span class="d">${c.short}</span>`;
    b.onclick = () => { cfg.caseId = id; Scene3D.prepare(id); buildIntro(); $('btn-start').disabled = false; $('start-hint').textContent = c.place; };
    box.appendChild(b);
  }
}
export function initUI() {
  $('division-intro').innerHTML = DIVISION_HTML;
  $('btn-start').onclick = () => { cfg.realtime = $('opt-realtime').checked; cfg.showO2 = $('opt-o2').checked; startSim(); };
  $('cam-wide').onclick = () => setCam('wide');
  $('cam-face').onclick = () => setCam('face');
  buildIntro();
}
function setCam(v) { if (!has3D) return; Scene3D.setView(v); $('cam-wide').setAttribute('aria-pressed', v === 'wide'); $('cam-face').setAttribute('aria-pressed', v === 'face'); }

function show(screen) {
  for (const s of ['intro', 'sim', 'result']) $('screen-' + s).hidden = s !== screen;
  window.scrollTo({ top: 0 });
}

// ================= Simulación =================
function startSim() {
  S = createSim(cfg.caseId);
  known = { resp: false, breath: false, pupils: false };
  feed = []; timeline = []; busy = false; modalOpen = false; endReason = null; lastHist = -1;
  extra = { letGo: false, seFue: false, conv: null, convMalas: 0, agit: 0, emocion: null, earlyDose: false, extraDoseAwake: false, narcErrors: [], anim: 'none' };
  const c = CASE_INFO[cfg.caseId];
  $('sim-tag').textContent = c.tag; $('sim-title').textContent = c.title; $('scene-caption').textContent = c.place;
  $('o2box').hidden = !cfg.showO2; $('live-charts').hidden = !cfg.showO2;
  buildActions();
  show('sim');
  try {
    Scene3D.init($('stage'), cfg.caseId); has3D = true; setCam('wide');
  } catch {
    has3D = false;
    if (!$('no3d')) { const d = document.createElement('div'); d.className = 'no3d'; d.id = 'no3d'; d.textContent = 'Este navegador no puede mostrar la escena 3D. La simulación funciona igual con los signos y las gráficas.'; $('stage').appendChild(d); }
  }
  say(c.intro);
  render();
  clearInterval(rtTimer);
  if (cfg.realtime) rtTimer = setInterval(rtTick, 1000);
}

function buildActions() {
  const box = $('actions'); box.innerHTML = '';
  for (const g of ACTIONS) {
    const wrap = document.createElement('div'); wrap.className = 'agroup';
    wrap.innerHTML = `<h3>${g.group}</h3>`;
    const row = document.createElement('div'); row.className = 'abtns';
    for (const a of g.items) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'act' + (a.key ? ' key' : ''); b.id = 'act-' + a.id;
      b.innerHTML = `<b>${a.label}</b>${a.hint ? `<small>${a.hint}</small>` : ''}`;
      b.onclick = () => doAction(a.id);
      row.appendChild(b);
    }
    wrap.appendChild(row); box.appendChild(wrap);
  }
}

function say(text, kind) { feed.unshift({ t: S.t, text, kind: kind || 'info' }); renderFeed(); }
function renderFeed() { $('feed').innerHTML = feed.map((f) => `<div class="item ${f.kind === 'crit' ? 'crit' : ''}"><span class="t">${fmt(f.t)}</span><span>${f.text}</span></div>`).join(''); }

// ---------- Textos de signos ----------
function breathingText(d) {
  if (S.arrest) return { t: 'No respira; solo jadea de vez en cuando', c: 'bad' };
  const n = Math.round(d.rr);
  if (n < 2) return { t: 'Casi no respira', c: 'bad' };
  if (n < 8) return { t: `Muy lenta: ${n} por minuto`, c: 'bad' };
  if (n < 12) return { t: `Lenta pero presente: ${n} por minuto`, c: 'mid' };
  return { t: `Normal: ${n} por minuto`, c: 'ok' };
}
function respText(d) {
  return [
    { t: 'No responde a la voz ni al dolor', c: 'bad' },
    { t: 'Solo se queja cuando le frotas el pecho', c: 'bad' },
    { t: 'Abre los ojos y se vuelve a dormir', c: 'mid' },
    { t: 'Despierta y habla', c: 'ok' },
  ][d.cons];
}
function eyeSVG(mm) {
  const r = Math.max(1.1, mm * 1.05);
  return `<svg viewBox="0 0 46 28" aria-hidden="true"><path d="M2 14 Q23 -3 44 14 Q23 31 2 14Z" fill="#fff" stroke="#1C2854" stroke-width="1.6"/><circle cx="23" cy="14" r="8.5" fill="#6b4a2f"/><circle cx="23" cy="14" r="${r.toFixed(1)}" fill="#0d0d0d"/><circle cx="25.5" cy="11.5" r="1.3" fill="#fff" opacity=".8"/></svg>`;
}
function pupilText(d) {
  const mm = d.pupil;
  if (mm < 1.8) return { t: `Puntiformes (${mm.toFixed(1)} mm); no cambian con la luz`, c: 'bad', mm };
  if (mm < 2.8) return { t: `Pequeñas (${mm.toFixed(1)} mm)`, c: 'mid', mm };
  return { t: `Normales (${mm.toFixed(1)} mm)`, c: 'ok', mm };
}
function colorText() {
  if (S.o2 < 75) return { t: 'Labios y uñas violeta o azules', c: 'bad' };
  if (S.o2 < 88) return { t: 'Labios pálidos, algo morados', c: 'mid' };
  return { t: 'Color normal', c: 'ok' };
}
function bodyText(d) {
  if (S.arrest || S.o2 < 70) return { t: 'Piel fría y grisácea; cuerpo flojo', c: 'bad' };
  if (d.cons <= 1) return { t: S.o2 < 85 ? 'Cuerpo flojo, piel fría' : 'Cuerpo flojo', c: 'bad' };
  if (d.cons === 2) return { t: 'Somnolienta, sin fuerza', c: 'mid' };
  return S.doses.length ? { t: 'Suda, tiembla, tiene náuseas', c: 'mid' } : { t: 'Normal', c: 'ok' };
}
function soundText(d) {
  if (S.arrest) return { t: 'Jadeos aislados', c: 'bad' };
  if (S.aspirated && S.t - S.vomitAt < 90) return { t: 'Tos y gorgoteo', c: 'bad' };
  if (d.rr < 8 && d.cons <= 1) return (S.position === 'lado' || S.airwayOpen) ? { t: 'Respiración muy débil', c: 'bad' } : { t: 'Ronca fuerte o gorgotea', c: 'bad' };
  return { t: 'Sin ruidos anormales', c: 'ok' };
}

function poseName(d) {
  if (d.cons === 3 && !S.arrest) return 'sitting';
  if (S.position === 'lado') return 'side';
  if (S.airwayOpen || extra.anim === 'breaths' || extra.anim === 'cpr') return 'open';
  return 'supine';
}

function render() {
  const d = derived(S);
  $('clk').textContent = fmt(S.t);
  const ems = $('ems');
  if (S.called911 === null) { ems.textContent = 'Sin llamar'; ems.className = 'val off'; }
  else { const left = Math.max(0, S.called911 + EMS_DELAY - S.t); ems.textContent = left > 0 ? fmt(left) : 'Llegó'; ems.className = 'val ems'; }

  const setSign = (id, o, html) => { const el = $(id); el.innerHTML = (html || '') + `<span>${esc(o.t)}</span>`; el.className = 'v ' + o.c; };
  known.resp ? setSign('s-resp', respText(d)) : setSign('s-resp', { t: 'Sin evaluar', c: 'unknown' });
  known.breath ? setSign('s-breath', breathingText(d)) : setSign('s-breath', { t: 'Sin evaluar', c: 'unknown' });
  if (known.pupils) { const p = pupilText(d); setSign('s-pupil', p, eyeSVG(p.mm)); } else setSign('s-pupil', { t: 'Sin evaluar', c: 'unknown' });
  setSign('s-color', colorText());
  setSign('s-body', bodyText(d));
  known.breath || known.resp ? setSign('s-sound', soundText(d)) : setSign('s-sound', { t: 'Acércate para escuchar', c: 'unknown' });
  $('s-pos').textContent = d.cons === 3 && !S.arrest ? 'Sentada' : S.position === 'lado' ? 'Posición de rescate (de lado)' : S.airwayOpen ? 'Boca arriba, vía aérea abierta' : 'Boca arriba';

  const o2 = Math.round(S.o2);
  $('o2num').textContent = o2 + ' %';
  const fill = $('o2fill'); fill.style.width = o2 + '%';
  fill.style.backgroundColor = o2 < 75 ? 'var(--crit)' : o2 < 85 ? 'var(--warn)' : 'var(--good)';

  for (let i = 0; i < 2; i++) {
    const el = $('dose' + (i + 1)), used = S.doses.length > i;
    el.className = 'dose' + (used ? ' used' : '');
    el.innerHTML = `<svg viewBox="0 0 12 24"><rect x="1.5" y="8" width="9" height="15" rx="2.5" fill="#f4f4f2" stroke="#c8312b" stroke-width="1.4"/><rect x="4" y="1" width="4" height="8" rx="2" fill="#9aa3b5"/></svg>Dosis ${i + 1}`;
  }

  if (has3D) Scene3D.update({
    pose: poseName(d), anim: extra.anim, rr: S.arrest ? 0 : d.rr, arrest: S.arrest,
    cyan: Math.max(0, Math.min(1, (92 - S.o2) / 42)), cons: d.cons, vomit: S.vomitAt !== null && S.t - S.vomitAt < 600,
    phone: S.called911 !== null, dosesUsed: S.doses.length, pupil: d.pupil, agit: extra.agit / 100, emocion: extra.emocion,
  });
  $('alarm').classList.toggle('on', S.arrest);
  const doing = $('doing'); doing.hidden = !DOING[extra.anim]; doing.textContent = DOING[extra.anim] || '';

  if (cfg.showO2 && S.hist.length !== lastHist) { lastHist = S.hist.length; drawLive(); }

  const lock = busy || modalOpen || S.ended;
  document.querySelectorAll('.act').forEach((b) => (b.disabled = lock));
  if (!lock) { $('act-call').disabled = S.called911 !== null; $('act-nalox').disabled = S.doses.length >= 2; }
}

// ---------- Gráficas ----------
function chartEvents(withEnd) {
  const ev = [];
  if (S.called911 !== null) ev.push({ t: S.called911, label: '9-1-1', color: 'var(--navy)' });
  S.doses.forEach((d, i) => ev.push({ t: d.t, label: 'Narcan ' + (i + 1), color: '#c99a1c' }));
  if (S.arrestAt !== null && S.arrestAt > 0) ev.push({ t: S.arrestAt, label: 'Paro', color: 'var(--crit)' });
  if (cfg.caseId === 'tardio' && S.arrestAt === 0) ev.push({ t: 0, label: 'Paro', color: 'var(--crit)' });
  if (S.rosc !== null) ev.push({ t: S.rosc, label: 'Pulso', color: 'var(--good)' });
  if (withEnd && endReason === 'ems') ev.push({ t: S.t, label: 'Ambulancia', color: 'var(--good)' });
  return ev.sort((a, b) => a.t - b.t);
}
function series(i) { return S.hist.map((h) => [h[0], h[3] && i === 2 ? 0 : h[i]]); }
function drawLive() {
  const ev = chartEvents(false), tEnd = Math.max(S.t, 240);
  drawChart($('ch-o2'), { data: series(1), yMax: 100, yTicks: [0, 50, 85], band: [0, 85], bandColor: 'var(--crit-soft)', h: 118, events: ev, labels: true, tEnd, fmtV: (v) => v + ' %' });
  drawChart($('ch-rr'), { data: series(2), yMax: 20, yTicks: [0, 10, 20], band: [12, 20], bandColor: 'var(--good-soft)', h: 92, events: ev, labels: false, tEnd, fmtV: (v) => v + ' por min' });
}

// ---------- Avance del tiempo ----------
function run(sec, mode, done) {
  busy = true; extra.anim = mode; render();
  const frames = Math.max(1, Math.min(26, Math.ceil(sec / 4)));
  const chunk = Math.ceil(sec / frames);
  let spent = 0;
  const prog = $('prog');
  const tick = () => {
    const n = Math.min(chunk, sec - spent);
    const ev = advance(S, n, mode);
    spent += n;
    prog.style.width = Math.round((spent / sec) * 100) + '%';
    render();
    if (ev.length || spent >= sec) {
      busy = false; extra.anim = 'none'; prog.style.width = '0';
      if (done) done();
      handleEvents(ev);
      render();
    } else setTimeout(tick, mode === 'none' ? 45 : 70);
  };
  setTimeout(tick, 30);
}
function rtTick() {
  if (!S || S.ended || busy || modalOpen) return;
  handleEvents(advance(S, 1, 'none'));
  render();
}

function doAction(id) {
  if (!S || S.ended || busy || modalOpen) return;
  const d = derived(S);
  const first = (key) => !timeline.some((x) => x.id === key);
  const tl = (label, verdict, note) => timeline.push({ t: S.t, id, label, verdict, note: note || '' });
  switch (id) {
    case 'resp':
      known.resp = true;
      say(`Le gritas su nombre y le frotas el esternón con los nudillos. ${respText(d).t}.`);
      tl('Verificaste si respondía', first('resp') ? 'good' : 'info');
      run(10, 'none'); break;
    case 'pupils': {
      known.pupils = true;
      const p = pupilText(d);
      say(`Le abres un párpado con el pulgar. Pupilas: ${p.t.toLowerCase()}.`);
      tl('Le miraste las pupilas', 'good');
      if (has3D) { setCam('face'); Scene3D.checkPupils(); }
      run(5, 'none'); break;
    }
    case 'breath':
      known.breath = true;
      say(`Acercas la cara a su boca y miras el pecho durante 10 segundos. ${breathingText(d).t}. ${soundText(d).t}.`);
      tl('Revisaste la respiración', 'good');
      run(10, 'none'); break;
    case 'call': {
      S.called911 = S.t;
      say('Llamas al 9-1-1 y pones el teléfono en altavoz. Das la dirección y dices: "Una persona no responde y casi no respira". La operadora te dice que la ambulancia va en camino y que no la dejes sola.');
      const late = S.t > 120;
      tl('Llamaste al 9-1-1', late ? 'warn' : 'good', late ? 'Lo ideal es llamar desde el principio.' : '');
      run(20, 'none'); break;
    }
    case 'airway':
      if (S.arrest) {
        S.position = 'espalda'; S.airwayOpen = true;
        say('La pones boca arriba y le subes la barbilla. La vía aérea está abierta, pero no respira: necesita RCP.', 'crit');
        tl('Abriste las vías aéreas', 'info', 'Sin respiración, el siguiente paso es la RCP.');
        run(8, 'none'); break;
      }
      S.position = 'espalda'; S.airwayOpen = true;
      say(d.rr >= 1 ? 'La pones boca arriba, le inclinas la cabeza hacia atrás y le subes la barbilla. El ronquido baja y el aire entra mejor.' : 'La pones boca arriba y le subes la barbilla para abrir la vía aérea.');
      tl('Abriste las vías aéreas', 'good');
      run(10, 'none'); break;
    case 'nalox':
      if (S.doses.length >= 2) return;
      if (S.doses.length === 0) openNarcanTask(); else giveDose(1, 0, []);
      break;
    case 'breaths':
      if (!S.arrest && d.cons >= 2) {
        say('La persona respira por su cuenta y reacciona. No necesita respiraciones de rescate.');
        tl('Intentaste dar respiraciones a alguien que respiraba', 'info'); run(5, 'none'); return;
      }
      S.position = 'espalda'; S.airwayOpen = true; known.breath = true;
      if (S.arrest) {
        say('Le das respiraciones. El pecho sube, pero su corazón no está bombeando: sin compresiones el oxígeno no llega al cerebro.', 'crit');
        tl('Diste solo respiraciones de rescate', 'bad', 'Si no respira o solo jadea, hace falta RCP con compresiones.');
      } else {
        say('Le subes la barbilla, le tapas la nariz y le das una respiración cada 5 segundos. Ves que el pecho sube.');
        tl('Diste respiraciones de rescate (1 min)', 'good');
      }
      run(60, 'breaths'); break;
    case 'cpr':
      if (!S.arrest && d.cons >= 2) {
        say('La persona respira y reacciona. No necesita RCP.');
        tl('Intentaste RCP en alguien que respiraba', 'info'); run(5, 'none'); return;
      }
      S.position = 'espalda'; S.airwayOpen = true; known.breath = true;
      say('La pones boca arriba en el piso y empiezas la RCP: 30 compresiones fuertes y rápidas en el centro del pecho y 2 respiraciones, sin parar.');
      tl('Hiciste RCP (2 min)', S.arrest ? 'good' : 'info', S.arrest ? '' : 'Respiraba lento: bastaban respiraciones de rescate, pero ante la duda la RCP es aceptable.');
      run(120, 'cpr'); break;
    case 'lado':
      if (S.arrest) {
        say('La pones de lado, pero no respira. De lado no se le puede dar RCP.', 'crit');
        tl('La pusiste de lado sin que respirara', 'bad', 'La posición de rescate es para quien respira por su cuenta.');
        run(10, 'none'); return;
      }
      S.position = 'lado';
      say('La giras de lado, con la rodilla de arriba doblada y la mano bajo la mejilla. Así la vía aérea queda abierta y no se ahoga si vomita.');
      tl('La pusiste en posición de rescate', d.rr >= 6 ? 'good' : 'warn', d.rr >= 6 ? '' : 'Todavía respiraba muy poco: primero necesitaba naloxona y respiraciones de rescate.');
      run(15, 'none'); break;
    case 'observe': {
      let verdict = 'good', note = '';
      if (S.arrest) { verdict = 'bad'; note = 'No respiraba: necesitaba RCP.'; }
      else if (d.rr < 8 && d.cons <= 1) { verdict = 'bad'; note = 'Respiraba muy poco y nadie la ayudaba a respirar.'; }
      const secs = (!S.arrest && d.cons === 3) ? 120 : 60;
      say(S.arrest ? 'Esperas, pero la persona no se mueve ni respira.' : 'Te quedas a su lado y vigilas su respiración.', S.arrest ? 'crit' : 'info');
      tl(`Te quedaste vigilándola (${secs / 60} min)`, verdict, note);
      run(secs, 'none'); break;
    }
    case 'water':
      S.myths++;
      say('Le echas agua fría. No reacciona, y ahora está mojada y fría. El agua no revierte una sobredosis y puede hacer que se ahogue.', 'crit');
      tl('Le echaste agua fría', 'bad', 'Es un mito: se pierde tiempo y puede causar hipotermia o ahogamiento.');
      run(45, 'none'); break;
    case 'sleep':
      S.myths++;
      say('Decides dejarla "dormir la nota". Pasan dos minutos y el ronquido es cada vez más lento.', 'crit');
      tl('La dejaste "dormir la nota"', 'bad', 'Roncar o no despertar es una emergencia, no un sueño profundo.');
      run(120, 'none'); break;
    case 'leave': {
      tl('Te fuiste del lugar', 'bad');
      S.left = true;
      let ev = [];
      while (!ev.some((e) => ['death', 'timeout', 'ems'].includes(e))) ev = advance(S, 30, 'none');
      finish('leave'); break;
    }
  }
}

function giveDose(f, extraSec, notes) {
  const d = derived(S);
  const n = S.doses.length + 1;
  let verdict = f >= 1 ? 'good' : f > 0 ? 'warn' : 'bad', note = notes.join(' ');
  if (d.cons === 3) { verdict = 'bad'; note = 'Ya estaba despierta: otra dosis solo empeora la abstinencia.'; extra.extraDoseAwake = true; }
  else if (n === 2 && S.t - doseT(0) < 170) { verdict = 'warn'; note = (note + ' La guía del Departamento es esperar 3 minutos entre dosis.').trim(); extra.earlyDose = true; }
  if (S.arrest && !note) note = 'Si hay otra persona, que dé el Narcan mientras tú sigues la RCP.';
  S.doses.push({ t: S.t, f });
  if (f === 0) say('El spray se perdió en el aire. Ese dispositivo ya no sirve: cada uno tiene una sola dosis.', 'crit');
  else if (n === 1) say(f < 1 ? 'Le das Narcan, pero no entró toda la dosis en una sola fosa nasal. Tarda de 2 a 3 minutos en hacer efecto.' : 'Le das 4 mg de Narcan en una fosa nasal. Tarda de 2 a 3 minutos en hacer efecto.');
  else say('Le das la segunda dosis en la otra fosa nasal. Ya no te quedan más.');
  timeline.push({ t: S.t, id: 'nalox', label: f === 0 ? 'Perdiste una dosis de Narcan' : `Diste la dosis ${n} de Narcan`, verdict, note });
  run(15 + extraSec, 'none');
}

// ---------- Administración de Narcan paso a paso ----------
function openNarcanTask() {
  const st = { i: 0, f: 1, sec: 0, notes: [], wasted: false };
  const draw = (fb) => {
    const step = NARC_STEPS[st.i];
    openModal(`<span class="eyebrow">Administrar naloxona · paso ${st.i + 1} de 3</span>
      <div class="steps">${NARC_STEPS.map((_, k) => `<i class="${k <= st.i ? 'on' : ''}"></i>`).join('')}</div>
      <h2>${step.q}</h2>
      ${fb ? `<div class="feedback ${fb.c}">${fb.t}</div><div class="opts"><button class="btn primary" id="nx">${fb.end ? 'Continuar' : 'Siguiente paso'}</button></div>`
        : `<div class="opts">${step.o.map((o, k) => `<button class="btn" data-k="${k}">${o.t}</button>`).join('')}</div>`}`);
    if (fb) {
      $('nx').onclick = () => {
        if (fb.end) { closeModal(); giveDose(st.wasted ? 0 : st.f, st.sec, st.notes); }
        else { st.i++; draw(); }
      };
      return;
    }
    $('modal-card').querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => {
      const o = step.o[+b.dataset.k];
      if (o.sec) st.sec += o.sec;
      if (o.f) st.f = Math.min(st.f, o.f);
      if (!o.ok) { st.notes.push(o.fb); extra.narcErrors.push(o.t); }
      if (o.wasted) st.wasted = true;
      const end = st.wasted || st.i === NARC_STEPS.length - 1;
      draw({ t: o.fb, c: o.ok ? 'ok' : o.wasted ? 'no' : 'mid', end });
    }));
  };
  draw();
}

function handleEvents(ev) {
  for (const e of ev) {
    if (S.ended) return;
    if (e === 'arrest') { say('La persona deja de respirar. Solo jadea de vez en cuando y no se mueve. Su corazón se detuvo.', 'crit'); known.breath = true; }
    else if (e === 'rosc') say('Con la RCP y la naloxona vuelve a tener pulso y empieza a respirar por su cuenta, todavía lento. Sigue sin despertar.');
    else if (e === 'vomit') {
      if (S.position === 'lado') { S.vomitHandled = true; say('Vomita. Como está de lado, el vómito sale de la boca y no se ahoga.'); }
      else openVomit();
    }
    else if (e === 'awake') openAwake();
    else if (e === 'ems') finish('ems');
    else if (e === 'death') finish('death');
    else if (e === 'timeout') finish('timeout');
  }
}

// ---------- Diálogos ----------
function openModal(html, crit) {
  modalOpen = true;
  const card = $('modal-card'); card.className = 'card' + (crit ? ' crit' : ''); card.innerHTML = html;
  $('modal').hidden = false; render();
  const b = card.querySelector('button'); if (b) b.focus();
}
function closeModal() { modalOpen = false; $('modal').hidden = true; render(); }

function openVomit() {
  openModal(`<span class="eyebrow">Al ${fmt(S.t)}</span><h2>Está vomitando</h2>
    <p>La naloxona empieza a hacer efecto y la persona vomita mientras sigue boca arriba y medio inconsciente.</p>
    <div class="opts"><button class="btn" id="v1">Ponerla de lado y limpiarle la boca</button><button class="btn" id="v2">Seguir con lo que estabas haciendo</button></div>`, true);
  $('v1').onclick = () => {
    S.position = 'lado'; S.vomitHandled = true;
    timeline.push({ t: S.t, id: 'vomit', label: 'La viraste de lado cuando vomitó', verdict: 'good' });
    say('La viras de lado y le limpias la boca. Vuelve a respirar sin gorgoteo.');
    closeModal(); run(10, 'none');
  };
  $('v2').onclick = () => {
    S.aspirated = true; S.damage += 28; S.o2 = Math.max(10, S.o2 - 14);
    timeline.push({ t: S.t, id: 'vomit', label: 'Siguió boca arriba mientras vomitaba', verdict: 'bad', note: 'El vómito pasó a los pulmones (broncoaspiración).' });
    say('El vómito se le va a los pulmones. Tose, se ahoga y le baja el oxígeno.', 'crit');
    closeModal();
  };
}
// Conversación para calmar a la persona cuando despierta (contenido y reglas en DESPERTAR, content.js).
// La agitación (0 a 100) también mueve la escena 3D: con más agitación, la persona niega, mira a los lados,
// se mece y tiembla más (conducta al azar en scene.js).
const perfilDe = (id) => DESPERTAR[CASE_INFO[id].despertar] || DESPERTAR.nota;
function openAwake() {
  const P = perfilDe(cfg.caseId);
  // ?emocion=asco en la dirección fija la reacción (capturas, talleres), como ?persona= fija la persona.
  const fijas = P.variantes.filter((w) => w.emocion === new URLSearchParams(location.search).get('emocion'));
  const opciones = fijas.length ? fijas : P.variantes;
  const v = opciones[Math.floor(Math.random() * opciones.length)];
  const x = P.lo === 'la' ? 'a' : 'o', el = P.lo === 'la' ? 'ella' : 'él';
  const cv = { i: 0, orden: [] };
  extra.emocion = v.emocion;
  const setAgit = (a) => { extra.agit = Math.max(0, Math.min(100, a)); render(); };
  setAgit(v.agit);
  const nivel = () => extra.agit >= 70 ? `Muy alterad${x}` : extra.agit >= 40 ? `Alterad${x}` : `Más tranquil${x}`;
  const texto = (o) => (o.accion === 'cancelar' && S.called911 === null ? '"Bueno, si usted no quiere, no llamamos a nadie."' : o.t);
  const mezclar = (a) => a.map((o) => [Math.random(), o]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);

  const terminar = (fin, nota) => {
    extra.conv = fin;
    closeModal();
    if (fin === 'calma') {
      extra.emocion = 'gratitud'; render();
      timeline.push({ t: S.t, id: 'awake', label: `${P.lo === 'la' ? 'La' : 'Lo'} calmaste y se quedó contigo`, verdict: 'good' });
      say(cv.cancelo && P.fin.calmaSinAmbulancia ? P.fin.calmaSinAmbulancia : P.fin.calma + (S.called911 === null ? ' Todavía nadie ha llamado al 9-1-1.' : ''));
    } else if (fin === 'malaGana') {
      timeline.push({ t: S.t, id: 'awake', label: `Se quedó, pero seguía alterad${x}`, verdict: 'warn', note: 'Hablar bajo, explicar qué pasó y no regañar ayuda a que se calme.' });
      say(P.fin.malaGana + (S.called911 === null ? ' Todavía nadie ha llamado al 9-1-1.' : ''));
    } else if (fin === 'seVa') {
      extra.seFue = true;
      timeline.push({ t: S.t, id: 'awake', label: `Se fue alterad${x}`, verdict: 'bad', note: 'Regañar, amenazar o sujetar sube el enojo. Explicar con calma y acompañar ayuda a que se quede.' });
      say(P.fin.seVa, 'crit');
      finish('letgo');
    } else {
      extra.letGo = true;
      timeline.push({ t: S.t, id: 'awake', label: `No te quedaste con ${el}`, verdict: 'bad', note: nota });
      finish('letgo');
    }
  };

  const responder = (o) => {
    if (o.ok === 'no') {
      extra.convMalas = (extra.convMalas || 0) + 1;
      if (!o.accion) timeline.push({ t: S.t, id: 'awake', label: 'Al despertar: ' + texto(o), verdict: 'bad', note: o.fb });
    }
    if (o.accion === 'dosis') {
      extra.extraDoseAwake = true; S.doses.push({ t: S.t, f: 1 });
      timeline.push({ t: S.t, id: 'nalox', label: 'Le diste otra dosis estando despiert' + x, verdict: 'bad', note: 'No hacía falta: solo empeora la abstinencia.' });
      say(`Le das otra dosis. Se pone más agitad${x}, vomita y tiembla más. No hacía falta: ya respiraba bien.`, 'crit');
    }
    if (o.accion === 'cancelar') {
      cv.cancelo = true;
      if (S.called911 !== null) { S.called911 = null; say('Llamas al 9-1-1 y cancelas la ambulancia.', 'crit'); }
      timeline.push({ t: S.t, id: 'call', label: 'Aceptaste que no llegara la ambulancia', verdict: 'bad', note: o.fb });
    }
    setAgit(extra.agit + o.d);
    const ultimo = cv.i === P.turnos.length - 1;
    // Se va si la agitación llega al máximo, pero no por una sola respuesta: desde el segundo turno.
    const seVa = extra.agit >= 100 && cv.i >= 1 && o.accion !== 'irse';
    const next = o.accion === 'irse' ? () => terminar('dejar', o.fb)
      : seVa ? () => terminar('seVa')
      : ultimo ? () => terminar(extra.agit <= 35 ? 'calma' : 'malaGana')
      : () => { cv.i++; draw(); };
    draw({ c: o.ok, t: o.fb, aviso: seVa ? P.fin.seVa : '', next });
  };

  const draw = (fb) => {
    const T = P.turnos[cv.i];
    if (!fb) cv.orden = mezclar(T.o.filter((o) => o.accion !== 'dosis' || S.doses.length < 2));
    const linea = cv.i === 0 ? v.dice : extra.agit >= 60 ? T.alta : T.baja;
    openModal(`<span class="eyebrow">Al ${fmt(S.t)} · Despertó · ${cv.i + 1} de ${P.turnos.length}</span>
      <h2>${cv.i === 0 ? 'Despertó' : 'Sigues hablando con ' + el}</h2>
      ${cv.i === 0 ? `<p>${v.escena}</p>` : ''}
      <p class="dice">${linea}</p>
      <div class="agit" role="meter" aria-label="Agitación" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(extra.agit)}" aria-valuetext="${nivel()}">
        <span>Agitación</span><span class="bar"><i class="${extra.agit >= 70 ? 'alta' : extra.agit < 40 ? 'baja' : ''}" style="width:${extra.agit}%"></i></span><b>${nivel()}</b></div>
      ${fb ? `<div class="feedback ${fb.c}">${fb.t}</div>${fb.aviso ? `<p class="dice">${fb.aviso}</p>` : ''}
        <div class="opts"><button class="btn primary" id="cv-next">Seguir</button></div>`
      : `<div class="opts">${cv.orden.map((o, k) => `<button class="btn" data-k="${k}">${texto(o)}</button>`).join('')}</div>
        ${S.called911 === null ? '<button class="btn ghost" id="cv-911">Llamar al 9-1-1 en altavoz sin dejar de hablarle</button>' : ''}`}`, cv.i === 0 && !fb && extra.agit >= 70);
    if (fb) { $('cv-next').onclick = fb.next; return; }
    $('modal-card').querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => responder(cv.orden[+b.dataset.k])));
    if ($('cv-911')) $('cv-911').onclick = () => {
      S.called911 = S.t;
      timeline.push({ t: S.t, id: 'call', label: 'Llamaste al 9-1-1 después de que despertó', verdict: 'warn', note: LLAMAR.fb });
      say('Llamas al 9-1-1 en altavoz sin dejar de hablarle. La ambulancia va en camino.');
      setAgit(extra.agit + LLAMAR.d);
      draw();
    };
  };
  draw();
}

// ================= Resultado =================
function finish(reason) {
  if (S.ended) return;
  S.ended = true; endReason = reason; clearInterval(rtTimer); render();
  setTimeout(showResult, reason === 'ems' || reason === 'death' ? 1100 : 300);
}

function showResult() {
  let oc = outcome(S);
  if (endReason === 'letgo' && oc !== 'muerte') oc = 'riesgo';
  if (endReason === 'leave' && oc !== 'muerte' && S.awakeAt !== null && S.called911 === null) oc = 'riesgo';
  const c = CASE_INFO[cfg.caseId];
  const x = perfilDe(cfg.caseId).lo === 'la' ? 'a' : 'o';
  const tNal = S.doses.length ? doseT(0) : null;
  const vent = timeline.find((x) => x.id === 'breaths' || x.id === 'cpr');
  const tVent = vent ? vent.t : null;
  const tCpr = (timeline.find((x) => x.id === 'cpr') || { t: null }).t;

  const headline = { sobrevive: 'Sobrevivió', dano: 'Sobrevivió con posible daño cerebral', muerte: 'La persona murió', riesgo: 'Sobrevivió por ahora, pero quedó en riesgo' }[oc];
  let story;
  if (oc === 'muerte') {
    if (endReason === 'leave') story = 'Te fuiste y nadie más llegó a ayudar. Sin oxígeno, su corazón se detuvo. La Ley 35 de Puerto Rico protege a quien, de buena fe, administra naloxona para salvar una vida: llama al 9-1-1 y quédate.';
    else if (S.doses.length === 0 && !tVent) story = 'Nadie le dio naloxona ni la ayudó a respirar. Una sobredosis de opioides apaga la respiración: sin oxígeno, el cerebro se daña en minutos y el corazón termina por detenerse.';
    else if (S.arrest && S.arrestNoCpr > 60) story = 'Su corazón se detuvo y pasó demasiado tiempo sin compresiones. Cuando alguien no respira o solo jadea, la RCP es lo único que mueve la sangre hasta que llega la ambulancia.';
    else story = 'Pasó demasiado tiempo con muy poco oxígeno. Cada minuto cuenta: llamar al 9-1-1, abrir la vía aérea, dar naloxona y ayudar a respirar desde el principio cambia el resultado.';
  } else if (oc === 'dano') story = 'La ambulancia llegó y la persona vive, pero estuvo varios minutos con muy poco oxígeno. Puede quedar con problemas de memoria, movimiento o habla. Actuar más rápido en los primeros minutos reduce ese riesgo.';
  else if (oc === 'riesgo') story = extra.seFue
    ? `Se fue alterad${x} antes de que l${x} revisaran. La naloxona dura de 30 a 90 minutos y lo que ${c.despertar === 'nota' ? 'usó' : 'tomó'} puede durar más: puede volver a dejar de respirar sin nadie cerca.`
    : endReason === 'letgo'
      ? (c.despertar === 'nota'
        ? 'Se fue solo. La naloxona dura de 30 a 90 minutos y el fentanilo puede durar más: puede volver a dejar de respirar en la calle, o si usa otra vez para quitarse la abstinencia, sin nadie cerca.'
        : `Quedó sin nadie que l${x} vigilara. La naloxona dura de 30 a 90 minutos y lo que tomó puede durar más: puede volver a dejar de respirar sin que nadie se dé cuenta.`)
      : 'Despertó, pero quedó sin compañía. Si la droga dura más que la naloxona, puede volver a caer sin que nadie lo vea.';
  else story = S.called911 !== null
    ? 'Llegaron los paramédicos y la persona está viva y respirando. La llevarán al hospital para vigilarla, porque la naloxona puede pasarse antes que la droga. Después, el Programa de Navegadores puede ayudarla a llegar a tratamiento.'
    : 'La persona sobrevivió, pero nadie llamó al 9-1-1. Debe evaluarla personal médico: la naloxona puede pasarse antes que la droga.';

  const check = [];
  const ck = (ok, title, note) => check.push({ ok, title, note });
  const triad = ['resp', 'pupils', 'breath'].filter((k) => timeline.some((x) => x.id === k)).length;
  ck(triad === 3 ? 'ok' : triad ? 'mid' : 'no', 'Identificar la tríada', triad === 3 ? 'Revisaste respuesta, pupilas y respiración.' : `Revisaste ${triad} de 3 signos (respuesta, pupilas, respiración).`);
  ck(S.called911 !== null ? (S.called911 <= 120 ? 'ok' : 'mid') : 'no', 'Llamar al 9-1-1', S.called911 !== null ? `Llamaste al ${fmt(S.called911)}.` : 'Nadie llamó. Sin ambulancia, todo depende de ti.');
  const airwayDone = timeline.some((x) => ['airway', 'breaths', 'cpr', 'lado'].includes(x.id));
  ck(airwayDone ? 'ok' : 'no', 'Abrir las vías aéreas', airwayDone ? 'Subiste la barbilla o la pusiste en posición de rescate.' : 'Boca arriba y sin subir la barbilla, la lengua bloquea el paso del aire.');
  const goodDose = S.doses.find((d) => d.f > 0);
  ck(goodDose ? (goodDose.t <= 120 && !extra.narcErrors.length ? 'ok' : 'mid') : 'no', 'Dar naloxona correctamente',
    goodDose ? (extra.narcErrors.length ? `Primera dosis al ${fmt(goodDose.t)}, con errores en la técnica.` : `Primera dosis al ${fmt(goodDose.t)}, con buena técnica.`) : 'No recibió naloxona.');
  if (cfg.caseId === 'tardio') ck(tCpr !== null ? (tCpr <= 30 ? 'ok' : 'mid') : 'no', 'Empezar la RCP de inmediato', tCpr !== null ? `Empezaste al ${fmt(tCpr)}.` : 'No hubo RCP. Jadear no es respirar.');
  else ck(tVent !== null ? (tVent <= 120 ? 'ok' : 'mid') : 'no', 'Ayudarla a respirar', tVent !== null ? `Primeras respiraciones al ${fmt(tVent)}.` : 'Nadie le dio respiraciones mientras la naloxona hacía efecto.');
  if ((S.vomitAt !== null || cfg.caseId === 'xilazina' || S.rosc !== null) && oc !== 'muerte')
    ck(S.aspirated ? 'no' : (S.position === 'lado' || S.vomitHandled ? 'ok' : 'mid'), 'Posición de rescate',
      S.aspirated ? 'Vomitó boca arriba y se broncoaspiró.' : (S.position === 'lado' || S.vomitHandled ? 'Quedó protegida si vomitaba.' : 'Quedó boca arriba; si vomita se puede ahogar.'));
  if (extra.conv && extra.conv !== 'dejar') ck(extra.conv === 'calma' && extra.convMalas ? 'mid' : { calma: 'ok', malaGana: 'mid', seVa: 'no' }[extra.conv], `Calmarl${x} al despertar`,
    { calma: extra.convMalas ? 'Se calmó y se quedó contigo, pero alguna respuesta no fue segura o no ayudó. Revísala en tus decisiones.' : 'Hablaste con calma, explicaste qué pasó y se quedó contigo.', malaGana: 'Se quedó, pero seguía alterad' + x + '. Evita regañar, amenazar o dar órdenes.', seVa: 'Se fue alterad' + x + '. Explicar con calma y acompañar ayuda a que se quede.' }[extra.conv]);
  ck(extra.letGo || S.left ? 'no' : extra.seFue ? 'mid' : 'ok', `No dejarl${x} sol${x}`,
    extra.letGo ? `Dejaste que se quedara sin compañía.` : S.left ? 'Te fuiste del lugar.' : extra.seFue ? 'Te quedaste, pero se fue.' : 'Te quedaste hasta el final.');
  if (S.myths > 0) ck('no', 'Evitar los mitos', 'El agua fría o dejarla dormir solo hacen perder tiempo.');
  if (extra.earlyDose) ck('mid', 'Esperar 3 minutos entre dosis', 'Diste la segunda dosis demasiado pronto.');

  const metric = (lbl, t) => `<div class="metric"><span class="lbl">${lbl}</span><span class="val ${t === null ? 'none' : ''}">${t === null ? 'No ocurrió' : fmt(t)}</span></div>`;
  const tl = timeline.slice().sort((a, b) => a.t - b.t);

  $('screen-result').innerHTML = `
    <span class="eyebrow">${c.tag} · ${c.title}</span>
    <div class="verdict ${oc}"><h2>${headline}</h2><p>${story}</p></div>
    <div class="metrics">
      ${metric('Llamada al 9-1-1', S.called911)}
      ${metric('Primera dosis de Narcan', tNal)}
      ${metric(cfg.caseId === 'tardio' ? 'Inicio de la RCP' : 'Primeras respiraciones', cfg.caseId === 'tardio' ? tCpr : tVent)}
      <div class="metric"><span class="lbl">Tiempo con oxígeno bajo 85 %</span><span class="val">${fmt(S.critSeconds)}</span></div>
    </div>
    <div class="panel">
      <h3>Lo que pasó en su cuerpo</h3>
      <div class="charts">
        <div class="chart"><div class="ttl"><b>Oxígeno en sangre (%)</b><span>Zona de peligro bajo 85 %</span></div><svg id="r-o2"></svg></div>
        <div class="chart"><div class="ttl"><b>Respiraciones por minuto</b><span>Normal: 12 a 20</span></div><svg id="r-rr"></svg></div>
      </div>
      <p class="note">Las líneas punteadas marcan tus decisiones clave. Pasa el cursor sobre la gráfica para ver cada momento.</p>
    </div>
    <div class="two">
      <div class="panel"><h3>Lo esencial</h3>
        <ul class="checklist">${check.map((x) => `<li><span class="mark ${x.ok}" aria-label="${x.ok === 'ok' ? 'Bien' : x.ok === 'mid' ? 'Mejorable' : 'Faltó'}">${x.ok === 'ok' ? '✓' : x.ok === 'mid' ? '!' : '✕'}</span><span><b>${x.title}</b><small>${x.note}</small></span></li>`).join('')}</ul>
      </div>
      <div class="panel"><h3>Tus decisiones</h3>
        <ul class="timeline">${tl.map((x) => `<li class="${x.verdict}"><span class="t">${fmt(x.t)}</span><span>${esc(x.label)}${x.note ? `<small>${esc(x.note)}</small>` : ''}</span></li>`).join('') || '<li><span class="t">—</span><span>No tomaste ninguna acción.</span></li>'}</ul>
      </div>
    </div>
    <div class="panel"><h3>Para recordar en este caso</h3><ul class="lessons">${c.lessons.map((l) => `<li>${l}</li>`).join('')}</ul></div>
    <div class="panel">
      <h3>Cómo administrar naloxona · Departamento de Salud</h3>
      <ol class="proto">
        <li><b>Llama al 9-1-1</b>y quédate junto a la persona hasta que llegue la asistencia médica.</li>
        <li><b>Identifica la tríada:</b>pupilas contraídas, problemas para respirar y no responde.</li>
        <li><b>Boca arriba y vía aérea abierta:</b>sube la barbilla. Comienza la RCP si es necesaria.</li>
        <li><b>Sostén el dispositivo:</b>pulgar en el émbolo; índice y dedo del corazón a cada lado de la boquilla. No lo pruebes ni lo batas.</li>
        <li><b>Administra:</b>introduce la boquilla en una fosa nasal hasta que tus dedos rocen la nariz y presiona el émbolo rápido y firme.</li>
        <li><b>Espera 3 minutos</b>antes de dar otra dosis, si hace falta. Pon a la persona en posición de rescate y no la dejes sola.</li>
      </ol>
      <p class="law"><b>Ley 35 de Puerto Rico:</b> protege a todas las personas que, de buena fe, administren naloxona para salvar la vida de otra persona.</p>
    </div>
    <div class="division">${DIVISION_HTML}</div>
    <div class="row"><button class="btn primary" id="again">Repetir este caso</button><button class="btn" id="other">Escoger otro caso</button></div>`;
  $('again').onclick = () => startSim();
  $('other').onclick = () => { buildIntro(); show('intro'); };
  show('result');
  const ev = chartEvents(true);
  drawChart($('r-o2'), { data: series(1), yMax: 100, yTicks: [0, 50, 85], band: [0, 85], bandColor: 'var(--crit-soft)', h: 190, events: ev, labels: true, tEnd: S.t, hover: true, fmtV: (v) => v + ' % de oxígeno' });
  drawChart($('r-rr'), { data: series(2), yMax: 20, yTicks: [0, 10, 20], band: [12, 20], bandColor: 'var(--good-soft)', h: 130, events: ev, labels: false, tEnd: S.t, hover: true, fmtV: (v) => v + ' respiraciones por min' });
}
````

---

## Archivo: `src/util.js`

````js
// Utilidades del DOM y de formato.
const $ = (id) => document.getElementById(id);
const fmt = (t) => String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export { $, fmt, esc };
````

---

## Archivo: `src/visual/naloxona3d.ts`

````ts
// Adaptador para la demostración 3D de la naloxona. Todavía no hay modelos GLB del dispositivo, la cabeza ni la
// mano, así que no se carga nada: la interfaz usa la secuencia ilustrada. Cuando existan, se agregan sus URLs en
// ASSET_NALOXONA (content/recursos.ts) y aquí se carga three.js de forma diferida, solo si hay WebGL.
import type { NaloxoneVisualAsset } from '../sim/tipos';

export interface Escena3DNaloxona {
  /** Lleva la boquilla a la fosa nasal (con ajuste automático cuando está cerca). */
  acercarBoquilla(): void;
  presionarEmbolo(): void;
  reiniciar(): void;
  /** Detiene el dibujo cuando la escena no se ve. */
  pausar(pausada: boolean): void;
  destruir(): void;
}

export function hayModelos3D(asset: NaloxoneVisualAsset): boolean {
  return Boolean(asset.deviceModelUrl);
}

export function hayWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Devuelve null mientras no haya modelos o WebGL: quien la llama muestra la secuencia ilustrada. */
export async function crearEscena3DNaloxona(_contenedor: HTMLElement, asset: NaloxoneVisualAsset): Promise<Escena3DNaloxona | null> {
  if (!hayModelos3D(asset) || !hayWebGL()) return null;
  // Pendiente (fase 3 o 4): import('three') diferido, cargar deviceModelUrl/headModelUrl/handModelUrl con
  // GLTFLoader + MeshoptDecoder, sin sombras en teléfonos y con requestAnimationFrame pausado fuera de vista.
  return null;
}
````

---

## Archivo: `tsconfig.json`

````json
{
  // TypeScript estricto para el simulador con árbol (src/sim, src/arbol, src/i18n, src/content, src/visual).
  // El código clásico en JavaScript (ui.js, scene.js, engine.js...) no se revisa todavía: allowJs deja que el
  // código nuevo lo importe, y engine.d.ts le da tipos al motor.
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "allowJs": true,
    "checkJs": false,
    "skipLibCheck": true,
    "noEmit": true,
    "types": ["vite/client"]
  },
  "include": ["src/**/*.ts", "src/**/*.tsx"]
}
````

---

## Archivo: `vite.arbol.config.js`

````js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Build de la prueba vertical del árbol de decisiones: dist-arbol/arbol.html, un solo archivo como el clásico.
// En la fase 4 se agrega el build de sitio estático (varios archivos, carga diferida) para enlace e iframe.
export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile()],
  build: { outDir: 'dist-arbol', emptyOutDir: true, rollupOptions: { input: 'arbol.html' } },
});
````

---

## Archivo: `vite.config.js`

````js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build` genera dist/index.html: un solo archivo con JS, CSS y logos embebidos,
// que se comparte y se abre con doble clic, sin servidor.
// En desarrollo (`npm run dev`) también se sirve /arbol.html, la prueba vertical del árbol de decisiones;
// su build va aparte (`npm run build:arbol`, vite.arbol.config.js).
export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile()],
  build: { outDir: 'dist', emptyOutDir: true },
  test: { include: ['src/**/*.test.{js,ts,tsx}'] },
});
````

---

## Archivo: `vite.web.config.js`

````js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Build de sitio estático para publicar con un enlace o dentro de un iframe: `npm run build:web` → dist-web/.
// A diferencia de los builds de un solo archivo, aquí cada pieza va aparte y se carga cuando hace falta:
// React solo en arbol.html, three.js solo en index.html (simulador clásico) y cada modelo GLB solo cuando se
// escoge su caso. Las rutas son relativas (base './'): funciona en cualquier carpeta del servidor.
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
].join('; ');

const csp = {
  name: 'dspr-csp',
  apply: 'build',
  transformIndexHtml: (html) => html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${CSP}">`),
};

export default defineConfig({
  base: './',
  plugins: [react(), csp],
  build: {
    outDir: 'dist-web',
    emptyOutDir: true,
    // three.js solo ya pesa unos 700 KB sin comprimir (190 KB con gzip); solo lo carga el simulador clásico.
    chunkSizeWarningLimit: 800,
    rollupOptions: { input: { index: 'index.html', arbol: 'arbol.html' } },
  },
});
````

---

## Archivos binarios que no van aquí (30)

- `modelos/escenario_fentanilo.glb` (547 KB)
- `modelos/escenario_pastillas.glb` (962 KB)
- `modelos/escenario_tardio.glb` (1008 KB)
- `modelos/escenario_xilazina.glb` (501 KB)
- `modelos/objetos/cigs_packet_1.glb` (13 KB)
- `modelos/objetos/glass_bottle_1.glb` (21 KB)
- `modelos/objetos/pills_2_1.glb` (26 KB)
- `modelos/objetos/pills_3.glb` (26 KB)
- `modelos/objetos/pills_bottle_2.glb` (26 KB)
- `modelos/objetos/rubiks_cube_mx_1.glb` (10 KB)
- `modelos/objetos/syringe_mp_1.glb` (64 KB)
- `modelos/objetos/toilet_paper_roll_mp_1.glb` (220 KB)
- `modelos/objetos/toilet_plunger_mp_1.glb` (225 KB)
- `modelos/persona_a1.glb` (530 KB)
- `modelos/persona_a2.glb` (577 KB)
- `modelos/persona_h1.glb` (526 KB)
- `modelos/persona_h2.glb` (591 KB)
- `modelos/persona_h3.glb` (595 KB)
- `modelos/persona_m1.glb` (577 KB)
- `modelos/persona_m2.glb` (577 KB)
- `modelos/persona_v1.glb` (598 KB)
- `modelos/persona_v2.glb` (516 KB)
- `modelos/persona.glb` (200 KB)
- `modelos/preview.png` (444 KB)
- `src/assets/escena_fentanilo.webp` (10 KB)
- `src/assets/escena_pastillas.webp` (18 KB)
- `src/assets/escena_tardio.webp` (17 KB)
- `src/assets/escena_xilazina.webp` (40 KB)
- `src/assets/logo_blanco.webp` (34 KB)
- `src/assets/logo_color.webp` (43 KB)
