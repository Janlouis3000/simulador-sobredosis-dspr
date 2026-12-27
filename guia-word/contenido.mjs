// Contenido de la guía. Cada punto: [título, cuándo o dónde verlo, qué contestarse].
export const ENLACE = 'https://janlouis3000.github.io/simulador-sobredosis-dspr/';
export const ANTES = [
  ['Abra el enlace del simulador y oprima "Jugar". Puede usar el teléfono o la computadora.'],
  ['Escoja un caso y después "Con capacitación en resucitación cardiopulmonar (CPR)". Así verá todos los pasos.'],
  ['Active el sonido con el botón de la bocina, debajo de la escena. Está apagado al empezar cada caso.'],
  ['Haga el caso con las decisiones que usted tomaría. Tiene 15 minutos por caso. "Pausar" detiene el tiempo para tomar notas, pero también el sonido.'],
];
export const ESCALA = [['1', 'Hay que rehacerlo'], ['2', 'Necesita cambios importantes'], ['3', 'Aceptable'], ['4', 'Bien'], ['5', 'Muy bien']];
export const GRUPOS = [
  { titulo: 'En los cuatro casos', nota: 'Mire estos puntos en todos los casos que haga y puntúelos una sola vez, al final.', puntos: [
    ['Signos de sobredosis', 'Al revisar los labios y las uñas, las pupilas y la respiración.', '¿Se ven con claridad? ¿La escena dice lo mismo que el texto?'],
    ['Respiración', 'Al verificar la respiración, la cámara se acerca al abdomen.', '¿Se nota si el abdomen y el pecho suben y bajan, o si no se mueven?'],
    ['Administrar la naloxona', 'Al administrar cada dosis, la cámara se acerca a la cara.', '¿La mano, el dispositivo y la fosa nasal se ven como se enseña en los talleres?'],
    ['Posición de rescate', 'Al ponerla de lado, una mano hala el hombro y la otra, la rodilla.', '¿Es correcto usar el hombro? ¿Queda bien colocada al final?'],
    ['Sonido y volumen', 'Escuche con audífonos y con la bocina del teléfono.', '¿El sonido va con lo que se ve? ¿El volumen es adecuado?'],
    ['Lenguaje', 'En las decisiones, la conversación y el informe.', '¿Es claro y respetuoso, sin estigma?'],
    ['Informe final', 'Al terminar cada caso.', '¿Explica bien lo que se hizo bien y lo que hay que reforzar?'],
  ] },
  { titulo: 'Caso 1. Fentanilo (baño)', nota: 'Aquí se ven la mascarilla, el vómito y la conversación con una persona adulta.', puntos: [
    ['Ronquido', 'Al principio, boca arriba. Se oye más o menos cada 15 segundos.', '¿Suena a vías aéreas tapadas y no a alguien dormido?'],
    ['Gorgoteo', 'Al principio: una de cada tres respiraciones suena así. Espere unos 45 segundos.', '¿Se reconoce como líquido en la garganta?'],
    ['Abrir las vías aéreas', 'Antes de la naloxona: una mano en la frente y dos dedos bajo la barbilla, sobre el hueso.', '¿Es correcta la posición de las dos manos?'],
    ['Respiraciones de rescate', 'Con mascarilla transparente, sostenida con las dos manos desde un lado.', '¿La mascarilla se usa y se sostiene así?'],
    ['Arcada y vómito', 'Después de la naloxona, mientras espera de lado.', '¿Se ven y se oyen reales, sin resultar excesivos?'],
    ['Conversación al despertar', 'Al final. La reacción cambia cada vez que se juega.', '¿Es creíble? ¿Las respuestas correctas son las que daría su equipo?'],
  ], repetir: ['Repita el caso para ver qué pasa si las decisiones son otras.', 'Después de la naloxona escoja "Dejarla boca arriba". Cuando haga arcadas, escoja "Esperar a ver si vomita" y después "Seguir con lo que se estaba haciendo".'], puntosRepetir: [
    ['Tos y gorgoteo después del vómito', 'Al escoger "Seguir con lo que se estaba haciendo".', '¿Se reconocen? ¿Queda claro el peligro de dejarla boca arriba?'],
    ['Si no quiere ir al hospital', 'Al despertar, escoja "Tranquilo, cálmate, cálmate", luego "Ahorita se te pasa" y al final "No te vas. Te lo prohíbo".', '¿Es adecuado explicarle el riesgo y respetar su decisión?'],
  ] },
  { titulo: 'Caso 2. Pastilla falsa (sala)', nota: 'La persona es una adolescente de 16 años.', puntos: [
    ['La adolescente', 'Durante todo el caso.', '¿Aparenta su edad y se presenta con respeto?'],
    ['Conversación al despertar', 'Al final.', '¿El trato es adecuado para una adolescente asustada?'],
  ] },
  { titulo: 'Caso 3. Xilazina y fentanilo (callejón)', nota: 'Aquí está el sonido más importante de confirmar: el jadeo.', puntos: [
    ['Jadeo', 'Después de las primeras respiraciones de rescate y al terminar la naloxona. Se oye cada 7 segundos.', '¿Se distingue de una respiración normal? Si se confunden, el simulador enseñaría a no verificar el pulso.'],
    ['Úlceras', 'Oprima el botón "Piernas", debajo de la escena.', '¿Parecen heridas asociadas a la xilazina? ¿Se muestran con respeto?'],
    ['Efecto de la xilazina', 'Respira por su cuenta después de la naloxona, pero sigue sin despertar.', '¿Se entiende por qué no despierta y por qué se administró la naloxona de todos modos?'],
  ] },
  { titulo: 'Caso 4. Adulto mayor (cuarto)', nota: 'La persona ya no respira ni tiene pulso cuando usted llega. Aun con las mejores decisiones, sobrevive con "posible daño cerebral".', puntos: [
    ['No respira', 'Al verificar la respiración.', '¿Se nota que el pecho y el abdomen están quietos y que no se oye respirar?'],
    ['Verificar el pulso', 'Dos dedos en el lado del cuello, por debajo de la mandíbula.', '¿Son correctos el lugar y la mano?'],
    ['El pulso decide el CPR', 'En los pasos después del pulso y en el informe.', '¿Queda claro que sin pulso se da CPR y que con pulso se dan respiraciones de rescate?'],
    ['Compresiones', 'Al empezar el CPR.', '¿Son correctos la postura, el lugar, la profundidad y el ritmo?'],
    ['Naloxona durante el CPR', 'Se abren las vías aéreas, se administra rápido y se vuelve al CPR.', '¿Queda claro que el CPR no se detiene por la naloxona?'],
    ['Explicación del posible daño cerebral', 'En el informe, "¿Por qué quedó con posible daño cerebral?".', '¿Se entiende? ¿Evita culpar a quien ayudó bien?'],
  ] },
  { titulo: 'Fuera de los casos', nota: 'Se abren desde el menú principal.', puntos: [
    ['Cómo usar la naloxona', 'Las imágenes y los siete pasos.', '¿Coinciden con lo que enseña la División?'],
    ['Cómo hacer CPR', 'Los pasos y las notas.', '¿Son correctos y fáciles de seguir?'],
    ['Facilidad de uso', 'En el teléfono y en la computadora.', '¿Una persona de la comunidad podría usarlo sin ayuda?'],
    ['Utilidad para los talleres', 'Pensando en las personas que asisten.', '¿Ayudaría a practicar lo que se enseña?'],
  ] },
];
export const DECISIONES = [
  ['El pulso lo verifican todas las personas.', 'La Asociación Americana del Corazón (AHA) lo pide solo al personal de salud.'],
  ['Las vías aéreas se abren siempre antes de la naloxona, también durante el CPR.', 'En el CPR se hace en el mismo paso de la naloxona, sin otra pausa.'],
  ['A los 3 minutos se ofrece otra dosis si no despierta, aunque ya respire por su cuenta.', 'Pasa en los casos 1, 2 y 4. En el 3 no se ofrece si respira por su cuenta.'],
  ['En el caso 3, después de la naloxona, si jadea y tiene pulso se dan respiraciones de rescate. Con 3 o más por minuto va de lado.', 'Si no está de acuerdo, diga desde cuántas respiraciones va de lado.'],
  ['En el caso 3, sin capacitación en CPR, el mejor resultado posible es "posible daño cerebral".', 'Para verlo, repita el caso y escoja "Sin capacitación en resucitación cardiopulmonar (CPR)".'],
  ['Si no respira o jadea, en la simulación se verifica el pulso antes de llamar al 9-1-1. En la página del CPR se llama primero.', 'Si no está de acuerdo, diga cuál debe ser el orden.'],
  ['En el caso 2 no se pregunta por el transporte al hospital, porque es menor de edad.', 'Quien ayuda se queda con ella hasta que llega la ambulancia. También debe revisarlo Asuntos Legales.'],
];
export const LISTO = ['Sí', 'Sí, con cambios', 'Todavía no'];
