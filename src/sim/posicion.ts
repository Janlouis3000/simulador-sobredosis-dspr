// Estado respiratorio y posición del cuerpo: una sola fuente de las reglas de posición (fase 2, pedido del equipo de
// prevención). El árbol, el intérprete y la escena usan estas funciones; ningún caso ni componente repite la regla.
//
// Reglas (protocolo DSPR, paso 3 y paso 7; equipo de prevención, 23 de diciembre de 2026: el pulso se
// verifica antes del CPR; CPR solo si no tiene pulso; si no respira, jadea o respira muy lento y tiene pulso,
// respiraciones de rescate. Lo mismo dice la AHA para quien tiene pulso definido y no respira normalmente o jadea):
// - No respira y no tiene pulso (paro), o hay CPR en curso: boca arriba sobre una superficie firme (y CPR).
// - Respira por su cuenta, normal o deficiente (lenta o débil), y no responde: de lado (posición de rescate). Regla
//   de la persona a cargo (30 de noviembre de 2026): normal o espontánea pero deficiente → de lado.
// - Jadea y tiene pulso: boca arriba, con respiraciones de rescate, también después de la naloxona; de lado cuando ya
//   respira por su cuenta (persona a cargo, 27 de diciembre de 2026; AHA 2025, circunstancias especiales, sobredosis por
//   opioides, recomendación 1: con depresión o paro respiratorio y pulso definido, dar respiraciones).
// - Mientras se dan respiraciones de rescate: boca arriba con la vía aérea abierta (no se pueden dar de lado).
// - Respira y tiene saliva, arcadas o señales de vómito: de lado antes de que vomite.
// - Despierta y responde: sentada.
// REQUIERE REVISIÓN CLÍNICA como regla de decisión.
import { derived } from '../engine';
import type { Sim } from '../engine';
import { clasificarRespiracion, clasificarRespuesta, jadea } from './observaciones';

/** Respiración: normal (por su cuenta), deficiente (muy lenta), jadeo (casi no respira, pero tiene pulso) o ausente (paro: sin pulso). */
export type BreathingState = 'normal' | 'espontanea_deficiente' | 'jadeo' | 'ausente';
export type Responsiveness = 'responde' | 'no_responde';
export type BodyPosition = 'supine' | 'recovery_side' | 'seated' | 'attempting_to_stand';

export interface EntradaPosicion {
  breathingState: BreathingState;
  responsiveness: Responsiveness;
  vomitingRisk: boolean;
  cprInProgress: boolean;
  /** Se están dando respiraciones de rescate (boca arriba). */
  rescueBreathsInProgress?: boolean;
}

export function getRequiredBodyPosition({ breathingState, responsiveness, vomitingRisk, cprInProgress, rescueBreathsInProgress }: EntradaPosicion): BodyPosition {
  if (cprInProgress || breathingState === 'ausente') return 'supine';
  if (responsiveness === 'responde') return 'seated';
  if ((rescueBreathsInProgress || breathingState === 'jadeo') && !vomitingRisk) return 'supine';
  // Respira por su cuenta (normal o deficiente): de lado. Con señales de vómito, también.
  return 'recovery_side';
}

/** Compresiones: solo boca arriba, en una superficie firme y si no respira y no tiene pulso. */
export function rcpPermitida(e: { position: BodyPosition; surfaceIsFirm: boolean; breathingState: BreathingState }): boolean {
  return e.position === 'supine' && e.surfaceIsFirm && e.breathingState === 'ausente';
}

/** Con el motor: ¿respira por su cuenta? (el mismo umbral que la reevaluación después de la naloxona). */
export function estadoRespiratorio(s: Sim): BreathingState {
  if (jadea(s)) return 'jadeo';
  const c = clasificarRespiracion(s, true);
  return c === 'no_respira' ? 'ausente' : c === 'respira_normal' ? 'normal' : 'espontanea_deficiente';
}

export function respuestaDe(s: Sim): Responsiveness {
  return clasificarRespuesta(s) === 'responde' ? 'responde' : 'no_responde';
}

/** Posición actual: el motor solo distingue boca arriba y de lado; despierta, se ve sentada. */
export function posicionCorporal(s: Sim): BodyPosition {
  if (derived(s).cons === 3 && !s.arrest) return 'seated';
  return s.position === 'lado' ? 'recovery_side' : 'supine';
}

/** Posición del motor (engine.js) que corresponde. Sentada o de pie no cambian el motor. */
export function posicionMotor(b: BodyPosition, actual: Sim['position']): Sim['position'] {
  if (b === 'recovery_side') return 'lado';
  if (b === 'supine') return 'espalda';
  return actual;
}

/** Posición que exige la situación ahora, calculada con el motor. */
export function posicionRequerida(s: Sim, o: { vomitingRisk?: boolean; cprInProgress?: boolean; rescueBreathsInProgress?: boolean } = {}): BodyPosition {
  return getRequiredBodyPosition({
    breathingState: estadoRespiratorio(s), responsiveness: respuestaDe(s), vomitingRisk: o.vomitingRisk ?? false, cprInProgress: o.cprInProgress ?? false,
    rescueBreathsInProgress: o.rescueBreathsInProgress ?? false,
  });
}
