# Revisión clínica

Lista para el equipo de prevención y quien revise el contenido clínico. Se hizo el 27 de diciembre de 2026, al revisar el simulador completo. Ese mismo día la persona a cargo del proyecto decidió tres puntos (sección 1) y pidió que se resolvieran los demás para completar el producto (secciones 2 y 3).

**Todo lo que cambió sigue necesitando la revisión clínica del equipo.** Lo que falta por confirmar está en la sección 4.

Al resolver un punto, anote aquí la decisión y la fecha, y cite la fuente en el commit.

## 1. Decidido por la persona a cargo (27 de diciembre de 2026)

| Decisión | Cómo quedó | Fuente |
|---|---|---|
| Las vías aéreas se abren **antes** de la naloxona | En todas las rutas, también durante el CPR. Si se escoge dejarla como está, el personal del 9-1-1 pide abrirlas primero y no se sigue sin hacerlo. En el CPR se abren en el mismo paso de la naloxona, sin sumar otra pausa. | Protocolo DSPR, paso 3 antes de los pasos 4 a 6. [MedlinePlus, "Naloxone Nasal Spray"](https://medlineplus.gov/druginfo/meds/a616003.html): boca arriba y con la cabeza hacia atrás. [OMS, "Opioid overdose"](https://www.who.int/news-room/fact-sheets/detail/opioid-overdose): manejo de las vías aéreas, ayudar a respirar y naloxona |
| Explicar por qué hubo daño cerebral aunque se tomaron las mejores decisiones | El informe tiene una sección nueva, "¿Por qué quedó con posible daño cerebral?". Dice lo que pasó en esa partida, con sus números (`src/sim/dano.ts`). | [MedlinePlus, "CPR – adult and child after onset of puberty"](https://medlineplus.gov/ency/article/000013.htm): sin oxígeno, el daño cerebral permanente empieza a los 4 minutos. [CDC, "5 Things to Know About Naloxone"](https://www.cdc.gov/overdose-prevention/reversing-overdose/about-naloxone.html). [Winstanley y otros, 2021](https://doi.org/10.1016/j.drugalcdep.2021.108838), revisión sistemática |
| Verificar el pulso es importante porque ahí se decide si se da CPR | Lo dicen el informe, las instrucciones, el objetivo del caso y la página del CPR. Dentro del caso no se explica, para no dar pistas. La regla no cambió. | Decisión del equipo del 23 de diciembre de 2026 |

El caso 4 con las mejores respuestas, y el caso 3 sin capacitación en CPR, siguen terminando en "posible daño cerebral". No se tocó el motor: ahora se explica.

## 2. Resuelto por encargo de la persona a cargo

Son decisiones que se tomaron para completar el producto. Conviene que el equipo las confirme.

| Punto | Cómo quedó | Por qué |
|---|---|---|
| Segunda dosis en "Hallazgo tardío" | Durante el CPR se puede dar otra dosis si pasaron 3 minutos y queda un dispositivo | Es el mismo criterio de los demás casos. MedlinePlus: otra dosis en la otra fosa nasal, cada 2 a 3 minutos |
| Segundos de una práctica con el dispositivo perdido | Cuentan en el tiempo del caso | Se perdían del reloj: era un error |
| Los dos dispositivos perdidos | Se vigila de lado; ya no se esperan 3 minutos por un efecto que no va a llegar | Ninguna dosis entró |
| Volver a preguntar cómo ponerla cuando ya está de lado | Ya no se pregunta | Era un error |
| Transporte de una menor de edad (caso 2) | No se pregunta: quien ayuda se queda con ella hasta que llega la ambulancia | "La decisión es de la persona" puede no aplicar igual a una menor. No se escribió contenido legal. Se cambia con `menorDeEdad` en `casos.ts` |
| "No dejarla sola" en el informe | Cuenta como hecho si no se fue | El informe podía decir lo contrario |
| "Ponerla de lado" en los casos 3 y 4 | Cuenta si se hizo | No aparecía |
| Apoyo sin capacitación en CPR | "Le mantuvo abiertas las vías aéreas y siguió las instrucciones del personal del 9-1-1", en vez de "ayudó a respirar" | Es lo que se hizo |
| El CPR en los casos 1 a 3 | Es una acción crítica si hubo paro | No aparecía |
| "La mano bajo la mejilla" | "Con la rodilla de arriba doblada y la cabeza hacia atrás" | Es lo que se ve en la escena y lo que dice [MedlinePlus, "Unconsciousness – first aid"](https://medlineplus.gov/ency/article/000022.htm) |
| Respiraciones en la página del CPR | Si hay mascarilla para CPR, se sopla por ella; si no, boca a boca | La escena muestra la mascarilla y la página ya pedía usar una barrera |
| Otros textos | "Vías aéreas" en todas partes, el botón "Pecho y abdomen" en el tutorial, y frases que daban por hecho algo que no siempre pasó | Que cada texto diga lo mismo que la escena |
| Úlceras del caso 3 | Botón "Piernas" para verlas de cerca, solo en ese caso | En la vista general casi no se leían |

## 3. Se dejó como estaba

| Punto | Por qué |
|---|---|
| En la página del CPR, el 9-1-1 va antes del pulso; en la simulación, si no respira, el pulso va antes de la llamada | Las dos cosas toman segundos y se pueden hacer a la vez con el teléfono en altavoz. Cambiar el orden pide una decisión del equipo. |
| Nadie comprime mientras se practican los pasos de la naloxona | El texto ya dice que, si hay otra persona, la dé ella |
| El efecto de la naloxona no se pasa con el tiempo | Hay que cambiar el motor y su calibración. El informe ya dice que dura de 20 a 90 minutos |
| Verificar el pulso sin ser personal de salud | Decidido por la persona a cargo el 23 de diciembre de 2026. Se aparta de lo que la AHA recomienda al público |

## 4. Falta confirmar: lo que se ve en la escena

Posiciones y utensilios que se añadieron o corrigieron en diciembre de 2026. Son solo visuales: no cambian los tiempos, las reglas ni los desenlaces. Conviene compararlos con el manual de la AHA, que no se pudo leer desde aquí (el sitio no permite la consulta automática).

| Qué | Cómo se ve hoy | Qué hay que confirmar | Fuente usada |
|---|---|---|---|
| Verificar el pulso | Índice y dedo del corazón en el lado del cuello, por debajo de la mandíbula | Lugar y mano que se usa | [MedlinePlus, "Pulse"](https://medlineplus.gov/ency/article/003399.htm) |
| Abrir las vías aéreas | Una mano en la frente y dos dedos bajo la barbilla, sobre el hueso | Posición de las dos manos | [MedlinePlus, "CPR – adult and child after onset of puberty"](https://medlineplus.gov/ency/article/000013.htm) |
| Poner de lado | Una mano hala el hombro y la otra la rodilla | **La mano en el hombro.** Ninguna de las dos fuentes la pide: viene del pedido del equipo | [MedlinePlus, "Unconsciousness – first aid"](https://medlineplus.gov/ency/article/000022.htm) y [St John Ambulance](https://www.sja.org.uk/first-aid-advice/recovery-position/) |
| Respiraciones de rescate | Mascarilla transparente, sostenida con las dos manos desde el lado de la persona | Uso de la mascarilla y cómo se sostiene | [Building Block Resolutions](https://buildingblockresolutions.com/mouth-to-mask-cpr/) y [Appropedia, "Pocket Mask Ventilation"](https://www.appropedia.org/Pocket_Mask_Ventilation) |
| Compresiones | Brazos rectos, unos 12° hacia quien ayuda, con los hombros casi sobre las manos; el pecho baja de 50 a 52 mm (41 en las adolescentes) | Postura, inclinación de los brazos y profundidad que se ve en las adolescentes | [MedlinePlus, "CPR – adult and child after onset of puberty"](https://medlineplus.gov/ency/article/000013.htm) |

También cambió cuándo se nota la cianosis: los labios y las uñas se ven morados cuando el texto lo dice (oxígeno menor de 88 y de 75, valores que ya estaban en el simulador), y el color cambia poco a poco.

Además:

- **Asuntos Legales:** el transporte de una menor de edad que no quiere ir al hospital, y las páginas de privacidad y términos.
- **Sin capacitación en CPR (caso 3):** decidir si el resultado debe seguir siendo "posible daño cerebral" con las mejores respuestas. Hoy enseña el valor de las respiraciones de rescate.
