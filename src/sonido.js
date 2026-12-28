// ================= Sonido de la escena (Web Audio) =================
// Está apagado hasta que la persona usuaria toca el botón: ahí se crea el AudioContext y se bajan los archivos. Nada suena,
// ni se descarga, antes de ese toque.
//
// No tiene reloj propio. En cada cuadro, scene.js pasa lo que acaba de dibujar (Scene3D.escuchar) y de ahí sale todo: el aire
// sigue la velocidad con que sube y baja el pecho, el ronquido empieza cuando empieza a entrar el aire, cada compresión suena
// cuando el pecho baja y el rocío, cuando baja el émbolo.
//
// Tiene que decir lo mismo que el texto: `sonido` es lo que obsSonido() (src/sim/observaciones.ts) dice en ese momento.
//   ninguno: nada · ronca: ronquido o gárgara · debil: aire muy suave · gorgoteo: tos y gorgoteo · normal: aire suave
//
// Dos partes: crearSeguidor(), pura y con pruebas, decide qué suena; crearMezcla() lo hace sonar.
// Grabado de personas y lugares reales, de dominio público (src/assets/sonido_*.mp3, blender/preparar_sonidos.py): ronquido,
// gorgoteo, jadeo, arcada, vómito, tos, sorbo, rocío, el soplo del aire y el fondo de cada lugar. Con código: las compresiones,
// el clic del émbolo y los tonos del teléfono. Pendiente: que el equipo clínico los escuche (docs/revision-clinica.md).

const acotar = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

/** Cuánto se oye el aire, según lo que dice el texto. Al despertar crece con la agitación. */
const AIRE = { ninguno: 0, debil: 0.4, ronca: 0.25, gorgoteo: 0.3, normal: 0.55 };
/** De cada tres respiraciones de quien ronca, una suena a gárgara ("Ronca fuerte o hace ruido de gárgara"). */
const GARGARA_CADA = 3;
/** Punto de la animación de la naloxona en que baja el émbolo (animarNaloxona en scene.js). */
const EMBOLO = 0.55;

/**
 * Convierte cuadros de la escena en sonidos. Cada cuadro:
 * { dt, modo: 'propia' | 'jadeo' | 'rescate' | 'nada', amp: cuánto aire hay en el pecho, sq: cuánto baja con la compresión,
 *   sonido: ver arriba, despierta, agit, telefono, nalox: avance de la animación o null, dosis, reducido,
 *   sacudida: cuánto la mueve la arcada, boca: la secuencia del vómito va por la boca abierta, charco, gesto }
 * Devuelve { eventos, aire: { nivel: 0 a 1, tipo: 'entra' | 'sale' | 'rescate' | 'fuera' } }.
 */
export function crearSeguidor() {
  let a = null, respiraciones = 0;
  return (c) => {
    const eventos = [], antes = a ?? c, primero = !a;
    a = c;
    const cruza = (k, x) => antes[k] < x && c[k] >= x, empieza = (k) => !antes[k] && Boolean(c[k]);
    if (primero) return { eventos, aire: { nivel: 0, tipo: 'entra' } };

    if (c.modo !== antes.modo || c.sonido !== antes.sonido) {
      eventos.push('cortar'); // el ronquido se corta al abrir las vías aéreas o al ponerla de lado, no al terminar el archivo
      respiraciones = 0;
      if (c.sonido === 'gorgoteo' && c.modo !== 'nada') eventos.push('tos');
    }
    // Mientras vomita o hace arcadas, eso es lo que se oye.
    if (!c.boca && cruza('amp', 0.02)) {
      if (c.modo === 'jadeo') eventos.push(c.sonido === 'gorgoteo' ? 'gorgoteo' : 'jadeo');
      else if (c.modo === 'propia' && c.sonido === 'gorgoteo') eventos.push('gorgoteo');
      else if (c.modo === 'propia' && c.sonido === 'ronca') eventos.push(++respiraciones % GARGARA_CADA ? 'ronquido' : 'gorgoteo');
    }
    if (cruza('sq', 0.5)) eventos.push('compresion');
    if (c.nalox !== null && c.nalox >= EMBOLO && antes.nalox !== null && antes.nalox < EMBOLO) eventos.push('naloxona');
    if (c.reducido && c.dosis > antes.dosis) eventos.push('naloxona'); // con movimiento reducido la mano no se anima
    if (empieza('telefono')) eventos.push('llamada');
    if (cruza('sacudida', 0.2)) eventos.push('cortar', 'arcada');
    if (empieza('charco')) eventos.push('cortar', 'vomito');
    if (c.gesto === 'manoNariz' && antes.gesto !== 'manoNariz') eventos.push('sorbo');

    // El aire se oye por lo rápido que se mueve, no por cuánto hay: en la pausa entre respiraciones no suena nada.
    let nivel = 0, tipo = 'entra';
    const flujo = c.dt > 0 && c.modo === antes.modo ? (c.amp - antes.amp) / c.dt : 0;
    if (Math.abs(flujo) < 4 && !c.boca) { // más que eso es un salto al cambiar la frecuencia, no una respiración
      if (c.modo === 'rescate') { nivel = acotar(Math.abs(flujo) / 2.1); tipo = flujo > 0 ? 'rescate' : 'fuera'; }
      else if (c.modo === 'propia') {
        const fuerza = c.despierta ? 0.6 + 0.4 * acotar(c.agit) : AIRE[c.sonido] ?? 0;
        tipo = flujo > 0 ? 'entra' : 'sale';
        nivel = acotar(Math.abs(flujo) / 1.2) * fuerza;
      }
    }
    return { eventos, aire: { nivel, tipo } };
  };
}

/** Posición del control (0 a 100) a volumen: el oído nota más los cambios cuando suena bajito. */
export const aVolumen = (control) => acotar(control / 100) ** 2;

// ---------- Cómo suena ----------
const ARCHIVOS = Object.fromEntries(Object.entries(import.meta.glob('./assets/sonido_*.mp3', { query: '?url', import: 'default', eager: true }))
  .map(([ruta, url]) => [/sonido_(\w+)\.mp3$/.exec(ruta)[1], url]));
/** Volumen de cada sonido en la mezcla. Los archivos ya vienen igual de fuertes al oído. */
const GRABADO = { ronquido: 0.9, gorgoteo: 0.85, jadeo: 1, arcada: 0.8, vomito: 0.9, tos: 0.8, sorbo: 0.38, rocio: 1.05 };
/** La voz de cada caso: la muchacha del caso 2 tiene su propio ronquido y su tos; lo demás va algo más agudo. */
const VOZ = { pastillas: { sufijo: '_m', ritmo: 1.18 } };
/** Archivos que sirven para un sonido (`ronquido_1`, `ronquido_2`…). Si hay de la voz del caso (`_m`), solo esos. */
export function tomasDe(k, nombres, sufijo = '') {
  const de = (raiz) => nombres.filter((n) => n === raiz || (n.startsWith(`${raiz}_`) && /^\d+$/.test(n.slice(raiz.length + 1)))).sort();
  const propias = sufijo ? de(k + sufijo) : [];
  return propias.length ? { tomas: propias, propia: true } : { tomas: de(k), propia: false };
}
/** Los que cuelgan de la respiración: se cortan si cambia (evento `cortar`). */
const DE_RESPIRAR = ['ronquido', 'gorgoteo', 'jadeo'];

/** Fondo de cada lugar, muy bajito para no tapar la respiración: extractor en el baño, aire acondicionado en la sala, calle a
 *  lo lejos en el callejón y abanico en el cuarto. */
const FONDO = { fentanilo: 0.018, pastillas: 0.032, xilazina: 0.045, tardio: 0.04 };
/** Los que se repiten sin parar: cuánto dura la vuelta y dónde empieza (AIRE_DURA, FONDO_DURA y SOBRA en preparar_sonidos.py). */
const VUELTA = { aire: 2.4, fondo: 6, desde: 0.15 };
/** Volumen del soplo real al entrar y al salir el aire. Al entrar suena más. */
const SOPLO = { entra: 1.1, sale: 0.85 };
/** Eco de cada lugar: cuánto dura (segundos), cuánto se oye y hasta qué frecuencia. Las losetas del baño devuelven casi todo;
 *  en el callejón solo contestan las paredes, tarde y poco. */
const ECO = {
  fentanilo: { dura: 0.6, nivel: 0.3, filtro: 5200, tarda: 0.006 },
  pastillas: { dura: 0.32, nivel: 0.14, filtro: 3200, tarda: 0.01 },
  xilazina: { dura: 0.55, nivel: 0.1, filtro: 2600, tarda: 0.028 },
  tardio: { dura: 0.28, nivel: 0.14, filtro: 3000, tarda: 0.008 },
};
/** Aire por la mascarilla (`rescate` y `fuera`), más hueco, y respaldo de `entra` y `sale` si no llegan los grabados:
 *  [frecuencia del filtro, ancho, volumen]. */
const VOZ_AIRE = { entra: [1500, 0.8, 0.42], sale: [850, 0.8, 0.32], rescate: [620, 1.4, 0.6], fuera: [480, 1, 0.33] };

/** Arma la mezcla en un contexto (también uno sin tiempo real, para medirla). */
export function crearMezcla(ctx, caso, destino = ctx.destination) {
  const ganancia = (v, a) => { const g = ctx.createGain(); g.gain.value = v; g.connect(a); return g; };
  const limite = ctx.createDynamicsCompressor(); // si coinciden varios sonidos no se distorsiona
  limite.threshold.value = -8; limite.ratio.value = 12; limite.attack.value = 0.003; limite.release.value = 0.2;
  limite.connect(destino);
  const general = ganancia(0, limite), escena = ganancia(1, general), cuerpo = ganancia(1, escena); // escena: lo que hace eco

  let semilla = 1;
  const azar = () => { semilla = (semilla * 48271) % 2147483647; return semilla / 1073741823.5 - 1; };
  const buffer = (canales, segundos, f) => {
    const b = ctx.createBuffer(canales, Math.ceil(ctx.sampleRate * segundos), ctx.sampleRate);
    for (let c = 0; c < canales; c++) { const x = b.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] = f(i / ctx.sampleRate); }
    return b;
  };
  const ruido = buffer(1, 3, azar);
  const filtro = (tipo, f, q, a) => { const b = ctx.createBiquadFilter(); b.type = tipo; b.frequency.value = f; b.Q.value = q; b.connect(a); return b; };
  const soplo = (a, desde = 0, dura = null) => {
    const n = ctx.createBufferSource(); n.buffer = ruido; n.loop = true; n.connect(a);
    n.start(desde, (desde * 7.3) % 3); if (dura) n.stop(desde + dura);
    return n;
  };
  const tono = (a, f, desde = 0, dura = null, tipo = 'sine') => {
    const o = ctx.createOscillator(); o.type = tipo; o.frequency.value = f; o.connect(a); o.start(desde); if (dura) o.stop(desde + dura);
    return o;
  };
  /** Sube y baja: [segundo, volumen], sin chasquidos. */
  const forma = (g, t, puntos) => { g.gain.setValueAtTime(0, t); for (const [s, v] of puntos) g.gain.linearRampToValueAtTime(v, t + s); };

  // Eco del lugar: ruido que se apaga, distinto en cada oído. Sin él, todo suena pegado a la bocina y no en el cuarto.
  const E = ECO[caso];
  if (E) {
    const c = ctx.createConvolver(), d = ctx.createDelay(0.1); d.delayTime.value = E.tarda;
    c.buffer = buffer(2, E.dura, (t) => azar() * Math.exp(-6.9 * t / E.dura));
    escena.connect(d); d.connect(c); c.connect(filtro('lowpass', E.filtro, 0.3, ganancia(E.nivel, general)));
  }

  // Aire de la respiración: un ruido filtrado que suena lo que diga cada cuadro. Dos resonancias, como en la garganta y la
  // boca: con una sola parecía estática de radio.
  const aireG = ganancia(0, cuerpo), aireF = filtro('bandpass', 1500, 0.8, aireG), aireF2 = filtro('bandpass', 3450, 2, ganancia(0.5, aireG));
  { const n = soplo(aireF); n.connect(aireF2); }

  // Lo que se repite sin parar. El fondo va en los dos oídos, cada uno en otro punto de la vuelta, para que rodee.
  const continuo = (buffer, dura, a, corrido = 0) => {
    const n = ctx.createBufferSource();
    n.buffer = buffer; n.loop = true; n.loopStart = VUELTA.desde; n.loopEnd = VUELTA.desde + dura;
    n.connect(a); n.start(0, VUELTA.desde + corrido);
  };
  const soplos = { entra: null, sale: null }; // el aire real, cuando llega
  function ponerContinuo(k, buffer) {
    if (k === `fondo_${caso}`) {
      const lados = ctx.createChannelMerger(2); lados.connect(ganancia(FONDO[caso], general));
      for (const lado of [0, 1]) { const g = ctx.createGain(); g.connect(lados, 0, lado); continuo(buffer, VUELTA.fondo, g, lado * VUELTA.fondo * 0.43); }
    } else if (k === 'aire_entra' || k === 'aire_sale') {
      const tipo = k === 'aire_entra' ? 'entra' : 'sale';
      soplos[tipo] = ganancia(0, cuerpo); continuo(buffer, VUELTA.aire, soplos[tipo]);
    }
  }

  const grabados = {};
  let voces = []; // lo grabado que está sonando y cuelga de la respiración
  const cortar = () => {
    const t = ctx.currentTime;
    for (const { g, n } of voces) { g.gain.setTargetAtTime(0, t, 0.05); n.stop(t + 0.3); }
    voces = [];
  };
  const ultima = {}, voz = VOZ[caso];
  function grabado(k, { ritmo = 1, espera = 0, a = cuerpo } = {}) {
    // Las tomas van por turnos: la misma dos veces seguidas suena a grabación. La que no haya llegado no cuenta.
    const { tomas, propia } = tomasDe(k, Object.keys(grabados), voz?.sufijo);
    if (!tomas.length) return;
    const i = ultima[k] = ((ultima[k] ?? -1) + 1) % tomas.length;
    if (voz && !propia && k !== 'rocio') ritmo *= voz.ritmo;
    const n = ctx.createBufferSource(), g = ganancia(GRABADO[k], a), suena = { g, n };
    n.buffer = grabados[tomas[i]]; n.playbackRate.value = ritmo; n.connect(g); n.start(ctx.currentTime + espera);
    if (DE_RESPIRAR.includes(k)) { voces.push(suena); n.onended = () => { voces = voces.filter((x) => x !== suena); }; }
  }
  const HACER = {
    cortar,
    ronquido: () => grabado('ronquido', { ritmo: 0.95 + 0.1 * Math.random() }), // no suena igual cada vez
    gorgoteo: () => grabado('gorgoteo', { ritmo: 0.95 + 0.1 * Math.random() }),
    jadeo: () => grabado('jadeo', { ritmo: 0.94 + 0.08 * Math.random() }),
    arcada: () => grabado('arcada'),
    vomito: () => grabado('vomito'),
    tos: () => grabado('tos'), // la grabación ya trae más de una
    // Las manos hunden el pecho: un golpe sordo y el roce de la ropa. Se deja oír en una bocina de teléfono, que casi no da graves.
    compresion() {
      const t = ctx.currentTime, g = ganancia(0, cuerpo), o = tono(g, 150, t, 0.2);
      o.frequency.exponentialRampToValueAtTime(62, t + 0.12); forma(g, t, [[0.012, 0.5], [0.18, 0]]);
      const r = ganancia(0, cuerpo); soplo(filtro('bandpass', 700, 0.7, r), t, 0.3); forma(r, t, [[0.04, 0.13], [0.12, 0.04], [0.28, 0]]);
    },
    // Clic del émbolo y, enseguida, el rocío.
    naloxona() {
      const t = ctx.currentTime, c = ganancia(0, escena), g = ganancia(0, escena);
      soplo(filtro('bandpass', 2600, 2.5, c), t, 0.04); forma(c, t, [[0.002, 0.6], [0.03, 0]]);
      tono(g, 1250, t, 0.05, 'triangle'); forma(g, t, [[0.002, 0.1], [0.03, 0]]);
      grabado('rocio', { espera: 0.04, a: escena });
    },
    // 9-1-1 en altavoz: las tres teclas (tonos DTMF) y un timbre (440 y 480 Hz, el de Estados Unidos y Puerto Rico), por una bocina pequeña.
    llamada() {
      const t = ctx.currentTime + 0.05, bocina = filtro('bandpass', 1100, 0.5, escena);
      const par = (a, b, desde, dura, v) => { const g = ganancia(0, bocina); tono(g, a, desde, dura); tono(g, b, desde, dura); forma(g, desde, [[0.008, v], [dura - 0.01, v], [dura, 0]]); };
      par(852, 1477, t, 0.13, 0.1); par(697, 1209, t + 0.24, 0.13, 0.1); par(697, 1209, t + 0.48, 0.13, 0.1);
      par(440, 480, t + 1.1, 1.6, 0.09);
    },
    sorbo: () => grabado('sorbo', { espera: 0.8 }), // cuando la mano ya llegó a la nariz
  };

  let volumen = 0;
  return {
    poner: (k, buffer) => { if (/^(aire|fondo)_/.test(k)) ponerContinuo(k, buffer); else grabados[k] = buffer; },
    volumen(v) { volumen = v; general.gain.setTargetAtTime(v, ctx.currentTime, 0.03); },
    /** Baja a cero lo que suena, sin chasquido. */
    bajar() { cortar(); general.gain.setTargetAtTime(0, ctx.currentTime, 0.02); },
    subir() { general.gain.setTargetAtTime(volumen, ctx.currentTime, 0.08); },
    /** @param cerca de 0 (vista general) a 1 (la cámara junto a la persona) */
    sonar({ eventos, aire }, cerca = 0) {
      const t = ctx.currentTime, [f, q, v] = VOZ_AIRE[aire.tipo];
      cuerpo.gain.setTargetAtTime(0.7 + 0.3 * acotar(cerca), t, 0.2);
      if (aire.nivel > 0) { aireF.frequency.setTargetAtTime(f, t, 0.04); aireF.Q.setTargetAtTime(q, t, 0.04); aireF2.frequency.setTargetAtTime(f * 2.3, t, 0.04); }
      const real = soplos[aire.tipo]; // el aire de la mascarilla no tiene grabación
      for (const [g, x] of [[aireG, real ? 0 : aire.nivel * v], [soplos.entra, aire.tipo === 'entra' ? aire.nivel * SOPLO.entra : 0], [soplos.sale, aire.tipo === 'sale' ? aire.nivel * SOPLO.sale : 0]]) {
        if (!g) continue;
        g.gain.cancelScheduledValues(t);
        g.gain.setTargetAtTime(x, t, 0.035);
        g.gain.setTargetAtTime(0, t + 0.3, 0.08); // si la página se traba, el aire no se queda sonando
      }
      for (const e of eventos) HACER[e]();
    },
  };
}

/** Los archivos, ya decodificados (de los fondos, solo el del caso). El que no llegue se queda sin sonar y todo lo demás sigue igual. */
export async function cargarGrabados(ctx, poner, caso) {
  await Promise.allSettled(Object.entries(ARCHIVOS).filter(([k]) => !k.startsWith('fondo_') || k === `fondo_${caso}`).map(async ([k, url]) => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    const datos = await r.arrayBuffer();
    // Con funciones y no con la promesa: el Safari de equipos viejos solo entiende esta forma.
    poner(k, await new Promise((listo, mal) => { ctx.decodeAudioData(datos, listo, mal); }));
  }));
}

export const haySonido = () => typeof window !== 'undefined' && 'AudioContext' in window;

/**
 * Enciende el sonido de un caso. Hay que llamarla dentro del toque: Safari no deja empezar el audio de otra manera.
 * @param {string} caso
 * @param {number} control volumen, de 0 a 100
 */
export function encender(caso, control) {
  const ctx = new AudioContext({ latencyHint: 'interactive' });
  const mezcla = crearMezcla(ctx, caso);
  let seguir = crearSeguidor(), callado = false, cerrado = false, espera = 0;
  mezcla.volumen(aVolumen(control));
  ctx.resume().catch(() => { /* el navegador no lo permitió: la simulación sigue igual */ });
  void cargarGrabados(ctx, mezcla.poner, caso);
  return {
    /** Un cuadro de la escena (Scene3D.escuchar). */
    cuadro(/** @type {any} */ c) { if (!callado && !cerrado) mezcla.sonar(seguir(c), c.cerca); },
    volumen(/** @type {number} */ v) { mezcla.volumen(aVolumen(v)); if (callado) mezcla.bajar(); },
    /** Pausa, tiempo agotado o pestaña escondida. Al volver no suena lo que pasó mientras tanto. */
    callar(/** @type {boolean} */ si) {
      if (cerrado || si === callado) return;
      callado = si; clearTimeout(espera);
      if (si) { mezcla.bajar(); espera = window.setTimeout(() => { void ctx.suspend().catch(() => {}); }, 120); }
      else { seguir = crearSeguidor(); void ctx.resume().catch(() => {}); mezcla.subir(); }
    },
    apagar() {
      if (cerrado) return;
      cerrado = true; clearTimeout(espera); mezcla.bajar();
      window.setTimeout(() => { void ctx.close().catch(() => {}); }, 120);
    },
  };
}
