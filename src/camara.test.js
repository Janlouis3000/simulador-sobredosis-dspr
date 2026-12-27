import { describe, expect, it } from 'vitest';
import { arrastro, crearTurnos, DESDE_LA_CABEZA, ENTRADA, TURNOS, vistaFija } from './camara.js';

const lugar = (n) => ({ pos: [n, n, n], target: [0, 0, 0] });

describe('quién tiene la cámara', () => {
  it('al terminar vuelve a la vista que había antes', () => {
    const c = crearTurnos();
    c.escoger('face');
    c.tomar('revisar', lugar(1)); c.ver('chest');
    expect([c.turno, c.vista]).toEqual(['revisar', 'chest']);
    expect(c.soltar('revisar')).toEqual({ vista: 'face', movida: false, ...lugar(1) });
    expect([c.turno, c.vista]).toEqual([null, 'face']);
    expect(c.soltar('revisar'), 'ya la devolvió').toBeNull();
  });
  it('si pasa de una animación a otra, se vuelve a la del principio y solo la devuelve la última', () => {
    const c = crearTurnos();
    c.tomar('revisar', lugar(1)); c.ver('face');
    c.tomar('boca', lugar(2));
    c.tomar('dosis', lugar(3));
    expect(c.soltar('boca')).toBeNull(); expect(c.soltar('revisar')).toBeNull();
    expect(c.turno).toBe('dosis');
    expect(c.soltar('dosis')).toMatchObject({ vista: 'wide', ...lugar(1) });
  });
  it('si el vómito interrumpe la conversación, vuelve a la conversación y después a la vista de la persona', () => {
    const c = crearTurnos();
    c.tomar('revisar', lugar(1)); c.ver('talk'); c.tomar('boca', lugar(2));
    expect(c.soltar('boca')).toEqual({ vista: 'talk', movida: false });
    expect([c.turno, c.vista]).toEqual(['revisar', 'talk']);
    expect(c.soltar('revisar')).toMatchObject({ vista: 'wide', ...lugar(1) });
    // Si la conversación terminó mientras se veía la boca, ya no se vuelve a ella.
    c.tomar('revisar', lugar(1)); c.ver('talk'); c.tomar('boca', lugar(2)); expect(c.soltar('revisar')).toBeNull();
    expect(c.soltar('boca')).toMatchObject({ vista: 'wide', ...lugar(1) });
  });
  it('si la persona la mueve o escoge otra vista, nadie la devuelve', () => {
    for (const hace of [(c) => c.mover(), (c) => c.escoger('chest')]) {
      const c = crearTurnos();
      c.tomar('ayuda', lugar(1)); hace(c);
      expect(c.turno).toBeNull();
      expect(c.soltar('ayuda')).toBeNull();
    }
  });
  it('recuerda dónde la había dejado la persona', () => {
    const c = crearTurnos();
    c.mover(); expect(c.movida).toBe(true);
    c.tomar('dosis', lugar(7)); c.ver('face'); expect(c.movida, 'prestada, ya no está donde la persona la dejó').toBe(false);
    expect(c.soltar('dosis')).toEqual({ vista: 'wide', movida: true, ...lugar(7) });
    expect([c.vista, c.movida]).toEqual(['wide', true]);
  });
  it('un turno mal escrito falla en vez de quedarse con la cámara', () => {
    expect(() => crearTurnos().tomar('naloxona', lugar(1))).toThrow(/desconocido/);
  });
  it('en cualquier orden: nadie se queda con ella y siempre se vuelve a donde la persona la dejó', () => {
    let semilla = 7; const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647, uno = (a) => a[Math.floor(azar() * a.length)];
    for (let i = 0; i < 400; i++) {
      const c = crearTurnos(); let suya = { vista: 'wide', movida: false }, prestada = false, n = 0;
      for (let k = 0; k < 14; k++) {
        const que = azar();
        if (que < 0.5) { c.tomar(uno(TURNOS), lugar(prestada ? 100 + k : n)); prestada = true; if (azar() < 0.5) c.ver(uno(['chest', 'face'])); }
        else if (que < 0.8) { const a = c.soltar(uno(TURNOS)); if (a) { expect(a).toEqual({ ...suya, ...lugar(n) }); expect({ vista: c.vista, movida: c.movida }).toEqual(suya); prestada = false; } }
        else { n++; prestada = false; if (azar() < 0.5) { c.mover(); suya = { vista: c.vista, movida: true }; } else { const v = uno(['wide', 'chest', 'face']); c.escoger(v); suya = { vista: v, movida: false }; } }
        expect(c.turno !== null).toBe(prestada);
      }
    }
  });
});

describe('mover la cámara', () => {
  it('tocar la escena o bajar la página con el dedo no la mueve', () => {
    expect(arrastro(1, 2)).toBe(false); expect(arrastro(5, 0)).toBe(true); expect(arrastro(0, -6)).toBe(true);
    expect(arrastro(3, 90, { tactil: true })).toBe(false); expect(arrastro(20, 30, { tactil: true })).toBe(false);
    expect(arrastro(20, 5, { tactil: true })).toBe(true); expect(arrastro(0, 20, { tactil: true, dedos: 2 })).toBe(true);
  });
});

describe('vistas', () => {
  it('todas tienen cámara y punto al que mira, y la general sirve para cualquier posición', () => {
    for (const caso of ['fentanilo', 'pastillas', 'xilazina', 'tardio']) for (const que of ['supine', 'open', 'side', 'sitting', 'lado', 'rcp']) {
      const v = vistaFija(que, caso);
      expect(v.map((x) => x.length)).toEqual([3, 3]); expect(v[0][1], `${caso} ${que}: sobre el piso`).toBeGreaterThan(0.3);
    }
    expect(vistaFija('supine', 'fentanilo')).toBe(vistaFija('open', 'tardio'));
    for (const v of [...Object.values(DESDE_LA_CABEZA), ENTRADA.desde]) expect(v.map((x) => x.length)).toEqual([3, 3]);
  });
});
