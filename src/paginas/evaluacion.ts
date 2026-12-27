// Cuentas y archivos de la hoja de evaluación (sin DOM).
import { SECCIONES } from '../content/evaluacion';
import type { Seccion } from '../content/evaluacion';

/** n: de 1 a 5; 0 es "sin puntuar". */
export interface Nota { n: number; texto: string }
export interface Hoja { puntos: Record<string, Nota>; funcion: string; listo: string; cambios: string }
export const HOJA_VACIA: Hoja = { puntos: {}, funcion: '', listo: '', cambios: '' };

const deSeccion = (h: Hoja, s: Seccion) => s.puntos.map((p) => h.puntos[p.id]?.n ?? 0).filter((n) => n > 0);
const media = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export const TOTAL = SECCIONES.reduce((n, s) => n + s.puntos.length, 0);
export const promedioDe = (h: Hoja, s: Seccion) => media(deSeccion(h, s));
export function resumen(h: Hoja): { puntuados: number; promedio: number | null } {
  const xs = SECCIONES.flatMap((s) => deSeccion(h, s));
  return { puntuados: xs.length, promedio: media(xs) };
}
export const conUnDecimal = (x: number | null) => (x === null ? '—' : x.toFixed(1));
export const estaVacia = (h: Hoja) => resumen(h).puntuados === 0 && !h.funcion && !h.listo && !h.cambios;

export interface Datos { fecha: string; version: string }

/** Una celda de CSV. Lo que empieza como fórmula lleva un apóstrofo: así Excel lo muestra como texto y no lo ejecuta. */
export function celda(x: string): string {
  const s = /^[\s]*[=+\-@]/.test(x) ? `'${x}` : x;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Una fila por punto, también los que no se puntuaron, para que las hojas de todo el equipo se puedan juntar. */
export function aCsv(h: Hoja, d: Datos): string {
  const fila = (seccion: string, punto: string, valor: string, texto: string) => [d.fecha, d.version, h.funcion, seccion, punto, valor, texto].map(celda).join(',');
  return '\uFEFF' + [
    'Fecha,Versión,Función,Sección,Punto,Puntuación (1 a 5),Comentario',
    ...SECCIONES.flatMap((s) => s.puntos.map((p) => { const r = h.puntos[p.id]; return fila(s.titulo, p.titulo, r?.n ? String(r.n) : '', r?.n ? r.texto.trim() : ''); })),
    fila('Conclusión', '¿Está listo para usarse con el público?', h.listo, h.cambios.trim()),
  ].join('\r\n') + '\r\n';
}

/** Lo mismo en texto, para pegarlo en un correo o en un mensaje. */
export function aTexto(h: Hoja, d: Datos): string {
  const { puntuados, promedio } = resumen(h);
  const partes = SECCIONES.flatMap((s) => {
    const filas = s.puntos.flatMap((p) => { const r = h.puntos[p.id]; return r?.n ? [`- ${p.titulo}: ${r.n}/5${r.texto.trim() ? `. ${r.texto.trim()}` : ''}`] : []; });
    return filas.length ? ['', `${s.titulo} (promedio ${conUnDecimal(promedioDe(h, s))})`, ...filas] : [];
  });
  return [
    'Evaluación del Simulador de Respuesta a Sobredosis',
    `Fecha: ${d.fecha} · Versión: ${d.version}${h.funcion ? ` · Función: ${h.funcion}` : ''}`,
    `Promedio: ${conUnDecimal(promedio)} de 5 (${puntuados} de ${TOTAL} puntos)`,
    ...partes,
    ...(h.listo ? ['', `¿Está listo para usarse con el público? ${h.listo}`] : []),
    ...(h.cambios.trim() ? ['', 'Cambios más importantes:', h.cambios.trim()] : []),
  ].join('\n');
}
