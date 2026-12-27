// Informe: por qué quedó con posible daño cerebral aunque se tomaron las mejores decisiones (persona a cargo, 27 de diciembre de 2026).
import { describe, expect, it } from 'vitest';
import es from '../content/locales/es-PR.json';
import { CASOS_ARBOL, FENTANILO, TARDIO, XILAZINA } from './casos/casos';
import { explicarDano, minutosMorado } from './dano';
import { crearPartida, elegir, practicarNaloxona } from './interprete';
import { ctxDe, jugar, mejor } from './prueba-util';
import { calcularResultado } from './retro';
import { PERFILES } from './tipos';
import type { CaseDefinition, TrainingProfile } from './tipos';

const textos = es as Record<string, string>;
const informe = (caso: CaseDefinition, perfil: TrainingProfile) => {
  const { p } = jugar(ctxDe(caso), perfil, mejor);
  return { p, r: calcularResultado(caso, p) };
};
const ids = (r: ReturnType<typeof calcularResultado>) => r.dano?.causas.map((x) => x.id);

describe('explicación del posible daño cerebral', () => {
  it('caso 4 con las mejores decisiones: dice que actuó bien y que parte del daño ocurrió antes de llegar', () => {
    for (const perfil of PERFILES) {
      const { p, r } = informe(TARDIO, perfil);
      expect(r.desenlace, perfil).toBe('dano');
      expect(r.reforzar).toEqual([]);
      expect(r.dano?.inicioKey).toBe('resultado.dano.bien');
      expect(ids(r)).toEqual(['cerebro', 'al_llegar', 'morado', 'sin_cpr', 'con_cpr']);
      expect(r.dano?.causas.find((x) => x.id === 'sin_cpr')?.vars).toEqual({ seg: p.sim.arrestNoCpr });
    }
  });
  it('caso 3 sin capacitación: explica que el oxígeno siguió bajando sin respiraciones de rescate y que el corazón se detuvo', () => {
    const { r } = informe(XILAZINA, 'basic_responder');
    expect(r.desenlace).toBe('dano');
    expect(r.dano?.inicioKey).toBe('resultado.dano.bien');
    expect(ids(r)).toEqual(['cerebro', 'morado', 'sin_respiraciones', 'paro', 'sin_cpr', 'con_cpr']);
  });
  it('solo sale con ese desenlace', () => {
    for (const caso of Object.values(CASOS_ARBOL)) for (const perfil of PERFILES) {
      const { r } = informe(caso, perfil);
      expect(r.dano !== null, `${caso.id} ${perfil}`).toBe(r.desenlace === 'dano');
    }
    expect(informe(FENTANILO, 'cpr_trained').r.dano).toBeNull();
  });
  it('si hubo tropiezos no dice que todo estuvo bien: remite a las decisiones tomadas', () => {
    const c = ctxDe(TARDIO);
    const tarde = elegir(c, jugar(c, 'cpr_trained', mejor, (q) => q.nodo === 'llamar_paro').p, 'naloxona_primero');
    const r1 = calcularResultado(TARDIO, jugar(c, 'cpr_trained', mejor, undefined, tarde).p);
    const medias = practicarNaloxona(c, jugar(c, 'cpr_trained', mejor, (q) => q.nodo === 'naloxona').p, [0, 0, 1]);
    const r2 = calcularResultado(TARDIO, jugar(c, 'cpr_trained', mejor, undefined, medias).p);
    for (const r of [r1, r2]) {
      expect(r.desenlace).toBe('dano');
      expect(r.dano?.inicioKey).toBe('resultado.dano.tropiezos');
    }
  });
  it('si nunca se dio la naloxona, tampoco dice que todo estuvo bien, aunque cada decisión escogida fuera correcta', () => {
    const c = ctxDe(TARDIO);
    const { p } = jugar(c, 'cpr_trained', (cc, q) => (q.nodo === 'rcp' ? elegir(cc, q, 'rcp_30_2') : mejor(cc, q)));
    const r = calcularResultado(TARDIO, p);
    expect(p.registro.every((x) => x.calidad === 'correcta')).toBe(true);
    expect(r.reforzar.map((x) => x.id)).toContain('naloxona');
    expect(r.dano?.inicioKey).toBe('resultado.dano.tropiezos');
    expect(ids(r)).toContain('sin_cpr_tropiezos');
  });
  it('solo dice que sin el CPR habría muerto si eso es lo que da el motor', () => {
    const p = structuredClone(crearPartida(ctxDe(FENTANILO), 'cpr_trained'));
    Object.assign(p.sim, { t: 515, arrestAt: 494, cprInArrest: 10, arrestNoCpr: 11, damage: 200 });
    expect(explicarDano(p).causas.map((x) => x.id)).toContain('con_cpr_breve');
    Object.assign(p.sim, { arrestAt: 300 });
    expect(explicarDano(p).causas.map((x) => x.id)).toContain('con_cpr');
  });
  it('los minutos salen del motor: el tiempo con el oxígeno bajo el umbral en que el texto dice "Labios y uñas morados"', () => {
    const { p } = informe(TARDIO, 'cpr_trained');
    const seg = p.sim.hist.filter(([, o2]) => o2 < 75).length * 5;
    expect(Math.abs(minutosMorado(p) - seg / 60)).toBeLessThan(1);
  });
  it('todas las claves tienen texto, y ninguno culpa a quien ayudó', () => {
    const claves = Object.keys(textos).filter((k) => k.startsWith('resultado.dano.'));
    for (const id of ['cerebro', 'al_llegar', 'morado', 'morado_uno', 'sin_respiraciones', 'paro', 'sin_cpr', 'sin_cpr_tropiezos', 'aspiro', 'con_cpr', 'con_cpr_breve', 'bien', 'tropiezos', 'titulo', 'cierre', 'posible'])
      expect(claves).toContain(`resultado.dano.${id}`);
    for (const k of claves) expect(textos[k], k).not.toMatch(/culpa|su error/i);
  });
});

describe('informe: lo que se hizo y lo que falta', () => {
  it('con las mejores decisiones no queda nada a reforzar en ningún caso ni perfil', () => {
    for (const caso of Object.values(CASOS_ARBOL)) for (const perfil of PERFILES) {
      const { r } = informe(caso, perfil);
      expect(r.reforzar, `${caso.id} ${perfil}`).toEqual([]);
      expect(r.completadas.map((x) => x.id)).toEqual(expect.arrayContaining(['posicion_lateral', 'no_dejar_sola', 'abrir_via_aerea', 'naloxona']));
    }
  });
  it('sin capacitación, el apoyo se nombra como lo que fue: mantener abiertas las vías aéreas', () => {
    const clave = (perfil: TrainingProfile) => informe(FENTANILO, perfil).r.completadas.find((x) => x.id === 'apoyo_respiratorio')?.textKey;
    expect(clave('cpr_trained')).toBe('retro.hecho.apoyo_respiratorio');
    expect(clave('basic_responder')).toBe('retro.hecho.apoyo_guiado');
    expect(textos['retro.hecho.apoyo_guiado']).toBeTruthy();
  });
  it('el CPR cuenta en los casos 1 a 3 solo si hubo paro', () => {
    expect(informe(XILAZINA, 'basic_responder').r.completadas.map((x) => x.id)).toContain('rcp');
    expect(informe(XILAZINA, 'cpr_trained').r.completadas.map((x) => x.id)).not.toContain('rcp');
  });
  it('quien se queda hasta el final no recibe "no la deje sola", aunque el caso termine antes de escogerlo', () => {
    const c = ctxDe(FENTANILO);
    const p = structuredClone(jugar(c, 'cpr_trained', mejor, (q) => q.nodo === 'recuperacion').p);
    expect(p.acciones).not.toContain('no_dejar_sola');
    expect(calcularResultado(FENTANILO, { ...p, fin: 'ems' }).reforzar.map((x) => x.id)).not.toContain('no_dejar_sola');
    expect(calcularResultado(FENTANILO, { ...p, fin: 'irse' }).reforzar.map((x) => x.id)).toContain('no_dejar_sola');
  });
});
