// Solo lo que el equipo debe confirmar. Cada punto: [título, qué pasa hoy o dónde verlo, pregunta].
export const ENLACE = 'https://janlouis3000.github.io/simulador-sobredosis-dspr/';
export const PASOS = [
  'Abra el enlace, oprima "Jugar" y haga los casos 1, 3 y 4. Escoja "Con capacitación en resucitación cardiopulmonar (CPR)".',
  'Active el sonido con el botón de la bocina, debajo de la escena. Se apaga al empezar cada caso.',
  'Conteste "Sí" o "No". En Word, haga clic en la respuesta y escójala de la lista. En papel, circúlela. Si contesta "No", escriba qué hay que cambiar.',
];
export const GRUPOS = [
  { titulo: 'Decisiones', nota: 'El simulador ya funciona así. ¿Está de acuerdo?', puntos: [
    ['Las vías aéreas se abren siempre antes de la naloxona', 'También durante el CPR: se hace en el mismo paso, sin otra pausa.'],
    ['Después de la naloxona, va de lado si respira 3 veces por minuto o más', 'Con 2 o menos, si tiene pulso, se dan respiraciones de rescate. En los casos 1 y 2 respira 3 o 4 veces por minuto en ese momento. La Asociación Americana del Corazón (AHA) recomienda dar respiraciones cuando hay depresión respiratoria, no solo jadeo.', 'Si no está de acuerdo, diga desde cuántas respiraciones va de lado.'],
    ['A los 3 minutos se ofrece otra dosis si no despierta, aunque ya respire por su cuenta', 'Pasa en los casos 1, 2 y 4. En el caso 3, con xilazina, no se ofrece si respira por su cuenta.'],
    ['Si no respira o jadea, se verifica el pulso y después se llama al 9-1-1', 'Así es en la simulación. En la página "Cómo hacer CPR" se llama primero.', 'Si no está de acuerdo, diga cuál debe ser el orden.'],
    ['Sin capacitación en CPR, el caso 3 termina en "posible daño cerebral" aun con las mejores decisiones', 'Muestra el valor de las respiraciones de rescate. Con capacitación, la persona sobrevive.'],
  ] },
  { titulo: 'Caso 1. Fentanilo', puntos: [
    ['Ronquido', 'Al principio, boca arriba. Se oye más o menos cada 15 segundos.', '¿Suena a vías aéreas tapadas y no a alguien dormido?'],
    ['Gorgoteo', 'Al principio, en una de cada tres respiraciones. Espere unos 45 segundos.', '¿Se reconoce como líquido en la garganta?'],
    ['Manos al abrir las vías aéreas', 'Una mano en la frente y dos dedos bajo la barbilla, sobre el hueso.', '¿Es correcta la posición de las dos manos?'],
    ['Respiración débil', 'Se oye después de abrir las vías aéreas.', '¿Se distingue de una respiración normal?'],
    ['Respiraciones de rescate', 'Con mascarilla transparente, sostenida con las dos manos desde un lado.', '¿La mascarilla se usa y se sostiene así? ¿El ritmo es correcto?'],
    ['Posición de rescate', 'Una mano hala el hombro y la otra, la rodilla. Las guías consultadas no piden halar el hombro.', '¿Es correcto usar el hombro?'],
    ['Arcada y vómito', 'Después de la naloxona, mientras espera de lado.', '¿Se reconocen sin resultar excesivos?'],
    ['Conversación al despertar', 'Al final. La reacción cambia cada vez que se juega.', '¿Las respuestas correctas son las que daría su equipo?'],
    ['Tos y gorgoteo después del vómito', 'Repita el caso y escoja "Dejarla boca arriba", "Esperar a ver si vomita" y "Seguir con lo que se estaba haciendo".', '¿Se reconocen?'],
  ] },
  { titulo: 'Caso 3. Xilazina + fentanilo', puntos: [
    ['Jadeo', 'Se oye cada 7 segundos, después de las primeras respiraciones de rescate y al terminar la naloxona.', '¿Se distingue de una respiración normal? Es lo que indica que hay que verificar el pulso.'],
    ['Pregunta nueva después de la naloxona', '"Sigue sin despertar y jadea, pero tiene pulso. ¿Qué hace usted?"', '¿Es correcta y clara?'],
    ['Explicación nueva en el informe', '"Jadear no es respirar lo suficiente, aunque tenga pulso: necesita respiraciones de rescate, boca arriba, o lo que indique el personal del 9-1-1. Póngala de lado cuando respire por su cuenta." Sale si se pone de lado mientras jadea.', '¿Es correcta y clara?'],
  ] },
  { titulo: 'Caso 4. Adulto mayor', puntos: [
    ['Dónde se toma el pulso', 'Dos dedos en el lado del cuello, por debajo de la mandíbula.', '¿Son correctos el lugar y la mano?'],
    ['Compresiones', 'Brazos rectos, con los hombros casi sobre las manos. El pecho baja unos 5 cm en los adultos y 4 cm en la adolescente del caso 2.', '¿Son correctos la postura, la profundidad y el ritmo?'],
  ] },
  { titulo: 'Menú principal', puntos: [
    ['Página "Cómo hacer CPR"', 'Los pasos y las notas.', '¿Son correctos?'],
  ] },
];
