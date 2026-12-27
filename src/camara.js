// La cámara de la escena: quién la tiene y desde dónde se ve cada cosa. Aquí solo hay datos y reglas, sin three ni navegador
// (pruebas en camara.test.js); quien la mueve es scene.js.
//
// La cámara es de uno solo a la vez:
//   - de quien usa el simulador, si escogió una vista o la movió;
//   - o prestada (`TURNOS`), mientras se ve algo de cerca.
// Quien la toma prestada la devuelve al terminar, a la vista que había antes del primer préstamo, aunque haya pasado de uno a
// otro (la dosis llega cuando todavía se ve la boca, por ejemplo). Si mientras tanto la persona escogió otra vista o la movió, se queda
// donde la dejó. Una excepción: si el vómito interrumpe la conversación, después vuelve a la conversación.
// Antes cada animación guardaba su propia vista de regreso y había que acordarse de pasarla de una a otra.

/** revisar: la última decisión (respiración, labios, pupilas, pulso, conversación). ayuda: las manos de quien ayuda y las compresiones. dosis: la mano con la naloxona. boca: la saliva antes del vómito. */
export const TURNOS = ['revisar', 'ayuda', 'dosis', 'boca'];

export function crearTurnos() {
  let vista = 'wide', movida = false, turno = null, antes = null, charla = false;
  const dePersona = () => { turno = antes = null; charla = false; };
  return {
    /** La última vista con nombre que se pidió: 'wide', 'chest', 'face', 'legs' o 'talk'. */
    get vista() { return vista; },
    /** La persona la movió desde entonces. */
    get movida() { return movida; },
    /** Quién la tiene prestada, o null si es de la persona. */
    get turno() { return turno; },
    /** Va a una vista con nombre. No cambia de quién es. */
    ver(v) { vista = v; movida = false; },
    /** La persona escogió una vista con los botones. */
    escoger(v) { dePersona(); vista = v; movida = false; },
    /** La persona la movió: arrastró, giró o acercó. */
    mover() { dePersona(); movida = true; },
    /** Alguien la toma prestada. lugar: dónde está ahora ({ pos, target }), para volver ahí. */
    tomar(quien, lugar) {
      if (!TURNOS.includes(quien)) throw new Error(`Turno desconocido: ${quien}`);
      antes ??= { ...lugar, vista, movida };
      charla = quien === 'boca' && (charla || (turno === 'revisar' && vista === 'talk'));
      turno = quien; movida = false;
    },
    /** La devuelve: queda como la tenía la persona. Da a dónde volver, o null si ya no era suya (la tomó otro o la persona). */
    soltar(quien) {
      if (quien === 'revisar' && turno !== quien) charla = false; // la conversación terminó mientras tanto
      if (turno !== quien) return null;
      if (charla) { turno = 'revisar'; vista = 'talk'; movida = charla = false; return { vista, movida }; }
      const a = antes; dePersona(); ({ vista, movida } = a);
      return a;
    },
    reiniciar() { dePersona(); vista = 'wide'; movida = false; },
  };
}

/**
 * Si de verdad arrastró. Tocar la escena no cuenta, ni deslizar un dedo hacia arriba o abajo, que mueve la página: antes, bajar la página
 * en el teléfono con el dedo sobre la escena contaba como mover la cámara y ya no volvía de lo que se estaba revisando.
 * dx, dy: cuánto se movió, en píxeles.
 */
export function arrastro(dx, dy, { tactil = false, dedos = 1 } = {}) {
  if (tactil && dedos === 1) return Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy);
  return Math.hypot(dx, dy) > 4;
}

// Vistas fijas: [cámara, a dónde mira], en metros. Con la persona boca arriba, la cabeza va hacia -z, el frente hacia +y y +x es el
// lado de la cámara, donde se arrodilla quien ayuda.
const FIJAS = {
  // Vista general, por posición. De lado va por delante de la persona: desde la de boca arriba se veía la espalda, y lo que
  // importa es la cara libre, la mano junto a la barbilla y la rodilla de apoyo.
  general: [[1.57, 1.57, 1.35], [-0.02, 0.08, 0.05]],
  side: [[1.95, 1.15, -0.3], [0.1, 0.1, 0.02]],
  sitting: [[1.75, 1.55, 1.6], [-0.02, 0.3, 0]],
  // Compresiones, desde el lado de la cabeza y a media altura: dónde van las manos, los brazos rectos y cuánto baja el pecho. En z no
  // pasa de -0.8: más allá está el contenedor del callejón.
  rcp: [[0.88, 0.72, -0.8], [0, 0.17, -0.35]],
};
// En la sala, de frente la mesa de centro tapa la mano, el brazo y el teléfono: se ve por encima de ella y, las
// compresiones, desde el lado de la cabeza. En el callejón, de lado, algo más hacia los pies, para que se vean también las
// heridas de las piernas.
const POR_CASO = {
  xilazina: { side: [[1.75, 1.15, 0.75], [0.1, 0.1, 0.08]] },
  pastillas: { side: [[0.9, 1.9, -0.5], [0.12, 0.1, -0.08]], rcp: [[0.6, 0.8, -1.05], [0, 0.17, -0.35]] },
};
/**
 * Vista fija de un caso: 'rcp', 'lado' o la general de una posición ('supine', 'open', 'side', 'sitting'). El giro a la posición de
 * rescate ('lado') se ve desde la general: desde el frente, los brazos de quien ayuda apuntaban a la cámara y solo se veían los guantes.
 */
export const vistaFija = (que, caso) => POR_CASO[caso]?.[que] ?? FIJAS[que] ?? FIJAS.general;

// Vistas que siguen a la cabeza: lo mismo, pero medido desde ella.
export const DESDE_LA_CABEZA = {
  // Conversación al despertar: plano medio a la altura de los ojos, como entre dos personas sentadas. De lejos no se leía la cara.
  conversa: [[0.78, 0, 1.02], [0, -0.15, 0.1]],
  // La cara, sentada: desde ese mismo lado y algo por debajo de los ojos. Desde arriba, al bajar la cabeza solo se veía el pelo.
  caraSentada: [[0.27, -0.12, 0.64], [0, -0.012, 0.075]],
  // Vías aéreas: de cerca y de perfil, un poco desde arriba. Se distinguen la inclinación, las dos manos y la cara.
  via: [[0.42, 0.61, -0.02], [0, 0.05, 0]],
  // Respiraciones: la mascarilla y el pecho en el mismo cuadro. Se ven los labios y cómo sube el pecho, y el antebrazo que cruza sale por abajo.
  aire: [[0.46, 0.66, 0], [-0.08, 0.06, 0.12]],
};

/** De dónde sale la toma de entrada, como la primera de la película, y cuántos segundos tarda su resorte. */
export const ENTRADA = { desde: [[2.3, 0.85, 1.95], [-0.35, 0.5, -0.35]], tiempo: 1.5 };
