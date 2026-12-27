# Pendiente de revisión clínica

Lista para el equipo de prevención y quien revise el contenido clínico. Se hizo el 27 de diciembre de 2026, al revisar el simulador completo. **Nada de lo que sale aquí se cambió**: son textos, reglas o posiciones que necesitan una decisión del equipo, con su fuente.

Al resolver un punto, anote aquí la decisión y la fecha, y cite la fuente en el commit.

## 1. Lo que se ve en la escena

Posiciones y utensilios que se añadieron o corrigieron en diciembre de 2026. Son solo visuales: no cambian los tiempos, las reglas ni los desenlaces.

| Qué | Cómo se ve hoy | Qué hay que confirmar | Fuente usada |
|---|---|---|---|
| Verificar el pulso | Índice y dedo del corazón en el lado del cuello, por debajo de la mandíbula | Lugar y mano que se usa | [MedlinePlus, "Pulse"](https://medlineplus.gov/ency/article/003399.htm) |
| Abrir las vías aéreas | Una mano en la frente y dos dedos bajo la barbilla, sobre el hueso | Posición de las dos manos | [MedlinePlus, "CPR – adult and child after onset of puberty"](https://medlineplus.gov/ency/article/000013.htm) |
| Poner de lado | Una mano hala el hombro y la otra la rodilla | **La mano en el hombro.** Ninguna de las dos fuentes la pide: viene del pedido del equipo | [MedlinePlus, "Unconsciousness – first aid"](https://medlineplus.gov/ency/article/000022.htm) y [St John Ambulance](https://www.sja.org.uk/first-aid-advice/recovery-position/) |
| Respiraciones de rescate | Mascarilla transparente, sostenida con las dos manos desde el lado de la persona | Uso de la mascarilla y cómo se sostiene | [Building Block Resolutions](https://buildingblockresolutions.com/mouth-to-mask-cpr/) y [Appropedia, "Pocket Mask Ventilation"](https://www.appropedia.org/Pocket_Mask_Ventilation) |
| Compresiones | Brazos rectos, unos 12° hacia quien ayuda, con los hombros casi sobre las manos; el pecho baja de 50 a 52 mm (41 en las adolescentes) | Postura, inclinación de los brazos y profundidad que se ve en las adolescentes | [MedlinePlus, "CPR – adult and child after onset of puberty"](https://medlineplus.gov/ency/article/000013.htm) |

También cambió cuándo se nota la cianosis: los labios y las uñas se ven morados cuando el texto lo dice (oxígeno menor de 88 y de 75, valores que ya estaban en `src/sim/observaciones.ts`), y el color cambia poco a poco.

El manual de la AHA no se pudo leer desde aquí (el sitio no permite la consulta automática). Conviene comparar estas cinco posiciones con ese manual.

## 2. Textos que no dicen lo mismo que la escena o que otro texto

| Dónde | Qué dice | Qué pasa |
|---|---|---|
| `es-PR.json`, `op.recuperacion.de_lado` y `op.lateral.de_lado` | "…la mano bajo la mejilla" | En la escena la mano queda en el piso, delante de la barbilla, para dejar a la vista la boca y la nariz. |
| `es-PR.json`, `op.esperar_dosis.esperar` | "Quedarse a su lado, en posición de rescate…" | También sale si la persona se quedó boca arriba. |
| `es-PR.json`, `retro.hecho.posicion_lateral` | "La puso en posición de rescate cuando respiraba por su cuenta." | También sale cuando se veía "Respira muy lento: 3 respiraciones por minuto". |
| `es-PR.json`, `retro.falta.apoyo_respiratorio` | "Mientras la naloxona hace efecto, ayude a respirar…" | También sale si nunca se dio naloxona. |
| Página del CPR (`rcp.paso.respiraciones`) | Describe la respiración boca a boca | La escena muestra la mascarilla. La misma página ya pide usar una barrera, si la hay (`rcp.paso.seguridad`). |
| Página del CPR (`PASOS_RCP` en `src/content/recursos.ts`) | El 9-1-1 va antes del pulso | En la simulación, si no respira, hay que verificar el pulso para poder seguir y llamar (`arbolV2.ts`, nodo `evaluar`). |
| `src/content.js` (dos lecciones) e `index.html` (dos descripciones) | "vía aérea" | El folleto "Salva vidas" dice "vías aéreas". |
| `es-PR.json`, `tutorial.paso.3` | El botón "Pecho" | El botón se llama "Pecho y abdomen". |

## 3. Lo que cuenta el informe

| Dónde | Qué pasa | Propuesta |
|---|---|---|
| `src/sim/retro.ts`, `hecha('no_dejar_sola')` | El informe puede decir "La persona no debe quedarse sola" aunque quien ayuda se quedó hasta el final. | Darla por hecha si no se fue: `return !['irse', 'dejar'].includes(p.fin ?? '');` |
| `src/sim/retro.ts`, `aplica('posicion_lateral')` | En los casos 3 y 4 no cuenta "Ponerla de lado" aunque se haya hecho. | Añadir `\|\| p.acciones.includes('posicion_lateral')` |
| `src/sim/arbol/arbolV2.ts`, `ventilar_antes.operador` | "Mantenerle la barbilla arriba…" cuenta como "Ayudó a la persona a respirar". | Decidir si mantener abiertas las vías aéreas basta para esa acción. |
| `src/sim/casos/casos.ts`, casos 1 a 3 | El CPR no está entre las acciones críticas, aunque la persona haya entrado en paro. | Añadir `'rcp'`: ya se muestra solo si hubo paro. |

Los dos primeros parecen errores del programa, no decisiones clínicas. No se corrigieron porque están en las reglas del caso (`src/sim`).

## 4. Lo que ya estaba pendiente

Sigue sin decidirse y está explicado en `CLAUDE.md`:

- La vía aérea antes de la naloxona durante el CPR ("Pendiente de decisión clínica del DSPR").
- La segunda dosis en "Hallazgo tardío", los segundos de una práctica con el dispositivo perdido y el efecto de la naloxona que se pasa ("Hallazgos de la auditoría").
- El caso 3 sin capacitación en CPR, que termina en "posible daño cerebral" con las mejores respuestas.
- El transporte de una menor de edad que no quiere ir al hospital (caso 2).
- Durante el CPR, al escoger la naloxona nadie comprime mientras la persona practica los pasos (ya era así). Decidir si la escena o el texto deben decir que otra persona sigue comprimiendo.
- Las úlceras del caso 3 solo se ven de lejos: no hay una vista de las piernas. Añadirla pide un botón nuevo, con su texto.
- Verificar el pulso sin ser personal de salud: decidido por la persona a cargo el 23 de diciembre de 2026; se aparta de lo que la AHA recomienda al público.
