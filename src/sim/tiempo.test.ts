// Tiempo simulado de cada acción (sim/tiempo.ts).
import { describe, expect, it } from 'vitest';
import { costoDeOpcion, formatoTiempo } from './tiempo';
import type { DecisionOption } from './tipos';

const opcion = (effects: DecisionOption['effects']): DecisionOption => ({ id: 'x', labelKey: 'op.x.x', next: 'x', calidad: 'correcta', effects });

describe('formatoTiempo', () => {
  it('minutos o segundos, sin negativos', () => {
    expect([60, 10, 90, -5].map(formatoTiempo)).toEqual(['1 min', '10 s', '1 min 30 s', '0 s']);
  });
});

describe('costoDeOpcion', () => {
  it('es el tiempo de la acción; no tiene costo fijo esperar a la ambulancia, irse ni una opción sin tiempo', () => {
    expect(costoDeOpcion(opcion({ elapsedSeconds: 60 }))).toBe(60);
    expect(costoDeOpcion(opcion({ esperarEms: true }))).toBeNull();
    expect(costoDeOpcion(opcion({ irse: true }))).toBeNull();
    expect(costoDeOpcion(opcion({}))).toBeNull();
    expect(costoDeOpcion(opcion(undefined))).toBeNull();
  });
});
