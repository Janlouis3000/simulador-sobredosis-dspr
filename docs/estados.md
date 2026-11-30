# Máquinas de estado del simulador

Mapa de los estados explícitos e implícitos del simulador: qué los cambia, qué pasa al entrar y salir, y qué pasa si algo falla, se cancela o tarda. Es documentación del código tal como está (noviembre de 2026). Las reglas clínicas viven en `src/engine.js` y en el árbol (`src/sim/arbol/arbol.ts`), y este documento no las cambia.

## 1. Simulador por pasos (`arbol.html`)

### 1.1 Pantallas (`src/arbol/App.tsx`, tipo `Pantalla`)

| Estado | Entra desde | Sale a | Notas |
|---|---|---|---|
| `menu` | inicio, `alMenu()` | `pregunta_tutorial` (Jugar, la primera vez), `escenarios` (Jugar, si ya vio o saltó el tutorial), `tutorial`, `controles`, `repaso` | Al abrir la página el foco no se mueve (ver CLAUDE.md, Edge en iframe). |
| `pregunta_tutorial` | `menu` | `tutorial`, `escenarios` | Solo mientras `tutorialVisto` es falso. |
| `tutorial` / `controles` | `menu`, `pregunta_tutorial` | `escenarios`, `controles`, `menu` | |
| `escenarios` | `menu`, `tutorial`, informe ("Escoger otro") | `modo` | Al tocar la tarjeta: `precargarEscena(motor)` empieza a bajar three y los modelos. |
| `modo` | `escenarios` | `sim` (`comenzar()`), `escenarios` | `comenzar()` crea la partida y sube `intento` (la `key` de `Simulacion`, así un reinicio monta todo de cero). |
| `sim` sin terminar | `modo`, informe ("Repetir") | `sim` terminada, `menu` | Renderiza `Simulacion`. |
| `sim` terminada | `partida.terminada` | `sim` (Repetir), `escenarios`, `repaso` | Renderiza `Informe`. Al entrar registra el desenlace en la analítica (desactivada por omisión). |
| `repaso` | `menu`, informe | `sim` si hay partida (vuelve al informe), si no `menu` | `DemoNaloxona`. |

El foco va al título de cada pantalla menos en `sim` y `repaso`, que ponen el foco ellos mismos. No hay transiciones imposibles: cada botón lleva a un estado con sus datos listos (`sim` siempre tiene `partida`).

### 1.2 Partida (`src/sim/interprete.ts`)

`Partida` es inmutable: cada transición (`elegir`, `practicarNaloxona`, `responderDialogo`, `seguirDialogo`, `llamarEnDialogo`, `avanzarInformacion`, `marcarDemoVista`) clona y devuelve otra.

- **Nodo actual** (`p.nodo`). `irA()` resuelve en cadena, como máximo 20 vueltas: los nodos `omitirSi` (paso ya hecho) y las evaluaciones (`assessment`), que se deciden con el motor. Se detiene en el primer nodo que la persona tiene que contestar. Si una evaluación no tiene ruta para su clasificación, lanza un error, y `validateDecisionTree` lo detecta antes de arrancar.
- **Eventos del motor.** `advance()` devuelve los eventos de un segundo, y `eventoPrincipal()` escoge el que termina el caso (`ems`, `death`, `timeout`) antes que los demás (`arrest`, `rosc`, `vomit`, `awake`). `continuar()` salta al nodo de interrupción de ese evento.
  - Vómito estando de lado: se resuelve solo y sigue al destino normal.
- **Fin**: un nodo `outcome` pone `terminada = true` y `fin` (`ems`, `muerte`, `tiempo` o el que ya tenía).
- **Diálogo al despertar**: `p.dialogo` se crea al entrar a un nodo `dialogue` y avanza con `responderDialogo` y `seguirDialogo`.
- **Pendiente conocido, sin cambiar** (ver CLAUDE.md, hallazgos de la auditoría): si una dosis se desperdicia y queda otro dispositivo, `practicarNaloxona` devuelve la partida sin correr el motor. Los segundos de esa práctica (`sec`) no pasan en el reloj. Corregirlo cambia tiempos y desenlaces, así que necesita una decisión clínica.

### 1.3 Pantalla de la simulación (`src/arbol/componentes/Simulacion.tsx`)

- `resumen`: al pasar a una fase posterior (`faseMax`), muestra lo decidido en las fases que faltaba resumir (`resumidas`). Se cierra con "Continuar". Mientras está abierto, las opciones del paso no se ven.
- `anim`: la acción que se está viendo (RCP, respiraciones). Dura `VER_ACCION_MS` (6 s) y el temporizador se cancela al desmontar o con otra acción. No bloquea opciones: solo atenúa los iconos de la escena.
- `pupilas`: contador que sube con cada revisión de pupilas y acerca la cámara a la cara.
- `PracticaNaloxona`: `demo` (ver la demostración la primera vez), `resp` (respuestas escogidas) y `vista` (explicación a la vista en modo guiado).

### 1.4 Escena 3D del simulador por pasos (`src/arbol/componentes/Escena3D.tsx`)

```
            import('scene.js')             modelos listos / 12 s           0.4 s (0 con movimiento reducido)
 cargando ───────────────────▶ cargando ─────────────────────▶ saliendo ──────────────────────────────▶ lista
  (cortina)                  (lista = true:                  (fundido)                                 (iconos)
                             la escena dibuja tapada)
     │ sin WebGL o falla el import
     ▼
   fallo  →  el componente no se muestra; queda la lista de opciones
```

- `destapar()` corre **una sola vez** (`destapada`): lo que llegue primero, la espera máxima (`ESPERA_MAXIMA_MS`) o la promesa de `Scene3D.init`. Antes podía correr dos veces y dejar un segundo temporizador de fundido sin cancelar.
- Si falla el import o `init` lanza un error (sin WebGL), se cancela la espera y se pasa a `fallo`.
- Al desmontar (salir del caso o reiniciar): `vivo = false`, se cancelan los dos temporizadores y se llama `Scene3D.pausar()` (deja de dibujar).
- **Dosis vista** (`dosisVistas`): cuando `dosisAplicadas` (dosis que entraron, `f > 0`) sube y no hay movimiento reducido, se llama `darNaloxona()`. Una dosis perdida en el aire sube `dosesUsed` (el dispositivo deja de verse en el piso) pero no se anima. Si la dosis se dio mientras la escena aún cargaba, la animación se ve al quedar lista la escena, posiblemente todavía bajo la cortina. Es solo visual.

### 1.5 Demostración de la naloxona (`src/arbol/componentes/DemoNaloxona.tsx`)

- Estado `i` (paso), `voz` (narración) y `repeticion`.
- La narración lee el paso cuando `voz` está marcada. **Al desmarcarla se calla** lo que se estaba leyendo. **"Repetir"** vuelve al paso 1 y lo lee otra vez, aunque ya se estuviera en él (`repeticion`). Al desmontar se cancela la voz.
- Sin `speechSynthesis` (navegadores sin voz) los botones funcionan igual.

## 2. Escena 3D compartida (`src/scene.js`)

| Variable | Valores | Cambia con | Notas |
|---|---|---|---|
| `R` (renderer) | `null` → creado | primer `init()` | Las luces y la luz de entorno se crean una vez y pasan de un caso al siguiente. |
| bucle de dibujo | activo / pausado | `init()` lo activa; `pausar()` lo detiene | El árbol pausa al desmontar `Escena3D`; el clásico, al salir de la pantalla de simulación (`show()` en `ui.js`). |
| persona | maniquí (`buildPerson`) → GLB | `prepare()` empieza la carga; `init()` pone el GLB si ya está, si no el maniquí y lo cambia al llegar | Si el GLB no carga: `console.warn` y queda el maniquí (respaldo visible, no oculto). |
| manos de la RCP | simples (esferas y cápsulas) → `mano_rcp.glb` | `rescuerHands()` al armar cada persona: si el GLB ya cargó lo pone de una vez; si no, lo carga y lo pone al llegar (`compilarDespues`) | Si no carga: `console.warn` y quedan las simples. Solo se ven con `anim: 'cpr'`. |
| úlceras (caso 3) | sin / con (`SET.xilazina.ulceras`) | `buildPersonGLB` mide una vez por modelo (`medirUlceras`) | Si no se puede ubicar ninguna (modelo sin huesos de las piernas), la piel queda sin úlceras; el maniquí no las lleva. |
| `escenarioGLB` | `false` (procedural) → `true` (horneado) | carga de `escenario_<caso>.glb` | Al cambiar, el charco a la vista se vuelve a apoyar (`reapoyarCharco`). Si no carga: `console.warn` y queda el procedural. |
| `nalox` | `null` / `{ t0, dur 4.5 s, lado, vista, fijo }` | `darNaloxona()`; termina sola a `dur` | Al terminar, la cámara vuelve a la vista que había. `init()` la reinicia a `null`. |
| `arcada` | `null` / `{ t0, mira, vista, volvio }` | empieza cuando `state.vomit` y no hay `nalox`; se borra si `vomit` vuelve a falso | Secuencia de `ARCADA`: boca y saliva, charco a los 2.2 s, cámara de vuelta a los 3.8 s, boca cerrada a los 4.5 s. Espera a que termine la mano de la naloxona. |
| `camGoal` | `null` / `{ pos, target }` | `setView`, `darNaloxona`, `vistaBoca`; se borra al llegar o cuando la persona mueve la cámara | |
| `view` | `wide` / `face` | `setView()` | Solo cambia con `setView`; las vistas de la naloxona y de la boca usan `camGoal` y después vuelven a `view`. |
| `porCompilar` / `compilacion` | sin pendientes → por compilar → compilando → sin pendientes | `compilarDespues()` al poner escenario, persona, reloj, saliva o mano; `compilando()` en `loop` empieza `compileAsync` | Mientras compila no se dibuja (la cortina tapa el lienzo; en el clásico queda el último cuadro) y la página responde. Sin `KHR_parallel_shader_compile` se dibuja como antes. Si no termina en 15 s, se vuelve a dibujar igual. La promesa de `init()` espera a que termine (`compilado()`). |

Una dosis no puede empezar durante la arcada: en el árbol el vómito lleva a su propio nodo, y en el clásico abre un diálogo que bloquea las acciones.

## 3. Simulador clásico (`index.html` en el código, `clasico.html` en el sitio web; `src/ui.js`)

- **Pantallas**: `intro` → `sim` (`startSim`) → `result` (`showResult`) → `sim` ("Repetir este caso") o `intro` ("Escoger otro caso"). Fuera de `sim` la escena se pausa.
- **Candados**:
  - `busy`: mientras `run()` avanza el tiempo en bloques con `setTimeout`.
  - `modalOpen`: mientras hay un diálogo abierto (vómito, despertar, Narcan paso a paso).
  - `doAction` y `rtTick` no hacen nada si `S.ended`, `busy` o `modalOpen`.
  - Foco (`bloqueado`, `focoAntes`): al bloquearse, `render()` recuerda la acción que tenía el foco; al desbloquearse, si el foco quedó en el cuerpo de la página, vuelve a ella (o a la primera acción disponible). Con `modalOpen` el resto de la página queda `inert`.
- **Tiempo real** (`cfg.realtime`): `rtTimer = setInterval(rtTick, 1000)`. Se reinicia en `startSim` y se cancela en `finish`.
- **Fin**: `finish(reason)` se ejecuta una sola vez (`S.ended`). Detiene el reloj y muestra el resultado después de 1.1 s (ambulancia o muerte) o de 0.3 s.
- **Sin WebGL**: `Scene3D.init` lanza un error, `has3D = false` y se muestra el aviso `no3d`. La simulación sigue con signos y gráficas.

## 4. Scripts de modelos 3D (Blender)

| Script | Comprobaciones al empezar | Si falta algo |
|---|---|---|
| `scripts/blender.js` | Blender en `BLENDER`, en el PATH o en Program Files | Mensaje y código 1. Si el script de Python falla, Blender termina con error (`--python-exit-code 1`). |
| `generar_escenarios.py` | `--solo` válido; arma cada escenario sin hornear (`revisar`) y comprueba todos los FBX de Unity y los GLB de `modelos/objetos` | Lista **completa** de lo que falta, antes de hornear nada, y código 1. `npm run fuentes` hace solo esta revisión e imprime la medición de cada modelo de origen. |
| `generar_personajes_mpfb.py` | extensión MPFB 2; `--solo` válido | Mensaje con dónde instalar MPFB, o con las variantes que existen. |
| `preparar_objetos.py` | `--solo` válido; carpeta `--fuente` | Mensaje; un `.zip` que falta se salta con aviso (como antes). |
| `generar_mano.py` | `--glb` existe y no está comprimido con meshopt | Mensaje: hace falta la persona sin comprimir. |
| `generar_mano_rcp.py` | `--glb` existe, no está comprimido y tiene los huesos de las manos; la persona lleva camisa de manga larga | Mensaje: hace falta la persona sin comprimir, el rig 'Game engine' o la camisa para la manga. |
| `miniaturas_escenarios.py` | cada GLB de escenario | Aviso y sigue con los demás (como antes). |

Los scripts son deterministas: semillas fijas (`random.seed(11)` en la saliva, `default_rng(7)` en los cuadros) y horneado de Cycles con la semilla por omisión.
