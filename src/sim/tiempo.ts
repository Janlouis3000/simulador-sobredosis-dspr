// Tiempo simulado de cada acción: los segundos que consume en la configuración. El tiempo del caso (sim.t) solo avanza al
// confirmar una acción; el temporizador real de la pantalla va aparte (src/arbol/componentes/Temporizador.tsx).
import type { Sim } from '../engine';
import { esperaHastaDosis } from './observaciones';
import type { DecisionOption } from './tipos';

/** "10 s", "1 min", "1 min 30 s". */
export function formatoTiempo(seg: number): string {
  const s = Math.max(0, Math.round(seg));
  const m = Math.floor(s / 60), r = s % 60;
  if (m === 0) return `${r} s`;
  return r === 0 ? `${m} min` : `${m} min ${r} s`;
}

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
