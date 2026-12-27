import { describe, expect, it } from 'vitest';
import { DESPERTAR } from './content.js';
import { CONTROLES, crearMirada, EXPRESIONES, pesosDe, TOPE } from './cara.js';

describe('expresión al despertar', () => {
  it('cada emoción de la conversación tiene la suya, y solo usa controles que existen', () => {
    for (const perfil of Object.values(DESPERTAR)) for (const v of perfil.variantes) expect(EXPRESIONES).toHaveProperty(v.emocion);
    for (const e of Object.values(EXPRESIONES)) for (const c of Object.keys(e)) expect(CONTROLES).toContain(c);
  });
  it('ningún control se lleva más allá de su tope, y con más agitación el enojo se marca más', () => {
    for (const emocion of [...Object.keys(EXPRESIONES), null]) for (const a of [0, 0.5, 1]) for (let t = 0; t < 40; t += 0.7) {
      for (const p of Object.values(pesosDe(emocion, a, t))) { expect(p).toBeGreaterThanOrEqual(0); expect(p).toBeLessThanOrEqual(TOPE); }
    }
    expect(pesosDe('enojo', 1).cejasBajan).toBeGreaterThan(pesosDe('enojo', 0).cejasBajan);
  });
});

describe('mirada', () => {
  it('los ojos nunca giran más de lo que gira un ojo, aunque quien ayuda esté detrás', () => {
    let n = 0; const m = crearMirada(() => (n = (n + 0.37) % 1));
    for (let i = 0; i < 1200; i++) {
      const { lado, alto } = m.paso(1 / 60, i / 60, { emocion: 'miedo', usted: { lado: i % 360 - 180, alto: 60 }, gesto: { id: 'mirar', quiere: 40, va: 0 } });
      expect(Math.abs(lado)).toBeLessThanOrEqual(28); expect(Math.abs(alto)).toBeLessThanOrEqual(20);
    }
  });
  it('mira a los ojos a quien ayuda; con movimiento reducido, siempre', () => {
    const m = crearMirada(() => 0.1), usted = { lado: 14, alto: 3 };
    let r; for (let i = 0; i < 60; i++) r = m.paso(1 / 60, i / 60, { emocion: 'enojo', usted, gesto: { id: 'quieta', quiere: 0, va: 0 } });
    expect(m.hacia).toBe('usted'); expect(Math.abs(r.lado - 14)).toBeLessThan(1); // nunca del todo quietos: se mueven hasta 0.7 grados
    expect(crearMirada().fija(usted)).toEqual(usted);
  });
});
