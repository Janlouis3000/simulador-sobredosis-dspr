// Intérprete del árbol de decisiones. Funciones puras: reciben una partida y devuelven otra nueva (la anterior no
// cambia), así cada transición se puede probar sola. El motor fisiológico (engine.js) decide qué le pasa al cuerpo;
// el árbol decide qué se pregunta y qué opciones hay.
import { advance, createSim } from '../engine';
import type { AccionMotor, Sim } from '../engine';
import { CLINICA } from './config/clinica';
import {
  clasificarRespiracion, clasificarRespuesta, esperaHastaDosis, faltaParaDosis, hayQueVerificarPulso, jadea, obsColor, obsPulso, obsPupilas, obsRespiracion, obsRespuesta, obsSonido,
} from './observaciones';
import { estadoRespiratorio, posicionCorporal, posicionMotor, posicionRequerida, rcpPermitida } from './posicion';
import type {
  AccionCritica, CaseDefinition, Clasificacion, Condicion, DecisionNode, DecisionOption, DecisionTree, DialogueProfile, EstadoDialogo,
  EventoArbol, Observable, Observacion, Partida, TrainingProfile,
} from './tipos';

export interface PasoPractica {
  q: string;
  o: { t: string; ok?: boolean; fb: string; sec?: number; f?: number; wasted?: boolean }[];
}

export interface Contexto {
  arbol: DecisionTree;
  caso: CaseDefinition;
  dialogos: Record<string, DialogueProfile>;
  /** Las tres decisiones de la práctica de naloxona (NARC_STEPS en content.js). */
  practica: PasoPractica[];
  /** Respuesta de "llamar al 9-1-1" durante la conversación (LLAMAR en content.js). */
  llamarEnDialogo: { d: number };
  /** Azar inyectable para pruebas (variante de la conversación y orden de las respuestas). */
  azar?: () => number;
  /** Fija la emoción al despertar (capturas, talleres y pruebas). */
  emocionFija?: string | null;
}

const TERMINAN: EventoArbol[] = ['ems', 'death', 'timeout'];

export function nodo(ctx: Contexto, id: string): DecisionNode {
  const n = ctx.arbol.nodes.find((x) => x.id === id);
  if (!n) throw new Error(`Nodo inexistente: ${id}`);
  return n;
}

function clonar(p: Partida): Partida {
  return structuredClone(p);
}

function sumar<T>(lista: T[], v: T): void {
  if (!lista.includes(v)) lista.push(v);
}

export function quedanDispositivos(s: Sim): boolean {
  return s.doses.length < CLINICA.dispositivosEnKit;
}

/** ¿Ya le entró alguna dosis de naloxona? */
export function leEntroNaloxona(s: Sim): boolean {
  return s.doses.some((d) => d.f > 0);
}

export function cumple(ctx: Contexto, p: Partida, c: Condicion): boolean {
  switch (c) {
    // Una dosis perdida en el aire no es naloxona dada: si un evento corta la práctica, se puede dar con el otro dispositivo.
    case 'sin_naloxona': return !leEntroNaloxona(p.sim) && quedanDispositivos(p.sim);
    case 'naloxona_perdida': return !leEntroNaloxona(p.sim) && !quedanDispositivos(p.sim);
    case 'dosis_extra_si_respira': return ctx.caso.dosisExtraSiRespira;
    case 'dosis_extra_indicada': return ctx.caso.dosisExtraSiRespira || clasificarRespiracion(p.sim, true) !== 'respira_normal';
    case 'intervalo_dosis_cumplido': return leEntroNaloxona(p.sim) && faltaParaDosis(p.sim) === 0;
    case 'quedan_dispositivos': return quedanDispositivos(p.sim);
    case 'sin_dispositivos': return !quedanDispositivos(p.sim);
    case 'falta_intervalo': return p.sim.doses.length > 0 && faltaParaDosis(p.sim) > 0;
    case 'sin_911': return p.sim.called911 === null;
    case 'con_911': return p.sim.called911 !== null;
    case 'no_responde': return clasificarRespuesta(p.sim) === 'no_responde';
    // Igual que el motor: de lado, la vía aérea cuenta como abierta.
    case 'via_aerea_abierta': return p.sim.airwayOpen || p.sim.position === 'lado';
    case 'signos_criticos': return (ctx.caso.signosCriticos ?? []).every((f) => p.flags.includes(f));
    case 'no_respira_o_jadea': return p.flags.includes('pulso_requerido');
    case 'pulso_si_hace_falta': return !p.flags.includes('pulso_requerido') || p.flags.includes('pulse_checked');
    case 'jadea': return jadea(p.sim);
    case 'de_lado': return p.sim.position === 'lado';
    case 'boca_arriba': return p.sim.position === 'espalda';
    case 'menor_de_edad': return ctx.caso.menorDeEdad ?? false;
    case 'rcp_permitida': return rcpPermitida({
      position: posicionCorporal(p.sim), surfaceIsFirm: ctx.caso.superficieFirme ?? true, breathingState: estadoRespiratorio(p.sim),
    });
  }
}

export function opcionesDisponibles(ctx: Contexto, p: Partida): DecisionOption[] {
  const n = nodo(ctx, p.nodo);
  return (n.options ?? []).filter((o) =>
    (!o.perfiles || o.perfiles.includes(p.perfil)) && (o.requiere ?? []).every((c) => cumple(ctx, p, c))
    && !(o.ocultarSiFlags ?? []).some((f) => p.flags.includes(f)));
}

export function crearPartida(ctx: Contexto, perfil: TrainingProfile): Partida {
  const p: Partida = {
    casoId: ctx.caso.id, perfil, nodo: ctx.arbol.inicio, sim: createSim(ctx.caso.motor), registro: [], acciones: [], flags: [],
    dispositivosUsados: 0, observaciones: [], ultimoEvento: null, dialogo: null, terminada: false, fin: null,
  };
  return irA(ctx, p, ctx.arbol.inicio, null);
}

// ---------- Efectos ----------
function darDosis(p: Partida, f: number): void {
  p.sim.doses.push({ t: p.sim.t, f });
  p.dispositivosUsados = p.sim.doses.length;
}

function llamar(p: Partida): void {
  if (p.sim.called911 === null) p.sim.called911 = p.sim.t;
  sumar<AccionCritica>(p.acciones, 'llamar_911');
}

/**
 * Árbol v2: antes del vómito se ven las señales (saliva, arcadas) y la persona usuaria puede ponerla de lado a
 * tiempo. El motor marca el vómito en el mismo segundo en que se desencadena (o al cumplirse vomitPending); si en ese
 * segundo la persona está boca arriba y debería estar de lado, el vómito se deja para ventanaVomito segundos después
 * (presentación) y se avisa con 'arcadas'. engine.js y su calibración no cambian: solo se mueve el aviso.
 * Devuelve los eventos sin 'vomit' y con 'arcadas', o null si no hay que avisar.
 */
function senalesDeVomito(p: Partida, ev: EventoArbol[]): EventoArbol[] | null {
  const s = p.sim;
  if (!ev.includes('vomit') || s.vomitAt !== s.t || p.flags.includes('senales_vomito')) return null;
  sumar(p.flags, 'senales_vomito');
  if (s.position === 'lado' || posicionRequerida(s, { vomitingRisk: true }) !== 'recovery_side') return null;
  p.observaciones.push({ t: s.t, clave: 'obs.evento.senales_vomito' });
  s.vomitAt = null;
  s.vomitHandled = false;
  s.vomitPending = s.t + CLINICA.tiempos.ventanaVomito;
  return ['arcadas', ...ev.filter((x) => x !== 'vomit')];
}

/** Avanza el motor; devuelve los eventos del segundo en que se detuvo (vacío si no hubo ninguno). */
function correr(ctx: Contexto, p: Partida, seg: number, accion: AccionMotor | undefined): EventoArbol[] {
  if (seg <= 0) return [];
  const ev: EventoArbol[] = advance(p.sim, seg, accion ?? 'none');
  if (!ctx.arbol.reglas?.senalesVomito || p.sim.left) return ev;
  return senalesDeVomito(p, ev) ?? ev;
}

function esperarHastaEvento(ctx: Contexto, p: Partida): EventoArbol[] {
  for (;;) {
    const ev = correr(ctx, p, CLINICA.tiempos.pasoEsperaEms, 'none');
    if (ev.length) return ev;
  }
}

function observar(s: Sim, o: Observable): Observacion[] {
  switch (o) {
    case 'respuesta': return [obsRespuesta(s)];
    case 'respiracion': return [obsRespiracion(s), obsSonido(s)];
    case 'pulso': return [obsPulso(s)];
    case 'color': return [obsColor(s)];
    case 'pupilas': return [obsPupilas(s)];
  }
}

/** Clasificación de un nodo de evaluación con el estado del motor (y de la conversación). */
function clasificar(p: Partida, n: DecisionNode): Clasificacion {
  switch (n.evalua) {
    case 'respuesta': return clasificarRespuesta(p.sim);
    // Evaluación inicial sin orden fijo: si responde, vigilar; si no, según la respiración.
    case 'inicial': return clasificarRespuesta(p.sim) === 'responde' ? 'responde' : clasificarRespiracion(p.sim, false);
    case 'transporte': return p.dialogo?.fin === 'calma' ? 'acepta_transporte' : 'rechaza_transporte';
    default: return clasificarRespiracion(p.sim, n.evalua === 'respiracion_propia');
  }
}

/**
 * De los eventos de un mismo segundo (advance() los da en orden fijo), el que decide a qué nodo ir: el que termina
 * el caso (llega la ambulancia, muerte o fin del tiempo), si hay uno; si no, el primero. Así, si la ambulancia llega
 * en el mismo segundo en que la persona vomita o despierta, el caso termina ahí y no un paso después.
 */
export function eventoPrincipal(ev: readonly EventoArbol[]): EventoArbol | null {
  return ev.find((e) => TERMINAN.includes(e)) ?? ev[0] ?? null;
}

/** Va a un nodo. Resuelve evaluaciones con el motor y las interrupciones. */
function irA(ctx: Contexto, p: Partida, destino: string, evento: EventoArbol | null): Partida {
  p.ultimoEvento = evento;
  let id = destino;
  for (let vueltas = 0; vueltas < 20; vueltas++) {
    const n = nodo(ctx, id);
    // Un paso que ya se hizo no se repite (por ejemplo, abrir la vía aérea si ya está abierta).
    if (n.omitirSi && n.omitirA && cumple(ctx, p, n.omitirSi)) { id = n.omitirA; continue; }
    const salto = n.saltos?.find((s) => s.si.every((c) => cumple(ctx, p, c)));
    if (salto) { id = salto.a; continue; }
    if (id === 'lateral' || id === 'recuperacion') sumar(p.flags, 'llego_lateral');
    if (n.type === 'assessment') {
      const clas = clasificar(p, n);
      // En la evaluación inicial y en el transporte, lo observado ya se anotó al escoger cada opción.
      if (n.evalua === 'respuesta') p.observaciones.push(obsRespuesta(p.sim));
      else if (n.evalua === 'respiracion' || n.evalua === 'respiracion_propia') {
        p.observaciones.push(obsRespiracion(p.sim));
        // Al volver a revisarla, si no respira o jadea, también se le verifica el pulso.
        if (ctx.arbol.reglas?.pulso && hayQueVerificarPulso(p.sim)) p.observaciones.push(obsPulso(p.sim));
        p.observaciones.push(obsSonido(p.sim), obsColor(p.sim));
      }
      if (clas === 'respira_anormal') sumar(p.flags, 'hubo_respiracion_anormal');
      if (clas === 'no_respira') sumar(p.flags, 'hubo_paro');
      const sig = n.routes?.[clas];
      if (!sig) throw new Error(`El nodo ${id} no tiene ruta para ${clas}`);
      id = sig;
      continue;
    }
    p.nodo = id;
    if (n.type === 'outcome') {
      p.terminada = true;
      if (!p.fin) p.fin = evento === 'ems' ? 'ems' : evento === 'death' ? 'muerte' : evento === 'timeout' ? 'tiempo' : p.fin;
    }
    if (n.type === 'dialogue' && !p.dialogo) {
      p.dialogo = iniciarDialogo(ctx, p);
      // Árbol v2: despertó por la naloxona; se ven sus efectos (abstinencia de golpe, sudor, náuseas, nariz).
      if (ctx.arbol.reglas?.efectosNaloxona && p.sim.doses.some((d) => d.f > 0)) {
        sumar(p.flags, 'efectos_naloxona');
        p.observaciones.push({ t: p.sim.t, clave: 'obs.despierta.efectos' });
      }
    }
    if (p.sim.arrest) sumar(p.flags, 'hubo_paro');
    return p;
  }
  throw new Error('Demasiadas evaluaciones seguidas: revisa las rutas del árbol');
}

/** Después de una acción: si el motor produjo un evento, salta a su nodo; si no, sigue al destino normal. */
function continuar(ctx: Contexto, p: Partida, eventos: EventoArbol[], normal: string): Partida {
  const evento = eventoPrincipal(eventos);
  if (eventos.includes('vomit') && p.sim.position === 'lado') {
    // De lado el vómito sale de la boca: no hace falta decidir nada.
    p.sim.vomitHandled = true;
    sumar(p.flags, 'vomito_de_lado');
    p.observaciones.push({ t: p.sim.t, clave: 'obs.evento.vomito_de_lado' });
    if (evento === 'vomit') return irA(ctx, p, normal, evento);
  }
  if (eventos.includes('arrest')) {
    sumar(p.flags, 'hubo_paro');
    if (ctx.arbol.reglas?.pulso) sumar(p.flags, 'pulso_requerido');
  }
  const destino = evento ? (ctx.arbol.interrupciones[evento] ?? normal) : normal;
  return irA(ctx, p, destino, evento);
}

// ---------- Transiciones ----------
/** "Continuar" en los nodos de información. */
export function avanzarInformacion(ctx: Contexto, p0: Partida): Partida {
  const n = nodo(ctx, p0.nodo);
  if (n.type !== 'information' || !n.next) throw new Error(`El nodo ${n.id} no es de información`);
  return irA(ctx, clonar(p0), n.next, null);
}

export function elegir(ctx: Contexto, p0: Partida, opcionId: string): Partida {
  const n = nodo(ctx, p0.nodo);
  const o = opcionesDisponibles(ctx, p0).find((x) => x.id === opcionId);
  if (!o) throw new Error(`Opción ${opcionId} no disponible en ${n.id}`);
  const p = clonar(p0);
  const e = o.effects ?? {};
  p.registro.push({ t: p.sim.t, nodo: n.id, opcion: o.id, calidad: o.calidad, feedbackKey: o.feedbackKey, perfil: p.perfil });
  if (e.llamar911) llamar(p);
  if (e.abrirViaAerea) p.sim.airwayOpen = true;
  if (e.posicion) p.sim.position = e.posicion;
  if (e.mito) p.sim.myths++;
  if (e.dosisNueva) { darDosis(p, 1); sumar(p.flags, 'dispositivo_nuevo'); }
  for (const f of e.flags ?? []) sumar(p.flags, f);
  for (const a of e.requiredActions ?? []) sumar(p.acciones, a);
  if (e.flags?.includes('vio_pupilas') && !e.observa?.includes('pupilas')) p.observaciones.push(obsPupilas(p.sim));
  for (const ob of e.observa ?? []) p.observaciones.push(...observar(p.sim, ob));
  if (e.observa?.includes('respiracion') && clasificarRespiracion(p.sim, false) !== 'respira_normal') sumar(p.flags, 'abnormal_breathing_identified');
  if (ctx.arbol.reglas?.pulso && e.observa?.includes('respiracion') && hayQueVerificarPulso(p.sim)) sumar(p.flags, 'pulso_requerido');
  if (e.observacionKey) p.observaciones.push({ t: p.sim.t, clave: e.observacionKey });
  // Árbol v2: la posición la decide sim/posicion.ts. Las compresiones, solo boca arriba en una superficie firme; las
  // respiraciones de rescate, boca arriba. Nunca RCP de lado.
  if (ctx.arbol.reglas?.posicion && e.accionMotor && e.accionMotor !== 'none') {
    if (e.accionMotor === 'cpr' && !cumple(ctx, p, 'rcp_permitida')) throw new Error('CPR solo boca arriba, en una superficie firme y si no respira y no tiene pulso');
    p.sim.position = posicionMotor(posicionRequerida(p.sim, { cprInProgress: e.accionMotor === 'cpr', rescueBreathsInProgress: e.accionMotor === 'breaths' }), p.sim.position);
  }
  if (p.flags.includes('broncoaspiro') && !p.sim.aspirated && n.id === 'vomito') {
    // Regla de la v2: el vómito pasa a los pulmones.
    p.sim.aspirated = true; p.sim.damage += 28; p.sim.o2 = Math.max(10, p.sim.o2 - 14);
  }
  if (n.id === 'vomito' && o.id === 'de_lado') p.sim.vomitHandled = true;

  if (e.irse) {
    p.sim.left = true;
    // Sin nadie al lado, los eventos que no terminan el caso (por ejemplo, vomitar) pasan sin que nadie decida.
    let ev: EventoArbol[];
    do { ev = esperarHastaEvento(ctx, p); } while (!ev.some((x) => TERMINAN.includes(x)));
    p.fin = 'irse';
    return irA(ctx, p, o.next, eventoPrincipal(ev));
  }
  if (e.esperarEms) {
    const ev = esperarHastaEvento(ctx, p);
    return continuar(ctx, p, ev, o.next);
  }
  // Esperar "hasta completar los 3 minutos desde la dosis": solo lo que falta (si un evento cortó la espera antes).
  const seg = e.hastaIntervaloDosis && e.elapsedSeconds ? esperaHastaDosis(p0.sim, e.elapsedSeconds) : (e.elapsedSeconds ?? 0);
  const ev = correr(ctx, p, seg, e.accionMotor);
  return continuar(ctx, p, ev, o.next);
}

/**
 * Práctica de naloxona: respuestas = índice escogido en cada paso de ctx.practica (se detiene si se perdió la dosis).
 * Reglas de la v2: probarla al aire pierde el dispositivo; usar las dos fosas o presionar
 * despacio da solo parte de la dosis.
 */
export function practicarNaloxona(ctx: Contexto, p0: Partida, respuestas: number[]): Partida {
  const n = nodo(ctx, p0.nodo);
  if (n.type !== 'naloxone_practice' || !n.next) throw new Error(`El nodo ${n.id} no es de práctica de naloxona`);
  if (!quedanDispositivos(p0.sim)) throw new Error('No quedan dispositivos');
  // Protocolo DSPR (paso 3 antes de los pasos 4 a 6) y persona a cargo (27 de diciembre de 2026): las vías aéreas se abren antes de la
  // naloxona en todas las rutas. El árbol las abre antes de llegar aquí; esto lo garantiza, como la regla de posición del CPR.
  if (ctx.arbol.reglas?.viaAerea && !cumple(ctx, p0, 'via_aerea_abierta')) throw new Error('Naloxona con las vías aéreas cerradas');
  const p = clonar(p0);
  let f = 1, sec = 0, perdida = false;
  respuestas.forEach((r, i) => {
    const paso = ctx.practica[i];
    const op = paso?.o[r];
    if (!paso || !op || perdida) return;
    p.registro.push({ t: p.sim.t, nodo: n.id, opcion: `paso${i + 1}.${r}`, calidad: op.ok ? 'correcta' : op.wasted ? 'incorrecta' : 'aceptable', texto: { opcion: op.t, fb: op.fb }, perfil: p.perfil });
    if (!op.ok) sumar(p.flags, `naloxona_error_${i + 1}`);
    if (op.sec) sec += op.sec;
    if (op.f !== undefined) f = Math.min(f, op.f);
    if (op.wasted) perdida = true;
  });
  if (perdida) {
    darDosis(p, 0);
    sumar(p.flags, 'dosis_perdida');
    p.observaciones.push({ t: p.sim.t, clave: 'obs.naloxona.perdida' });
    // Con otro dispositivo se puede intentar de nuevo; sin dispositivos, se sigue sin naloxona. Los segundos que se perdieron cuentan igual.
    const ev = correr(ctx, p, sec, 'none');
    return continuar(ctx, p, ev, quedanDispositivos(p.sim) ? n.id : n.next);
  }
  darDosis(p, f);
  sumar<AccionCritica>(p.acciones, 'naloxona');
  p.observaciones.push({ t: p.sim.t, clave: f < 1 ? 'obs.naloxona.parcial' : 'obs.naloxona.completa' });
  const ev = correr(ctx, p, CLINICA.tiempos.administrarNaloxona + sec, 'none');
  return continuar(ctx, p, ev, n.next);
}


// ---------- Conversación al despertar ----------
function azar(ctx: Contexto): number {
  return (ctx.azar ?? Math.random)();
}

export function perfilDialogo(ctx: Contexto): DialogueProfile {
  const d = ctx.dialogos[ctx.caso.dialogo];
  if (!d) throw new Error(`Perfil de diálogo inexistente: ${ctx.caso.dialogo}`);
  return d;
}

function ordenTurno(ctx: Contexto, p: Partida, turno: number): number[] {
  const t = perfilDialogo(ctx).turnos[turno];
  if (!t) return [];
  const idx = t.o.map((_, i) => i).filter((i) => t.o[i]?.accion !== 'dosis' || quedanDispositivos(p.sim));
  return idx.map((i) => [azar(ctx), i] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
}

function iniciarDialogo(ctx: Contexto, p: Partida): EstadoDialogo {
  const perfil = perfilDialogo(ctx);
  const fijas = perfil.variantes.map((v, i) => [v, i] as const).filter(([v]) => v.emocion === ctx.emocionFija).map(([, i]) => i);
  const opciones = fijas.length ? fijas : perfil.variantes.map((_, i) => i);
  const variante = opciones[Math.floor(azar(ctx) * opciones.length)] ?? 0;
  const est: EstadoDialogo = { variante, turno: 0, agitacion: perfil.variantes[variante]?.agit ?? 50, orden: [], malas: 0, cancelo: false };
  est.orden = ordenTurno(ctx, p, 0);
  return est;
}

const C = CLINICA.dialogo;
const limitar = (a: number) => Math.max(0, Math.min(C.maxima, a));

/** Escoge una respuesta (índice en el turno, no en el orden mostrado). */
export function responderDialogo(ctx: Contexto, p0: Partida, indice: number): Partida {
  if (!p0.dialogo || p0.dialogo.ultima || p0.dialogo.fin) throw new Error('No se espera una respuesta ahora');
  const p = clonar(p0);
  const d = p.dialogo as EstadoDialogo;
  const turno = perfilDialogo(ctx).turnos[d.turno];
  const o = turno?.o[indice];
  if (!turno || !o || !d.orden.includes(indice)) throw new Error(`Respuesta ${indice} no disponible`);
  p.registro.push({ t: p.sim.t, nodo: 'despierta', opcion: `turno${d.turno + 1}.${indice}`, calidad: o.ok === 'ok' ? 'correcta' : o.ok === 'mid' ? 'aceptable' : 'incorrecta', texto: { opcion: o.t, fb: o.fb }, perfil: p.perfil });
  if (o.ok === 'no') d.malas++;
  if (o.accion === 'dosis') { darDosis(p, 1); sumar(p.flags, 'dosis_despierto'); }
  if (o.accion === 'cancelar') {
    d.cancelo = true; sumar(p.flags, 'cancelo_ambulancia');
    if (p.sim.called911 !== null) p.observaciones.push({ t: p.sim.t, clave: 'obs.evento.ambulancia_cancelada' });
    p.sim.called911 = null;
    p.acciones = p.acciones.filter((a) => a !== 'llamar_911');
  }
  d.agitacion = limitar(d.agitacion + o.d);
  const seVa = o.accion !== 'irse' && d.agitacion >= C.maxima && d.turno >= C.turnoMinimoParaIrse;
  d.ultima = { opcion: indice, seVa };
  if (o.accion === 'irse') d.fin = 'dejar';
  else if (seVa) d.fin = 'seVa';
  else if (d.turno === C.turnos - 1) d.fin = d.agitacion <= C.calma ? 'calma' : 'malaGana';
  return p;
}

/** "Seguir" después de ver la explicación de una respuesta. */
export function seguirDialogo(ctx: Contexto, p0: Partida): Partida {
  if (!p0.dialogo?.ultima) throw new Error('No hay una respuesta que seguir');
  const p = clonar(p0);
  const d = p.dialogo as EstadoDialogo;
  if (d.fin === 'dejar' || d.fin === 'seVa') {
    p.fin = d.fin;
    sumar(p.flags, d.fin === 'seVa' ? 'se_fue' : 'la_dejo_ir');
    return irA(ctx, p, 'resultado', null);
  }
  if (d.fin) {
    if (d.fin === 'calma') sumar(p.flags, 'calmo');
    const n = nodo(ctx, 'despierta');
    return irA(ctx, p, n.next ?? 'esperar', null);
  }
  d.turno++;
  d.ultima = undefined;
  d.orden = ordenTurno(ctx, p, d.turno);
  return p;
}

/** Llamar al 9-1-1 en altavoz sin dejar de hablarle (botón aparte; no gasta el turno). */
export function llamarEnDialogo(ctx: Contexto, p0: Partida): Partida {
  if (!p0.dialogo || p0.sim.called911 !== null) throw new Error('No se puede llamar ahora');
  const p = clonar(p0);
  llamar(p);
  sumar(p.flags, 'llamo_despierto');
  (p.dialogo as EstadoDialogo).agitacion = limitar((p.dialogo as EstadoDialogo).agitacion + ctx.llamarEnDialogo.d);
  return p;
}
