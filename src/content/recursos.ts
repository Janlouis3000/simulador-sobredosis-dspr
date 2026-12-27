// Recursos de ayuda de la División (los de CLAUDE.md; no se inventan otros), pasos de la naloxona y pasos de la RCP.
// Son datos: los muestra un componente con enlaces reales, sin innerHTML.
import type { ContactResource, NaloxoneStep } from '../sim/tipos';

export const CONTACTOS: ContactResource[] = [
  { id: 'napro', labelKey: 'contacto.napro', value: '787-765-2929, ext. 2253', href: 'tel:+17877652929,2253', type: 'phone' },
  { id: 'educacion', labelKey: 'contacto.educacion', value: '787-765-2929, ext. 3777 o 3682', href: 'tel:+17877652929,3777', type: 'phone' },
  { id: 'correo', labelKey: 'contacto.correo', value: 'opioides@salud.pr.gov', href: 'mailto:opioides@salud.pr.gov', type: 'email' },
  { id: 'web', labelKey: 'contacto.web', value: 'www.salud.pr.gov/opioides', href: 'https://www.salud.pr.gov/opioides', type: 'url' },
  { id: 'pas', labelKey: 'contacto.pas', value: '1-800-981-0023 o 988', href: 'tel:+18009810023', type: 'phone', availabilityKey: 'contacto.pas.disponible' },
];

// Cómo usar la naloxona: los 7 pasos del folleto "Salva vidas" de la División (10072), que la persona a cargo compartió
// el 23 de diciembre de 2026 para que todo el lenguaje sea el del material informativo del equipo de prevención.
export const PASOS_NALOXONA: NaloxoneStep[] = ['triada', 'boca_arriba', 'via_aerea', 'empaque', 'dedos', 'introducir', 'presionar']
  .map((id) => ({ id, textKey: `naloxona.paso.${id}`, altKey: `naloxona.alt.${id}`, ilustracion: id }));

// Las demás secciones del folleto: cuántos párrafos tiene cada una (folleto.<id>.titulo y folleto.<id>.1…).
export const FOLLETO: { id: string; parrafos: number }[] = [
  { id: 'sobredosis', parrafos: 2 }, { id: 'naloxona', parrafos: 3 }, { id: 'fentanilo', parrafos: 1 }, { id: 'expirada', parrafos: 1 },
];

// Procedimiento de la RCP para personas adultas y adolescentes. Textos propios (rcp.paso.<id> en es-PR.json) a partir de
// la fuente que compartió la persona a cargo (Cruz Roja Americana) y de la regla de la AHA de
// 2025 que ya seguía el simulador: la naloxona no demora la RCP. Cuándo hacerla lo indicó el equipo de prevención (23 de diciembre
// de 2026): el pulso se verifica antes; CPR solo si no tiene pulso; si no respira o jadea y tiene pulso, respiraciones de rescate.
// Los 10 segundos y "si no se siente con claridad, empezar" son de la AHA (2025, soporte vital básico en adultos), que lo dice
// para personal de salud. Aquí la respiración y el pulso se verifican siempre, sea o no personal de salud, para estandarizar (persona
// a cargo, 23 de diciembre de 2026).
export const PASOS_RCP = ['seguridad', 'comprobar', 'llamar', 'pulso', 'posicion', 'manos', 'compresiones', 'respiraciones', 'repetir',
  'dea', 'naloxona', 'seguir'];

/** De dónde sale la explicación del daño cerebral en el informe (sim/dano.ts). */
export const FUENTES_DANO = [
  { id: 'medlineplus', href: 'https://medlineplus.gov/ency/article/000013.htm' },
  { id: 'cdc', href: 'https://www.cdc.gov/overdose-prevention/reversing-overdose/about-naloxone.html' },
];

export const FUENTES_RCP = [
  { id: 'cruz_roja', href: 'https://www.redcross.org/take-a-class/cpr/performing-cpr/cpr-steps' },
  { id: 'aha_bls', href: 'https://cpr.heart.org/en/resuscitation-science/cpr-and-ecc-guidelines/adult-basic-life-support' },
  { id: 'aha', href: 'https://cpr.heart.org/en/resuscitation-science/cpr-and-ecc-guidelines/adult-and-pediatric-special-circumstances-of-resuscitation/' },
];

