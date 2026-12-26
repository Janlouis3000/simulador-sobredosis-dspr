// Las manos de quien ayuda, con el modelo de verdad (modelos/mano_ayuda.glb), y la mascarilla, sobre cuerpos sencillos de medidas
// conocidas.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { AGARRES, apoyarDosDedos, apoyarPalma, bisagra, colocar, crearMano, crearSuperficie, DEDOS, enMomento, LARGOS, orientar, separacion, zonaDe } from './manos.js';
import { ajustarMascarilla, crearMascarilla, enPestana } from './mascarilla.js';

const v = (...a) => new THREE.Vector3(...a);
let der, izq;
beforeAll(async () => {
  const b = readFileSync(new URL('../modelos/mano_ayuda.glb', import.meta.url));
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
  der = crearMano(scene, 1); izq = crearMano(scene, -1);
});

/** Una malla con un solo hueso, como una parte del cuerpo. */
function cuerpo(geometria, { material = 'Piel', posicion = v(0, 0, 0) } = {}) {
  const n = geometria.attributes.position.count, hueso = new THREE.Bone(); hueso.name = 'neck';
  geometria.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
  geometria.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4));
  const o = new THREE.SkinnedMesh(geometria, new THREE.MeshStandardMaterial({ name: material }));
  o.add(hueso); o.bind(new THREE.Skeleton([hueso])); hueso.position.copy(posicion); o.updateMatrixWorld(true); o.skeleton.update();
  return { o, hueso, parte: { o, z: zonaDe(o, 'todo', /./), blanda: material !== 'Piel' } };
}
/** Un cilindro acostado a lo largo de z: un cuello (radio 6 cm) o un muslo (8 cm). */
const cilindro = (radio, opciones) => cuerpo(new THREE.CylinderGeometry(radio, radio, 0.5, 48, 40, true).rotateX(Math.PI / 2), { posicion: v(0, 0.3, 0), ...opciones });
const todos = (M) => Object.values(M.grupos).flat();

describe('superficie del cuerpo', () => {
  it('mide la distancia a una esfera, por fuera y por dentro', () => {
    const { parte } = cuerpo(new THREE.SphereGeometry(0.1, 96, 64)), S = crearSuperficie([parte], { c: v(0, 0, 0), r: 0.3 });
    for (const d of [v(1, 0, 0), v(0.3, 0.8, -0.5), v(-0.6, -0.2, 0.7)]) for (const [r, tope] of [[0.103, 0.012], [0.11, 0.012], [0.095, 0.012], [0.125, 0.03]]) {
      const p = d.clone().normalize().multiplyScalar(r);
      expect(S.distancia(p.x, p.y, p.z, tope)).toBeCloseTo(r - 0.1, 3);
    }
    expect(S.distancia(0.2, 0, 0)).toBe(0.012); // no hay nada cerca
  });
  it('la ropa cede un poco y la piel no', () => {
    const p = [0.099, 0, 0], esfera = () => new THREE.SphereGeometry(0.1, 96, 64), S = (material) => crearSuperficie([cuerpo(esfera(), { material }).parte], { c: v(0, 0, 0), r: 0.3 }, 0.004);
    expect(S('Piel').distancia(...p)).toBeCloseTo(-0.001, 3);
    expect(S('Ropa_camisa').distancia(...p)).toBeCloseTo(0.003, 3);
  });
  it('con el eje del hueso, una tela al revés también tiene adentro y afuera', () => {
    const g = new THREE.CylinderGeometry(0.08, 0.08, 0.5, 48, 40, true).rotateX(Math.PI / 2), i = g.index.array;
    for (let k = 0; k < i.length; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]]; // como el doblez de los mahones cortados
    const { parte } = cuerpo(g), mide = (eje) => crearSuperficie([{ ...parte, eje }], { c: v(0, 0, 0), r: 0.3 }).distancia(0, 0.085, 0);
    expect(mide(null)).toBeCloseTo(-0.005, 3);
    expect(mide([v(0, 0, -0.2), v(0, 0, 0.2)])).toBeCloseTo(0.005, 3);
  });
});

describe('la mano', () => {
  it('la izquierda es la derecha en espejo', () => {
    for (const M of [der, izq]) { M.raiz.position.set(0, 0, 0); M.raiz.quaternion.identity(); M.dedos(AGARRES.pulso.dedos).alDia(); }
    for (const d of DEDOS) {
      const a = der.yema(d), b = izq.yema(d);
      expect(a.x).toBeCloseTo(-b.x, 5); expect(a.y).toBeCloseTo(b.y, 5); expect(a.z).toBeCloseTo(b.z, 5);
    }
    expect(der.yema('thumb').x).toBeGreaterThan(der.yema('pinky').x); // x, hacia el pulgar
  });
  it('mide lo que una mano de persona adulta', () => {
    der.raiz.position.set(0, 0, 0); der.raiz.quaternion.identity(); der.dedos({ ...Object.fromEntries(LARGOS.map((d) => [d, [0, 0, 0]])), thumb: [0, 0, 0] }).alDia();
    expect(der.yema('middle').length()).toBeGreaterThan(0.17); expect(der.yema('middle').length()).toBeLessThan(0.21);
  });
  it('ningún agarre dobla un dedo más de lo que dobla una articulación', () => {
    for (const [cual, { dedos, dobla = {} }] of Object.entries(AGARRES)) for (const d of DEDOS) for (const a of [dedos[d], dobla[d]]) if (a) {
      const [base, media, punta] = a, donde = `${cual}, ${d}`;
      expect(base, donde).toBeGreaterThanOrEqual(-30); expect(base, donde).toBeLessThanOrEqual(90);
      expect(media, donde).toBeGreaterThanOrEqual(-15); expect(media, donde).toBeLessThanOrEqual(110);
      expect(punta, donde).toBeGreaterThanOrEqual(-10); expect(punta, donde).toBeLessThanOrEqual(80);
    }
  });
});

describe('contacto', () => {
  it('las yemas de los dos dedos tocan el cuello y nada lo atraviesa, en cuellos de varios gruesos', () => {
    for (const radio of [0.05, 0.06, 0.07]) {
      const { parte } = cilindro(radio), T = v(radio * Math.SQRT1_2, 0.3 + radio * Math.SQRT1_2, 0), S = crearSuperficie([parte], { c: T, r: 0.26 }), a = structuredClone(AGARRES.pulso.dedos);
      izq.raiz.position.set(0, 0, 0);
      apoyarDosDedos(izq, S, a, T.clone(), { eje: v(0, 0, -1), desde: v(1, 0.3, 0), baja: 28, vira: 15, gira: 5 });
      for (const d of ['index', 'middle']) { const s = separacion(izq, S, izq.palmares(d, 2)); expect(s).toBeGreaterThan(0); expect(s).toBeLessThan(0.0015); }
      expect(separacion(izq, S, todos(izq))).toBeGreaterThan(-0.0005);
      expect(izq.yema('index').distanceTo(T)).toBeLessThan(0.025);
    }
  });
  it('la palma se apoya en el muslo y los dedos se cierran hasta tocarlo', () => {
    for (const radio of [0.07, 0.09]) {
      const { parte } = cilindro(radio, { material: 'Ropa_mahones' }), T = v(0, 0.3 + radio, 0), S = crearSuperficie([parte], { c: T, r: 0.26 }), { dedos, dobla } = AGARRES.rodilla, a = structuredClone(dedos);
      apoyarPalma(izq, S, a, T, v(0, 1, 0), v(-1, 0, 0), { palma: [0, 0.075, 0.012], dobla });
      expect(separacion(izq, S, todos(izq))).toBeGreaterThan(-0.001);
      expect(separacion(izq, S, izq.palma.mano)).toBeLessThan(0.006); // la base del pulgar toca primero
      for (const d of ['index', 'middle', 'ring']) { expect(separacion(izq, S, izq.palmares(d, 1), 0.02), d).toBeLessThan(0.004); dobla[d].forEach((g, i) => { expect(a[d][i]).toBeLessThanOrEqual(g); }); }
    }
  });
});

describe('girar la mano sobre un punto de apoyo', () => {
  const T = v(0, 0.38, 0), { parte } = cilindro(0.08), S = crearSuperficie([parte], { c: T, r: 0.3 });
  // La palma, a 3 cm de un cilindro y paralela a él; el eje pasa por la muñeca, a lo ancho de la mano.
  const pon = (alto = 0.03) => { izq.raiz.quaternion.copy(orientar(v(-1, 0, 0), v(0, -1, 0))); izq.raiz.position.set(0.07, 0.38 + alto, 0); izq.dedos(AGARRES.frente.dedos).alDia(); };
  it('gira hasta tocar y el eje no se mueve', () => {
    pon(); const muneca = izq.raiz.position.clone(), g = bisagra(izq, S, muneca, v(0, 0, 1), izq.palma.mano, 0.001, 40);
    expect(Math.abs(g)).toBeGreaterThan(2); expect(izq.raiz.position.distanceTo(muneca)).toBeLessThan(1e-9);
    const s = separacion(izq, S, izq.palma.mano, 0.05); expect(s).toBeGreaterThan(0); expect(s).toBeLessThan(0.002);
    expect(bisagra(izq, S, muneca, v(0, 0, 1), izq.palma.mano, s, 40)).toBe(0); // ya está en su lugar
  });
  it('no pasa del tope, y con lado gira solo hacia ese lado', () => {
    pon(0.08); expect(Math.abs(bisagra(izq, S, izq.raiz.position.clone(), v(0, 0, 1), izq.palma.mano, 0.001, 6))).toBeLessThanOrEqual(6);
    pon(); const g = bisagra(izq, S, izq.raiz.position.clone(), v(0, 0, 1), izq.palma.mano, 0.001, 40);
    pon(); expect(bisagra(izq, S, izq.raiz.position.clone(), v(0, 0, 1), izq.palma.mano, 0.001, 8, -Math.sign(g)) * g).toBeLessThanOrEqual(0);
  });
});

describe('la mascarilla', () => {
  /** Una cara sencilla que mira hacia +z, con la frente hacia +y y una nariz que sobresale `nariz` metros. */
  const cara = (nariz, ancho = 1) => {
    const g = new THREE.SphereGeometry(0.09, 160, 120), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0) p.setZ(i, p.getZ(i) + nariz * Math.exp(-((p.getX(i) / (0.009 * ancho)) ** 2) - ((p.getY(i) - 0.008) / 0.013) ** 2));
    const { parte } = cuerpo(g), S = crearSuperficie([parte], { c: v(0, 0, 0.09), r: 0.12 }), piel = (y) => v(0, y, Math.sqrt(0.0081 - y * y));
    return { S, A: ajustarMascarilla(S, 0, { arriba: piel(0.036), abajo: piel(-0.036), frente: v(0, 0, 1) }) };
  };
  const punto = (A, m, i) => v(m.P[i * 3], m.P[i * 3 + 1], m.P[i * 3 + 2]).applyMatrix4(A.lugar);
  it('el borde blando toca la piel en toda la vuelta y la cúpula no toca la nariz', () => {
    for (const [nariz, ancho] of [[0.012, 1], [0.02, 1], [0.024, 1.4]]) {
      const { S, A } = cara(nariz, ancho), d = (m, i) => { const q = punto(A, m, i); return S.distancia(q.x, q.y, q.z, 0.04); };
      for (let i = 0; i < A.dura.P.length / 3; i++) expect(d(A.dura, i)).toBeGreaterThan(0.002);
      for (let i = 0; i < A.borde.length; i++) { // en cada corte, lo más cercano a la piel
        const s = Math.min(...Array.from({ length: A.blando.m }, (_, j) => d(A.blando, i * A.blando.m + j)));
        expect(s).toBeGreaterThan(-0.001); expect(s).toBeLessThan(0.001);
      }
    }
  });
  it('la punta angosta queda en la nariz y la base, junto a la barbilla', () => {
    const { A } = cara(0.02), ancho = (y) => Math.max(...A.borde.filter((b) => Math.abs(b.y - y) < 0.006).map((b) => b.x));
    expect(ancho(0.025)).toBeLessThan(0.8 * ancho(-0.02));
    expect(v(...A.boca).applyMatrix4(A.lugar).z).toBeGreaterThan(0.09 + 0.02 + 0.01); // la salida, más afuera que la punta de la nariz
  });
  it('donde aprietan los dedos es sobre la pestaña, por fuera de la cúpula', () => {
    const { A } = cara(0.02), S = crearSuperficie([{ z: A.zona, v: A.v }], { c: v(0, 0, 0.1), r: 0.12 });
    for (const g of [...AGARRES.mascara.en, AGARRES.menton.en, -90, 400]) {
      const p = enPestana(A, g), i = Math.round((((g / 360) % 1) + 1) % 1 * A.borde.length) % A.borde.length;
      expect(Math.hypot(p.x, p.y)).toBeGreaterThan(Math.hypot(A.borde[i].x, A.borde[i].y) - 0.0015);
      p.applyMatrix4(A.lugar); expect(Math.abs(S.distancia(p.x, p.y, p.z))).toBeLessThan(0.001);
    }
  });
  it('aparece poco a poco y siempre deja ver los labios', () => {
    const K = crearMascarilla(), [blando, dura, valvula] = K.mallas; K.poner(cara(0.02).A);
    K.ver(0); expect(K.raiz.visible).toBe(false);
    K.ver(0.5); expect(K.raiz.visible).toBe(true); expect(valvula.material.opacity).toBe(0.5); expect(valvula.material.transparent).toBe(true);
    const antes = dura.material.opacity;
    K.ver(1); expect(dura.material.opacity).toBeGreaterThan(antes); expect(valvula.material.transparent).toBe(false);
    expect(dura.material.transparent).toBe(true); expect(blando.material.transparent).toBe(true); expect(blando.material.opacity).toBeLessThan(0.7);
    expect(valvula.material.blending).not.toBe(THREE.NormalBlending); // si no, three compila otro shader a mitad de la acción
  });
});

describe('movimiento de la mano', () => {
  const contacto = (y, giro) => ({ dedos: structuredClone(AGARRES.rodilla.dedos), hueso: 'hipR', t: v(0, y, 0), e: v(0, 0.07, 0.01), n: v(0, 1, 0), q: orientar(v(-1, 0, 0), v(0, -1, 0)).premultiply(new THREE.Quaternion().setFromAxisAngle(v(0, 1, 0), giro)) });
  it('entre dos momentos medidos pasa de uno al otro, y fuera de ellos se queda en el último', () => {
    const pasos = [{ u: 0.2, ...contacto(0.1, 0) }, { u: 0.6, ...contacto(0.2, 0.4) }];
    expect(enMomento(pasos, 0.1).t.y).toBeCloseTo(0.1); expect(enMomento(pasos, 0.4).t.y).toBeCloseTo(0.15); expect(enMomento(pasos, 0.9).t.y).toBeCloseTo(0.2);
    expect(enMomento(pasos, 0.6).q.angleTo(pasos[1].q)).toBeLessThan(1e-3);
  });
  it('llega desde lejos, sin saltos, y termina justo en su lugar, aunque el hueso se mueva', () => {
    const hipR = new THREE.Bone(), c = contacto(0.1, 0.3), codo = v(0.6, 0.6, -0.3); hipR.position.set(-0.1, 0.2, 0.3); hipR.rotation.set(0.3, -0.2, 0.5); hipR.updateMatrixWorld(true);
    const en = (s) => { colocar(izq, c, { hipR }, s, codo).alDia(); return izq.raiz.position.clone(); }, lugar = en(1);
    expect(izq.raiz.localToWorld(c.e.clone()).distanceTo(hipR.localToWorld(c.t.clone()))).toBeLessThan(1e-6);
    expect(en(0).distanceTo(lugar)).toBeGreaterThan(0.25);
    let antes = en(0), queda = antes.distanceTo(lugar);
    for (let s = 0.02; s <= 1.0001; s += 0.02) { const p = en(s), d = p.distanceTo(lugar); expect(p.distanceTo(antes)).toBeLessThan(0.02); expect(d).toBeLessThan(queda + 0.001); antes = p; queda = d; }
  });
});
