// Configuración clínica central y revisable. Todo número que cambie lo que se enseña vive aquí.
// REQUIERE REVISIÓN CLÍNICA: ningún valor de este archivo está aprobado todavía por la persona a cargo.
// Cada valor dice de dónde sale. Los que ya existían en el simulador conservan el mismo número.
import type { ClinicalConfig } from '../tipos';

export const CLINICA: ClinicalConfig = {
  revision: {
    estado: 'pendiente',
    fecha: null,
    revisadoPor: null,
    fuentes: [
      'DSPR: cápsula "Administración correcta de la naloxona", afiche "Identifica, actúa y salva una vida" y folleto de naloxona',
      'NARCAN, guía de inicio rápido y hoja de datos en español (Emergent, 2025-2026)',
      'AHA 2025: en un paro, RCP sin demorarla por la naloxona',
      'CDC: la naloxona no revierte la xilazina, pero se administra igual',
      'Persona a cargo del proyecto (30 de noviembre de 2026): efectos visibles de la naloxona (nariz reseca o congestionada, náuseas, vómitos, sudor), abstinencia de golpe, puede no ser efectiva si se usaron otras sustancias y su efecto dura de 20 a 90 minutos; respiración espontánea normal o deficiente: de lado',
      'Persona a cargo del proyecto (23 de diciembre de 2026): el pulso se verifica antes del CPR; si no respira o jadea pero tiene pulso, no se hace CPR, sino respiraciones de rescate',
      'AHA 2025, soporte vital básico en adultos: el personal de salud verifica el pulso durante no más de 10 segundos y, si no lo siente con claridad, empieza la RCP. A quien no es personal de salud no se lo pide',
      'Persona a cargo del proyecto (23 de diciembre de 2026): para estandarizar, la respiración y el pulso se verifican siempre, aunque la persona no sea personal de salud',
      'Persona a cargo del proyecto (27 de diciembre de 2026): las vías aéreas se abren antes de la naloxona en todas las rutas; el pulso decide si se da CPR',
      'MedlinePlus, "Naloxone Nasal Spray": boca arriba, con la cabeza hacia atrás; después, de lado; otra dosis en la otra fosa nasal',
      'MedlinePlus, "CPR - adult and child after onset of puberty": sin oxígeno, el daño cerebral permanente empieza a los 4 minutos',
    ],
  },

  // DSPR: esperar 3 minutos antes de una segunda dosis. La guía de NARCAN dice 2 a 3 minutos.
  // Es el valor del protocolo DSPR (paso 7). REQUIERE REVISIÓN CLÍNICA.
  intervaloSegundaDosisS: 180,

  // El kit del simulador tiene 2 dispositivos (DOSES en engine.js). NARCAN dice que es seguro seguir dando dosis.
  dispositivosEnKit: 2,

  // Clasificación de la respiración, la misma de los signos de la v2: 12 o más por minuto es "normal";
  // menos de 8 es "muy lenta". REQUIERE REVISIÓN CLÍNICA como regla de decisión del árbol.
  respiracionNormalMinRpm: 12,
  respiracionMuyLentaRpm: 8,
  // Reevaluación después de la naloxona: "respira por su cuenta" (ponerla de lado y vigilar) desde 8 por minuto,
  // el mismo límite de la v2 entre "muy lenta" y "lenta pero presente". Con 12 la ruta de la posición lateral
  // era casi inalcanzable: la persona despierta antes de llegar a 12. REQUIERE REVISIÓN CLÍNICA.
  respiracionPropiaMinRpm: 8,
  // Con pulso y hasta esta frecuencia, lo que se observa es que jadea. 2 por minuto es el mínimo que da el motor cuando
  // falta mucho oxígeno (engine.js, derived). Decide si se verifica el pulso y, después de la naloxona, si necesita respiraciones de
  // rescate o ya va de lado (persona a cargo, 23 y 27 de diciembre de 2026). REQUIERE REVISIÓN CLÍNICA.
  jadeoMaxRpm: 2,

  // Oxígeno (%) por debajo del cual se ven morados los labios y también las uñas: el mismo umbral de los signos de la v2.
  oxigenoMorado: 75,

  // Segundos simulados de cada acción: los mismos de la v2, salvo los nuevos marcados.
  tiempos: {
    seguridadEscena: 5, // nuevo: el protocolo DSPR no incluye este paso. REQUIERE REVISIÓN CLÍNICA
    comprobarRespuesta: 10,
    mirarPupilas: 5,
    evaluarRespiracion: 10,
    verificarPulso: 10, // AHA 2025: no más de 10 segundos. REQUIERE REVISIÓN CLÍNICA
    llamar911: 20,
    administrarNaloxona: 15,
    abrirViaAerea: 10,
    respiracionesRescate: 60,
    // Nuevos del árbol v2 (fase 2, caso 1). REQUIEREN REVISIÓN CLÍNICA.
    mirarColor: 5, // mirar labios y uñas: lo mismo que mirar las pupilas
    corregirViaAerea: 10, // la persona del 9-1-1 pide abrir las vías aéreas primero: tiempo perdido
    ponerBocaArriba: 10, // volver a ponerla boca arriba en el piso para la RCP
    explicarRiesgo: 30, // explicar con calma por qué se recomienda la evaluación médica
    respuestaIncorrectaTransporte: 10, // presionar, amenazar o sujetar: tiempo perdido
    ventanaVomito: 8, // presentación, no clínico: de las señales (saliva, arcadas) al vómito
    rcp: 120,
    posicionLateral: 15,
    vigilar: 60,
    vigilarDespierta: 120,
    aguaFria: 45,
    dejarDormir: 120,
    esperarSinActuar: 60, // nuevo: opción incorrecta "esperar a ver si reacciona"
    pasoEsperaEms: 30,
  },

  // Ruta sin capacitación en RCP: el operador del 9-1-1 guía las compresiones. El motor no tiene un modelo de
  // RCP solo con compresiones, así que por ahora se simula como la RCP del motor. REQUIERE REVISIÓN CLÍNICA.
  rutaBasica: { accionMotorCompresionesGuiadas: 'cpr', requiereRevision: true },

  // Conversación al despertar: los mismos umbrales de la v2. REQUIERE REVISIÓN CLÍNICA.
  dialogo: {
    turnos: 3,
    lineaAlta: 60, // con 60 o más, la persona dice su línea "alta"
    etiquetaMuyAlta: 70, // "Muy alterado/a"
    etiquetaBaja: 40, // por debajo: "Más tranquilo/a"
    maxima: 100, // se va si llega aquí...
    turnoMinimoParaIrse: 1, // ...desde el segundo turno (índice 1): una sola mala respuesta no basta
    calma: 35, // al final, 35 o menos: se calma y se queda
  },
};
