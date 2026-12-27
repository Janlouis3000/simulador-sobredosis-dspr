// ================= Movimiento del cuerpo (funciones puras, sin three.js ni DOM) =================
// Curvas de tiempo de la escena 3D: respiración, compresiones de la RCP, cambios de posición y parpadeo. Solo cambia
// lo que se ve: la frecuencia respiratoria y el estado los da el motor (engine.js). La película de blender/cine.py usa
// este mismo movimiento (lo exporta cuadro por cuadro), así que lo que se corrige aquí se corrige en los dos.

const acotar = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

// Curva de mínimo tirón (minimum jerk; Flash y Hogan, 1985): así acelera y frena un movimiento humano voluntario.
// Empieza y termina con velocidad y aceleración cero.
export function minimoTiron(u) { const x = acotar(u); return acotar(x * x * x * (10 + x * (6 * x - 15))); }

/**
 * Acerca x a la meta sin tirones: arranca y frena suave, aunque la meta cambie a mitad de camino (resorte con
 * amortiguación crítica). v es la velocidad que traía. Llega casi del todo en unas 2.5 veces `tiempo` y da lo mismo con
 * cualquier cantidad de cuadros por segundo. Devuelve [x, v].
 */
export function resorte(x, v, meta, tiempo, dt) {
  const w = 2 / tiempo, e = Math.exp(-w * dt), d = x - meta, j = (v + w * d) * dt;
  return [meta + (d + j) * e, (v - w * j) * e];
}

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

// Arcada: el cuerpo se sacude un momento (0 a 1) cuando ya abrió la boca, y otra vez cada `cada` segundos mientras no vomita.
export function sacudida(t, cada = 5) {
  if (!(t >= 0)) return 0;
  const x = (t % cada) - 0.85;
  if (x < 0 || x > 0.95) return 0;
  return x < 0.25 ? minimoTiron(x / 0.25) : 1 - minimoTiron((x - 0.25) / 0.7);
}

// Respiración de rescate: 1 s para que el pecho suba, y baja solo. Una cada 5 s.
export function respiracionDeRescate(t, cada = 5) {
  const x = ((t % cada) + cada) % cada;
  if (x < 1) return minimoTiron(x);
  return x < 2.6 ? 1 - minimoTiron((x - 1) / 1.6) : 0;
}

// Cambios de posición. Un cuerpo no gira en bloque: cada parte empieza en su momento. Hay cuatro maneras de moverse:
// - rodar (boca arriba -> de lado): la persona rescatista estira el brazo de este lado en el piso, cruza el otro hasta la
//   mejilla y dobla la rodilla de allá; con la rodilla de palanca gira la cadera, el tronco y la cabeza a la vez.
// - volver (de lado -> boca arriba): lo mismo al revés; primero gira el cuerpo y después se acomodan brazos y piernas.
// - sentarse: primero recoge las piernas, después sube el tronco apoyándose en las manos y al final las lleva a las rodillas.
// - acomodar (abrir la vía aérea): todo casi a la vez.
// Una parte puede pasar por una posición de paso (PASOS en scene.js): [inicio, fin] del tramo hacia el paso y [inicio, fin]
// del tramo final. Los dos tramos se solapan, así que no se detiene en el medio. Sin paso, un solo tramo.
const CAMBIOS = {
  rodar: { dur: 2.8, _: [0.42, 0.95], raiz: [0.42, 0.95], neck: [0.42, 0.96], head: [0.42, 0.97],
    shL: [0, 0.4, 0.42, 0.95], elL: [0, 0.4, 0.42, 0.95], hand_l: [0, 0.5], elR: [0.03, 0.4], shR: [0.08, 0.5], hand_r: [0.1, 0.5],
    hipR: [0.08, 0.46, 0.42, 0.95], kneeR: [0.08, 0.46, 0.42, 0.95], ankleR: [0.08, 0.46, 0.42, 0.95] },
  volver: { dur: 2.4, _: [0.04, 0.62], raiz: [0.04, 0.62], neck: [0.04, 0.64], head: [0.04, 0.66],
    shL: [0.04, 0.62, 0.5, 1], elL: [0.04, 0.62, 0.5, 1], hand_l: [0.5, 1], shR: [0.34, 0.95], elR: [0.45, 1], hand_r: [0.4, 0.95],
    hipR: [0.04, 0.62, 0.5, 1], kneeR: [0.04, 0.62, 0.5, 1], ankleR: [0.04, 0.62, 0.5, 1] },
  sentarse: { dur: 3.2, _: [0.3, 0.88], raiz: [0.28, 0.86], neck: [0.24, 0.8], head: [0.3, 0.95],
    hipL: [0.02, 0.42, 0.34, 0.86], kneeL: [0.02, 0.42, 0.34, 0.86], ankleL: [0.02, 0.42, 0.34, 0.86],
    hipR: [0, 0.4, 0.34, 0.86], kneeR: [0, 0.4, 0.34, 0.86], ankleR: [0, 0.4, 0.34, 0.86],
    shL: [0.14, 0.58, 0.62, 0.98], elL: [0.14, 0.58, 0.62, 0.98], hand_l: [0.14, 0.58, 0.62, 0.98],
    shR: [0.12, 0.56, 0.6, 1], elR: [0.12, 0.56, 0.6, 1], hand_r: [0.12, 0.56, 0.6, 1] },
  acomodar: { dur: 1.4, _: [0, 0.95] },
};
/** Manera de pasar de una posición a otra (nombres de POSES en scene.js). */
export function tipoDeCambio(de, a) {
  if (a === 'sitting') return 'sentarse';
  if (a === 'side') return de === 'side' ? 'acomodar' : 'rodar';
  return de === 'side' || de === 'sitting' ? 'volver' : 'acomodar';
}
export const duracionCambio = (tipo) => CAMBIOS[tipo].dur;
/** Avance de una parte en u (0 a 1): [hacia el paso, hacia el final]. Sin paso, el primero es 0. */
export function avanceParte(tipo, parte, u) {
  const t = CAMBIOS[tipo][parte] ?? CAMBIOS[tipo]._, f = (i) => minimoTiron((u - t[i]) / (t[i + 1] - t[i]));
  return t.length > 2 ? [f(0), f(2)] : [0, f(0)];
}

// Parpadeo de quien está despierto: cierra en 0.1 s y abre en 0.2 s, cada 3 a 6 s (irregular, pero igual cada vez).
// Devuelve cuánto se cierra el párpado, de 0 a 1.
export function parpadeo(t) {
  const n = Math.floor(t / 4.5), x = t - n * 4.5 - 1.5 * Math.abs(Math.sin(n * 12.9898)) - 0.3;
  if (x < 0 || x > 0.3) return 0;
  return x < 0.1 ? minimoTiron(x / 0.1) : 1 - minimoTiron((x - 0.1) / 0.2);
}
