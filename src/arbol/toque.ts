// Un doble toque (o doble clic) cuenta como uno solo. Al decidir cambian los botones que hay debajo del dedo, y el segundo toque caía en lo
// que acababa de aparecer: tomaba otra decisión por la persona o la sacaba del caso.
import { useRef } from 'react';
import type { MouseEvent } from 'react';

export interface Toque { detail: number; pointerType?: string | undefined; timeStamp: number; clientX: number; clientY: number }

/** Lo que tarda y se corre el dedo, como mucho, en un doble toque. */
const MS = 400, PX = 24;

/** Con el ratón lo dice el navegador (`detail`). Con el dedo suele dar 1 siempre: se mira si llegó enseguida y al mismo lugar. */
export function esRepetido(e: Toque, antes: Toque | null): boolean {
  if (e.detail === 0) return false; // teclado y lectores de pantalla
  if (e.pointerType === 'mouse') return e.detail > 1;
  return antes !== null && e.timeStamp - antes.timeStamp < MS && Math.hypot(e.clientX - antes.clientX, e.clientY - antes.clientY) < PX;
}

/** Botones que sí se oprimen varias veces seguidas: los de la cámara y los de la demostración. */
const SEGUIDOS = '.camaras, .demo-controles';

/** Para `onClickCapture` en el elemento que contiene todas las pantallas. */
export function useUnSoloToque() {
  const antes = useRef<Toque | null>(null);
  return (e: MouseEvent) => {
    const toque = e.nativeEvent as PointerEvent, boton = (e.target as Element).closest('button, a, summary');
    if (boton && !boton.closest(SEGUIDOS) && esRepetido(toque, antes.current)) { e.preventDefault(); e.stopPropagation(); return; }
    antes.current = toque;
  };
}
