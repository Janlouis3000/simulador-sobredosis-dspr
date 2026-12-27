import { describe, expect, it } from 'vitest';
import { createSim } from '../engine';
import { obsColor } from '../sim/observaciones';
import { cianosis } from './estadoEscena';

describe('el color de los labios y las uñas en la escena dice lo mismo que el texto', () => {
  const s = createSim('fentanilo');
  it.each(Array.from({ length: 101 }, (_, o2) => o2))('con %i %% de oxígeno', (o2) => {
    const dice = obsColor({ ...s, o2 }).clave, seVe = cianosis(o2);
    if (dice === 'obs.color.normal') expect(seVe).toBeLessThanOrEqual(0.5);
    if (dice === 'obs.color.palido') { expect(seVe).toBeGreaterThanOrEqual(0.5); expect(seVe).toBeLessThanOrEqual(0.75); }
    if (dice === 'obs.color.morado') expect(seVe).toBeGreaterThanOrEqual(0.75);
  });
  it('a menos oxígeno, más se ve', () => {
    for (let o2 = 0; o2 < 100; o2++) expect(cianosis(o2)).toBeGreaterThanOrEqual(cianosis(o2 + 1));
    expect([cianosis(98), cianosis(90), cianosis(40)]).toEqual([0, 0, 1]);
  });
});
