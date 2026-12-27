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
// Grabados (src/assets/sonido_*.mp3, blender/preparar_sonidos.py): ronquido, gorgoteo, jadeo, arcada, vómito y tos. Lo demás
// se arma aquí. Pendiente: que el equipo clínico los escuche (docs/revision-clinica.md).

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
/** Volumen de cada archivo en la mezcla. */
const GRABADO = { ronquido: 0.75, gorgoteo: 0.6, jadeo: 0.85, arcada: 0.8, vomito: 0.85, tos: 0.7 };
/** Los que cuelgan de la respiración: se cortan si cambia (evento `cortar`). */
const DE_RESPIRAR = ['ronquido', 'gorgoteo', 'jadeo'];

/** Fondo de cada lugar, muy bajito para no tapar la respiración: ruido filtrado, un zumbido y un vaivén lento. */
const AMBIENTE = {
  fentanilo: { filtro: 420, ruido: 0.03, zumbido: [120, 0.004], vaiven: [0.11, 0.1] }, // baño: extractor de aire
  pastillas: { filtro: 300, ruido: 0.026, zumbido: [120, 0.003], vaiven: [0.07, 0.15] }, // sala: aire acondicionado
  xilazina: { filtro: 260, ruido: 0.055, zumbido: null, vaiven: [0.06, 0.55] }, // callejón: tránsito a lo lejos
  tardio: { filtro: 480, ruido: 0.026, zumbido: [60, 0.004], vaiven: [1.3, 0.22] }, // cuarto: abanico
};
/** Aire: [frecuencia del filtro, ancho, volumen]. La mascarilla lo vuelve más hueco. */
const VOZ_AIRE = { entra: [1500, 0.8, 0.42], sale: [850, 0.8, 0.32], rescate: [620, 1.4, 0.6], fuera: [480, 1, 0.33] };

/** Arma la mezcla en un contexto (también uno sin tiempo real, para medirla). */
export function crearMezcla(ctx, caso, destino = ctx.destination) {
  const ganancia = (v, a) => { const g = ctx.createGain(); g.gain.value = v; g.connect(a); return g; };
  const limite = ctx.createDynamicsCompressor(); // si coinciden varios sonidos no se distorsiona
  limite.threshold.value = -8; limite.ratio.value = 12; limite.attack.value = 0.003; limite.release.value = 0.2;
  limite.connect(destino);
  const general = ganancia(0, limite), cuerpo = ganancia(1, general);

  const ruido = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  { const x = ruido.getChannelData(0); let s = 1; for (let i = 0; i < x.length; i++) { s = (s * 48271) % 2147483647; x[i] = s / 1073741823.5 - 1; } }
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

  // Fondo del lugar.
  const A = AMBIENTE[caso];
  if (A) {
    const g = ganancia(A.ruido, general), vaiven = ganancia(A.ruido * A.vaiven[1], g.gain);
    soplo(filtro('lowpass', A.filtro, 0.3, g)); tono(vaiven, A.vaiven[0]);
    if (A.zumbido) tono(ganancia(A.zumbido[1], general), A.zumbido[0], 0, null, 'triangle');
  }
  // Aire de la respiración: un ruido filtrado que suena lo que diga cada cuadro.
  const aireG = ganancia(0, cuerpo), aireF = filtro('bandpass', 1500, 0.8, aireG); soplo(aireF);

  const grabados = {};
  let voces = []; // lo grabado que está sonando y cuelga de la respiración
  const cortar = () => {
    const t = ctx.currentTime;
    for (const { g, n } of voces) { g.gain.setTargetAtTime(0, t, 0.05); n.stop(t + 0.3); }
    voces = [];
  };
  function grabado(k, { espera = 0, ritmo = 1, v = 1 } = {}) {
    if (!grabados[k]) return;
    const n = ctx.createBufferSource(), g = ganancia(GRABADO[k] * v, cuerpo), voz = { g, n };
    n.buffer = grabados[k]; n.playbackRate.value = ritmo; n.connect(g); n.start(ctx.currentTime + espera);
    if (DE_RESPIRAR.includes(k)) { voces.push(voz); n.onended = () => { voces = voces.filter((x) => x !== voz); }; }
  }
  const HACER = {
    cortar,
    ronquido: () => grabado('ronquido', { ritmo: 0.95 + 0.1 * Math.random() }), // no suena igual cada vez
    gorgoteo: () => grabado('gorgoteo', { ritmo: 0.95 + 0.1 * Math.random() }),
    jadeo: () => grabado('jadeo', { ritmo: 0.94 + 0.08 * Math.random() }),
    arcada: () => grabado('arcada'),
    vomito: () => grabado('vomito'),
    tos: () => { grabado('tos'); grabado('tos', { espera: 0.42, ritmo: 0.93, v: 0.75 }); },
    // Las manos hunden el pecho: un golpe sordo y el roce de la ropa. Se deja oír en una bocina de teléfono, que casi no da graves.
    compresion() {
      const t = ctx.currentTime, g = ganancia(0, cuerpo), o = tono(g, 150, t, 0.2);
      o.frequency.exponentialRampToValueAtTime(62, t + 0.12); forma(g, t, [[0.012, 0.5], [0.18, 0]]);
      const r = ganancia(0, cuerpo); soplo(filtro('bandpass', 700, 0.7, r), t, 0.3); forma(r, t, [[0.04, 0.13], [0.12, 0.04], [0.28, 0]]);
    },
    // Clic del émbolo y, enseguida, el rocío: menos de dos décimas de segundo.
    naloxona() {
      const t = ctx.currentTime, c = ganancia(0, general);
      soplo(filtro('bandpass', 2600, 2.5, c), t, 0.04); forma(c, t, [[0.002, 0.9], [0.03, 0]]);
      const g = ganancia(0, general), k = ganancia(0, general), s = t + 0.045;
      tono(g, 1250, t, 0.05, 'triangle'); forma(g, t, [[0.002, 0.16], [0.03, 0]]);
      soplo(filtro('highpass', 3200, 0.5, k), s, 0.2); forma(k, s, [[0.015, 0.26], [0.09, 0.17], [0.19, 0]]);
    },
    // 9-1-1 en altavoz: las tres teclas (tonos DTMF) y un timbre (440 y 480 Hz, el de Estados Unidos y Puerto Rico), por una bocina pequeña.
    llamada() {
      const t = ctx.currentTime + 0.05, bocina = filtro('bandpass', 1100, 0.5, general);
      const par = (a, b, desde, dura, v) => { const g = ganancia(0, bocina); tono(g, a, desde, dura); tono(g, b, desde, dura); forma(g, desde, [[0.008, v], [dura - 0.01, v], [dura, 0]]); };
      par(852, 1477, t, 0.13, 0.1); par(697, 1209, t + 0.24, 0.13, 0.1); par(697, 1209, t + 0.48, 0.13, 0.1);
      par(440, 480, t + 1.1, 1.6, 0.09);
    },
    // Al frotarse la nariz: dos sorbos cortos, cuando la mano ya llegó.
    sorbo() {
      for (const [d, v] of [[0.8, 0.2], [1.22, 0.14]]) {
        const t = ctx.currentTime + d, g = ganancia(0, cuerpo), f = filtro('bandpass', 1300, 1.6, g);
        soplo(f, t, 0.32); f.frequency.setValueAtTime(1300, t); f.frequency.linearRampToValueAtTime(2700, t + 0.26);
        forma(g, t, [[0.06, v * 0.6], [0.2, v], [0.3, 0]]);
      }
    },
  };

  let volumen = 0;
  return {
    poner: (k, buffer) => { grabados[k] = buffer; },
    volumen(v) { volumen = v; general.gain.setTargetAtTime(v, ctx.currentTime, 0.03); },
    /** Baja a cero lo que suena, sin chasquido. */
    bajar() { cortar(); general.gain.setTargetAtTime(0, ctx.currentTime, 0.02); },
    subir() { general.gain.setTargetAtTime(volumen, ctx.currentTime, 0.08); },
    /** @param cerca de 0 (vista general) a 1 (la cámara junto a la persona) */
    sonar({ eventos, aire }, cerca = 0) {
      const t = ctx.currentTime, [f, q, v] = VOZ_AIRE[aire.tipo];
      cuerpo.gain.setTargetAtTime(0.7 + 0.3 * acotar(cerca), t, 0.2);
      if (aire.nivel > 0) { aireF.frequency.setTargetAtTime(f, t, 0.04); aireF.Q.setTargetAtTime(q, t, 0.04); }
      aireG.gain.cancelScheduledValues(t);
      aireG.gain.setTargetAtTime(aire.nivel * v, t, 0.035);
      aireG.gain.setTargetAtTime(0, t + 0.3, 0.08); // si la página se traba, el aire no se queda sonando
      for (const e of eventos) HACER[e]();
    },
  };
}

/** Los archivos, ya decodificados. El que no llegue se queda sin sonar y todo lo demás sigue igual. */
export async function cargarGrabados(ctx, poner) {
  await Promise.allSettled(Object.entries(ARCHIVOS).map(async ([k, url]) => {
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
  void cargarGrabados(ctx, mezcla.poner);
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
