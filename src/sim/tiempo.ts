// Tiempo simulado de cada acción y tiempo que falta para la ambulancia. Tres cosas separadas: lo que consume una
// acción (sus segundos en la configuración), el tiempo total del caso (sim.t) y lo que falta para que llegue la
// ambulancia (la llamada más EMS_DELAY del motor). El tiempo solo avanza al confirmar una acción.
import { EMS_DELAY } from '../engine';
import type { Sim } from '../engine';
import { esperaHastaDosis } from './observaciones';
import type { DecisionOption } from './tipos';

const MENOS = '−'; // signo menos (−), no guion

/** "10 s", "1 min", "1 min 30 s". */
export function formatoTiempo(seg: number): string {
  const s = Math.max(0, Math.round(seg));
  const m = Math.floor(s / 60), r = s % 60;
  if (m === 0) return `${r} s`;
  return r === 0 ? `${m} min` : `${m} min ${r} s`;
}

/** "−10 s", "−1 min", "−1 min 30 s": el signo dice que la acción le quita ese tiempo a la espera. */
export const formatoCosto = (seg: number): string => MENOS + formatoTiempo(seg);

/**
 * Segundos que consume una opción (null si no consume un tiempo fijo, por ejemplo esperar a la ambulancia). Con
 * `hastaIntervaloDosis` es lo que falta para completar el intervalo desde la última dosis (hace falta `s`).
 */
export function costoDeOpcion(o: DecisionOption, s?: Sim): number | null {
  const e = o.effects;
  if (!e || e.irse || e.esperarEms) return null;
  if (!e.elapsedSeconds || e.elapsedSeconds <= 0) return null;
  return e.hastaIntervaloDosis && s ? esperaHastaDosis(s, e.elapsedSeconds) : e.elapsedSeconds;
}

export interface EmergencyTimerState {
  /** Segundo de la llamada al 9-1-1 (null: nadie ha llamado). */
  llamada: number | null;
  initialArrivalSeconds: number;
  elapsedScenarioSeconds: number;
  /** Lo que falta para la llegada; nunca baja de cero. null si nadie ha llamado. */
  remainingArrivalSeconds: number | null;
}

export function temporizador(s: Sim): EmergencyTimerState {
  return {
    llamada: s.called911,
    initialArrivalSeconds: EMS_DELAY,
    elapsedScenarioSeconds: s.t,
    remainingArrivalSeconds: s.called911 === null ? null : Math.max(0, EMS_DELAY - (s.t - s.called911)),
  };
}

/** Lo que faltaría para la ambulancia después de una acción de `seg` segundos (la llamada puede ser parte de la acción). */
export function restanteDespues(s: Sim, seg: number, llamaAhora = false): number | null {
  const llamada = s.called911 ?? (llamaAhora ? s.t : null);
  if (llamada === null) return null;
  return Math.max(0, EMS_DELAY - (s.t + seg - llamada));
}

/** "aproximadamente 6 min" redondeando hacia arriba; menos de un minuto se dice aparte. */
export function minutosAprox(seg: number): number {
  return Math.ceil(Math.max(0, seg) / 60);
}
