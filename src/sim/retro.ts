// Retroalimentación final: distingue acciones críticas completadas, acciones a reforzar y lo que se practicó.
// No es una puntuación. Todo sale de la partida (registro, acciones y estado del motor).
import { outcome } from '../engine';
import { explicarDano } from './dano';
import type { AccionCritica, CaseDefinition, FeedbackItem, Partida, SimulationResult } from './tipos';

/** Algunas acciones críticas solo aplican si la situación se dio. */
function aplica(a: AccionCritica, p: Partida): boolean {
  switch (a) {
    case 'posicion_lateral': return p.flags.includes('llego_lateral') || p.acciones.includes(a) || p.flags.includes('vomito_de_lado') || p.sim.vomitAt !== null;
    case 'apoyo_respiratorio': return p.flags.includes('hubo_respiracion_anormal');
    case 'rcp': return p.flags.includes('hubo_paro');
    // Solo si no respiraba o jadeaba (o entró en paro).
    case 'verificar_pulso': return p.flags.includes('pulso_requerido');
    default: return true;
  }
}

function hecha(a: AccionCritica, p: Partida): boolean {
  if (a === 'posicion_lateral') return p.acciones.includes(a) || p.flags.includes('vomito_de_lado');
  // Se quedó, aunque el caso termine antes de escoger "quedarse": antes el informe podía decirle que no la dejara sola.
  if (a === 'no_dejar_sola') return !['irse', 'dejar'].includes(p.fin ?? '');
  if (a === 'llamar_911') return p.sim.called911 !== null;
  return p.acciones.includes(a);
}

const ITEMS_EXTRA: [string, string][] = [
  ['dosis_perdida', 'retro.reforzar.no_probar'],
  ['dosis_despierto', 'retro.reforzar.dosis_despierto'],
  ['cancelo_ambulancia', 'retro.reforzar.cancelar'],
  ['broncoaspiro', 'retro.reforzar.vomito'],
  ['se_fue', 'retro.reforzar.se_fue'],
];

export function calcularResultado(caso: CaseDefinition, p: Partida): SimulationResult {
  let desenlace: SimulationResult['desenlace'] = outcome(p.sim);
  if ((p.fin === 'dejar' || p.fin === 'seVa') && desenlace !== 'muerte') desenlace = 'riesgo';
  if (p.fin === 'irse' && desenlace !== 'muerte' && p.sim.awakeAt !== null && p.sim.called911 === null) desenlace = 'riesgo';

  const completadas: FeedbackItem[] = [];
  const reforzar: FeedbackItem[] = [];
  for (const a of caso.accionesCriticas) {
    if (!aplica(a, p)) continue;
    // Sin capacitación, el apoyo es mantener abiertas las vías aéreas y seguir al personal del 9-1-1: no son respiraciones.
    const guiado = a === 'apoyo_respiratorio' && p.perfil !== 'cpr_trained';
    if (hecha(a, p)) completadas.push({ id: a, textKey: guiado ? 'retro.hecho.apoyo_guiado' : `retro.hecho.${a}` });
    else reforzar.push({ id: a, textKey: `retro.falta.${a}` });
  }
  // Decisiones incorrectas del árbol (sin repetir) y errores de técnica.
  const vistas = new Set<string>();
  for (const r of p.registro) {
    if (r.calidad !== 'incorrecta' || !r.feedbackKey || vistas.has(r.feedbackKey)) continue;
    vistas.add(r.feedbackKey);
    reforzar.push({ id: `${r.nodo}.${r.opcion}`, textKey: r.feedbackKey });
  }
  if (p.flags.some((f) => f.startsWith('naloxona_error_')) && !p.flags.includes('dosis_perdida'))
    reforzar.push({ id: 'tecnica', textKey: 'retro.reforzar.tecnica' });
  for (const [flag, key] of ITEMS_EXTRA) if (p.flags.includes(flag)) reforzar.push({ id: flag, textKey: key });
  // Mensaje general de mitos solo si ninguna explicación específica ya lo cubre (no repetir lo mismo).
  const mitoExplicado = p.registro.some((r) => (r.nodo === 'responde' || r.nodo === 'evaluar') && r.calidad === 'incorrecta');
  if (p.sim.myths > 0 && !mitoExplicado) reforzar.push({ id: 'mitos', textKey: 'retro.reforzar.mitos' });

  const practicadas: FeedbackItem[] = [{ id: 'perfil', textKey: `retro.perfil.${p.perfil}` }];
  if (p.acciones.includes('naloxona') || p.flags.includes('dosis_perdida')) practicadas.push({ id: 'naloxona', textKey: 'retro.practica.naloxona' });
  if (p.acciones.includes('apoyo_respiratorio')) practicadas.push({ id: 'apoyo', textKey: p.perfil === 'cpr_trained' ? 'retro.practica.respiraciones' : 'retro.practica.operador' });
  if (p.acciones.includes('rcp')) practicadas.push({ id: 'rcp', textKey: p.perfil === 'cpr_trained' ? 'retro.practica.rcp' : 'retro.practica.compresiones' });
  if (p.dialogo) practicadas.push({ id: 'dialogo', textKey: 'retro.practica.conversacion' });

  const primeraDosis = p.sim.doses.find((d) => d.f > 0)?.t ?? null;
  const apoyo = p.registro.find((r) => ['respiraciones', 'operador', 'rcp_30_2', 'compresiones_guiadas'].includes(r.opcion) && ['ventilar', 'ventilar_antes', 'rcp'].includes(r.nodo));
  return {
    desenlace,
    perfil: p.perfil,
    completadas,
    reforzar,
    practicadas,
    tiempos: { llamada: p.sim.called911, primeraDosis, primerApoyo: apoyo?.t ?? null, total: p.sim.t },
    mensajeCentralKey: 'retro.mensaje_central',
    revision: caso.revision,
    // Árbol v2: declinar el transporte después de una explicación respetuosa es un desenlace válido, no un fracaso.
    transporte: p.flags.includes('declino_transporte_informada') ? 'declined_transport_after_informed_persuasion' : null,
    recordarKeys: caso.arbol === 'v2' && p.sim.doses.some((d) => d.f > 0)
      ? ['resultado.recordar.abstinencia', 'resultado.recordar.otras', 'resultado.recordar.duracion'] : [],
    // Lo que faltó cuenta si tiene que ver con el oxígeno: ponerla de lado y no dejarla sola no alargan ese tiempo.
    dano: desenlace === 'dano' ? explicarDano(p, reforzar.some((x) => x.textKey.startsWith('retro.falta.') && !['posicion_lateral', 'no_dejar_sola'].includes(x.id))) : null,
  };
}
