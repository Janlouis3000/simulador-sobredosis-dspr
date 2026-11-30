// Estado respiratorio y posición del cuerpo: una sola fuente de las reglas de posición (fase 2, pedido del equipo de
// prevención). El árbol, el intérprete y la escena usan estas funciones; ningún caso ni componente repite la regla.
//
// Reglas (protocolo DSPR, paso 3 y paso 7; AHA 2025: si no respira o solo jadea, RCP sin demorarla):
// - No respira o solo jadea, o hay una RCP en curso: boca arriba sobre una superficie firme (y RCP).
// - Respira por su cuenta, normal o deficiente (lenta o débil), y no responde: de lado (posición de rescate). Regla
//   de la persona a cargo (30 de noviembre de 2026): normal o espontánea pero deficiente → de lado.
// - Mientras se dan respiraciones de rescate: boca arriba con la vía aérea abierta (no se pueden dar de lado).
// - Respira y tiene saliva, arcadas o señales de vómito: de lado antes de que vomite.
// - Despierta y responde: sentada.
// REQUIERE REVISIÓN CLÍNICA como regla de decisión.
import { derived } from '../engine';
import type { Sim } from '../engine';
import { clasificarRespiracion, clasificarRespuesta } from './observaciones';

/** Respiración: normal (por su cuenta), anormal (muy lenta o débil) o ausente / solo jadea (paro). */
export type BreathingState = 'normal' | 'espontanea_deficiente' | 'ausente_o_jadea';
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
  if (cprInProgress || breathingState === 'ausente_o_jadea') return 'supine';
  if (responsiveness === 'responde') return 'seated';
  if (rescueBreathsInProgress && !vomitingRisk) return 'supine';
  // Respira por su cuenta (normal o deficiente): de lado. Con señales de vómito, también.
  return 'recovery_side';
}

/** Compresiones: solo boca arriba, en una superficie firme y si no respira o solo jadea. */
export function rcpPermitida(e: { position: BodyPosition; surfaceIsFirm: boolean; breathingState: BreathingState }): boolean {
  return e.position === 'supine' && e.surfaceIsFirm && e.breathingState === 'ausente_o_jadea';
}

/** Con el motor: ¿respira por su cuenta? (el mismo umbral que la reevaluación después de la naloxona). */
export function estadoRespiratorio(s: Sim): BreathingState {
  const c = clasificarRespiracion(s, true);
  return c === 'no_respira' ? 'ausente_o_jadea' : c === 'respira_normal' ? 'normal' : 'espontanea_deficiente';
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
