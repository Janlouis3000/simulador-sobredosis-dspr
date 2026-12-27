# Máquinas de estado del simulador

Mapa de los estados explícitos e implícitos del simulador: qué los cambia, qué pasa al entrar y salir, y qué pasa si algo falla, se cancela o tarda. Es documentación del código tal como está (diciembre de 2026). Las reglas clínicas viven en `src/engine.js` y en el árbol (`src/sim/arbol/arbol.ts`), y este documento no las cambia.

## 1. Simulador (`index.html`)

### 1.1 Pantallas (`src/arbol/App.tsx`, tipo `Pantalla`)

| Estado | Entra desde | Sale a | Notas |
|---|---|---|---|
| `menu` | inicio, `alMenu()` | `pregunta_tutorial` (Jugar, la primera vez), `escenarios` (Jugar, si ya vio o saltó el tutorial), `tutorial`, `instrucciones`, `rcp`, `repaso` | Al abrir la página el foco no se mueve (ver CLAUDE.md, Edge en iframe). |
| `pregunta_tutorial` | `menu` | `tutorial`, `escenarios` | Solo mientras `tutorialVisto` es falso. |
| `tutorial` | `menu`, `pregunta_tutorial` | `escenarios`, `instrucciones`, `menu` | Incluye los controles. |
| `escenarios` | `menu`, `tutorial`, informe ("Escoger otro") | `perfil` | Al tocar la tarjeta: `precargarEscena(motor)` empieza a bajar three y los modelos. |
| `perfil` | `escenarios` | `sim` (`comenzar()`), `escenarios` | `comenzar()` crea la partida y sube `intento` (la `key` de `Simulacion`, así un reinicio monta todo de cero). |
| `sim` sin terminar | `perfil`, informe ("Repetir") | `sim` terminada, `menu` | Renderiza `Simulacion`. |
| `sim` terminada | `partida.terminada` | `sim` (Repetir), `escenarios`, `repaso` | Renderiza `Informe`. Al entrar registra el desenlace en la analítica (desactivada por omisión). |
| `repaso` | `menu`, informe | `sim` si hay partida (vuelve al informe), si no `menu` | `DemoNaloxona`. |

**Un solo toque** (`src/arbol/toque.ts`): un doble toque o doble clic cuenta como uno. Al decidir cambian los botones que hay debajo del dedo, y el segundo toque decidía otra vez o sacaba a la persona del caso. Los de la cámara y los de avanzar la demostración sí se pueden oprimir seguido.

**Salir a medias**: con un caso empezado (al menos una decisión), recargar, cerrar o ir atrás pide confirmación con el aviso del propio navegador (`beforeunload`). En el menú y en el informe, no.

El foco va al título de cada pantalla menos en `sim` y `repaso`, que ponen el foco ellos mismos. No hay transiciones imposibles: cada botón lleva a un estado con sus datos listos (`sim` siempre tiene `partida`).

### 1.2 Partida (`src/sim/interprete.ts`)

`Partida` es inmutable: cada transición (`elegir`, `practicarNaloxona`, `responderDialogo`, `seguirDialogo`, `llamarEnDialogo`, `avanzarInformacion`) clona y devuelve otra.

- **Nodo actual** (`p.nodo`). `irA()` resuelve en cadena, como máximo 20 vueltas: los nodos `omitirSi` (paso ya hecho) y las evaluaciones (`assessment`), que se deciden con el motor. Se detiene en el primer nodo que la persona tiene que contestar. Si una evaluación no tiene ruta para su clasificación, lanza un error, y `validateDecisionTree` lo detecta antes de arrancar.
- **Eventos del motor.** `advance()` devuelve los eventos de un segundo, y `eventoPrincipal()` escoge el que termina el caso (`ems`, `death`, `timeout`) antes que los demás (`arrest`, `rosc`, `vomit`, `awake`). `continuar()` salta al nodo de interrupción de ese evento.
  - Vómito estando de lado: se resuelve solo y sigue al destino normal.
- **Fin**: un nodo `outcome` pone `terminada = true` y `fin` (`ems`, `muerte`, `tiempo` o el que ya tenía).
- **Diálogo al despertar**: `p.dialogo` se crea al entrar a un nodo `dialogue` y avanza con `responderDialogo` y `seguirDialogo`.
- **Dosis perdida**: si se desperdicia y queda otro dispositivo, `practicarNaloxona` corre el motor los segundos de esa práctica y se queda en el mismo nodo; un evento en esos segundos lleva al suyo. Sin dispositivos, se sigue sin naloxona (`naloxona_perdida`).
- **Vías aéreas** (`reglas.viaAerea`, árbol v2): `practicarNaloxona` lanza un error si están cerradas. El árbol las abre antes en todas las rutas.
- **Saltos** (`DecisionNode.saltos`): además de `omitirSi`, un nodo puede saltar a otro según varias condiciones; se usa el primero que se cumple.

### 1.3 Pantalla de la simulación (`src/arbol/componentes/Simulacion.tsx`)

- `Temporizador`: 15 minutos reales desde "Comenzar". `pausado` lo detiene y cualquier decisión lo reanuda. Al llegar a cero, `tiempo.agotado` cambia el paso por "Se terminó el tiempo"; "Añadir 5 minutos" sube `tiempo.vuelta` (la `key` del temporizador) y el paso vuelve donde estaba. La partida no cambia.
- `anim`: la acción que se está viendo (RCP, respiraciones con mascarilla). Dura `VER_ACCION_MS` (6 s), o `VOLVIO_MS` si con ella recupera el pulso, y el temporizador se cancela al desmontar o con otra acción. No bloquea opciones.
- `revisa` (`null` / `{ v, n, pupilas?, pulso? }`): a dónde se acerca la cámara sola. Al abdomen con la respiración, a la cara con los labios, las pupilas (al ojo que se abre, y a los 5 segundos vuelve a la cara) y el pulso, y a un plano medio (`talk`) en la conversación al despertar. En la próxima decisión vuelve a donde estaba, salvo que la persona haya escogido otra vista. Con `pulso`, además, una mano llega al cuello (`Scene3D.tomarPulso`).
- **Foco y desplazamiento**: con cada paso el foco va a su título y la página sube siempre al mismo lugar, donde se ven juntos el tiempo, la escena y las opciones. Si ya se ve todo, no se mueve.
- `PracticaNaloxona`: `resp` (respuestas escogidas) y `vista` (la que se acaba de escoger, antes de seguir).

### 1.4 Escena 3D del simulador por pasos (`src/arbol/componentes/Escena3D.tsx`)

```
            import('scene.js')          modelos listos o 12 s, y           0.4 s (0 con movimiento reducido)
                                        un cuadro ya dibujado
 cargando ───────────────────▶ cargando ─────────────────────▶ saliendo ──────────────────────────────▶ lista
  (cortina)                  (lista = true:                  (fundido)
                             la escena dibuja tapada)
     │ sin WebGL o falla el import
     ▼
   fallo  →  el componente no se muestra; queda la lista de opciones
```

- `destapar()` corre **una sola vez** (`destapada`): lo que llegue primero, la espera máxima (`ESPERA_MAXIMA_MS`) o la promesa de `Scene3D.init`, y siempre después de un cuadro dibujado (`Scene3D.dibujado()`). Antes, en un equipo lento, la cortina se quitaba a los 12 segundos con los shaders a medio compilar y se veía negro.
- Si falla el import o `init` lanza un error (sin WebGL), se cancela la espera y se pasa a `fallo`.
- Mientras la cortina tapa la escena se mide también dónde tocan a la persona las manos de quien ayuda (`contactos`, en la sección 2). La promesa de `init` espera esa medida, con el mismo límite que la compilación de los shaders (15 s).
- Al desmontar (salir del caso o reiniciar): `vivo = false`, se cancelan los dos temporizadores y se llama `Scene3D.pausar()` (deja de dibujar y suelta la memoria de video del caso).
- **Dosis vista** (`dosisVistas`): cuando `dosisAplicadas` (dosis que entraron, `f > 0`) sube y no hay movimiento reducido, se llama `darNaloxona()`. Una dosis perdida en el aire sube `dosesUsed` pero no se anima. Si la dosis se dio mientras la escena aún cargaba, la animación se ve al quedar lista la escena, posiblemente todavía bajo la cortina. Es solo visual.

- **Sonido** (`src/sonido.js`): `apagado → encendido ⇄ callado → apagado`. Encender crea el `AudioContext` dentro del toque, baja los archivos y se engancha a la escena (`Scene3D.escuchar`). Callado (pausa, tiempo agotado o pestaña escondida) baja el volumen y suspende el contexto; al volver, el seguidor empieza de nuevo para que no suene lo que pasó mientras tanto. Apagar, reiniciar o salir del caso cierra el contexto.

### 1.5 Cómo usar la naloxona, en el menú y en el informe (`src/arbol/componentes/DemoNaloxona.tsx`)

- Estado `i` (paso), `voz` (narración) y `repeticion`.
- La narración lee el paso cuando `voz` está marcada. **Al desmarcarla se calla** lo que se estaba leyendo. **"Repetir"** vuelve al paso 1 y lo lee otra vez, aunque ya se estuviera en él (`repeticion`). Al desmontar se cancela la voz.
- Sin `speechSynthesis` (navegadores sin voz) los botones funcionan igual.

## 2. Escena 3D compartida (`src/scene.js`)

| Variable | Valores | Cambia con | Notas |
|---|---|---|---|
| `R` (renderer) | `null` → creado | primer `init()` | Las luces (`crearLuces`, `src/iluminacion.js`) se crean una vez y pasan de un caso al siguiente; `iluminar` les pone los valores del caso. |
| `nivel` (calidad, `src/calidad.js`) | `alta` → `media` → `baja` → `minima` | empieza en `alta`; el vigía (`crearVigia`) baja un nivel si el promedio de 90 cuadros (o de 4 s) pasa de 38 ms; a `minima`, solo si pasa de 100 ms | Solo baja, nunca sube en la misma visita. `?calidad=` lo fija y apaga el vigía. Uno o dos cuadros seguidos de más de 250 ms (pestaña escondida, página ocupada) no cuentan, tres sí (equipo muy lento); tampoco cuentan los primeros 2.5 s de cada caso o nivel. No cambia el caso ni el tiempo. |
| `post` (efectos, `src/posproceso.js`) | `null` / creado | primer `init()`, si el nivel los lleva y el equipo tiene texturas de 16 bits | Sin esas texturas queda en `null` y la escena se dibuja directa, sin efectos. En los niveles `baja` y `minima` no se usa aunque exista. |
| `envMap` / `entornos` | genérica → la del cuarto | `ponerEntorno()` al poner el escenario | La luz que rebota sale del propio cuarto horneado, una vez por caso. Mientras carga, o si no carga, queda la genérica. |
| `cambio` (posición) | `null` / `{ tipo, t0, dur, desde, paso }` | `update()` con otra `pose` → `empezarCambio`; `moverCuerpo` lo borra al terminar | `tipo`: `rodar` (2.8 s), `volver` (2.4 s), `sentarse` (3.2 s) o `acomodar` (1.4 s), en `src/movimiento.js`. Si llega otra posición a mitad, empieza desde donde está el cuerpo. Con manos (abrir las vías aéreas y ponerla de lado), el cuerpo espera a que lleguen: `t0` queda más adelante. `pies`: altura de los tobillos al empezar (`piesEnPiso` los lleva por el piso). |
| bucle de dibujo | activo / pausado | `init()` lo activa; `pausar()` lo detiene | `Escena3D` la pausa al desmontarse. Al pausar se libera lo que el caso ocupa en la tarjeta gráfica (`soltar`); si se vuelve a entrar, three lo sube otra vez y se ve igual. |
| `cargados` / `listos` (modelos) | sin pedir → bajando → listo | `cargar()`, desde `prepare()` o `init()` | Si una descarga falla, se borra de `cargados`: al volver a entrar al caso se pide otra vez. Antes quedaba fallada hasta recargar la página. |
| persona | maniquí (`buildPerson`) → GLB | `prepare()` empieza la carga; `init()` pone el GLB si ya está, si no el maniquí y lo cambia al llegar | Si el GLB no carga: `console.warn` y queda el maniquí (respaldo visible, no oculto). |
| brazos de la RCP | simples (esferas y cápsulas) → `mano_rcp.glb` | `rescuerHands()` al armar cada persona: si el GLB ya cargó lo pone de una vez; si no, lo carga y lo pone al llegar (`compilarDespues`) | Si no carga: `console.warn` y quedan las simples. Solo se ven con `anim: 'cpr'`, y no bajan mientras la persona todavía está girando: nunca se comprime de lado. |
| `manos` (de quien ayuda) | `null` → `{ der, izq, mascarilla, rango }` | `ponerManos()` en cada `init()`; se arman una vez y pasan de un caso al siguiente | Si `mano_ayuda.glb` no carga: `console.warn`, queda en `null` y el caso sigue sin manos ni mascarilla. |
| `contactos` (dónde tocan) | `null` → medidos / `{}` | `medirManos()` en `loop`, a pasos de unos 12 ms, cuando ya están las manos y el GLB de la persona; `null` al cambiar de persona | Una vez por modelo (`contactosPorModelo`). El maniquí no se mide. Si la medida falla: `console.warn`, queda en `{}` y no salen manos. |
| `tareas` (manos en acción) | lista de `{ tipo, M, c, codo, llega, sale }` | `pedirAyuda()`: `via` y `lado` desde `update()`, `pulso` desde `tomarPulso()` y `aire` desde `darAire()`; `soltarManos()` las retira en 0.45 s | Cada mano llega, acompaña y se va sola; las de las respiraciones se quedan mientras dura la acción. Otra acción retira las que haya y empieza cuando la mano queda libre. Con movimiento reducido no hay ninguna. `?manos=1.4` deja la acción quieta en ese segundo. |
| `aireDesde` | `null` / segundo de la primera respiración | `darAire()` | La respiración empieza cuando la mascarilla ya está puesta. Sin manos es `null` y el pecho sube como antes. |
| pelo largo (`person.pelos`) | clave de forma `cae`, de 0 (boca arriba o sentada) a 1 (de lado) | `pesarPelo()` en `applyPoseInstant` y en cada cuadro de `moverCuerpo`, según cuánto giró el cuerpo | La caída se simula una sola vez por modelo, al medir las posiciones (`caerPelo`, `src/pelo.js`). Si el pelo no pasa de 20 cm bajo la nuca, no hay clave y no cambia nada. |
| úlceras (caso 3) | sin / con (`SET.xilazina.ulceras`) | `buildPersonGLB` mide una vez por modelo (`medirUlceras`) | Si no se puede ubicar ninguna (modelo sin huesos de las piernas), la piel queda sin úlceras; el maniquí no las lleva. |
| `escenarioGLB` | `false` (procedural) → `true` (horneado) | carga de `escenario_<caso>.glb` | Al cambiar, el charco a la vista se vuelve a apoyar (`reapoyarCharco`). Si no carga: `console.warn` y queda el procedural. |
| `nalox` | `null` / `{ t0, dur 4.5 s, lado, agarre, fijo }` | `darNaloxona()`; termina sola a `dur` | Tiene la cámara prestada mientras dura (turno `dosis`). `init()` la reinicia a `null`. |
| `naloxEspera` | `null` / `{ fijo }` | `darNaloxona()` durante un cambio de posición o con las manos de quien ayuda a la vista; al terminar se llama otra vez | La mano no va a donde estaba la nariz ni coincide con las otras. `init()` la reinicia a `null`. |
| `arcada` | `null` / `{ t0, sostenida, mira }` | empieza con `state.vomit` o `state.arcadas` cuando no hay `nalox`, `naloxEspera` ni `cambio`; se borra si los dos vuelven a falso | Secuencia de `ARCADA`: boca y saliva, charco a los 2.2 s, cámara de vuelta a los 3.8 s, boca cerrada a los 4.5 s. Espera a que termine la mano de la naloxona y a que la persona termine de cambiar de posición. `sostenida` (árbol v2): la boca queda abierta con la saliva hasta que vomita. Si la persona cambia de posición con la cámara en la boca, la cámara se devuelve (turno `boca`). |
| `turnos` (quién tiene la cámara, `src/camara.js`) | de la persona / prestada: `revisar`, `ayuda`, `dosis` o `boca` | `prestar(quien)` y `devolver(quien)`; es de la persona en cuanto escoge una vista (`verVista`) o la mueve (`arrastro`, botones, rueda) | Al devolverla vuelve a donde la persona la tenía antes del primer préstamo, aunque haya pasado de uno a otro. Si el vómito interrumpe la conversación al despertar, después vuelve a la conversación. Si la persona la movió mientras tanto, se queda ahí. Antes cada animación guardaba su propia vista de regreso. Tocar la escena o deslizar un dedo hacia arriba o abajo no cuenta como moverla. |
| `camGoal` | `null` / `{ pos, target, tiempo }` | `irA`, que usan `setView`, `entrada`, `checkPupils`, `mirarAyuda`, `darNaloxona` y la arcada; se borra al llegar o cuando la persona mueve la cámara | La cámara va con un resorte (`resorte`, `src/movimiento.js`): arranca y frena suave, igual con cualquier cantidad de cuadros por segundo. |
| toma de entrada | sí / no | `Escena3D` llama a `entrada()` al quitar la cortina | Unos 4 segundos, del cuarto a la vista general. No sale con movimiento reducido, si la persona ya movió la cámara o si ya hay otra vista. |
| `siguientes` (a dónde va después) | `[]` / lista de `{ t, va }` | `checkPupils` (del ojo a la cara a los 5 segundos) y `mirarUnas` (de la cara a la mano y de vuelta); `seguirMirando()` los cumple en `loop` | Se vacía con cualquier otro cambio de vista o si la persona mueve la cámara. Junto al ojo la cámara puede acercarse a 16 cm; en lo demás, a 30 cm. |
| `turnos.vista` | `wide` / `chest` / `face` / `legs` (solo caso 3) / `talk` | `setView()` | La última vista con nombre. `talk` (conversación) se acerca cuando la persona ya está sentada. La general depende de la posición y del caso (`vistaFija`). |
| `porCompilar` / `compilacion` | sin pendientes → por compilar → compilando → sin pendientes | `compilarDespues()` al poner escenario, persona, reloj, saliva o mano; `compilando()` en `loop` empieza `compileAsync` (también los del posproceso) | Mientras compila no se dibuja (la cortina tapa el lienzo) y la página responde. Sin `KHR_parallel_shader_compile` se dibuja como antes. Si no termina en 15 s, se vuelve a dibujar igual. La promesa de `init()` espera a que termine y a que se midan los `contactos` (`compilado()`). |

Boca arriba, una dosis no puede empezar durante la arcada: el vómito lleva a su propio nodo. De lado sí (la segunda dosis, si se decide rápido): la cámara pasa de la boca a la mano y después vuelve a la vista de antes. Los botones de la cámara cancelan ese regreso (`turnos.mover`).

## 3. Scripts de modelos 3D (Blender)

| Script | Comprobaciones al empezar | Si falta algo |
|---|---|---|
| `scripts/blender.js` | Blender en `BLENDER`, en el PATH o en Program Files | Mensaje y código 1. Si el script de Python falla, Blender termina con error (`--python-exit-code 1`). |
| `generar_escenarios.py` | `--solo` válido; arma cada escenario sin hornear (`revisar`) y comprueba todos los FBX de Unity y los GLB de `modelos/objetos` | Lista **completa** de lo que falta, antes de hornear nada, y código 1. `npm run fuentes` hace solo esta revisión e imprime la medición de cada modelo de origen. |
| `generar_personajes_mpfb.py` | extensión MPFB 2; `--solo` válido | Mensaje con dónde instalar MPFB, o con las variantes que existen. |
| `preparar_objetos.py` | `--solo` válido; carpeta `--fuente` | Mensaje; un `.zip` que falta se salta con aviso (como antes). |
| `generar_mano.py` | `--glb` existe y no está comprimido con meshopt | Mensaje: hace falta la persona sin comprimir. |
| `ilustrar_naloxona.py` | `persona.blend` en `--trabajo` (sale de `--armar`); `--ayuda`, `--mano` y `--mano-presiona`, si las imágenes pedidas las usan; `--solo` válido | Mensaje con el archivo que falta o con los pasos que existen. |
| `generar_mano_rcp.py` | `--glb` existe, no está comprimido y tiene los huesos de las manos; la persona lleva camisa de manga larga | Mensaje: hace falta la persona sin comprimir, el rig 'Game engine' o la camisa para la manga. |
| `generar_mano_ayuda.py` | `--glb` existe, no está comprimido, tiene los huesos de la mano y la máscara de las uñas; la persona lleva camisa de manga larga | Mensaje: hace falta la persona sin comprimir, el rig 'Game engine', las uñas en el color de vértice o la camisa para la manga. |
| `generar_cara.py` | extensión MPFB 2 y las unidades faciales "Faceunits 01" | Mensaje con lo que falta. |
| `miniaturas_escenarios.py` | cada GLB de escenario | Aviso y sigue con los demás (como antes). |

Los scripts son deterministas: semillas fijas (`random.seed(11)` en la saliva, `default_rng(7)` en los cuadros) y horneado de Cycles con la semilla por omisión.
