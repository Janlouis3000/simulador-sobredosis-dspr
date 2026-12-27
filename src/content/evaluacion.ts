// Hoja de evaluación del equipo (evaluar.html): los puntos que se puntúan del 1 al 5. La pidió la persona a cargo el 27 de diciembre de 2026
// para ver, puntuar y compartir el simulador con su equipo. Sigue lo que docs/revision-clinica.md deja por confirmar.
export interface Punto { id: string; titulo: string; pregunta?: string; sonido?: string }
export interface Seccion { id: string; titulo: string; nota: string; puntos: Punto[] }

export const ESCALA = ['Hay que rehacerlo', 'Necesita cambios importantes', 'Aceptable', 'Bien', 'Muy bien'] as const;
export const LISTO = ['Sí', 'Sí, con cambios', 'Todavía no'] as const;

export const SECCIONES: Seccion[] = [
  {
    id: 'casos', titulo: 'Los cuatro casos', nota: '¿La situación es creíble y se entiende qué hay que decidir en cada paso?',
    puntos: [
      { id: 'caso_fentanilo', titulo: 'Caso 1: fentanilo (baño)' },
      { id: 'caso_pastillas', titulo: 'Caso 2: pastilla falsa (sala)' },
      { id: 'caso_xilazina', titulo: 'Caso 3: xilazina y fentanilo (callejón)' },
      { id: 'caso_tardio', titulo: 'Caso 4: adulto mayor (cuarto)' },
    ],
  },
  {
    id: 'pasos', titulo: 'Los pasos que enseña', nota: '¿Enseña lo correcto y en el orden correcto?',
    puntos: [
      { id: 'pulso', titulo: 'Verificar la respiración y el pulso', pregunta: 'Si la persona no respira o jadea, se verifica el pulso, que decide si se da resucitación cardiopulmonar (CPR).' },
      { id: 'vias_aereas', titulo: 'Abrir las vías aéreas antes de la naloxona', pregunta: 'Se abren siempre primero, también durante el CPR.' },
      { id: 'respirar', titulo: 'Respiraciones de rescate y CPR' },
      { id: 'dosis', titulo: 'Segunda dosis de naloxona', pregunta: 'Se ofrece después de 3 minutos, con un dispositivo nuevo.' },
      { id: 'despertar', titulo: 'Conversación al despertar' },
    ],
  },
  {
    id: 'escena', titulo: 'Lo que se ve', nota: '¿Las posiciones y los movimientos se ven como deben ser?',
    puntos: [
      { id: 'signos', titulo: 'Signos de sobredosis', pregunta: 'Labios y uñas morados, pupilas y respiración.' },
      { id: 've_pulso', titulo: 'Dos dedos en el cuello para el pulso' },
      { id: 've_vias', titulo: 'Las dos manos al abrir las vías aéreas' },
      { id: 've_mascarilla', titulo: 'La mascarilla en las respiraciones de rescate' },
      { id: 've_compresiones', titulo: 'Las compresiones del CPR' },
      { id: 've_lado', titulo: 'La posición de rescate' },
      { id: 've_vomito', titulo: 'La arcada y el vómito' },
      { id: 've_ulceras', titulo: 'Las úlceras del caso 3', pregunta: 'Se ven de cerca con el botón "Piernas".' },
    ],
  },
  {
    id: 'sonidos', titulo: 'Lo que se oye',
    nota: 'Escuche cada sonido aquí, con audífonos y con la bocina de un teléfono. Se hicieron con inteligencia artificial: no son de ninguna persona. Dentro del caso, el sonido está apagado hasta que se oprime "Activar el sonido".',
    puntos: [
      { id: 'ronquido', titulo: 'Ronquido', pregunta: '¿Suena a vías aéreas tapadas y no a alguien dormido?', sonido: 'ronquido' },
      { id: 'gorgoteo', titulo: 'Gorgoteo', pregunta: '¿Se reconoce como líquido en la garganta?', sonido: 'gorgoteo' },
      { id: 'jadeo', titulo: 'Jadeo', pregunta: '¿Se distingue de una respiración normal?', sonido: 'jadeo' },
      { id: 'arcada', titulo: 'Arcada', pregunta: '¿Se reconoce sin resultar excesiva?', sonido: 'arcada' },
      { id: 'vomito', titulo: 'Vómito', pregunta: '¿Se reconoce sin resultar excesivo?', sonido: 'vomito' },
      { id: 'tos', titulo: 'Tos', pregunta: '¿Se reconoce sin resultar excesiva?', sonido: 'tos' },
      { id: 'sonido_caso', titulo: 'El sonido dentro del caso', pregunta: '¿Va con lo que se ve? ¿El volumen es adecuado?' },
    ],
  },
  {
    id: 'textos', titulo: 'Los textos y el informe', nota: '¿Se entienden y tratan a la persona con respeto?',
    puntos: [
      { id: 'lenguaje', titulo: 'Lenguaje claro, respetuoso y sin estigma' },
      { id: 'dano', titulo: 'Explicación del posible daño cerebral', pregunta: 'Sale en el informe al terminar el caso 4.' },
      { id: 'informe', titulo: 'Informe final', pregunta: 'Decisiones tomadas, acciones completadas y acciones a reforzar.' },
      { id: 'guias', titulo: 'Páginas "Cómo usar la naloxona" y del CPR' },
    ],
  },
  {
    id: 'general', titulo: 'En general', nota: '¿Sirve para enseñar a la comunidad?',
    puntos: [
      { id: 'facil', titulo: 'Facilidad de uso en el teléfono o la computadora' },
      { id: 'taller', titulo: 'Utilidad para los talleres' },
      { id: 'total', titulo: 'El simulador completo' },
    ],
  },
];
