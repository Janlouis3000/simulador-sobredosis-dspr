// Traduce la partida al estado que dibuja la escena 3D (Scene3D.update). Da la pose
// y los signos a la vista: pose, respiración, cianosis, pupilas, teléfono, dosis usadas y conducta al despertar.
import { derived } from '../engine';
import { jadea, obsSonido } from '../sim/observaciones';
import type { AccionMotor } from '../engine';
import type { DialogueProfile, Partida } from '../sim/tipos';

export type Pose = 'supine' | 'open' | 'side' | 'sitting';

export interface EstadoEscena {
  pose: Pose;
  anim: AccionMotor;
  rr: number;
  /** Casi no respira, pero tiene pulso: se ven jadeos sueltos (obs.respiracion.casi_nada). */
  jadea: boolean;
  arrest: boolean;
  /** Lo que se oye: la observación de sonido del texto (obs.sonido.*), con sus mismas condiciones (sonido.js). */
  sonido: string;
  cyan: number;
  cons: number;
  vomit: boolean;
  /** Árbol v2: saliva y arcadas antes del vómito (la boca abierta, sin charco). */
  arcadas: boolean;
  /** Árbol v2: despierta con efectos visibles de la naloxona (sudor, se frota la nariz). */
  efectos: boolean;
  phone: boolean;
  /** Dispositivos usados, también el que se perdió en el aire (deja de verse en el piso). */
  dosesUsed: number;
  /** Dosis que entraron por la nariz (f > 0): solo estas se ven con la mano que lleva el dispositivo a la nariz. */
  dosisAplicadas: number;
  pupil: number;
  agit: number;
  emocion: string | null;
}

/**
 * Cuánto se ve la falta de oxígeno (0 a 1): 0.5 son labios morados y desde 0.75 también las uñas. Los puntos son los umbrales con que el
 * texto lo nombra (obsColor en observaciones.ts), para que la imagen diga lo mismo. Con una recta desde 92, al empezar el caso 2 el
 * texto decía "Labios morados" y los labios se veían rosados.
 */
const CIANOSIS: [oxigeno: number, seVe: number][] = [[90, 0], [88, 0.5], [75, 0.75], [50, 1]];
export function cianosis(o2: number): number {
  const i = CIANOSIS.findIndex(([o]) => o2 >= o), b = CIANOSIS[i], a = CIANOSIS[i - 1];
  if (!b) return 1;
  return a ? b[1] + (a[1] - b[1]) * (o2 - b[0]) / (a[0] - b[0]) : 0;
}

export function poseDe(p: Partida, anim: AccionMotor): Pose {
  const s = p.sim;
  if (derived(s).cons === 3 && !s.arrest) return 'sitting';
  if (s.position === 'lado') return 'side';
  if (s.airwayOpen || anim !== 'none') return 'open';
  return 'supine';
}

export function estadoEscena(p: Partida, anim: AccionMotor, dialogo: DialogueProfile | undefined): EstadoEscena {
  const s = p.sim, d = derived(s);
  const variante = p.dialogo ? dialogo?.variantes[p.dialogo.variante] : undefined;
  return {
    pose: poseDe(p, anim),
    anim,
    rr: s.arrest ? 0 : d.rr,
    jadea: jadea(s),
    arrest: s.arrest,
    sonido: obsSonido(s).clave.replace('obs.sonido.', ''),
    cyan: cianosis(s.o2),
    cons: d.cons,
    vomit: s.vomitAt !== null && s.t - s.vomitAt < 600,
    arcadas: p.flags.includes('senales_vomito') && s.vomitAt === null && s.vomitPending !== null,
    efectos: p.flags.includes('efectos_naloxona') && d.cons === 3,
    phone: s.called911 !== null,
    dosesUsed: s.doses.length,
    dosisAplicadas: s.doses.filter((d) => d.f > 0).length,
    pupil: d.pupil,
    agit: (p.dialogo?.agitacion ?? 0) / 100,
    emocion: p.dialogo ? (p.dialogo.fin === 'calma' ? 'gratitud' : variante?.emocion ?? null) : null,
  };
}
