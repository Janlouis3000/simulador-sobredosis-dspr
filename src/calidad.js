// Niveles de calidad de la escena 3D y vigía del rendimiento. Solo cambia cómo se dibuja: el caso avanza con las
// decisiones (sim.t), nunca con los cuadros, así que un equipo lento ve lo mismo más simple, no un caso distinto.
//
//   alta   posproceso completo (oclusión, profundidad de campo, brillo), sombras de 2048 px, hasta 2 píxeles por punto
//   media  sin oclusión ni profundidad de campo, sombras de 1024 px, hasta 1.5
//   baja   sin posproceso ni detalle fino, un píxel por punto
//   minima como baja, a la mitad de la resolución: para equipos sin tarjeta gráfica o por escritorio remoto
//
// Se empieza en alta y el vigía baja un nivel si la escena no llega a unos 26 cuadros por segundo. A la mínima solo se pasa
// con menos de 10: borrosa, los signos se leen peor. No vuelve a subir en el mismo caso: subir y bajar a cada rato se
// notaría más que quedarse en un nivel. `?calidad=alta|media|baja|minima` en la dirección fija el nivel (talleres,
// capturas) y apaga el vigía.
export const NIVELES = {
  alta: { pixeles: 2, muestras: 4, sombra: 2048, anisotropia: 8, contacto: 512, detalle: true, malla: true, posproceso: true, oclusion: true, profundidad: true, brillo: true },
  media: { pixeles: 1.5, muestras: 4, sombra: 1024, anisotropia: 4, contacto: 256, detalle: true, malla: true, posproceso: true, oclusion: false, profundidad: false, brillo: true },
  baja: { pixeles: 1, muestras: 0, sombra: 1024, anisotropia: 2, contacto: 256, detalle: false, malla: false, posproceso: false, oclusion: false, profundidad: false, brillo: false },
  minima: { pixeles: 0.5, muestras: 0, sombra: 512, anisotropia: 1, contacto: 128, detalle: false, malla: false, posproceso: false, oclusion: false, profundidad: false, brillo: false },
};
export const ORDEN = ['alta', 'media', 'baja', 'minima'];

/** Nivel pedido en la dirección (?calidad=…), o null si no se pidió ninguno conocido. */
export function nivelPedido(busqueda) {
  const q = new URLSearchParams(busqueda ?? '').get('calidad');
  return q && Object.hasOwn(NIVELES, q) ? q : null;
}

// Un cuadro de más de LENTO ms cuenta como lento. 38 ms (26 por segundo) y no 33: los teléfonos en modo de ahorro dibujan
// a 30 por segundo aunque les sobre tarjeta gráfica, y bajarles la calidad no les daría nada.
// Mide 90 cuadros o 4 segundos, lo que llegue primero: a 10 por segundo, 90 cuadros serían 9 segundos de espera.
const LENTO = 38, MUY_LENTO = 100, VENTANA = 90, TIEMPO = 4000, ESPERA = 2500, PAUSA = 250;

/** El nivel siguiente y desde cuántos ms por cuadro se pasa a él; null si ya no hay otro. */
export function siguiente(nivel) {
  const n = ORDEN[ORDEN.indexOf(nivel) + 1];
  return n ? { nivel: n, lento: n === 'minima' ? MUY_LENTO : LENTO } : null;
}

/** Vigía: recibe la duración de cada cuadro (ms) y avisa (devuelve true) cuando hay que bajar un nivel. Función pura. */
export function crearVigia({ ventana = VENTANA, tiempo = TIEMPO, espera = ESPERA } = {}) {
  let suma = 0, n = 0, falta = espera, largos = 0;
  return {
    /** Vuelve a esperar antes de medir: al empezar un caso o cambiar de nivel, los primeros cuadros no cuentan. */
    reiniciar() { suma = 0; n = 0; falta = espera; largos = 0; },
    cuadro(ms, lento = LENTO) {
      if (!(ms > 0)) return false;
      // Un cuadro larguísimo suelto es una pestaña que estuvo escondida o la página ocupada en otra cosa. Tres seguidos son
      // un equipo que no puede (por ejemplo, sin tarjeta gráfica): si se descartaran, nunca bajaría de nivel.
      largos = ms > PAUSA ? largos + 1 : 0;
      if (largos === 1 || largos === 2) return false;
      if (falta > 0) { falta -= ms; return false; }
      suma += ms; n++;
      if (n < ventana && !(suma >= tiempo && n >= 3)) return false;
      const media = suma / n;
      suma = 0; n = 0;
      if (media <= lento) return false;
      falta = espera;
      return true;
    },
  };
}
