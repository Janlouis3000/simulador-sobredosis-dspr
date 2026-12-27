import { describe, expect, it } from 'vitest';
import { esRepetido } from './toque';

const toque = (x: Partial<Parameters<typeof esRepetido>[0]> = {}) => ({ detail: 1, pointerType: 'touch', timeStamp: 1000, clientX: 200, clientY: 500, ...x });

describe('un doble toque cuenta como uno', () => {
  it('con el dedo: enseguida y al mismo lugar', () => {
    expect(esRepetido(toque({ timeStamp: 1180, clientX: 206 }), toque())).toBe(true);
    expect(esRepetido(toque({ timeStamp: 1600 }), toque()), 'más tarde').toBe(false);
    expect(esRepetido(toque({ timeStamp: 1180, clientY: 560 }), toque()), 'en otro botón').toBe(false);
    expect(esRepetido(toque(), null), 'el primero').toBe(false);
  });
  it('con el ratón lo dice el navegador, aunque el segundo clic tarde', () => {
    expect(esRepetido(toque({ pointerType: 'mouse', detail: 2, timeStamp: 1480 }), toque({ pointerType: 'mouse' }))).toBe(true);
    expect(esRepetido(toque({ pointerType: 'mouse', timeStamp: 1100 }), toque({ pointerType: 'mouse' }))).toBe(false);
  });
  it('el teclado y los lectores de pantalla siempre pasan', () => {
    expect(esRepetido(toque({ detail: 0, pointerType: '', timeStamp: 1050, clientX: 0, clientY: 0 }), toque({ detail: 0, clientX: 0, clientY: 0 }))).toBe(false);
  });
});
