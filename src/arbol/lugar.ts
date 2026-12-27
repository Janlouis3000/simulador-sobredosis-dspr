// A dónde sube la página con cada paso, para que se vean juntos el tiempo, la escena y las opciones. Con el foco solo, el navegador
// centraba el título y cortaba una cosa o la otra.

/** Teléfono en vertical y acostado. Las mismas medidas están en arbol.css. */
export const VERTICAL = '(max-width: 640px) and (min-height: 33em)';
export const ACOSTADO = '(min-width: 560px) and (max-width: 1000px) and (max-height: 500px)';

export type Lugar = 'barra' | 'rejilla' | 'columna' | 'titulo' | null;

/** Bordes en la ventana, en píxeles. `barra`, `rejilla` y `columna` son los de arriba; `fin`, `titulo` y `opcion`, los de abajo. */
export interface Medidas {
  /** Alto de la ventana y lo que tapan arriba el tiempo y la escena cuando están fijos. */
  alto: number; fijo: number;
  barra: number; rejilla: number; columna: number;
  /** Fin de la escena y las opciones, del título del paso y de su primer botón. */
  fin: number; titulo: number; opcion: number;
}

/** Nunca se deja fuera de la vista el título del paso, que es donde va el foco. */
export function aDonde(pantalla: 'vertical' | 'acostado' | 'otra', m: Medidas): Lugar {
  const seVe = (desde: number, hasta: number) => hasta - desde <= m.alto - m.fijo;
  if (pantalla === 'otra') {
    if (m.barra >= 0 && m.fin <= m.alto) return null; // ya se ve todo
    if (seVe(m.barra, m.opcion)) return 'barra';
  }
  if (pantalla === 'acostado' && seVe(m.rejilla, m.titulo)) return 'rejilla';
  return seVe(m.columna, m.titulo) ? 'columna' : 'titulo';
}
