// Lo que la persona usuaria observa, calculado con el motor. Mismos umbrales que los signos de la v2.
import { derived } from '../engine';
import type { Sim } from '../engine';
import { CLINICA } from './config/clinica';
import type { Clasificacion, Observacion } from './tipos';

export function clasificarRespuesta(s: Sim): Clasificacion {
  return derived(s).cons === 3 && !s.arrest ? 'responde' : 'no_responde';
}

/** propia = false: ¿respira normalmente? propia = true: ¿respira por su cuenta? (después de la naloxona). */
export function clasificarRespiracion(s: Sim, propia = false): 'respira_normal' | 'respira_anormal' | 'no_respira' {
  if (s.arrest) return 'no_respira';
  const min = propia ? CLINICA.respiracionPropiaMinRpm : CLINICA.respiracionNormalMinRpm;
  return Math.round(derived(s).rr) >= min ? 'respira_normal' : 'respira_anormal';
}

export function obsRespuesta(s: Sim): Observacion {
  const cons = derived(s).cons;
  return { t: s.t, clave: ['obs.respuesta.nada', 'obs.respuesta.dolor', 'obs.respuesta.somnolienta', 'obs.respuesta.despierta'][cons] ?? 'obs.respuesta.nada' };
}

export function obsRespiracion(s: Sim): Observacion {
  // Solo lo que se ve. Si tiene pulso o no, se sabe al verificarlo (obsPulso).
  if (s.arrest) return { t: s.t, clave: 'obs.respiracion.paro' };
  if (jadea(s)) return { t: s.t, clave: 'obs.respiracion.casi_nada' };
  const n = Math.round(derived(s).rr);
  if (n < CLINICA.respiracionMuyLentaRpm) return { t: s.t, clave: 'obs.respiracion.muy_lenta', vars: { n } };
  if (n < CLINICA.respiracionNormalMinRpm) return { t: s.t, clave: 'obs.respiracion.lenta', vars: { n } };
  return { t: s.t, clave: 'obs.respiracion.normal', vars: { n } };
}

/** Jadea: casi no respira, pero tiene pulso (respiraciones de rescate, no CPR). */
export function jadea(s: Sim): boolean {
  return !s.arrest && Math.round(derived(s).rr) <= CLINICA.jadeoMaxRpm;
}

/** No respira o jadea: antes del CPR hay que verificar el pulso (equipo de prevención, 23 de diciembre de 2026). */
export function hayQueVerificarPulso(s: Sim): boolean {
  return s.arrest || jadea(s);
}

/** En el motor, el paro (arrest) es no respirar y no tener pulso. */
export function obsPulso(s: Sim): Observacion {
  return { t: s.t, clave: s.arrest ? 'obs.pulso.no' : 'obs.pulso.si' };
}

export function obsSonido(s: Sim): Observacion {
  const d = derived(s);
  if (s.arrest) return { t: s.t, clave: 'obs.sonido.ninguno' };
  if (s.aspirated && s.vomitAt !== null && s.t - s.vomitAt < 90) return { t: s.t, clave: 'obs.sonido.gorgoteo' };
  if (d.rr < CLINICA.respiracionMuyLentaRpm && d.cons <= 1)
    return { t: s.t, clave: s.position === 'lado' || s.airwayOpen ? 'obs.sonido.debil' : 'obs.sonido.ronca' };
  return { t: s.t, clave: 'obs.sonido.normal' };
}

export function obsPupilas(s: Sim): Observacion {
  const mm = derived(s).pupil;
  const v = { mm: mm.toFixed(1) };
  if (mm < 1.8) return { t: s.t, clave: 'obs.pupilas.puntiformes', vars: v };
  if (mm < 2.8) return { t: s.t, clave: 'obs.pupilas.pequenas', vars: v };
  return { t: s.t, clave: 'obs.pupilas.normales', vars: v };
}

export function obsColor(s: Sim): Observacion {
  if (s.o2 < CLINICA.oxigenoMorado) return { t: s.t, clave: 'obs.color.morado' };
  if (s.o2 < 88) return { t: s.t, clave: 'obs.color.palido' };
  return { t: s.t, clave: 'obs.color.normal' };
}

/** Segundos que faltan para poder dar otra dosis según el criterio configurado (0 si ya se puede). */
export function faltaParaDosis(s: Sim): number {
  const ultima = s.doses[s.doses.length - 1];
  if (!ultima) return 0;
  return Math.max(0, CLINICA.intervaloSegundaDosisS - (s.t - ultima.t));
}

/** Espera "hasta completar el intervalo desde la última dosis": lo que falta (al menos 1 s), sin pasar de `max`. */
export function esperaHastaDosis(s: Sim, max: number): number {
  return Math.min(max, Math.max(1, Math.ceil(faltaParaDosis(s))));
}
