import { describe, expect, it } from 'vitest';
import { createSim } from './engine.js';
import { estadoEscena } from './arbol/estadoEscena';
import { obsSonido } from './sim/observaciones';
import { compresion, jadeo, respiracion, respiracionDeRescate, sacudida } from './movimiento.js';
import { aVolumen, crearSeguidor, tomasDe } from './sonido.js';

const QUIETO = { modo: 'nada', amp: 0, sq: 0, sonido: 'normal', despierta: false, agit: 0, telefono: false, nalox: null, dosis: 0,
  reducido: false, sacudida: 0, boca: false, charco: false, gesto: null };
/** Corre `s` segundos de escena y junta lo que suena: [segundo, evento]. `en(t)` da lo que cambia en cada cuadro. */
function correr(s, en, { fps = 60, seguir = crearSeguidor() } = {}) {
  const dt = 1 / fps, eventos = [], aire = [];
  for (let i = 0; i * dt <= s; i++) {
    const t = i * dt, r = seguir({ ...QUIETO, dt, ...en(t) });
    for (const e of r.eventos) eventos.push([t, e]);
    aire.push({ t, ...r.aire });
  }
  const de = (k) => eventos.filter(([, e]) => e === k).map(([t]) => t);
  return { eventos, aire, de, maximo: Math.max(...aire.map((a) => a.nivel)) };
}
const respira = (sonido, rpm, mas = {}) => (t) => ({ modo: 'propia', sonido, amp: respiracion(t, rpm) * Math.min(1, 0.35 + rpm / 14), ...mas });

describe('el sonido sale del movimiento de la escena', () => {
  it.each([60, 25, 10])('el ronquido empieza cuando empieza a entrar el aire (%i cuadros por segundo)', (fps) => {
    const r = correr(61, (t) => respira('ronca', 6)(t + 5), { fps }); // el aire entra en los segundos 5, 15, 25…
    const suena = [...r.de('ronquido'), ...r.de('gorgoteo')].sort((a, b) => a - b);
    expect(suena).toHaveLength(6);
    suena.forEach((t, i) => { expect(t).toBeGreaterThanOrEqual(5 + 10 * i); expect(t).toBeLessThan(5.35 + 10 * i); });
    expect(r.de('gorgoteo')).toHaveLength(2); // una de cada tres, a gárgara
  });
  it('en la pausa entre respiraciones no suena el aire', () => {
    const { aire } = correr(30, respira('debil', 4));
    expect(aire.filter((a) => a.t > 0.3 && a.t < 1.4).every((a) => a.nivel > 0 && a.tipo === 'entra')).toBe(true);
    expect(aire.filter((a) => a.t > 2.1 && a.t < 3).every((a) => a.nivel > 0 && a.tipo === 'sale')).toBe(true);
    expect(aire.filter((a) => a.t > 4.6 && a.t < 14.9).every((a) => a.nivel === 0)).toBe(true);
  });
  it('un jadeo suena una vez por cada jadeo que se ve', () => {
    const r = correr(20, (t) => ({ modo: 'jadeo', sonido: 'debil', amp: 0.45 * jadeo(t + 1) }));
    expect(r.de('jadeo')).toHaveLength(2);
    expect(r.de('jadeo')[0]).toBeCloseTo(6.1, 0);
    expect(r.maximo).toBe(0);
  });
  it('las compresiones suenan a su ritmo, al bajar el pecho', () => {
    const golpes = correr(6, (t) => ({ sonido: 'ninguno', sq: compresion(t) })).de('compresion');
    expect(golpes).toHaveLength(11); // 110 por minuto
    for (let i = 1; i < golpes.length; i++) expect(golpes[i] - golpes[i - 1]).toBeCloseTo(60 / 110, 1);
  });
  it('la respiración de rescate se oye al soplar y al salir el aire', () => {
    const { aire, eventos } = correr(5, (t) => ({ modo: 'rescate', sonido: 'debil', amp: 1.1 * respiracionDeRescate(t) }));
    expect(aire.find((a) => a.t >= 0.5)).toMatchObject({ tipo: 'rescate' });
    expect(aire.find((a) => a.t >= 1.8)).toMatchObject({ tipo: 'fuera' });
    expect(aire.filter((a) => a.t > 2.7).every((a) => a.nivel === 0)).toBe(true);
    expect(eventos).toEqual([]);
  });
  it('la naloxona suena una vez, cuando baja el émbolo', () => {
    const r = correr(6, (t) => ({ nalox: t >= 1 && t < 5.5 ? (t - 1) / 4.5 : null, dosis: 1 }));
    expect(r.de('naloxona')).toHaveLength(1);
    expect(r.de('naloxona')[0]).toBeCloseTo(1 + 4.5 * 0.55, 1);
  });
  it('con movimiento reducido no se ve la mano, pero la dosis se oye igual', () => {
    expect(correr(3, (t) => ({ reducido: true, dosis: t > 1 ? 1 : 0 })).de('naloxona')).toHaveLength(1);
  });
  it('arcada con cada sacudida y vómito con el charco; mientras tanto no ronca', () => {
    const r = correr(12, (t) => ({ ...respira('ronca', 12)(t), boca: true, sacudida: t < 11 ? sacudida(t) : 0, charco: t >= 11 }));
    expect(r.de('arcada')).toHaveLength(3);
    expect(r.de('arcada')[0]).toBeGreaterThan(0.85);
    expect(r.de('vomito')).toHaveLength(1);
    expect(r.de('ronquido')).toEqual([]);
    expect(r.maximo).toBe(0);
  });
  it('la llamada suena al hacerla y el sorbo, al frotarse la nariz', () => {
    const r = correr(6, (t) => ({ telefono: t > 2, gesto: t > 4 ? 'manoNariz' : 'quieta' }));
    expect(r.de('llamada')).toHaveLength(1);
    expect(r.de('sorbo')).toHaveLength(1);
  });
  it('al activarlo a mitad del caso no suena lo que ya pasó', () => {
    const r = correr(1, () => ({ telefono: true, dosis: 2, reducido: true, charco: true, gesto: 'manoNariz' }));
    expect(r.eventos).toEqual([]);
  });
  it('despierta y agitada se oye más que tranquila', () => {
    const con = (agit) => correr(10, respira('normal', 16, { despierta: true, agit })).maximo;
    expect(con(1)).toBeGreaterThan(con(0));
  });
});

describe('el sonido dice lo mismo que el texto (obs.sonido.*)', () => {
  it('en paro no se oye respirar', () => {
    const r = correr(30, () => ({ modo: 'nada', sonido: 'ninguno' }));
    expect(r.eventos).toEqual([]);
    expect(r.maximo).toBe(0);
  });
  it('solo ronca si el texto dice que ronca', () => {
    for (const s of ['ninguno', 'debil', 'normal']) expect(correr(40, respira(s, 6)).eventos, s).toEqual([]);
    expect(correr(40, respira('gorgoteo', 6)).de('ronquido')).toEqual([]);
    expect(correr(40, respira('gorgoteo', 6)).de('gorgoteo').length).toBeGreaterThan(2);
  });
  it('muy débil se oye menos que normal', () => {
    expect(correr(20, respira('debil', 4)).maximo).toBeLessThan(correr(20, respira('normal', 14)).maximo);
  });
  it('deja de roncar en cuanto se abren las vías aéreas', () => {
    const r = correr(30, (t) => respira(t < 11 ? 'ronca' : 'debil', 6)(t));
    expect(r.de('ronquido').every((t) => t < 11)).toBe(true);
    expect(r.de('cortar')).toHaveLength(1);
    expect(r.de('cortar')[0]).toBeCloseTo(11, 1);
  });
  it('la escena recibe la misma observación que se escribe', () => {
    const base = createSim('fentanilo'), p = (sim) => ({ sim, flags: [], dialogo: null });
    const casos = { ronca: base, debil: { ...base, position: 'lado' }, ninguno: { ...base, arrest: true }, gorgoteo: { ...base, aspirated: true, vomitAt: base.t } };
    for (const [k, sim] of Object.entries(casos)) {
      expect(obsSonido(sim).clave, k).toBe(`obs.sonido.${k}`);
      expect(estadoEscena(p(sim), 'none', undefined).sonido, k).toBe(k);
    }
  });
});

it('cada sonido encuentra sus tomas, y la muchacha del caso 2, las de su voz', () => {
  const n = ['ronquido_1', 'ronquido_2', 'ronquido_m_1', 'tos', 'tos_m', 'jadeo'];
  expect(tomasDe('ronquido', n)).toEqual({ tomas: ['ronquido_1', 'ronquido_2'], propia: false });
  expect(tomasDe('ronquido', n, '_m')).toEqual({ tomas: ['ronquido_m_1'], propia: true });
  expect(tomasDe('tos', n)).toEqual({ tomas: ['tos'], propia: false });
  expect(tomasDe('jadeo', n, '_m')).toEqual({ tomas: ['jadeo'], propia: false });
  expect(tomasDe('vomito', n).tomas).toEqual([]);
});

it('el control de volumen va de nada a todo', () => {
  expect([aVolumen(0), aVolumen(100), aVolumen(140)]).toEqual([0, 1, 1]);
  expect(aVolumen(50)).toBeLessThan(0.5);
});
