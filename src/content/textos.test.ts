// Los textos le hablan a la persona usuaria de usted (equipo de prevención, diciembre de 2026). Los diálogos entre
// comillas dobles de DESPERTAR son de los personajes y pueden usar "tú".
import { describe, expect, it } from 'vitest';
import { CASE_INFO, DESPERTAR, DOSIS_EXTRA, LLAMAR, NARC_STEPS } from '../content.js';
import { ESCALA, LISTO, SECCIONES } from './evaluacion';
import es from './locales/es-PR.json';

const TU = /(^|[^\p{L}])(tú|tu|tus|te|ti|contigo|haces|dices|puedes|quieres|tienes|debes|encuentras|ponla|dile|dale|dásela|ayúdale|quédate|\p{L}+(?:aste|iste))(?=[^\p{L}]|$)/iu;
const sinComillas = (s: string) => s.replace(/"[^"]*"/g, '""');
const textos = (x: unknown): string[] => typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(textos) : [];

describe('textos de usted', () => {
  // Lema de la campaña del Departamento ("Identifica, actúa y salva una vida"): es un nombre y no se cambia.
  it('interfaz (es-PR.json)', () => {
    expect(Object.entries(es).filter(([, v]) => TU.test(v)).map(([k]) => k)).toEqual([]);
  });
  it('lecciones, práctica y conversación (content.js), sin contar lo que dicen los personajes', () => {
    const todos = textos([CASE_INFO, DESPERTAR, DOSIS_EXTRA, LLAMAR, NARC_STEPS]).map(sinComillas);
    expect(todos.filter((s) => TU.test(s))).toEqual([]);
  });
  it('hoja de evaluación del equipo (evaluacion.ts)', () => {
    expect(textos([SECCIONES, ESCALA, LISTO]).filter((s) => TU.test(s))).toEqual([]);
  });
});
