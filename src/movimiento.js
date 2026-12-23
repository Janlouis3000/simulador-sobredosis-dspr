// ================= Movimiento del cuerpo (funciones puras, sin three.js ni DOM) =================
// Curvas de tiempo de la escena 3D: respiración, compresiones de la RCP, cambios de posición y parpadeo. Solo cambia
// lo que se ve: la frecuencia respiratoria y el estado los da el motor (engine.js). La película de blender/cine.py usa
// este mismo movimiento (lo exporta cuadro por cuadro), así que lo que se corrige aquí se corrige en los dos.

const acotar = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

// Curva de mínimo tirón (minimum jerk; Flash y Hogan, 1985): así acelera y frena un movimiento humano voluntario.
// Empieza y termina con velocidad y aceleración cero.
export function minimoTiron(u) { const x = acotar(u); return acotar(x * x * x * (10 + x * (6 * x - 15))); }

// Compresiones de la RCP: 110 por minuto (AHA: de 100 a 120). Devuelve cuánto baja el esternón, de 0 (el pecho volvió
// del todo) a 1 (lo más hondo). Bajar y subir duran casi lo mismo, con una pausa corta abajo y otra arriba.
export const RITMO_RCP = 110;
export function compresion(t, ritmo = RITMO_RCP) {
  const f = (((t * ritmo) / 60) % 1 + 1) % 1;
  if (f < 0.4) return minimoTiron(f / 0.4);
  if (f < 0.48) return 1;
  if (f < 0.9) return 1 - minimoTiron((f - 0.48) / 0.42);
  return 0;
}

// Una respiración: el aire entra más rápido de lo que sale y después hay una pausa. A frecuencias bajas no se alarga
// la respiración entera, se alarga la pausa: por eso cuesta notar que alguien con una sobredosis todavía respira.
// Antes, a 4 por minuto, el pecho subía y bajaba como una ola de 15 segundos.
const ENTRA_MAX = 1.7, SALE_MAX = 2.6;
export function respiracion(t, porMinuto) {
  if (!(porMinuto > 0)) return 0;
  const T = 60 / porMinuto, entra = Math.min(0.38 * T, ENTRA_MAX), sale = Math.min(0.5 * T, SALE_MAX);
  const x = ((t % T) + T) % T;
  if (x < entra) return minimoTiron(x / entra);
  const y = (x - entra) / sale;
  if (y >= 1) return 0;
  // Sale por el retroceso elástico del pulmón: rápido al principio y lento al final.
  return (1 - minimoTiron(y)) * Math.exp(-1.2 * y);
}

// Jadeo agónico: una entrada de aire brusca y corta cada `cada` segundos, y sale sin fuerza.
export function jadeo(t, cada = 7) {
  const x = ((t % cada) + cada) % cada;
  if (x < 0.28) return minimoTiron(x / 0.28);
  return x < 1.1 ? 1 - minimoTiron((x - 0.28) / 0.82) : 0;
}

// Respiración de rescate: 1 s para que el pecho suba, y baja solo. Una cada 5 s.
export function respiracionDeRescate(t, cada = 5) {
  const x = ((t % cada) + cada) % cada;
  if (x < 1) return minimoTiron(x);
  return x < 2.6 ? 1 - minimoTiron((x - 1) / 1.6) : 0;
}

// Cambios de posición. Un cuerpo no gira en bloque: cada parte empieza en su momento. `inicio` y `fin` van de 0 a 1.
// - side: quien ayuda dobla la rodilla y cruza el brazo; la cadera hace de palanca, el tronco la sigue y la cabeza,
//   que acompaña el giro, llega al final.
// - sitting: primero se recogen las piernas y después sube el tronco; con las piernas rectas el cuerpo se levantaría
//   del piso como una tabla. La cabeza sube al final.
// - Lo demás (abrir la vía aérea, volver boca arriba): todo casi a la vez.
const PARTES = {
  side: { dur: 2.1, _: [0.25, 0.9], hipR: [0, 0.6], kneeR: [0, 0.6], ankleR: [0, 0.6], shR: [0.1, 0.8], elR: [0, 0.5], shL: [0.05, 0.75], elL: [0, 0.6], raiz: [0.28, 0.92], neck: [0.42, 1], head: [0.46, 1] },
  sitting: { dur: 2.6, _: [0.1, 0.9], neck: [0.35, 0.95], head: [0.45, 1], raiz: [0.2, 0.9], shR: [0.1, 0.85], shL: [0.1, 0.85], elR: [0.15, 0.95], elL: [0.15, 0.95], hipR: [0, 0.65], hipL: [0.04, 0.7], kneeR: [0, 0.65], kneeL: [0.04, 0.7] },
  supine: { dur: 1.9, _: [0.05, 0.9], neck: [0.2, 1], head: [0.25, 1] },
  open: { dur: 1.1, _: [0, 0.9] },
};
export const duracionCambio = (pose) => (PARTES[pose] ?? PARTES.open).dur;
export function avanceParte(pose, parte, u) {
  const P = PARTES[pose] ?? PARTES.open, [a, b] = P[parte] ?? P._;
  return minimoTiron((u - a) / (b - a));
}

// Parpadeo de quien está despierto: cierra en 0.1 s y abre en 0.2 s, cada 3 a 6 s (irregular, pero igual cada vez).
// Devuelve cuánto se cierra el párpado, de 0 a 1.
export function parpadeo(t) {
  const n = Math.floor(t / 4.5), x = t - n * 4.5 - 1.5 * Math.abs(Math.sin(n * 12.9898)) - 0.3;
  if (x < 0 || x > 0.3) return 0;
  return x < 0.1 ? minimoTiron(x / 0.1) : 1 - minimoTiron((x - 0.1) / 0.2);
}
