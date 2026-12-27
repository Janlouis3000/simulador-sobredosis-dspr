// Hoja de evaluación del equipo: promedios y archivos que se comparten.
import { describe, expect, it } from 'vitest';
import { SECCIONES } from '../content/evaluacion';
import { HOJA_VACIA, TOTAL, aCsv, aTexto, celda, conUnDecimal, estaVacia, promedioDe, resumen } from './evaluacion';
import type { Hoja } from './evaluacion';

const datos = { fecha: '2026-12-27', version: 'abc1234' };
const hoja: Hoja = { ...HOJA_VACIA, funcion: 'Enfermería', listo: 'Sí, con cambios', cambios: 'El jadeo, "más claro"',
  puntos: { jadeo: { n: 2, texto: 'Parece un suspiro, no un jadeo' }, tos: { n: 5, texto: '' }, total: { n: 4, texto: '' }, ronquido: { n: 0, texto: 'se borró la nota' } } };

describe('hoja de evaluación', () => {
  it('cada punto y cada sección tiene un id único', () => {
    const ids = SECCIONES.flatMap((s) => [`s-${s.id}`, ...s.puntos.map((p) => p.id)]);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('el promedio cuenta solo lo que se puntuó', () => {
    expect(resumen(hoja)).toEqual({ puntuados: 3, promedio: 11 / 3 });
    expect(promedioDe(hoja, SECCIONES.find((s) => s.id === 'sonidos')!)).toBe(3.5);
    expect(resumen(HOJA_VACIA)).toEqual({ puntuados: 0, promedio: null });
    expect([conUnDecimal(null), conUnDecimal(11 / 3)]).toEqual(['—', '3.7']);
    expect([estaVacia(HOJA_VACIA), estaVacia(hoja), estaVacia({ ...HOJA_VACIA, listo: 'Sí' })]).toEqual([true, false, false]);
  });
  it('el CSV trae una fila por punto, también los que no se puntuaron, y conserva comas y comillas', () => {
    const filas = aCsv(hoja, datos).slice(1).trimEnd().split('\r\n');
    expect(filas).toHaveLength(1 + TOTAL + 1);
    expect(filas).toContain('2026-12-27,abc1234,Enfermería,Lo que se oye,Jadeo,2,"Parece un suspiro, no un jadeo"');
    expect(filas).toContain('2026-12-27,abc1234,Enfermería,Lo que se oye,Ronquido,,');
    expect(filas.at(-1)).toContain('"Sí, con cambios","El jadeo, ""más claro"""');
  });
  it('un comentario que parece una fórmula queda como texto en Excel', () => {
    expect(celda('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(celda('- más lento')).toBe(`'- más lento`);
    expect(celda('normal')).toBe('normal');
  });
  it('el texto para un correo solo lleva lo que se puntuó', () => {
    const t = aTexto(hoja, datos);
    expect(t).toContain(`Promedio: 3.7 de 5 (3 de ${TOTAL} puntos)`);
    expect(t).toContain('- Jadeo: 2/5. Parece un suspiro, no un jadeo');
    expect(t).not.toContain('Ronquido');
    expect(t).toContain('¿Está listo para usarse con el público? Sí, con cambios');
  });
});
