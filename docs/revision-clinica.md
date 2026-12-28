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
| Si jadea y tiene pulso, respiraciones de rescate, también **después** de la naloxona | Antes se ponía de lado aunque jadeara. Ahora, si jadea (2 respiraciones por minuto o menos) y tiene pulso, se dan respiraciones de rescate boca arriba, y de lado cuando ya respira por su cuenta. Ponerla de lado mientras jadea se marca como incorrecto y se explica. Sin capacitación: vías aéreas abiertas y lo que indique el personal del 9-1-1. Vale para los cuatro casos; con las mejores respuestas solo pasa en el caso 3. Paso `ventilar` de `src/sim/arbol/arbolV2.ts`. | [AHA 2025, "Adult and Pediatric Special Circumstances of Resuscitation"](https://cpr.heart.org/en/resuscitation-science/cpr-and-ecc-guidelines/adult-and-pediatric-special-circumstances-of-resuscitation), sobredosis por opioides, recomendación 1: con depresión o paro respiratorio y pulso definido, dar respiraciones |

El caso 4 con las mejores respuestas, y el caso 3 sin capacitación en CPR, siguen terminando en "posible daño cerebral". No se tocó el motor: ahora se explica.

## 2. Resuelto por encargo de la persona a cargo

Son decisiones que se tomaron para completar el producto. Conviene que el equipo las confirme.

| Punto | Cómo quedó | Por qué |
|---|---|---|
| Segunda dosis en "Hallazgo tardío" | Durante el CPR se puede dar otra dosis si pasaron 3 minutos y queda un dispositivo | Es el mismo criterio de los demás casos. MedlinePlus: otra dosis en la otra fosa nasal, cada 2 a 3 minutos |
| Segundos de una práctica con el dispositivo perdido | Cuentan en el tiempo del caso | Se perdían del reloj: era un error |
| Los dos dispositivos perdidos | Se vigila de lado; ya no se esperan 3 minutos por un efecto que no va a llegar | Ninguna dosis entró |
| Volver a preguntar cómo ponerla cuando ya está de lado | Ya no se pregunta | Era un error |
| Transporte de una menor de edad (caso 2) | No se pregunta: quien ayuda se queda con ella hasta que llega la ambulancia | "La decisión es de la persona" puede no aplicar igual a una menor. No se escribió contenido legal. **Confirmado por la persona a cargo el 27 de diciembre de 2026.** Se cambia con `menorDeEdad` en `casos.ts` |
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
| Verificar el pulso sin ser personal de salud | Lo verifican todas las personas. Decidido por la persona a cargo el 23 de diciembre de 2026 y confirmado el 27. Se aparta de lo que la AHA recomienda al público |
| Sin certificación en CPR (página del CPR) | "Siga solo las instrucciones del personal del 9-1-1". Se quitó "haga solo compresiones… Es mejor que no hacer nada" | Decidido por la persona a cargo el 27 de diciembre de 2026. Se aparta de la AHA, que recomienda compresiones a cualquier persona, con o sin capacitación. Dentro de los casos no cambió: quien no tiene capacitación hace las compresiones que le indica el personal del 9-1-1 |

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

- **Asuntos Legales:** las páginas de privacidad y términos.
- **Respira muy lento, pero no jadea, después de la naloxona:** en los casos 1 y 2 respira 3 o 4 veces por minuto al terminar la naloxona y se pone de lado (decisión de la persona a cargo, 30 de noviembre de 2026). La recomendación de la AHA habla de depresión respiratoria, no solo de jadeo. Hay que confirmar desde cuántas respiraciones por minuto se pone de lado.
- **Sin capacitación en CPR (caso 3):** decidir si el resultado debe seguir siendo "posible daño cerebral" con las mejores respuestas. Hoy enseña el valor de las respiraciones de rescate.

## 5. Falta confirmar: lo que se oye

El sonido se añadió el 27 de diciembre de 2026. Está apagado al entrar y se activa con un botón. Sigue el movimiento de la escena y dice lo mismo que el texto de "Lo que se observa"; no cambia los tiempos, las reglas ni los desenlaces.

**Nadie del equipo clínico lo ha escuchado todavía.** Se revisaron la duración, el volumen y las frecuencias con números, y eso no dice si suena como en la realidad. Hay que escucharlo con audífonos y con la bocina de un teléfono.

| Sonido | Cuándo se oye | De dónde salió | Qué hay que confirmar |
|---|---|---|---|
| Ronquido | Boca arriba con las vías aéreas cerradas, cuando el texto dice "Ronca fuerte o hace ruido de gárgara" | Grabación real de un hombre; en el caso 2, de una mujer | Que suene a vías aéreas obstruidas: las grabaciones son de personas dormidas |
| Gorgoteo | Una de cada tres respiraciones de quien ronca, y cuando el texto dice "Tos y gorgoteo" | Grabaciones reales: un ronquido y agua burbujeando en la garganta | Que se reconozca como líquido en la garganta, y que convenga alternarlo con el ronquido |
| Jadeo agónico | Con cada jadeo que se ve | Grabaciones reales de bocanadas de aire de un hombre sano, más graves, con un ronquido cortado. No es un jadeo agónico de verdad | Que no se confunda con una respiración normal: es lo que decide si se verifica el pulso |
| Arcada, vómito y tos | Con la sacudida, con el charco y si aspiró el vómito | Grabaciones reales de un hombre; en el caso 2, la tos es de una mujer | Que se reconozcan sin resultar excesivos |
| Aire al respirar | Con el movimiento del pecho; más suave si es "Respiración muy débil" y más fuerte si despierta agitada | Respiración real de un hombre, que sigue el movimiento del pecho | Que la respiración débil se distinga de la normal |
| Paro | Nada: no se oye respirar | | |
| Respiración de rescate y compresiones | Con la mascarilla y al bajar el pecho | Hechos con código | Que no enseñen un ritmo o una fuerza que no son |
| Llamada al 9-1-1 | Al llamar | Los tonos exactos de un teléfono, hechos con código | |
| Clic y rocío de la naloxona | Al bajar el émbolo | Rocío: grabación real de un atomizador, no de un dispositivo de naloxona. Clic: hecho con código | Que se parezca al dispositivo |
| Fondo de cada lugar | Siempre, muy bajito | Grabaciones reales: extractor, aire acondicionado, calle y abanico | |
| Sorbo de nariz | Al frotarse la nariz después de la naloxona | Grabación real | |

Las grabaciones vienen de BigSoundBank.com y Freesound.org, de dominio público (CC0), y la persona a cargo aprobó usarlas el 27 y el 28 de diciembre de 2026. Ya no se usa ningún sonido generado con inteligencia artificial. **Todas las voces son de personas sanas:** ninguna es de alguien con una sobredosis. Se descartó a propósito una grabación hospitalaria que parecía ser de una persona muriendo.
