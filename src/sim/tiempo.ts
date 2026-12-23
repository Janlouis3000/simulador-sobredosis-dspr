// Tiempo simulado de cada acción: los segundos que consume en la configuración. El tiempo del caso (sim.t) solo avanza al
// confirmar una acción; el temporizador real de la pantalla va aparte (src/arbol/componentes/Temporizador.tsx).
import type { Sim } from '../engine';
import { esperaHastaDosis } from './observaciones';
import type { DecisionOption } from './tipos';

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
