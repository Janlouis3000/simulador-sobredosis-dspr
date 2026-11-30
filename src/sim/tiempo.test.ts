// Tiempo de cada acción ("−1 min") y tiempo que falta para la ambulancia (sim/tiempo.ts).
import { describe, expect, it } from 'vitest';
import { createSim, EMS_DELAY } from '../engine';
import { costoDeOpcion, formatoCosto, minutosAprox, restanteDespues, temporizador } from './tiempo';
import type { DecisionOption } from './tipos';

const opcion = (effects: DecisionOption['effects']): DecisionOption => ({ id: 'x', labelKey: 'op.x.x', next: 'x', calidad: 'correcta', effects });

describe('formatoCosto', () => {
  it('usa el signo menos (−), no un guion, y minutos o segundos', () => {
    expect(formatoCosto(60)).toBe('−1 min');
    expect(formatoCosto(120)).toBe('−2 min');
    expect(formatoCosto(10)).toBe('−10 s');
    expect(formatoCosto(90)).toBe('−1 min 30 s');
    expect(formatoCosto(60)).not.toContain('-');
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

describe('temporizador de la ambulancia', () => {
  it('sin llamar no hay cuenta; después cuenta desde la llamada y nunca baja de cero', () => {
    const s = createSim('fentanilo');
    expect(temporizador(s).remainingArrivalSeconds).toBeNull();
    s.called911 = 0; s.t = 60;
    expect(temporizador(s)).toMatchObject({ initialArrivalSeconds: EMS_DELAY, elapsedScenarioSeconds: 60, remainingArrivalSeconds: EMS_DELAY - 60 });
    s.t = EMS_DELAY + 500;
    expect(temporizador(s).remainingArrivalSeconds).toBe(0);
  });
  it('lo que quedaría después de una acción (también si la acción es llamar)', () => {
    const s = createSim('fentanilo');
    expect(restanteDespues(s, 60)).toBeNull();
    expect(restanteDespues(s, 20, true)).toBe(EMS_DELAY - 20);
    s.called911 = 0; s.t = 100;
    expect(restanteDespues(s, 60)).toBe(EMS_DELAY - 160);
    expect(restanteDespues(s, EMS_DELAY * 2)).toBe(0);
  });
  it('los minutos aproximados se redondean hacia arriba', () => {
    expect(minutosAprox(301)).toBe(6);
    expect(minutosAprox(300)).toBe(5);
    expect(minutosAprox(-5)).toBe(0);
  });
});
