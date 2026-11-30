// Árbol v2: prueba vertical de la fase 2 (pedido del equipo de prevención), solo para el caso 1 por ahora. Es el
// árbol v1 (arbol.ts) con estos cambios, todos con datos; el intérprete es el mismo para los dos:
// - Evaluación sin orden fijo: responde, respiración, color y pupilas en el orden que se quiera. Cada revisión deja
//   un flag; "Actuar" aparece cuando están los signos críticos del caso (CaseDefinition.signosCriticos).
// - Posición del cuerpo con reglas centrales (sim/posicion.ts): nunca RCP de lado; de lado, primero boca arriba.
// - Señales de vómito antes del vómito (saliva, arcadas): ponerla de lado a tiempo, o ver el riesgo de aspiración.
// - Cada opción muestra su costo de tiempo ("−1 min") y la ambulancia, los minutos que faltan.
// - Al despertar, la persona puede declinar el transporte después de que le expliquen el riesgo con respeto.
// - Al despertar se ven los efectos de la naloxona (abstinencia de golpe, sudor, náuseas, nariz reseca o congestionada)
//   y se recuerda que su efecto dura de 20 a 90 minutos (indicación de la persona a cargo, 30 de noviembre de 2026).
// - Si respira muy lento: 9-1-1, vía aérea, respiraciones de rescate y después la naloxona; de lado cuando ya respira
//   por su cuenta (indicación de la persona a cargo, 30 de noviembre de 2026).
// Los casos 2 a 4 siguen con el árbol v1 hasta que se apruebe esta prueba.
import { CLINICA } from '../config/clinica';
import type { Ancla, DecisionNode, DecisionOption, DecisionTree, Fase, Icono } from '../tipos';
import { ARBOL } from './arbol';

const T = CLINICA.tiempos;

function op(nodo: string, id: string, next: string, calidad: DecisionOption['calidad'], extra: Partial<DecisionOption> = {}): DecisionOption {
  return { id, labelKey: `op.${nodo}.${id}`, feedbackKey: `fb.${nodo}.${id}`, next, calidad, ...extra };
}
const icono = (ancla: Ancla, ic: Icono) => ({ ancla, icono: ic });

const v1 = new Map(ARBOL.nodes.map((n) => [n.id, n]));
/** Copia de un nodo de v1 (las copias no comparten objetos con v1). */
function de(id: string, cambios: Partial<DecisionNode> = {}): DecisionNode {
  const n = v1.get(id);
  if (!n) throw new Error(`El árbol v1 no tiene el nodo ${id}`);
  return { ...structuredClone(n), ...cambios };
}
/** Opción de v1 con cambios (por ejemplo, otra condición). */
function opDe(nodo: string, id: string, cambios: Partial<DecisionOption> = {}): DecisionOption {
  const o = v1.get(nodo)?.options?.find((x) => x.id === id);
  if (!o) throw new Error(`El árbol v1 no tiene la opción ${nodo}.${id}`);
  return { ...structuredClone(o), ...cambios };
}
const fase = (f: Fase) => ({ fase: f });

// ---------- Evaluación sin orden fijo ----------
const REVISADO = {
  respuesta: 'responsiveness_checked', respiracion: 'breathing_checked', color: 'skin_color_checked', pupilas: 'pupils_checked',
} as const;

const evaluar: DecisionNode = {
  id: 'evaluar', type: 'choice', promptKey: 'nodo.evaluar.prompt', pistaKey: 'pista.evaluar', ...fase('evaluar'),
  options: [
    op('evaluar', 'respuesta', 'evaluar', 'correcta', {
      labelKey: 'op.responde.llamar_frotar', feedbackKey: 'fb.responde.llamar_frotar', ocultarSiFlags: [REVISADO.respuesta], ...icono('pecho', 'mano'),
      effects: { elapsedSeconds: T.comprobarRespuesta, observa: ['respuesta'], flags: [REVISADO.respuesta], requiredActions: ['comprobar_respuesta'] },
    }),
    op('evaluar', 'respiracion', 'evaluar', 'correcta', {
      labelKey: 'op.respiracion.mirar_pecho', feedbackKey: 'fb.respiracion.mirar_pecho', ocultarSiFlags: [REVISADO.respiracion], ...icono('boca', 'respirar'),
      effects: { elapsedSeconds: T.evaluarRespiracion, observa: ['respiracion'], flags: [REVISADO.respiracion], requiredActions: ['evaluar_respiracion'] },
    }),
    op('evaluar', 'color', 'evaluar', 'correcta', {
      ocultarSiFlags: [REVISADO.color], ...icono('mano', 'ojo'),
      effects: { elapsedSeconds: T.mirarColor, observa: ['color'], flags: [REVISADO.color] },
    }),
    op('evaluar', 'pupilas', 'evaluar', 'correcta', {
      labelKey: 'op.respiracion.pupilas', ocultarSiFlags: [REVISADO.pupilas], ...icono('ojos', 'ojo'),
      effects: { elapsedSeconds: T.mirarPupilas, observa: ['pupilas'], flags: [REVISADO.pupilas, 'vio_pupilas'] },
    }),
    opDe('responde', 'agua', { next: 'evaluar', ...icono('cabeza', 'gota') }),
    opDe('responde', 'dormir', { next: 'evaluar', ...icono('piernas', 'reloj') }),
    // Las pupilas y el color no son requisito: no retrasan la llamada al 9-1-1 ni la naloxona.
    op('evaluar', 'actuar', 'eval_inicial', 'correcta', { requiere: ['signos_criticos'] }),
  ],
};
const evalInicial: DecisionNode = {
  id: 'eval_inicial', type: 'assessment', promptKey: 'nodo.eval_inicial.prompt', evalua: 'inicial',
  routes: { responde: 'vigilar', respira_normal: 'lateral', respira_anormal: 'llamar', no_respira: 'llamar_paro' },
};

// ---------- Respira muy lento: ayudarle a respirar antes de la naloxona ----------
// Indicación de la persona a cargo (30 de noviembre de 2026): después de llamar al 9-1-1, las respiraciones de rescate
// (o la RCP si no respira) son la acción más importante y van antes de la naloxona; después de la naloxona, si respira
// por su cuenta, de lado. REQUIERE REVISIÓN CLÍNICA. El operador del 9-1-1 lo dice en promptKeyPorPerfil.
const operador = de('operador', {
  promptKeyPorPerfil: { cpr_trained: 'nodo.operador_v2.cpr_trained', basic_responder: 'nodo.operador_v2.basic_responder', unsure: 'nodo.operador_v2.unsure' },
});
const viaAerea = de('via_aerea', {
  omitirA: 'ventilar_antes',
  options: [opDe('via_aerea', 'abrir', { next: 'ventilar_antes' }), opDe('via_aerea', 'sin_abrir', { next: 'ventilar_antes' })],
});
const ventilarAntes: DecisionNode = {
  id: 'ventilar_antes', type: 'choice', promptKey: 'nodo.ventilar_antes.prompt', pistaKey: 'pista.ventilar_antes', requiereRevisionClinica: true, ...fase('ayuda'),
  options: [
    op('ventilar_antes', 'respiraciones', 'naloxona', 'correcta', {
      perfiles: ['cpr_trained'], ...icono('boca', 'respirar'),
      effects: { elapsedSeconds: T.respiracionesRescate, accionMotor: 'breaths', abrirViaAerea: true, requiredActions: ['apoyo_respiratorio'] },
    }),
    op('ventilar_antes', 'operador', 'naloxona', 'correcta', {
      perfiles: ['basic_responder', 'unsure'], ...icono('cabeza', 'via'),
      effects: { elapsedSeconds: T.vigilar, abrirViaAerea: true, requiredActions: ['apoyo_respiratorio'] },
    }),
    // Darla ya no es un error (la naloxona salva vidas), pero tarda en hacer efecto y el oxígeno sigue bajando.
    op('ventilar_antes', 'naloxona', 'naloxona', 'aceptable', { ...icono('kit', 'naloxona') }),
    op('ventilar_antes', 'esperar', 'ventilar_antes', 'incorrecta', { ...icono('piernas', 'reloj'), effects: { elapsedSeconds: T.vigilar, clinicalSafety: -1 } }),
  ],
};

// ---------- RCP: solo boca arriba ----------
const rcp = de('rcp', {
  options: [
    // De lado (por ejemplo, dejó de respirar en la posición de rescate): primero boca arriba en el piso.
    op('rcp', 'boca_arriba', 'rcp', 'correcta', {
      requiere: ['de_lado'], ...icono('pecho', 'mano'), effects: { elapsedSeconds: T.ponerBocaArriba, posicion: 'espalda' },
    }),
    opDe('rcp', 'rcp_30_2', { requiere: ['rcp_permitida'] }),
    opDe('rcp', 'compresiones_guiadas', { requiere: ['rcp_permitida'] }),
    // La naloxona no detiene la RCP: se da rápido y se vuelve a la RCP (la práctica regresa a "apoyo").
    opDe('rcp', 'naloxona', { requiere: ['sin_naloxona', 'boca_arriba'] }),
    opDe('rcp', 'de_lado', { requiere: ['boca_arriba'] }),
  ],
});

// ---------- Señales de vómito (antes del vómito) ----------
const arcadas: DecisionNode = {
  id: 'arcadas', type: 'choice', promptKey: 'nodo.arcadas.prompt', pistaKey: 'retro.reforzar.vomito', ...fase('apoyo'),
  options: [
    op('arcadas', 'de_lado', 'reevaluar', 'correcta', {
      ...icono('cadera', 'lado'),
      effects: { elapsedSeconds: T.posicionLateral, posicion: 'lado', flags: ['de_lado_antes_del_vomito'], requiredActions: ['posicion_lateral'] },
    }),
    op('arcadas', 'barbilla', 'reevaluar', 'incorrecta', { ...icono('cabeza', 'via'), effects: { elapsedSeconds: T.abrirViaAerea, abrirViaAerea: true, clinicalSafety: -1 } }),
    op('arcadas', 'esperar', 'reevaluar', 'incorrecta', { ...icono('piernas', 'reloj'), effects: { elapsedSeconds: T.esperarSinActuar, clinicalSafety: -1 } }),
  ],
};
// Vomitó boca arriba: se ve el riesgo de aspiración y se puede corregir enseguida. Sin "limpiarle la boca".
const vomito: DecisionNode = {
  id: 'vomito', type: 'choice', promptKey: 'nodo.vomito_v2.prompt', pistaKey: 'retro.reforzar.vomito', ...fase('apoyo'),
  options: [
    op('vomito_v2', 'de_lado', 'reevaluar', 'correcta', { id: 'de_lado', ...icono('cadera', 'lado'), effects: { elapsedSeconds: 10, posicion: 'lado', flags: ['vomito_de_lado'] } }),
    opDe('vomito', 'seguir'),
  ],
};

// ---------- Transporte: la persona puede declinarlo después de una explicación respetuosa ----------
const evalTransporte: DecisionNode = {
  id: 'eval_transporte', type: 'assessment', promptKey: 'nodo.eval_transporte.prompt', evalua: 'transporte',
  routes: { acepta_transporte: 'esperar', rechaza_transporte: 'transporte' },
};
const transporte: DecisionNode = {
  id: 'transporte', type: 'choice', promptKey: 'nodo.transporte.prompt', pistaKey: 'pista.transporte', ...fase('despertar'),
  options: [
    op('transporte', 'explicar', 'esperar', 'correcta', {
      ...icono('pecho', 'ojo'),
      effects: { elapsedSeconds: T.explicarRiesgo, flags: ['declino_transporte_informada'], observacionKey: 'obs.transporte.declina', requiredActions: ['vigilar', 'no_dejar_sola'] },
    }),
    // Ninguna se anima en la escena: solo texto y su explicación.
    op('transporte', 'presionar', 'transporte', 'incorrecta', { effects: { elapsedSeconds: T.respuestaIncorrectaTransporte, clinicalSafety: -1 } }),
    op('transporte', 'policia', 'transporte', 'incorrecta', { effects: { elapsedSeconds: T.respuestaIncorrectaTransporte, clinicalSafety: -1 } }),
    op('transporte', 'sujetar', 'transporte', 'incorrecta', { effects: { elapsedSeconds: T.respuestaIncorrectaTransporte, clinicalSafety: -2 } }),
    op('transporte', 'dejar', 'resultado', 'incorrecta', { effects: { irse: true, clinicalSafety: -3 } }),
  ],
};

const nodos: DecisionNode[] = [
  de('aviso'), de('encontrar'),
  de('seguridad', { options: v1.get('seguridad')?.options?.map((o) => ({ ...structuredClone(o), next: 'evaluar' })) }),
  evaluar, evalInicial,
  de('llamar'), de('llamar_paro'), operador, viaAerea, ventilarAntes, de('naloxona'), de('apoyo'), de('ventilar'),
  rcp, de('reevaluar'), de('decidir'), de('lateral'), de('vigilar'), de('eval_vigilar'),
  arcadas, vomito, de('paro'), de('pulso'),
  de('despierta', { next: 'eval_transporte' }), evalTransporte, transporte,
  de('esperar'), de('resultado'),
];

export const ARBOL_V2: DecisionTree = {
  id: 'respuesta_sobredosis_v2',
  inicio: 'aviso',
  nodes: nodos,
  interrupciones: { ...ARBOL.interrupciones, arcadas: 'arcadas' },
  reglas: { posicion: true, senalesVomito: true, tiempos: true, efectosNaloxona: true },
};
