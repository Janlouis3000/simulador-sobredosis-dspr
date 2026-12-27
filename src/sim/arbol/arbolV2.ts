// Árbol v2: fase 2 (pedido del equipo de prevención). Es el
// árbol v1 (arbol.ts) con estos cambios, todos con datos; el intérprete es el mismo para los dos:
// - Evaluación sin orden fijo: responde, respiración, color y pupilas en el orden que se quiera. Cada revisión deja
//   un flag; "Actuar" aparece cuando están los signos críticos del caso (CaseDefinition.signosCriticos).
// - Posición del cuerpo con reglas centrales (sim/posicion.ts): nunca RCP de lado; de lado, primero boca arriba.
// - Señales de vómito antes del vómito (saliva, arcadas): ponerla de lado a tiempo, o ver el riesgo de aspiración.
// - Al despertar, la persona puede declinar el transporte después de que le expliquen el riesgo con respeto.
// - Al despertar se ven los efectos de la naloxona (abstinencia de golpe, sudor, náuseas, nariz reseca o congestionada)
//   y se recuerda que su efecto dura de 20 a 90 minutos (indicación de la persona a cargo, 30 de noviembre de 2026).
// - Si respira muy lento: 9-1-1, vía aérea, respiraciones de rescate y después la naloxona; de lado cuando ya respira
//   por su cuenta (indicación de la persona a cargo, 30 de noviembre de 2026).
// - Después de la naloxona: posición de rescate, esperar 3 minutos a su lado y, si no reacciona, otra dosis.
// - Antes del CPR se verifica el pulso: no respira o jadea, pero tiene pulso → respiraciones de rescate; sin pulso → CPR
//   (indicación de la persona a cargo, 23 de diciembre de 2026).
// - Si jadea y tiene pulso, respiraciones de rescate también después de la naloxona; de lado cuando ya respira por su cuenta (persona a
//   cargo, 27 de diciembre de 2026; AHA 2025, circunstancias especiales, sobredosis por opioides, recomendación 1).
// - Las vías aéreas se abren antes de la naloxona en todas las rutas, también durante el CPR (persona a cargo, 27 de diciembre de
//   2026; protocolo DSPR, paso 3 antes de los pasos 4 a 6; MedlinePlus, "Naloxone Nasal Spray": boca arriba y con la cabeza hacia
//   atrás, https://medlineplus.gov/druginfo/meds/a616003.html).
// Desde el 30 de noviembre de 2026 lo usan los cuatro casos.
import { CLINICA } from '../config/clinica';
import type { DecisionNode, DecisionOption, DecisionTree } from '../tipos';
import { ARBOL } from './arbol';

const T = CLINICA.tiempos;

function op(nodo: string, id: string, next: string, calidad: DecisionOption['calidad'], extra: Partial<DecisionOption> = {}): DecisionOption {
  return { id, labelKey: `op.${nodo}.${id}`, feedbackKey: `fb.${nodo}.${id}`, next, calidad, ...extra };
}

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

// ---------- Evaluación sin orden fijo ----------
const REVISADO = {
  respuesta: 'responsiveness_checked', respiracion: 'breathing_checked', pulso: 'pulse_checked', color: 'skin_color_checked', pupilas: 'pupils_checked',
} as const;

const VERIFICAR_PULSO: DecisionOption['effects'] = {
  elapsedSeconds: T.verificarPulso, observa: ['pulso'], flags: [REVISADO.pulso], requiredActions: ['verificar_pulso'],
};

const evaluar: DecisionNode = {
  id: 'evaluar', type: 'choice', promptKey: 'nodo.evaluar.prompt',
  options: [
    op('evaluar', 'respuesta', 'evaluar', 'correcta', {
      labelKey: 'op.responde.llamar_frotar', feedbackKey: 'fb.responde.llamar_frotar', ocultarSiFlags: [REVISADO.respuesta],
      effects: { elapsedSeconds: T.comprobarRespuesta, observa: ['respuesta'], flags: [REVISADO.respuesta], requiredActions: ['comprobar_respuesta'] },
    }),
    op('evaluar', 'respiracion', 'evaluar', 'correcta', {
      labelKey: 'op.respiracion.mirar_pecho', feedbackKey: 'fb.respiracion.mirar_pecho', ocultarSiFlags: [REVISADO.respiracion],
      effects: { elapsedSeconds: T.evaluarRespiracion, observa: ['respiracion'], flags: [REVISADO.respiracion], requiredActions: ['evaluar_respiracion'] },
    }),
    // Sale al ver que no respira o que jadea, y entonces hay que verificarlo antes de seguir: decide entre el CPR y las
    // respiraciones de rescate. Si respira, no se ofrece: no retrasa la llamada al 9-1-1.
    op('evaluar', 'pulso', 'evaluar', 'correcta', { requiere: ['no_respira_o_jadea'], ocultarSiFlags: [REVISADO.pulso], effects: VERIFICAR_PULSO }),
    op('evaluar', 'color', 'evaluar', 'correcta', {
      ocultarSiFlags: [REVISADO.color],
      effects: { elapsedSeconds: T.mirarColor, observa: ['color'], flags: [REVISADO.color] },
    }),
    op('evaluar', 'pupilas', 'evaluar', 'correcta', {
      labelKey: 'op.respiracion.pupilas', ocultarSiFlags: [REVISADO.pupilas],
      effects: { elapsedSeconds: T.mirarPupilas, observa: ['pupilas'], flags: [REVISADO.pupilas, 'vio_pupilas'] },
    }),
    opDe('responde', 'agua', { next: 'evaluar' }),
    opDe('responde', 'dormir', { next: 'evaluar' }),
    // Las pupilas y el color no son requisito: no retrasan la llamada al 9-1-1 ni la naloxona.
    op('evaluar', 'actuar', 'eval_inicial', 'correcta', { requiere: ['signos_criticos', 'pulso_si_hace_falta'] }),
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
// Sin abrir las vías aéreas no se sigue a la naloxona: el personal del 9-1-1, que escucha en altavoz, pide abrirlas primero.
const viaAerea = de('via_aerea', {
  omitirA: 'ventilar_antes',
  options: [
    opDe('via_aerea', 'abrir', { next: 'ventilar_antes' }),
    opDe('via_aerea', 'sin_abrir', {
      next: 'via_aerea', ocultarSiFlags: ['via_aerea_corregida'],
      effects: { elapsedSeconds: T.corregirViaAerea, flags: ['via_aerea_corregida'], observacionKey: 'obs.via_aerea.cerrada', clinicalSafety: -1 },
    }),
  ],
});
const ventilarAntes: DecisionNode = {
  id: 'ventilar_antes', type: 'choice', promptKey: 'nodo.ventilar_antes.prompt',
  options: [
    op('ventilar_antes', 'respiraciones', 'naloxona', 'correcta', {
      perfiles: ['cpr_trained'],
      effects: { elapsedSeconds: T.respiracionesRescate, accionMotor: 'breaths', abrirViaAerea: true, requiredActions: ['apoyo_respiratorio'] },
    }),
    op('ventilar_antes', 'operador', 'naloxona', 'correcta', {
      perfiles: ['basic_responder', 'unsure'],
      effects: { elapsedSeconds: T.vigilar, abrirViaAerea: true, requiredActions: ['apoyo_respiratorio'] },
    }),
    // Darla ya no es un error (la naloxona salva vidas), pero tarda en hacer efecto y el oxígeno sigue bajando.
    op('ventilar_antes', 'naloxona', 'naloxona', 'aceptable', {}),
    op('ventilar_antes', 'esperar', 'ventilar_antes', 'incorrecta', { effects: { elapsedSeconds: T.vigilar, clinicalSafety: -1 } }),
  ],
};

// ---------- Después de la naloxona: posición de rescate, 3 minutos y otra dosis ----------
// Protocolo DSPR (paso 7: posición de rescate, esperar 3 minutos antes de una segunda dosis, no dejarla sola) e
// indicación de la persona a cargo (30 de noviembre de 2026): después de la naloxona, de lado; si a los 3 minutos no
// reacciona, otra dosis. Si deja de respirar, la evaluación va a la RCP (boca arriba). Si todavía no se ha dado la
// naloxona (por ejemplo, volvió a respirar con la RCP), primero las respiraciones y la naloxona (ventilar_antes).
//
// Excepción: si jadea y tiene pulso, no va de lado. Necesita respiraciones de rescate, boca arriba (ventilar), hasta que
// respire por su cuenta (persona a cargo, 27 de diciembre de 2026). Vale para los cuatro casos; con las mejores respuestas
// solo pasa en el caso 3, donde la xilazina sigue deprimiendo la respiración. AHA 2025, "Adult and Pediatric Special
// Circumstances of Resuscitation", sobredosis por opioides, recomendación 1: con depresión o paro respiratorio y pulso
// definido, dar respiraciones.
// Los pasos de espera vuelven a revisar la respiración (y el pulso) si jadea: así se ve antes de decidir.
const SI_JADEA: NonNullable<DecisionNode['saltos']>[number] = { si: ['jadea'], a: 'reevaluar' };
const ventilar = de('ventilar', {
  promptKey: 'nodo.ventilar_v2.prompt',
  options: [
    opDe('ventilar', 'respiraciones'),
    // Boca arriba, por si estaba de lado: de lado no se le puede ayudar a respirar.
    opDe('ventilar', 'operador', {
      effects: { elapsedSeconds: T.vigilar, posicion: 'espalda', abrirViaAerea: true, requiredActions: ['apoyo_respiratorio'] },
    }),
    // El mismo criterio de siempre: 3 minutos y un dispositivo nuevo. Después se le sigue ayudando a respirar.
    opDe('decidir', 'segunda_dosis', {
      effects: { elapsedSeconds: T.administrarNaloxona, dosisNueva: true, abrirViaAerea: true, requiredActions: ['segunda_dosis'] },
    }),
    op('ventilar', 'de_lado', 'reevaluar', 'incorrecta', {
      labelKey: 'op.recuperacion.de_lado', requiere: ['boca_arriba'],
      effects: { elapsedSeconds: T.posicionLateral, posicion: 'lado', clinicalSafety: -1 },
    }),
    opDe('ventilar', 'esperar'),
  ],
});
const recuperacion: DecisionNode = {
  id: 'recuperacion', type: 'choice', promptKey: 'nodo.recuperacion.prompt',
  omitirSi: 'sin_naloxona', omitirA: 'ventilar_antes',
  // Ya está de lado (por las arcadas, o mientras se vigila): no se vuelve a preguntar cómo ponerla. Sigue la otra dosis, la espera que
  // falta o, si no quedan dispositivos, vigilar.
  saltos: [{ si: ['jadea'], a: 'ventilar' }, { si: ['de_lado', 'sin_dispositivos'], a: 'vigilar' }, { si: ['de_lado'], a: 'respira_dormida' }],
  options: [
    op('recuperacion', 'de_lado', 'esperar_dosis', 'correcta', {
      effects: { elapsedSeconds: T.posicionLateral, posicion: 'lado', requiredActions: ['posicion_lateral'] },
    }),
    op('recuperacion', 'boca_arriba', 'esperar_dosis', 'incorrecta', { effects: { clinicalSafety: -1 } }),
  ],
};
const esperarDosis: DecisionNode = {
  id: 'esperar_dosis', type: 'choice', promptKey: 'nodo.esperar_dosis.prompt',
  // Se perdieron los dos dispositivos: no hay efecto que esperar, solo vigilar hasta que llegue la ambulancia.
  omitirSi: 'naloxona_perdida', omitirA: 'vigilar', saltos: [SI_JADEA],
  options: [
    op('esperar_dosis', 'esperar', 'eval_dosis', 'correcta', {
      // Hasta completar los 3 minutos desde la última dosis (si un evento, como vomitar de lado, corta la espera, se
      // vuelve aquí y se espera lo que falta).
      effects: { elapsedSeconds: CLINICA.intervaloSegundaDosisS, hastaIntervaloDosis: true, requiredActions: ['vigilar', 'no_dejar_sola'] },
    }),
    opDe('vigilar', 'irse'),
  ],
};
// Responde: vigilar; no respira y no tiene pulso: RCP; sigue sin reaccionar: otra dosis (en la xilazina, solo si no respira
// por su cuenta; ver respira_dormida).
const evalDosis: DecisionNode = {
  id: 'eval_dosis', type: 'assessment', promptKey: 'nodo.eval_dosis.prompt', evalua: 'inicial',
  routes: { responde: 'vigilar', respira_normal: 'respira_dormida', respira_anormal: 'respira_dormida', no_respira: 'rcp' },
};
// Respira por su cuenta (el umbral de después de la naloxona, 8 por minuto), pero sigue sin despertar. En los casos 1,
// 2 y 4 este paso no se muestra y se pasa a otra dosis (guía de NARCAN: otra dosis si no responde a los 2-3 minutos).
// En la xilazina (dosisExtraSiRespira: false) no: la naloxona no revierte la xilazina (CDC) y la lección del caso es no
// buscar más dosis, sino vigilar de lado y esperar la ambulancia. Es la misma regla del árbol v1 (allí "vigilar" no
// ofrece otra dosis en ese caso). Si no respira por su cuenta, otra dosis también en la xilazina.
const respiraDormida: DecisionNode = {
  id: 'respira_dormida', type: 'choice', promptKey: 'nodo.respira_dormida.prompt',
  omitirSi: 'dosis_extra_indicada', omitirA: 'otra_dosis',
  options: [
    op('respira_dormida', 'vigilar', 'vigilar', 'correcta', {
      effects: { elapsedSeconds: T.vigilar, requiredActions: ['vigilar', 'no_dejar_sola'] },
    }),
    opDe('vigilar', 'irse'),
  ],
};
const otraDosis: DecisionNode = {
  id: 'otra_dosis', type: 'choice', promptKey: 'nodo.otra_dosis.prompt',
  // Todavía no pasan los 3 minutos (la espera se cortó): seguir esperando lo que falta.
  omitirSi: 'falta_intervalo', omitirA: 'esperar_dosis', saltos: [SI_JADEA],
  options: [
    op('otra_dosis', 'segunda_dosis', 'esperar_dosis', 'correcta', {
      requiere: ['intervalo_dosis_cumplido', 'quedan_dispositivos'],
      effects: { elapsedSeconds: T.administrarNaloxona, dosisNueva: true, requiredActions: ['segunda_dosis'] },
    }),
    op('otra_dosis', 'esperar_mas', 'eval_dosis', 'incorrecta', {
      requiere: ['quedan_dispositivos'], effects: { elapsedSeconds: T.vigilar, clinicalSafety: -1 },
    }),
    // Ya no quedan dispositivos: quedarse de lado, vigilando, hasta que llegue la ambulancia.
    op('otra_dosis', 'seguir', 'vigilar', 'correcta', {
      requiere: ['sin_dispositivos'], effects: { requiredActions: ['vigilar', 'no_dejar_sola'] },
    }),
  ],
};

// ---------- Paro ----------
// Deja de respirar durante el caso: antes del CPR se verifica el pulso (persona a cargo, 23 de diciembre de 2026). En el
// motor, cuando deja de respirar del todo ya no tiene pulso. Vale igual para todas las personas, sean o no personal de
// salud (persona a cargo, 23 de diciembre de 2026, para estandarizar): empezar el CPR sin verificarlo es incorrecto.
const paro: DecisionNode = {
  id: 'paro', type: 'choice', promptKey: 'nodo.paro.prompt',
  options: [
    op('paro', 'pulso', 'llamar_paro', 'correcta', { labelKey: 'op.evaluar.pulso', feedbackKey: 'fb.evaluar.pulso', effects: VERIFICAR_PULSO }),
    op('paro', 'sin_pulso', 'llamar_paro', 'incorrecta'),
    op('paro', 'esperar', 'paro', 'incorrecta', { effects: { elapsedSeconds: T.esperarSinActuar, clinicalSafety: -1 } }),
  ],
};
// Si la persona entra en paro y nadie ha llamado al 9-1-1, primero se llama en altavoz y se empieza la RCP (protocolo
// DSPR, paso 1; AHA 2025). Antes se pasaba directo a la RCP, que habla del personal del 9-1-1 y no ofrecía llamar (lo
// señaló el equipo de prevención, diciembre de 2026). Si ya se llamó, el paso se salta.
const llamarParo = de('llamar_paro', {
  omitirSi: 'con_911', omitirA: 'rcp',
  options: [
    opDe('llamar_paro', 'altavoz_rcp'), opDe('llamar_paro', 'altavoz_compresiones'),
    // El error es dar la naloxona antes de empezar el CPR; las vías aéreas se abren igual antes de darla.
    opDe('llamar_paro', 'naloxona_primero', {
      requiere: ['sin_naloxona'],
      effects: {
        elapsedSeconds: T.llamar911 + T.abrirViaAerea, llamar911: true, abrirViaAerea: true, posicion: 'espalda',
        requiredActions: ['llamar_911', 'abrir_via_aerea'], clinicalSafety: -1,
      },
    }),
  ],
});

// ---------- RCP: solo boca arriba ----------
const rcp = de('rcp', {
  options: [
    // De lado (por ejemplo, dejó de respirar en la posición de rescate): primero boca arriba en el piso.
    op('rcp', 'boca_arriba', 'rcp', 'correcta', {
      requiere: ['de_lado'], effects: { elapsedSeconds: T.ponerBocaArriba, posicion: 'espalda' },
    }),
    opDe('rcp', 'rcp_30_2', { requiere: ['rcp_permitida'] }),
    opDe('rcp', 'compresiones_guiadas', { requiere: ['rcp_permitida'] }),
    // La naloxona no detiene la RCP: se da rápido y se vuelve a la RCP (la práctica regresa a "apoyo"). Las compresiones guiadas no
    // abren las vías aéreas, así que se abren aquí: la persona ya está boca arriba, y no se suma otra pausa (la RCP no se demora por
    // la naloxona, AHA 2025).
    opDe('rcp', 'naloxona', { requiere: ['sin_naloxona', 'boca_arriba'], effects: { abrirViaAerea: true, requiredActions: ['abrir_via_aerea'] } }),
    // Otra dosis durante la RCP, con el mismo criterio de siempre: 3 minutos y un dispositivo nuevo. Antes solo se podía dar cuando ya
    // respiraba, y si la primera entró a medias no había cómo completarla.
    op('rcp', 'segunda_dosis', 'rcp', 'correcta', {
      requiere: ['boca_arriba', 'intervalo_dosis_cumplido', 'quedan_dispositivos'],
      effects: { elapsedSeconds: T.administrarNaloxona, dosisNueva: true, abrirViaAerea: true, requiredActions: ['segunda_dosis', 'abrir_via_aerea'] },
    }),
    opDe('rcp', 'de_lado', { requiere: ['boca_arriba'] }),
  ],
});

// ---------- Señales de vómito (antes del vómito) ----------
const arcadas: DecisionNode = {
  id: 'arcadas', type: 'choice', promptKey: 'nodo.arcadas.prompt',
  options: [
    op('arcadas', 'de_lado', 'reevaluar', 'correcta', {
      effects: { elapsedSeconds: T.posicionLateral, posicion: 'lado', flags: ['de_lado_antes_del_vomito'], requiredActions: ['posicion_lateral'] },
    }),
    op('arcadas', 'barbilla', 'reevaluar', 'incorrecta', { effects: { elapsedSeconds: T.abrirViaAerea, abrirViaAerea: true, clinicalSafety: -1 } }),
    op('arcadas', 'esperar', 'reevaluar', 'incorrecta', { effects: { elapsedSeconds: T.esperarSinActuar, clinicalSafety: -1 } }),
  ],
};
// Vomitó boca arriba: se ve el riesgo de aspiración y se puede corregir enseguida. Sin "limpiarle la boca".
const vomito: DecisionNode = {
  id: 'vomito', type: 'choice', promptKey: 'nodo.vomito_v2.prompt',
  options: [
    op('vomito_v2', 'de_lado', 'reevaluar', 'correcta', { id: 'de_lado', effects: { elapsedSeconds: 10, posicion: 'lado', flags: ['vomito_de_lado'] } }),
    opDe('vomito', 'seguir'),
  ],
};

// ---------- Transporte: la persona puede declinarlo después de una explicación respetuosa ----------
const evalTransporte: DecisionNode = {
  id: 'eval_transporte', type: 'assessment', promptKey: 'nodo.eval_transporte.prompt', evalua: 'transporte',
  routes: { acepta_transporte: 'esperar', rechaza_transporte: 'transporte' },
};
// En una menor de edad no se pregunta (caso 2): "la decisión es de la persona" puede no aplicar igual, y eso lo tiene que confirmar Asuntos
// Legales. Se queda a su lado y se espera la ambulancia.
const transporte: DecisionNode = {
  id: 'transporte', type: 'choice', promptKey: 'nodo.transporte.prompt',
  omitirSi: 'menor_de_edad', omitirA: 'esperar',
  options: [
    op('transporte', 'explicar', 'esperar', 'correcta', {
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
  de('llamar'), llamarParo, operador, viaAerea, ventilarAntes, de('naloxona'),
  // Después de la naloxona, de lado (recuperacion) aunque respire lento; si jadea y tiene pulso, respiraciones de rescate
  // (ventilar); sin respiración ni pulso, RCP. "decidir" del v1 no se usa en el v2.
  de('apoyo', { routes: { no_respira: 'rcp', respira_anormal: 'recuperacion', respira_normal: 'recuperacion' } }),
  ventilar, recuperacion, esperarDosis, evalDosis, respiraDormida, otraDosis,
  rcp, de('reevaluar', { routes: { no_respira: 'rcp', respira_anormal: 'recuperacion', respira_normal: 'recuperacion' } }),
  de('lateral'), de('vigilar', { saltos: [SI_JADEA] }), de('eval_vigilar', { routes: { no_respira: 'rcp', respira_anormal: 'recuperacion', respira_normal: 'vigilar' } }),
  arcadas, vomito, paro, de('pulso'),
  de('despierta', { next: 'eval_transporte' }), evalTransporte, transporte,
  // Ya despertó: quedarse sigue siendo una decisión (protocolo DSPR, paso 7: no dejarla sola).
  de('esperar', { options: [...(v1.get('esperar')?.options ?? []).map((o) => structuredClone(o)), opDe('vigilar', 'irse')] }), de('resultado'),
];

export const ARBOL_V2: DecisionTree = {
  id: 'respuesta_sobredosis_v2',
  inicio: 'aviso',
  nodes: nodos,
  interrupciones: { ...ARBOL.interrupciones, arcadas: 'arcadas' },
  reglas: { posicion: true, senalesVomito: true, efectosNaloxona: true, pulso: true, viaAerea: true },
};
