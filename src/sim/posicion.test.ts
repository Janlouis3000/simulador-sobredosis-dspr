// Reglas centrales de posición del cuerpo (sim/posicion.ts), sin el árbol.
import { describe, expect, it } from 'vitest';
import { createSim } from '../engine';
import { getRequiredBodyPosition, posicionCorporal, posicionMotor, rcpPermitida } from './posicion';
import type { BreathingState } from './posicion';

const base = { breathingState: 'normal' as BreathingState, responsiveness: 'no_responde' as const, vomitingRisk: false, cprInProgress: false };

describe('getRequiredBodyPosition', () => {
  it('no respira y no tiene pulso: boca arriba', () => {
    expect(getRequiredBodyPosition({ ...base, breathingState: 'ausente' })).toBe('supine');
  });
  it('con una RCP en curso: boca arriba, aunque haya riesgo de vómito', () => {
    expect(getRequiredBodyPosition({ ...base, cprInProgress: true, vomitingRisk: true })).toBe('supine');
  });
  it('respira por su cuenta y no responde: de lado (posición de rescate)', () => {
    expect(getRequiredBodyPosition(base)).toBe('recovery_side');
  });
  it('respira por su cuenta pero de forma deficiente: de lado (regla de la persona a cargo)', () => {
    expect(getRequiredBodyPosition({ ...base, breathingState: 'espontanea_deficiente' })).toBe('recovery_side');
  });
  it('respira con señales de vómito: de lado', () => {
    expect(getRequiredBodyPosition({ ...base, breathingState: 'espontanea_deficiente', vomitingRisk: true })).toBe('recovery_side');
  });
  it('mientras se dan respiraciones de rescate: boca arriba', () => {
    expect(getRequiredBodyPosition({ ...base, breathingState: 'espontanea_deficiente', rescueBreathsInProgress: true })).toBe('supine');
  });
  it('jadea y tiene pulso: boca arriba (respiraciones de rescate); de lado solo si va a vomitar', () => {
    expect(getRequiredBodyPosition({ ...base, breathingState: 'jadeo' })).toBe('supine');
    expect(getRequiredBodyPosition({ ...base, breathingState: 'jadeo', vomitingRisk: true })).toBe('recovery_side');
  });
  it('despierta y responde: sentada', () => {
    expect(getRequiredBodyPosition({ ...base, responsiveness: 'responde' })).toBe('seated');
  });
});

describe('rcpPermitida', () => {
  const ok = { position: 'supine' as const, surfaceIsFirm: true, breathingState: 'ausente' as BreathingState };
  it('solo boca arriba, en una superficie firme y si no respira y no tiene pulso', () => {
    expect(rcpPermitida(ok)).toBe(true);
  });
  it.each(['recovery_side', 'seated', 'attempting_to_stand'] as const)('nunca en la posición %s', (position) => {
    expect(rcpPermitida({ ...ok, position })).toBe(false);
  });
  it('no en una superficie blanda', () => {
    expect(rcpPermitida({ ...ok, surfaceIsFirm: false })).toBe(false);
  });
  it('no si respira', () => {
    expect(rcpPermitida({ ...ok, breathingState: 'normal' })).toBe(false);
    expect(rcpPermitida({ ...ok, breathingState: 'espontanea_deficiente' })).toBe(false);
    expect(rcpPermitida({ ...ok, breathingState: 'jadeo' })).toBe(false);
  });
});

describe('posición con el motor', () => {
  it('el motor solo distingue boca arriba y de lado', () => {
    const s = createSim('fentanilo');
    expect(posicionCorporal(s)).toBe('supine');
    s.position = 'lado';
    expect(posicionCorporal(s)).toBe('recovery_side');
    expect(posicionMotor('supine', 'lado')).toBe('espalda');
    expect(posicionMotor('recovery_side', 'espalda')).toBe('lado');
    expect(posicionMotor('seated', 'lado')).toBe('lado');
  });
});
