import { describe, expect, it } from 'vitest';
import { avanceParte, compresion, duracionCambio, jadeo, minimoTiron, parpadeo, respiracion, respiracionDeRescate, RITMO_RCP } from './movimiento.js';

const serie = (f, hasta, paso = 0.005) => Array.from({ length: Math.round(hasta / paso) }, (_, i) => f(i * paso));
// Cuenta las veces que la curva sube y pasa por la mitad.
const ciclos = (s) => s.filter((v, i) => i && s[i - 1] < 0.5 && v >= 0.5).length;

describe('movimiento', () => {
  it('la curva de mínimo tirón empieza y termina quieta', () => {
    expect([minimoTiron(-1), minimoTiron(0), minimoTiron(0.5), minimoTiron(1), minimoTiron(2)]).toEqual([0, 0, 0.5, 1, 1]);
    expect(minimoTiron(0.01)).toBeLessThan(1e-4);
  });
  it('las compresiones van de 100 a 120 por minuto (AHA) y el pecho vuelve del todo', () => {
    expect(RITMO_RCP).toBeGreaterThanOrEqual(100); expect(RITMO_RCP).toBeLessThanOrEqual(120);
    const s = serie(compresion, 60);
    expect(ciclos(s)).toBe(RITMO_RCP);
    expect(Math.max(...s)).toBe(1); expect(Math.min(...s)).toBe(0);
  });
  it('la frecuencia respiratoria es la que pide el motor', () => {
    for (const rr of [2, 4, 8, 14, 20]) expect(ciclos(serie((t) => respiracion(t, rr), 60))).toBe(rr);
    expect(respiracion(3, 0)).toBe(0);
  });
  it('a frecuencias bajas se alarga la pausa, no la respiración', () => {
    const quieto = (rr) => serie((t) => respiracion(t, rr), 60).filter((v) => v < 0.01).length / 12000;
    expect(quieto(4)).toBeGreaterThan(0.65);
    expect(quieto(14)).toBeLessThan(0.35);
  });
  it('ninguna curva salta de un cuadro al siguiente ni se sale de 0 a 1', () => {
    for (const f of [compresion, (t) => respiracion(t, 4), (t) => respiracion(t, 20), jadeo, respiracionDeRescate, parpadeo]) {
      const s = serie(f, 30);
      expect(Math.min(...s)).toBeGreaterThanOrEqual(0); expect(Math.max(...s)).toBeLessThanOrEqual(1);
      expect(Math.max(...s.map((v, i) => (i ? Math.abs(v - s[i - 1]) : 0)))).toBeLessThan(0.11);
    }
  });
  it('en cada cambio de posición todas las partes salen de 0 y llegan a 1', () => {
    for (const p of ['supine', 'open', 'side', 'sitting']) {
      expect(duracionCambio(p)).toBeGreaterThan(0.9);
      for (const j of ['raiz', 'head', 'neck', 'hipR', 'kneeL', 'shL', 'otra']) {
        expect(avanceParte(p, j, 0)).toBe(0); expect(avanceParte(p, j, 1)).toBe(1);
      }
    }
    expect(avanceParte('side', 'hipR', 0.4)).toBeGreaterThan(avanceParte('side', 'head', 0.4)); // la cabeza llega después
  });
});
