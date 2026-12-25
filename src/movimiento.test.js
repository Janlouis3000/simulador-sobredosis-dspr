import { describe, expect, it } from 'vitest';
import { avanceParte, compresion, duracionCambio, jadeo, minimoTiron, parpadeo, resorte, respiracion, respiracionDeRescate, RITMO_RCP, tipoDeCambio } from './movimiento.js';

const serie = (f, hasta, paso = 0.005) => Array.from({ length: Math.round(hasta / paso) }, (_, i) => f(i * paso));
// Cuenta las veces que la curva sube y pasa por la mitad.
const ciclos = (s) => s.filter((v, i) => i && s[i - 1] < 0.5 && v >= 0.5).length;

describe('movimiento', () => {
  it('la curva de mínimo tirón empieza y termina quieta', () => {
    expect([minimoTiron(-1), minimoTiron(0), minimoTiron(0.5), minimoTiron(1), minimoTiron(2)]).toEqual([0, 0, 0.5, 1, 1]);
    expect(minimoTiron(0.01)).toBeLessThan(1e-4);
  });
  it('las compresiones van de 100 a 120 por minuto (AHA) y el pecho vuelve del todo', () => {
    expect(RITMO_RCP).toBeGreaterThanOrEqual(100); expect(RITMO_RCP).toBeLessThanOrEqual(120);
    const s = serie(compresion, 60);
    expect(ciclos(s)).toBe(RITMO_RCP);
    expect(Math.max(...s)).toBe(1); expect(Math.min(...s)).toBe(0);
  });
  it('la frecuencia respiratoria es la que pide el motor', () => {
    for (const rr of [2, 4, 8, 14, 20]) expect(ciclos(serie((t) => respiracion(t, rr), 60))).toBe(rr);
    expect(respiracion(3, 0)).toBe(0);
  });
  it('a frecuencias bajas se alarga la pausa, no la respiración', () => {
    const quieto = (rr) => serie((t) => respiracion(t, rr), 60).filter((v) => v < 0.01).length / 12000;
    expect(quieto(4)).toBeGreaterThan(0.65);
    expect(quieto(14)).toBeLessThan(0.35);
  });
  it('ninguna curva salta de un cuadro al siguiente ni se sale de 0 a 1', () => {
    for (const f of [compresion, (t) => respiracion(t, 4), (t) => respiracion(t, 20), jadeo, respiracionDeRescate, parpadeo]) {
      const s = serie(f, 30);
      expect(Math.min(...s)).toBeGreaterThanOrEqual(0); expect(Math.max(...s)).toBeLessThanOrEqual(1);
      expect(Math.max(...s.map((v, i) => (i ? Math.abs(v - s[i - 1]) : 0)))).toBeLessThan(0.11);
    }
  });
  it('la cámara arranca y frena suave, no se pasa y da lo mismo a 30 que a 120 cuadros por segundo', () => {
    const ir = (fps) => { let x = 0, v = 0; const s = []; for (let i = 0; i < fps * 2; i++) { [x, v] = resorte(x, v, 1, 0.42, 1 / fps); s.push(x); } return s; };
    const a = ir(30), b = ir(120);
    expect(b[1]).toBeLessThan(0.01);
    expect(Math.max(...b)).toBeLessThanOrEqual(1);
    expect(a.at(-1)).toBeGreaterThan(0.99);
    for (let i = 0; i < a.length; i++) expect(a[i]).toBeCloseTo(b[i * 4 + 3], 6);
  });
  it('en cada cambio de posición todas las partes salen de 0 y llegan a 1', () => {
    for (const tipo of ['rodar', 'volver', 'sentarse', 'acomodar']) {
      expect(duracionCambio(tipo)).toBeGreaterThan(0.9);
      expect(duracionCambio(tipo)).toBeLessThan(3.5); // la persona usuaria no espera por la animación
      for (const j of ['raiz', 'head', 'neck', 'hipR', 'kneeL', 'shL', 'hand_r', 'otra']) {
        expect(avanceParte(tipo, j, 0)).toEqual([0, 0]); expect(avanceParte(tipo, j, 1)[1]).toBe(1);
        let antes = 0; // sin saltos ni vueltas atrás
        for (let u = 0; u <= 1; u += 0.02) { const x = avanceParte(tipo, j, u)[1]; expect(x).toBeGreaterThanOrEqual(antes); expect(x - antes).toBeLessThan(0.12); antes = x; }
      }
    }
  });
  it('al ponerla de lado, la rodilla y los brazos van antes que el tronco, y la cabeza gira con el tronco', () => {
    expect(avanceParte('rodar', 'hipR', 0.4)[0]).toBeGreaterThan(0.8);
    expect(avanceParte('rodar', 'elR', 0.4)[1]).toBe(1);
    expect(avanceParte('rodar', 'raiz', 0.4)[1]).toBe(0);
    for (const u of [0.5, 0.6, 0.7, 0.8]) expect(Math.abs(avanceParte('rodar', 'head', u)[1] - avanceParte('rodar', 'raiz', u)[1])).toBeLessThan(0.06);
  });
  it('la cadera, la rodilla y el tobillo se doblan juntos, para que el pie no se despegue del piso', () => {
    for (const tipo of ['rodar', 'volver', 'sentarse']) for (let u = 0; u <= 1; u += 0.1) {
      for (const l of ['L', 'R']) expect(avanceParte(tipo, 'knee' + l, u)).toEqual(avanceParte(tipo, 'hip' + l, u));
    }
  });
  it('cada par de posiciones tiene su manera de moverse', () => {
    expect(tipoDeCambio('supine', 'side')).toBe('rodar'); expect(tipoDeCambio('open', 'side')).toBe('rodar');
    expect(tipoDeCambio('side', 'supine')).toBe('volver'); expect(tipoDeCambio('side', 'open')).toBe('volver');
    expect(tipoDeCambio('side', 'sitting')).toBe('sentarse'); expect(tipoDeCambio('supine', 'open')).toBe('acomodar');
  });
});
