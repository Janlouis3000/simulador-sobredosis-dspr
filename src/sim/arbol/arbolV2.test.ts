// Árbol v2 (prueba vertical de la fase 2, caso 1): evaluación sin orden fijo, posición del cuerpo, señales de
// vómito y transporte declinado después de una explicación respetuosa.
import { describe, expect, it } from 'vitest';
import es from '../../content/locales/es-PR.json';
import { DIALOGOS } from '../../arbol/contexto';
import { CASOS_ARBOL, FENTANILO, PASTILLAS, TARDIO, XILAZINA } from '../casos/casos';
import { CLINICA } from '../config/clinica';
import {
  cumple, crearPartida, elegir, nodo, opcionesDisponibles, perfilDialogo, practicarNaloxona, responderDialogo, seguirDialogo,
} from '../interprete';
import { alAzar, ctxDe, jugar, mejor, semilla } from '../prueba-util';
import { calcularResultado } from '../retro';
import { faltaParaDosis, jadea } from '../observaciones';
import { costoDeOpcion } from '../tiempo';
import { PERFILES } from '../tipos';
import type { Partida } from '../tipos';
import { ARBOL } from './arbol';
import { ARBOL_V2 } from './arbolV2';
import { arbolDe } from './registro';
import { validateDecisionTree } from './validar';

const textos = es as Record<string, string>;
const ctx = ctxDe(FENTANILO);
const ids = (p: Partida) => opcionesDisponibles(ctx, p).map((o) => o.id);
const hasta = (nodoId: string, perfil: Partida['perfil'] = 'cpr_trained') => jugar(ctx, perfil, mejor, (p) => p.nodo === nodoId).p;
const pasos = (p: Partida) => p.registro.map((r) => `${r.nodo}.${r.opcion}`);
/** Con las mejores respuestas, pero dejándola boca arriba después de la naloxona, hasta las señales de vómito. */
const hastaArcadas = (perfil: Partida['perfil'] = 'cpr_trained') =>
  jugar(ctx, perfil, mejor, (p) => p.nodo === 'arcadas', elegir(ctx, hasta('recuperacion', perfil), 'boca_arriba')).p;
/** Copia de la partida en el nodo de la RCP, en paro y en la posición pedida (para probar las reglas de posición). */
function enParo(position: 'espalda' | 'lado'): Partida {
  const p = structuredClone(hasta('evaluar'));
  p.sim.arrest = true; p.sim.position = position; p.nodo = 'rcp';
  return p;
}

describe('registro y validación', () => {
  it('los cuatro casos usan el árbol v2', () => {
    for (const c of [FENTANILO, PASTILLAS, XILAZINA, TARDIO]) expect(arbolDe(c)).toBe(ARBOL_V2);
    expect(ctx.arbol).toBe(ARBOL_V2);
  });
  it.each([FENTANILO, PASTILLAS, XILAZINA, TARDIO])('el árbol v2 no tiene errores con el caso $id (nodos, rutas, textos, diálogo)', (caso) => {
    const r = validateDecisionTree(ARBOL_V2, { caso, dialogos: DIALOGOS, textos });
    expect(r.errores).toEqual([]);
  });
  it('no cambia el árbol v1: copia sus nodos sin compartir objetos', () => {
    const v1 = structuredClone(ARBOL);
    void ARBOL_V2;
    expect(ARBOL).toEqual(v1);
    const evaluarV1 = ARBOL.nodes.find((n) => n.id === 'rcp');
    const evaluarV2 = ARBOL_V2.nodes.find((n) => n.id === 'rcp');
    expect(evaluarV2).not.toBe(evaluarV1);
  });
});

describe('1. identificación de síntomas sin orden obligatorio', () => {
  it('la evaluación ofrece respuesta, respiración, color y pupilas a la vez; "actuar" aparece con los signos críticos', () => {
    const p = hasta('evaluar');
    expect(ids(p)).toEqual(expect.arrayContaining(['respuesta', 'respiracion', 'color', 'pupilas']));
    expect(ids(p)).not.toContain('actuar');
  });
  it.each([
    ['respuesta', 'respiracion'],
    ['respiracion', 'respuesta'],
    ['pupilas', 'respiracion', 'color', 'respuesta'],
  ])('en cualquier orden (%s → …) lleva a pedir ayuda', (...orden) => {
    let p = hasta('evaluar');
    for (const o of orden) { p = elegir(ctx, p, o); expect(p.nodo).toBe('evaluar'); }
    expect(ids(p)).toContain('actuar');
    p = elegir(ctx, p, 'actuar');
    expect(p.nodo).toBe('llamar');
  });
  it('cada revisión se hace una vez y deja lo observado; las pupilas y el color no son requisito', () => {
    let p = hasta('evaluar');
    p = elegir(ctx, p, 'respiracion');
    expect(ids(p)).not.toContain('respiracion');
    expect(p.observaciones.some((o) => o.clave.startsWith('obs.respiracion.'))).toBe(true);
    expect(p.flags).toContain('abnormal_breathing_identified');
    p = elegir(ctx, p, 'respuesta');
    expect(p.flags).not.toContain('pupils_checked');
    expect(p.flags).not.toContain('skin_color_checked');
    expect(cumple(ctx, p, 'signos_criticos')).toBe(true);
  });
  it('las pupilas no retrasan la llamada: sin mirarlas se llama antes', () => {
    let sin = hasta('evaluar');
    for (const o of ['respuesta', 'respiracion', 'actuar']) sin = elegir(ctx, sin, o);
    expect(sin.nodo).toBe('llamar');
    let con = hasta('evaluar');
    for (const o of ['pupilas', 'respuesta', 'respiracion', 'actuar']) con = elegir(ctx, con, o);
    expect(con.nodo).toBe('llamar');
    expect(sin.sim.t).toBeLessThan(con.sim.t);
  });
  it('un mito es incorrecto, consume su tiempo y se puede seguir evaluando', () => {
    const p0 = hasta('evaluar');
    const p = elegir(ctx, p0, 'agua');
    expect(p.nodo).toBe('evaluar');
    expect(p.registro.at(-1)?.calidad).toBe('incorrecta');
    expect(p.sim.t).toBeGreaterThan(p0.sim.t);
    expect(p.sim.myths).toBe(1);
  });
  it('la respiración muy lenta lleva a llamar; sin respiración, a llamar y RCP', () => {
    const evalInicial = ARBOL_V2.nodes.find((n) => n.id === 'eval_inicial');
    expect(evalInicial?.routes).toMatchObject({ respira_anormal: 'llamar', no_respira: 'llamar_paro', respira_normal: 'lateral', responde: 'vigilar' });
  });
});

describe('2-5 y 8. posición del cuerpo', () => {
  it('nunca se ofrece RCP de lado; primero se pone boca arriba', () => {
    let p = enParo('lado');
    expect(ids(p)).toContain('boca_arriba');
    expect(ids(p)).not.toContain('rcp_30_2');
    expect(ids(p)).not.toContain('compresiones_guiadas');
    expect(() => elegir(ctx, p, 'rcp_30_2')).toThrow();
    p = elegir(ctx, p, 'boca_arriba');
    expect(p.sim.position).toBe('espalda');
    expect(p.nodo).toBe('rcp');
    expect(ids(p)).toContain('rcp_30_2');
  });
  it('boca arriba y en paro: RCP y naloxona se ofrecen juntas (la naloxona no reemplaza la RCP)', () => {
    const p = enParo('espalda');
    expect(ids(p)).toEqual(expect.arrayContaining(['rcp_30_2', 'naloxona']));
    expect(ids(p)).not.toContain('boca_arriba');
  });
  it('sin una superficie firme no se ofrecen compresiones', () => {
    const c = ctxDe({ ...FENTANILO, superficieFirme: false });
    const p = enParo('espalda');
    expect(cumple(c, p, 'rcp_permitida')).toBe(false);
  });
  it('si no está en paro, la RCP no está permitida', () => {
    const p = enParo('espalda');
    p.sim.arrest = false;
    expect(cumple(ctx, p, 'rcp_permitida')).toBe(false);
  });
  it('las respiraciones de rescate se dan boca arriba (si estaba de lado, se voltea)', () => {
    let p = structuredClone(hasta('ventilar_antes'));
    p.sim.position = 'lado';
    p = elegir(ctx, p, 'respiraciones');
    expect(p.registro.at(-1)?.opcion).toBe('respiraciones');
    expect(p.sim.position).toBe('espalda');
  });
  it('si respira normalmente desde el principio, de lado es lo correcto', () => {
    expect(ARBOL_V2.nodes.find((n) => n.id === 'eval_inicial')?.routes?.respira_normal).toBe('lateral');
    expect(ARBOL_V2.nodes.find((n) => n.id === 'lateral')?.options?.find((o) => o.id === 'de_lado')?.calidad).toBe('correcta');
  });
});

describe('respiraciones de rescate antes de la naloxona (persona a cargo, 30 de noviembre de 2026)', () => {
  const orden = (p: Partida, re: RegExp) => pasos(p).findIndex((x) => re.test(x));
  it('respira muy lento: 9-1-1, vía aérea y respiraciones de rescate antes de la naloxona', () => {
    const p = hasta('apoyo');
    const llamar = orden(p, /^llamar\.altavoz$/), via = orden(p, /^via_aerea\.abrir$/);
    const resp = orden(p, /^ventilar_antes\.respiraciones$/), nalox = orden(p, /^naloxona\./);
    expect([llamar, via, resp, nalox].every((i) => i >= 0)).toBe(true);
    expect(llamar).toBeLessThan(via);
    expect(via).toBeLessThan(resp);
    expect(resp).toBeLessThan(nalox);
  });
  it('después de la naloxona, posición de rescate aunque todavía respire lento (si no jadea); sin respiración, CPR', () => {
    expect(ARBOL_V2.nodes.find((n) => n.id === 'apoyo')?.routes).toEqual({ no_respira: 'rcp', respira_anormal: 'recuperacion', respira_normal: 'recuperacion' });
    const p = hasta('recuperacion');
    expect(orden(p, /^naloxona\./)).toBeGreaterThanOrEqual(0);
    expect(opcionesDisponibles(ctx, p).find((x) => x.id === 'de_lado')?.calidad).toBe('correcta');
    expect(opcionesDisponibles(ctx, p).find((x) => x.id === 'boca_arriba')?.calidad).toBe('incorrecta');
    const q = elegir(ctx, p, 'de_lado');
    expect(q.sim.position).toBe('lado');
    expect(q.nodo).toBe('esperar_dosis');
  });
  it('sin capacitación en RCP: seguir al operador para ayudarle a respirar, y después la naloxona', () => {
    for (const perfil of ['basic_responder', 'unsure'] as const) {
      const p = hasta('ventilar_antes', perfil);
      expect(ids(p)).toContain('operador');
      expect(ids(p)).not.toContain('respiraciones');
      expect(elegir(ctx, p, 'operador').nodo).toBe('naloxona');
    }
  });
  it('dar la naloxona sin ayudarle a respirar es aceptable, no lo mejor; esperar es incorrecto', () => {
    const p = hasta('ventilar_antes');
    const op = (id: string) => opcionesDisponibles(ctx, p).find((x) => x.id === id);
    expect(op('respiraciones')?.calidad).toBe('correcta');
    expect(op('naloxona')?.calidad).toBe('aceptable');
    expect(elegir(ctx, p, 'naloxona').nodo).toBe('naloxona');
    expect(op('esperar')?.calidad).toBe('incorrecta');
  });
  it('el operador dice primero las respiraciones y después la naloxona', () => {
    for (const perfil of PERFILES) {
      const t = textos[`nodo.operador_v2.${perfil}`] ?? '';
      expect(t.indexOf('respirar')).toBeGreaterThan(-1);
      expect(t.indexOf('respirar')).toBeLessThan(t.indexOf('naloxona'));
    }
  });
  it('los casos con el árbol v1 no tienen este paso', () => {
    expect(ARBOL.nodes.some((n) => n.id === 'ventilar_antes')).toBe(false);
    expect(ARBOL.nodes.find((n) => n.id === 'via_aerea')?.options?.every((o) => o.next === 'naloxona')).toBe(true);
  });
});

describe('jadea y tiene pulso después de la naloxona: respiraciones de rescate, no de lado (persona a cargo, 27 de diciembre de 2026)', () => {
  const x = ctxDe(XILAZINA);
  const enVentilar = (perfil: Partida['perfil'] = 'cpr_trained') => jugar(x, perfil, mejor, (p) => p.nodo === 'ventilar').p;
  const opciones = (p: Partida) => opcionesDisponibles(x, p).map((o) => [o.id, o.calidad]);
  it('caso 3: naloxona, respiraciones de rescate y, cuando ya no jadea, de lado', () => {
    const p = enVentilar();
    expect(jadea(p.sim)).toBe(true);
    // Lo que se ve antes de decidir dice que jadea y que tiene pulso.
    expect(p.observaciones.slice(-4).map((o) => o.clave)).toEqual(expect.arrayContaining(['obs.respiracion.casi_nada', 'obs.pulso.si']));
    expect(textos['nodo.ventilar_v2.prompt']).toMatch(/jadea, pero tiene pulso/);
    expect(opciones(p)).toEqual([['respiraciones', 'correcta'], ['de_lado', 'incorrecta'], ['esperar', 'incorrecta']]);
    const q = elegir(x, p, 'respiraciones');
    expect(q.sim.position).toBe('espalda');
    expect(jadea(q.sim)).toBe(false);
    expect(q.nodo).toBe('recuperacion');
    const s = pasos(jugar(x, 'cpr_trained', mejor).p);
    const i = s.indexOf('ventilar.respiraciones');
    expect(s[i - 1]).toMatch(/^naloxona\./);
    expect(s[i + 1]).toBe('recuperacion.de_lado');
  });
  it('ponerla de lado mientras jadea es incorrecto, se explica y se puede corregir', () => {
    const p = elegir(x, enVentilar(), 'de_lado');
    expect(p.sim.position).toBe('lado');
    expect(p.nodo).toBe('ventilar');
    expect(opciones(p).map(([id]) => id)).toEqual(['respiraciones', 'esperar']); // ya está de lado
    expect(elegir(x, p, 'respiraciones').sim.position).toBe('espalda');
    expect(calcularResultado(XILAZINA, jugar(x, 'cpr_trained', mejor, undefined, p).p).reforzar.map((r) => r.textKey)).toContain('fb.ventilar.de_lado');
  });
  it('sin capacitación: vías aéreas abiertas, boca arriba, y lo que indique el personal del 9-1-1', () => {
    for (const perfil of ['basic_responder', 'unsure'] as const) {
      const p = enVentilar(perfil);
      expect(opciones(p)).toEqual([['operador', 'correcta'], ['de_lado', 'incorrecta'], ['esperar', 'incorrecta']]);
      const q = elegir(x, elegir(x, p, 'de_lado'), 'operador');
      expect([q.sim.position, q.sim.airwayOpen]).toEqual(['espalda', true]);
    }
  });
  it('si a los 3 minutos todavía jadea, se ofrece otra dosis y después se le sigue ayudando a respirar', () => {
    const p = structuredClone(enVentilar());
    p.sim.doses[0]!.t = p.sim.t - CLINICA.intervaloSegundaDosisS;
    p.sim.doses[0]!.f = 0.01; // casi no le entró: sigue jadeando
    expect(opciones(p)).toContainEqual(['segunda_dosis', 'correcta']);
    const q = elegir(x, p, 'segunda_dosis');
    expect(q.sim.doses).toHaveLength(2);
    expect(q.nodo).toBe('ventilar');
    expect(opciones(q).map(([id]) => id)).not.toContain('segunda_dosis');
  });
  it('800 partidas al azar: nunca se le pide ponerla de lado, esperar o vigilar mientras jadea y tiene pulso', () => {
    const casos = [FENTANILO, PASTILLAS, XILAZINA, TARDIO];
    let vistas = 0;
    for (let i = 0; i < 800; i++) {
      const c = ctxDe(casos[i % 4]!, { azar: semilla(i) }), pol = alAzar(semilla(5000 + i));
      let p = crearPartida(c, PERFILES[i % 3] as Partida['perfil']);
      for (let k = 0; k < 400 && !p.terminada; k++) {
        if (jadea(p.sim)) expect(['recuperacion', 'esperar_dosis', 'respira_dormida', 'otra_dosis', 'vigilar', 'lateral'], `partida ${i}`).not.toContain(p.nodo);
        if (p.nodo === 'ventilar') { vistas++; expect(jadea(p.sim), `partida ${i}`).toBe(true); }
        p = pol(c, p);
      }
    }
    expect(vistas).toBeGreaterThan(20); // el recorrido al azar sí pasa por aquí
  });
});

describe('vías aéreas abiertas antes de la naloxona, en todas las rutas (persona a cargo, 27 de diciembre de 2026)', () => {
  const abierta = (p: Partida) => p.sim.airwayOpen || p.sim.position === 'lado';
  it('800 partidas al azar: nunca se da la primera dosis, ni otra a quien no ha despertado, con las vías aéreas cerradas', () => {
    const casos = [FENTANILO, PASTILLAS, XILAZINA, TARDIO];
    let dosis = 0;
    for (let i = 0; i < 800; i++) {
      const c = ctxDe(casos[i % 4]!, { azar: semilla(i) }), pol = alAzar(semilla(9000 + i));
      let p = crearPartida(c, PERFILES[i % 3] as Partida['perfil']);
      for (let k = 0; k < 400 && !p.terminada; k++) {
        const antes = p;
        if (p.nodo === 'naloxona') expect(abierta(p), `partida ${i}`).toBe(true);
        p = pol(c, p);
        if (p.sim.doses.length > antes.sim.doses.length && antes.nodo !== 'despierta') { dosis++; expect(abierta(p), `partida ${i}, ${antes.nodo}`).toBe(true); }
      }
    }
    expect(dosis).toBeGreaterThan(400);
  });
  it('si escoge dejarla como está, el personal del 9-1-1 pide abrirlas primero: no llega a la naloxona sin abrirlas', () => {
    const antes = hasta('via_aerea');
    const p = elegir(ctx, antes, 'sin_abrir');
    expect(p.nodo).toBe('via_aerea');
    expect(p.sim.airwayOpen).toBe(false);
    expect(p.sim.t - antes.sim.t).toBe(CLINICA.tiempos.corregirViaAerea);
    expect(p.observaciones.at(-1)?.clave).toBe('obs.via_aerea.cerrada');
    expect(ids(p)).toEqual(['abrir']);
    const q = elegir(ctx, p, 'abrir');
    expect(q.sim.airwayOpen).toBe(true);
    expect(q.nodo).toBe('ventilar_antes');
    const r = calcularResultado(FENTANILO, jugar(ctx, 'cpr_trained', mejor, undefined, q).p);
    expect(r.reforzar.map((x) => x.textKey)).toContain('fb.via_aerea.sin_abrir');
  });
  it('durante el CPR, dar la naloxona abre las vías aéreas aunque solo se hayan hecho compresiones, sin sumar otra pausa', () => {
    for (const perfil of PERFILES) {
      const c = ctxDe(TARDIO);
      const antes = jugar(c, perfil, mejor, (q) => q.nodo === 'rcp').p; // antes del primer ciclo
      expect(antes.sim.airwayOpen).toBe(false);
      const p = elegir(c, antes, 'naloxona');
      expect(p.nodo).toBe('naloxona');
      expect(p.sim.airwayOpen).toBe(true);
      expect(p.acciones).toContain('abrir_via_aerea');
      expect(p.sim.t).toBe(antes.sim.t);
    }
  });
  it('dar la naloxona antes del CPR sigue siendo incorrecto, y también abre antes las vías aéreas', () => {
    const c = ctxDe(TARDIO);
    const p = elegir(c, jugar(c, 'cpr_trained', mejor, (q) => q.nodo === 'llamar_paro').p, 'naloxona_primero');
    expect(p.registro.at(-1)?.calidad).toBe('incorrecta');
    expect(p.sim.airwayOpen).toBe(true);
  });
  it('el intérprete no deja darla con las vías aéreas cerradas', () => {
    const p = structuredClone(hasta('naloxona'));
    p.sim.airwayOpen = false;
    expect(() => practicarNaloxona(ctx, p, [0, 0, 0])).toThrow(/vías aéreas/);
  });
});

describe('dosis perdidas y otra dosis durante el CPR', () => {
  it('si la primera dosis entró a medias, durante el CPR se puede dar otra a los 3 minutos con un dispositivo nuevo', () => {
    const c = ctxDe(TARDIO);
    let p = practicarNaloxona(c, jugar(c, 'cpr_trained', mejor, (q) => q.nodo === 'naloxona').p, [0, 0, 1]);
    expect(p.nodo).toBe('rcp');
    expect(opcionesDisponibles(c, p).map((o) => o.id)).not.toContain('segunda_dosis'); // todavía no pasan los 3 minutos
    while (faltaParaDosis(p.sim) > 0) p = elegir(c, p, 'rcp_30_2');
    expect(opcionesDisponibles(c, p).map((o) => o.id)).toContain('segunda_dosis');
    p = elegir(c, p, 'segunda_dosis');
    expect(p.nodo).toBe('rcp');
    expect(p.sim.doses).toHaveLength(2);
    expect(jugar(c, 'cpr_trained', mejor, undefined, p).p.sim.rosc).not.toBeNull();
  });
  it('los segundos de una práctica con el dispositivo perdido cuentan, y se intenta de nuevo con otro', () => {
    const antes = hasta('naloxona');
    const p = practicarNaloxona(ctx, antes, [1, 1]); // lo sostuvo al revés (5 s) y lo probó al aire
    expect(p.sim.t - antes.sim.t).toBe(5);
    expect(p.nodo).toBe('naloxona');
    expect(cumple(ctx, p, 'sin_naloxona')).toBe(true);
  });
  it('si se pierden los dos, no se esperan 3 minutos por un efecto que no va a llegar: se vigila de lado', () => {
    let p = practicarNaloxona(ctx, practicarNaloxona(ctx, hasta('naloxona'), [0, 1]), [0, 1]);
    expect(cumple(ctx, p, 'naloxona_perdida')).toBe(true);
    expect(p.nodo).toBe('recuperacion');
    p = elegir(ctx, p, 'de_lado');
    expect(p.nodo).toBe('vigilar');
    // Ya está de lado: al volver a revisarla no se pregunta otra vez cómo ponerla.
    expect(pasos(jugar(ctx, 'cpr_trained', mejor, undefined, p).p).filter((x) => x === 'recuperacion.de_lado')).toHaveLength(1);
  });
});

describe('después de la naloxona: 3 minutos de lado y, si no reacciona, otra dosis', () => {
  it('con las mejores respuestas, la segunda dosis llega a los 3 minutos de la primera y se da de lado', () => {
    for (const perfil of PERFILES) {
      const { p } = jugar(ctx, perfil, mejor);
      const r = p.registro.find((x) => x.nodo === 'otra_dosis' && x.opcion === 'segunda_dosis');
      expect(r, perfil).toBeDefined();
      expect((r?.t ?? 0) - (p.sim.doses[0]?.t ?? 0)).toBeGreaterThanOrEqual(CLINICA.intervaloSegundaDosisS);
      expect(p.sim.doses).toHaveLength(2);
    }
    const q = elegir(ctx, hasta('otra_dosis'), 'segunda_dosis');
    expect(q.sim.position).toBe('lado');
    expect(q.nodo).toBe('esperar_dosis');
  });
  it('esperar dura lo que falta para los 3 minutos desde la dosis (si algo cortó la espera, se completa)', () => {
    const p = hasta('esperar_dosis');
    const o = opcionesDisponibles(ctx, p).find((x) => x.id === 'esperar');
    const costo = costoDeOpcion(o!, p.sim);
    expect(costo).toBe(Math.max(1, Math.ceil(faltaParaDosis(p.sim))));
    expect(costo).toBeLessThanOrEqual(CLINICA.intervaloSegundaDosisS);
    // Antes de los 3 minutos no se pregunta por otra dosis: se vuelve a esperar.
    const corto = structuredClone(hasta('otra_dosis'));
    corto.sim.t = (corto.sim.doses.at(-1)?.t ?? 0) + 30;
    expect(cumple(ctx, corto, 'falta_intervalo')).toBe(true);
  });
  it('a los 3 minutos sin reaccionar: otra dosis es lo correcto; seguir esperando, no', () => {
    const p = hasta('otra_dosis');
    const op = (id: string) => opcionesDisponibles(ctx, p).find((x) => x.id === id);
    expect(op('segunda_dosis')?.calidad).toBe('correcta');
    expect(op('esperar_mas')?.calidad).toBe('incorrecta');
    expect(op('seguir')).toBeUndefined();
  });
  it('sin dispositivos: quedarse a su lado, de lado, vigilando', () => {
    const p = structuredClone(hasta('otra_dosis'));
    p.sim.doses = [...p.sim.doses, ...p.sim.doses].slice(0, CLINICA.dispositivosEnKit);
    expect(ids(p)).toEqual(['seguir']);
    expect(elegir(ctx, p, 'seguir').nodo).toBe('vigilar');
  });
});

describe('6-7. saliva, arcadas y vómito', () => {
  it('con las mejores respuestas ya está de lado cuando vomita: no hay arcadas boca arriba ni aspiración', () => {
    for (const perfil of PERFILES) {
      const { p } = jugar(ctx, perfil, mejor);
      expect(pasos(p).some((x) => x.startsWith('arcadas.') || x.startsWith('vomito.')), perfil).toBe(false);
      expect(p.sim.aspirated).toBe(false);
    }
  });
  it('si la deja boca arriba después de la naloxona, las señales llegan antes del vómito y se pone de lado a tiempo', () => {
    for (const perfil of PERFILES) {
      const p = jugar(ctx, perfil, mejor, undefined, hastaArcadas(perfil)).p;
      const i = pasos(p).indexOf('arcadas.de_lado');
      expect(i, perfil).toBeGreaterThanOrEqual(0);
      expect(p.flags).toEqual(expect.arrayContaining(['senales_vomito', 'de_lado_antes_del_vomito', 'vomito_de_lado']));
      expect(p.sim.aspirated).toBe(false);
      expect(p.observaciones.findIndex((o) => o.clave === 'obs.evento.senales_vomito'))
        .toBeLessThan(p.observaciones.findIndex((o) => o.clave === 'obs.evento.vomito_de_lado'));
      expect(pasos(p).some((x) => x.startsWith('vomito.'))).toBe(false);
    }
  });
  it('el vómito llega unos segundos después de las señales (ventanaVomito), sin cambiar el motor', () => {
    const p = hastaArcadas();
    expect(p.sim.vomitAt).toBeNull();
    expect(p.sim.vomitPending).toBe(p.sim.t + CLINICA.tiempos.ventanaVomito);
  });
  it('si no la pone de lado, vomita boca arriba y se ve el riesgo de aspiración; seguir = broncoaspiración', () => {
    let p = hastaArcadas();
    p = elegir(ctx, p, 'barbilla');
    expect(p.sim.vomitAt).not.toBeNull();
    expect(p.nodo).toBe('vomito');
    expect(nodo(ctx, 'vomito').promptKey).toBe('nodo.vomito_v2.prompt');
    const aspira = elegir(ctx, p, 'seguir');
    expect(aspira.sim.aspirated).toBe(true);
    expect(calcularResultado(FENTANILO, aspira).reforzar.map((x) => x.id)).toContain('broncoaspiro');
    const lado = elegir(ctx, p, 'de_lado');
    expect(lado.sim.aspirated).toBe(false);
    expect(lado.sim.position).toBe('lado');
    expect(lado.flags).toContain('vomito_de_lado');
  });
  it('esperar con las señales también es incorrecto', () => {
    const p = hastaArcadas();
    expect(opcionesDisponibles(ctx, p).find((o) => o.id === 'esperar')?.calidad).toBe('incorrecta');
    expect(opcionesDisponibles(ctx, p).find((o) => o.id === 'barbilla')?.calidad).toBe('incorrecta');
  });
  it('ninguna opción del árbol v2 dice "limpiar" la boca', () => {
    const etiquetas = ARBOL_V2.nodes.flatMap((n) => (n.options ?? []).map((o) => textos[o.labelKey] ?? ''));
    expect(etiquetas.filter((x) => /limpi/i.test(x))).toEqual([]);
  });
});

describe('9-10. tiempo de cada acción y ambulancia', () => {
  it('cada opción con tiempo avanza el reloj exactamente ese tiempo (si no hay un evento)', () => {
    const p0 = hasta('evaluar');
    const o = opcionesDisponibles(ctx, p0).find((x) => x.id === 'color');
    const p = elegir(ctx, p0, 'color');
    expect(p.sim.t - p0.sim.t).toBe(costoDeOpcion(o!));
  });
  it('todas las opciones que consumen tiempo tienen un costo positivo', () => {
    for (const n of ARBOL_V2.nodes) for (const o of n.options ?? []) {
      const c = costoDeOpcion(o);
      if (c !== null) expect(c, `${n.id}.${o.id}`).toBeGreaterThan(0);
    }
  });
});

describe('11. transporte declinado después de una explicación respetuosa', () => {
  /** Al despertar, la primera combinación de respuestas (sin acciones) con la que se queda de mala gana. */
  function despiertaDeMalaGana(): Partida {
    const inicio = hasta('despierta');
    const turnos = perfilDialogo(ctx).turnos;
    const buscar = (p: Partida): Partida | null => {
      const d = p.dialogo;
      if (!d) return null;
      if (d.fin) return d.fin === 'malaGana' ? seguirDialogo(ctx, p) : null;
      if (d.ultima) return buscar(seguirDialogo(ctx, p));
      for (const i of d.orden) {
        if (turnos[d.turno]?.o[i]?.accion) continue;
        const r = buscar(responderDialogo(ctx, p, i));
        if (r) return r;
      }
      return null;
    };
    const p = buscar(inicio);
    if (!p) throw new Error('Ninguna combinación de respuestas termina de mala gana');
    return p;
  }
  it('si se queda de mala gana, la persona usuaria decide cómo responder al rechazo', () => {
    const p = despiertaDeMalaGana();
    expect(p.dialogo?.fin).toBe('malaGana');
    expect(p.flags).not.toContain('calmo');
    expect(p.nodo).toBe('transporte');
  });
  it('explicar con respeto es lo correcto; obligar, amenazar o sujetar nunca lo son', () => {
    const p = despiertaDeMalaGana();
    const ops = opcionesDisponibles(ctx, p);
    expect(ops.find((o) => o.id === 'explicar')?.calidad).toBe('correcta');
    for (const id of ['presionar', 'policia', 'sujetar', 'dejar']) expect(ops.find((o) => o.id === id)?.calidad, id).toBe('incorrecta');
  });
  it('declinar después de la explicación es un desenlace válido, con su texto en el informe', () => {
    let p = elegir(ctx, despiertaDeMalaGana(), 'explicar');
    expect(p.nodo).toBe('esperar');
    expect(p.observaciones.some((o) => o.clave === 'obs.transporte.declina')).toBe(true);
    p = jugar(ctx, 'cpr_trained', mejor, undefined, p).p;
    const r = calcularResultado(FENTANILO, p);
    expect(r.transporte).toBe('declined_transport_after_informed_persuasion');
    expect(r.desenlace).not.toBe('riesgo');
    expect(textos['resultado.transporte_declinado']).toMatch(/No se le puede obligar/);
  });
  it('si se calma, acepta el transporte y no se pregunta', () => {
    const { p } = jugar(ctx, 'cpr_trained', mejor);
    expect(p.dialogo?.fin).toBe('calma');
    expect(pasos(p).some((x) => x.startsWith('transporte.'))).toBe(false);
    expect(calcularResultado(FENTANILO, p).transporte).toBeNull();
  });
  it('en la menor de edad (caso 2) no se pregunta por el transporte: se queda a su lado hasta que llegue la ambulancia', () => {
    const p = { ...despiertaDeMalaGana(), nodo: 'despierta' };
    const c = ctxDe(PASTILLAS);
    expect(cumple(c, p, 'menor_de_edad')).toBe(true);
    expect(cumple(ctx, p, 'menor_de_edad')).toBe(false);
    const joven = jugar(c, 'cpr_trained', (cc, q) => {
      if (q.nodo !== 'despierta' || q.dialogo?.ultima) return mejor(cc, q);
      const o = perfilDialogo(cc).turnos[q.dialogo!.turno]!.o;
      const media = q.dialogo!.orden.find((i) => o[i]!.ok !== 'ok' && !o[i]!.accion) ?? q.dialogo!.orden[0]!;
      return responderDialogo(cc, q, q.dialogo!.turno === 2 ? media : q.dialogo!.orden.find((i) => o[i]!.ok !== 'no' && !o[i]!.accion) ?? media);
    }).p;
    expect(joven.dialogo).not.toBeNull();
    expect(pasos(joven).some((x) => x.startsWith('transporte.'))).toBe(false);
  });
  it('al esperar la ambulancia, irse es una opción, y es incorrecta', () => {
    const p = jugar(ctx, 'cpr_trained', mejor, (q) => q.nodo === 'esperar').p;
    expect(opcionesDisponibles(ctx, p).map((o) => [o.id, o.calidad])).toEqual([['quedarse', 'correcta'], ['irse', 'incorrecta']]);
    const r = calcularResultado(FENTANILO, elegir(ctx, p, 'irse'));
    expect(r.reforzar.map((x) => x.id)).toContain('no_dejar_sola');
  });
  it('irse porque no quiere ayuda deja a la persona en riesgo', () => {
    const p = jugar(ctx, 'cpr_trained', mejor, undefined, elegir(ctx, despiertaDeMalaGana(), 'dejar')).p;
    expect(p.terminada).toBe(true);
    expect(calcularResultado(FENTANILO, p).reforzar.some((x) => x.id === 'transporte.dejar')).toBe(true);
  });
});

describe('recorrido al azar del árbol v2', () => {
  it('400 partidas al azar (los cuatro casos) siempre terminan, el tiempo no retrocede, nunca hay RCP de lado y se visitan todos los nodos', () => {
    const nodos = new Set<string>();
    const casos = [FENTANILO, PASTILLAS, XILAZINA, TARDIO];
    for (let i = 0; i < 400; i++) {
      const c = ctxDe(casos[i % casos.length]!, { azar: semilla(i) });
      const pol = alAzar(semilla(5000 + i));
      let p = crearPartida(c, PERFILES[i % 3] as Partida['perfil']);
      for (let k = 0; k < 400 && !p.terminada; k++) {
        const t0 = p.sim.t;
        const ofrece = opcionesDisponibles(c, p).map((o) => o.id);
        if (p.nodo === 'rcp' && p.sim.position === 'lado') expect(ofrece).not.toContain('rcp_30_2');
        p = pol(c, p);
        expect(p.sim.t).toBeGreaterThanOrEqual(t0);
        nodos.add(p.nodo);
      }
      expect(p.terminada).toBe(true);
    }
    // lateral: ningún caso empieza respirando normalmente; se prueba aparte.
    const faltan = ARBOL_V2.nodes.filter((n) => n.type !== 'assessment' && !nodos.has(n.id) && !['aviso', 'lateral'].includes(n.id)).map((n) => n.id);
    expect(faltan).toEqual([]);
  });
  it('si entra en paro y nadie ha llamado, se ofrece llamar al 9-1-1 antes de la RCP; si ya se llamó, va directo a la RCP', () => {
    for (const perfil of PERFILES) {
      let p = hasta('evaluar', perfil);
      for (let i = 0; i < 60 && p.nodo !== 'paro'; i++) p = elegir(ctx, p, 'dormir');
      expect(p.nodo, perfil).toBe('paro');
      const llamar = elegir(ctx, p, 'pulso');
      expect(llamar.nodo).toBe('llamar_paro');
      expect(llamar.observaciones.at(-1)?.clave).toBe('obs.pulso.no');
      const buena = opcionesDisponibles(ctx, llamar).find((o) => o.calidad === 'correcta');
      const rcp = elegir(ctx, llamar, buena?.id ?? '');
      expect(rcp.sim.called911).not.toBeNull();
      expect(rcp.nodo).toBe('rcp');
      const ya = structuredClone(p);
      ya.sim.called911 = 0;
      expect(elegir(ctx, ya, 'pulso').nodo).toBe('rcp');
    }
  });
  it('al dejar de respirar no se ofrece el CPR sin preguntar por el pulso; empezarlo sin verificarlo no es la mejor respuesta', () => {
    let p = hasta('evaluar');
    for (let i = 0; i < 60 && p.nodo !== 'paro'; i++) p = elegir(ctx, p, 'dormir');
    expect(opcionesDisponibles(ctx, p).map((o) => [o.id, o.calidad])).toEqual([['pulso', 'correcta'], ['sin_pulso', 'incorrecta'], ['esperar', 'incorrecta']]);
    const sin = elegir(ctx, p, 'sin_pulso');
    expect(sin.nodo).toBe('llamar_paro');
    expect(sin.acciones).not.toContain('verificar_pulso');
    expect(calcularResultado(FENTANILO, sin).reforzar.map((x) => x.id)).toContain('verificar_pulso');
    const esperar = elegir(ctx, p, 'esperar');
    expect(esperar.sim.t).toBeGreaterThan(p.sim.t);
    expect(calcularResultado(FENTANILO, elegir(ctx, p, 'pulso')).completadas.map((x) => x.id)).toContain('verificar_pulso');
  });
  it('si jadea pero tiene pulso: respiraciones de rescate, nunca CPR (equipo de prevención, 23 de diciembre de 2026)', () => {
    let p = structuredClone(hasta('evaluar'));
    p.sim.opioid = 0.9; // 1.6 por minuto
    const ev = p.observaciones.length;
    expect(ids(p)).not.toContain('pulso');
    for (const o of ['respuesta', 'respiracion']) p = elegir(ctx, p, o);
    // Jadea: hasta verificar el pulso no se puede seguir.
    expect(ids(p)).toContain('pulso');
    expect(ids(p)).not.toContain('actuar');
    for (const o of ['pulso', 'actuar']) p = elegir(ctx, p, o);
    const vio = p.observaciones.slice(ev).map((o) => o.clave);
    expect(vio).toEqual(expect.arrayContaining(['obs.respiracion.casi_nada', 'obs.pulso.si']));
    expect(p.nodo).toBe('llamar');
    p = jugar(ctx, 'cpr_trained', mejor, (q) => q.nodo === 'naloxona', p).p;
    expect(pasos(p)).toContain('ventilar_antes.respiraciones');
    expect(pasos(p).some((x) => x.startsWith('rcp.'))).toBe(false);
  });
  it('si respira muy lento no se pide el pulso y siguen las respiraciones de rescate', () => {
    let p = structuredClone(hasta('evaluar'));
    p.sim.opioid = 0.8; // 3.2 por minuto
    for (const o of ['respuesta', 'respiracion']) p = elegir(ctx, p, o);
    expect(p.observaciones.map((o) => o.clave)).toContain('obs.respiracion.muy_lenta');
    expect(ids(p)).not.toContain('pulso');
    expect(elegir(ctx, p, 'actuar').nodo).toBe('llamar');
  });
  it('si al evaluar no respira, se verifica el pulso; sin pulso, se llama en altavoz y se empieza el CPR', () => {
    let p = structuredClone(hasta('evaluar'));
    p.sim.arrest = true;
    for (const o of ['respuesta', 'respiracion']) p = elegir(ctx, p, o);
    expect(ids(p)).not.toContain('actuar');
    for (const o of ['pulso', 'actuar']) p = elegir(ctx, p, o);
    expect(p.nodo).toBe('llamar_paro');
    expect(p.observaciones.map((o) => o.clave)).toEqual(expect.arrayContaining(['obs.respiracion.paro', 'obs.pulso.no']));
    // Lo que se ve al mirar la respiración no dice nada del pulso.
    expect(textos['obs.respiracion.paro']).not.toMatch(/pulso/);
    expect(textos['obs.respiracion.casi_nada']).not.toMatch(/pulso/);
  });
  it('los cuatro casos tienen la evaluación libre, con responder y respirar como signos críticos', () => {
    for (const c of Object.values(CASOS_ARBOL)) {
      expect(ctxDe(c).arbol.nodes.some((n) => n.id === 'evaluar')).toBe(true);
      expect(c.signosCriticos).toEqual(['responsiveness_checked', 'breathing_checked']);
      expect(c.superficieFirme).toBe(true);
    }
  });
});

describe('efectos de la naloxona y su duración', () => {
  it('al despertar por la naloxona se ven sus efectos y el informe recuerda abstinencia, otras sustancias y 20 a 90 minutos', () => {
    const { p } = jugar(ctx, 'cpr_trained', mejor);
    expect(p.flags).toContain('efectos_naloxona');
    expect(p.observaciones.some((o) => o.clave === 'obs.despierta.efectos')).toBe(true);
    const r = calcularResultado(FENTANILO, p);
    expect(r.recordarKeys).toEqual(['resultado.recordar.abstinencia', 'resultado.recordar.otras', 'resultado.recordar.duracion']);
    expect(textos['resultado.recordar.duracion']).toMatch(/20 a 90 minutos/);
    expect(textos['dialogo.efectos_nota']).toMatch(/resequedad o congestión en la nariz/);
  });
  it('también en el caso 2 (adolescente): efectos al despertar y "Después de la naloxona" en el informe', () => {
    const { p } = jugar(ctxDe(PASTILLAS), 'cpr_trained', mejor);
    expect(p.flags).toContain('efectos_naloxona');
    expect(calcularResultado(PASTILLAS, p).recordarKeys).toHaveLength(3);
  });
  it('con el árbol v1 no hay efectos ni "Después de la naloxona"', () => {
    const { p } = jugar(ctxDe(PASTILLAS, { arbol: ARBOL }), 'cpr_trained', mejor);
    expect(p.flags).not.toContain('efectos_naloxona');
  });
});

describe('casos 2 a 4 con el árbol v2', () => {
  it('caso 3 (xilazina): respira por su cuenta y sigue dormido; no se busca otra dosis, se vigila de lado', () => {
    const c = ctxDe(XILAZINA);
    const { p } = jugar(c, 'cpr_trained', mejor);
    expect(pasos(p)).toContain('respira_dormida.vigilar');
    expect(pasos(p).some((x) => x.startsWith('otra_dosis.'))).toBe(false);
    expect(p.sim.doses).toHaveLength(1);
    expect(p.sim.awakeAt).toBeNull();
    expect(p.fin).toBe('ems');
    expect(textos['fb.respira_dormida.vigilar']).toMatch(/No busque más dosis/);
  });
  it('caso 3: si no respira por su cuenta, otra dosis también; los demás casos no muestran el paso de la xilazina', () => {
    const x = structuredClone(jugar(ctxDe(XILAZINA), 'cpr_trained', mejor, (q) => q.nodo === 'respira_dormida').p);
    expect(cumple(ctxDe(XILAZINA), x, 'dosis_extra_indicada')).toBe(false);
    for (const caso of [FENTANILO, PASTILLAS, TARDIO]) expect(cumple(ctxDe(caso), x, 'dosis_extra_indicada')).toBe(true);
    for (const caso of [FENTANILO, PASTILLAS, TARDIO])
      for (const perfil of PERFILES) expect(pasos(jugar(ctxDe(caso), perfil, mejor).p).some((s) => s.startsWith('respira_dormida.'))).toBe(false);
  });
  it('caso 4 (paro): llamar en altavoz y RCP de inmediato; después de la naloxona, de lado y otra dosis a los 3 minutos', () => {
    for (const perfil of PERFILES) {
      const { p } = jugar(ctxDe(TARDIO), perfil, mejor);
      const s = pasos(p);
      expect(s[s.indexOf('evaluar.actuar') + 1], perfil).toMatch(/^llamar_paro./);
      expect(s.findIndex((x) => x.startsWith('rcp.rcp_30_2') || x.startsWith('rcp.compresiones_guiadas'))).toBeLessThan(s.indexOf('rcp.naloxona'));
      expect(s).toContain('recuperacion.de_lado');
      expect(s).toContain('otra_dosis.segunda_dosis');
    }
  });
  it('caso 2 (adolescente): misma ruta que el caso 1 (respiraciones antes de la naloxona, de lado, otra dosis) y despierta', () => {
    const { p } = jugar(ctxDe(PASTILLAS), 'cpr_trained', mejor);
    expect(pasos(p)).toEqual(expect.arrayContaining(['ventilar_antes.respiraciones', 'recuperacion.de_lado', 'otra_dosis.segunda_dosis']));
    expect(p.sim.awakeAt).not.toBeNull();
  });
});
