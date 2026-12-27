// Por qué la persona quedó con posible daño cerebral, aunque se hayan tomado las mejores decisiones (lo pidió la persona a cargo, 27 de
// diciembre de 2026). No es un texto fijo: dice lo que pasó en esta partida, con los números del motor. No juzga a quien ayudó.
//
// Fuentes de lo que se afirma fuera del modelo:
// - Sin oxígeno, el daño cerebral permanente empieza a los 4 minutos: MedlinePlus, https://medlineplus.gov/ency/article/000013.htm
// - En una sobredosis la respiración lenta o ausente puede causar daño cerebral o la muerte: CDC, "5 Things to Know About Naloxone",
//   https://www.cdc.gov/overdose-prevention/reversing-overdose/about-naloxone.html, y la revisión sistemática de Winstanley y otros
//   (2021), https://doi.org/10.1016/j.drugalcdep.2021.108838
import { CLINICA } from './config/clinica';
import type { ExplicacionDano, FeedbackItem, Partida } from './tipos';

/** Minutos con los labios y las uñas morados: el mismo umbral con que el texto lo nombra (obsColor). El motor guarda un punto cada 5 segundos. */
export function minutosMorado(p: Partida): number {
  const seg = p.sim.hist.reduce((n, [t, o2], i, h) => n + (o2 < CLINICA.oxigenoMorado ? (h[i + 1]?.[0] ?? p.sim.t) - t : 0), 0);
  return Math.max(1, Math.round(seg / 60));
}

/** Decisiones que pudieron alargar el tiempo sin oxígeno: todas menos las de la conversación y el transporte, cuando ya respira. */
const conTropiezos = (p: Partida) => p.registro.some((r) => r.calidad !== 'correcta' && r.nodo !== 'despierta' && r.nodo !== 'transporte');

/** Segundos en paro sin CPR desde los que el motor da el caso por perdido aunque llegue la ambulancia (outcome en engine.js). */
const PARO_SIN_CPR = 180;

/** `faltaron`: quedaron acciones críticas sin hacer (por ejemplo, nunca se dio la naloxona). */
export function explicarDano(p: Partida, faltaron = false): ExplicacionDano {
  const s = p.sim, causas: FeedbackItem[] = [], bien = !faltaron && !conTropiezos(p);
  const causa = (id: string, vars?: FeedbackItem['vars']) => causas.push({ id, textKey: `resultado.dano.${id}`, vars });
  causa('cerebro');
  if (s.arrestAt === 0) causa('al_llegar');
  const min = minutosMorado(p);
  if (min > 1) causa('morado', { min }); else causa('morado_uno');
  // Entró en paro durante el caso. Sin capacitación no hay respiraciones de rescate, y es lo que más cambia el resultado.
  if (s.arrestAt) {
    if (p.perfil !== 'cpr_trained' && p.acciones.includes('apoyo_respiratorio')) causa('sin_respiraciones');
    causa('paro');
  }
  if (s.arrestAt !== null && s.arrestNoCpr > 0) causa(bien ? 'sin_cpr' : 'sin_cpr_tropiezos', { seg: s.arrestNoCpr });
  if (s.aspirated) causa('aspiro');
  // Sin CPR no vuelve el pulso en el modelo: habría seguido en paro hasta el final.
  if (s.arrestAt !== null && s.cprInArrest > 0) causa(s.t - s.arrestAt >= PARO_SIN_CPR ? 'con_cpr' : 'con_cpr_breve');
  return { inicioKey: bien ? 'resultado.dano.bien' : 'resultado.dano.tropiezos', causas };
}
