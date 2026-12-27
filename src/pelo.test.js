// La caída del pelo largo, sobre un cuerpo y un pelo sencillos de medidas conocidas.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { caerPelo, cortina, pesoDelPelo } from './pelo.js';

const D = Math.PI / 180, BOCA_ARRIBA = new THREE.Quaternion().setFromEuler(new THREE.Euler(-90 * D, 0, 0));
const DE_LADO = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -108 * D)).multiply(BOCA_ARRIBA); // como en scene.js

/** Una persona de pie (la nuca a 1.5 m) con un cilindro de tronco y un pelo plano que baja `largo` metros por la espalda. */
function persona(largo) {
  const raiz = new THREE.Group(), huesos = ['chest', 'neck', 'head'].map((n, i) => { const h = new THREE.Bone(); h.name = n; h.position.y = [1.2, 0.2, 0.1][i]; return h; });
  huesos[0].add(huesos[1]); huesos[1].add(huesos[2]); raiz.add(huesos[0]); raiz.updateMatrixWorld(true);
  const esqueleto = new THREE.Skeleton(huesos), reposo = Object.fromEntries(huesos.map((h) => [h.name, h.matrixWorld.clone()]));
  const malla = (g, nombre, hueso) => {
    const n = g.attributes.position.count, p = g.attributes.position;
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : hueso(p.getY(i / 4)))), 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4));
    const o = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ name: nombre })); raiz.add(o); o.updateMatrixWorld(true); o.bind(esqueleto); return o;
  };
  const cuerpo = malla(new THREE.CylinderGeometry(0.14, 0.14, 0.6, 48, 40).translate(0, 1.15, 0), 'Ropa_camisa', () => 0);
  const pelo = malla(new THREE.PlaneGeometry(0.2, largo + 0.1, 12, 40).rotateY(Math.PI).translate(0, 1.6 - (largo + 0.1) / 2, -0.15), 'Pelo', (y) => (y > 1.45 ? 2 : 0));
  raiz.quaternion.copy(DE_LADO); raiz.position.set(0, 0.16, 0); raiz.updateMatrixWorld(true); esqueleto.update();
  return { pelo, cuerpo, reposo };
}
const puntos = (o) => Array.from({ length: o.geometry.attributes.position.count }, (_, i) => o.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(o.matrixWorld));

describe('cortina', () => {
  it('cae al piso sin estirarse ni atravesarlo, y lo amarrado no se mueve', () => {
    const A = 5, B = 14, desde = Array.from({ length: A * B * 3 }, (_, j) => { const q = Math.floor(j / 3); return [(q % A) * 0.03, 0.2, Math.floor(q / A) * 0.03][j % 3]; });
    const X = cortina(desde, A, Array.from({ length: A * B }, (_, q) => (q < A ? 1 : 0)), (P, i) => { if (P[i + 1] >= 0.01) return false; P[i + 1] = 0.01; return true; });
    const p = (b, a) => new THREE.Vector3().fromArray(X, (b * A + a) * 3);
    for (let a = 0; a < A; a++) {
      expect(p(0, a).toArray()).toEqual(desde.slice(a * 3, a * 3 + 3));
      let largo = 0; for (let b = 1; b < B; b++) { largo += p(b, a).distanceTo(p(b - 1, a)); expect(p(b, a).y).toBeGreaterThan(0.0099); }
      expect(largo).toBeGreaterThan(0.33); expect(largo).toBeLessThan(0.41); // 39 cm de largo; al alisarse pierde un poco
      expect(p(B - 1, a).y).toBeLessThan(0.02);
    }
  });
});

describe('pelo largo de lado', () => {
  it('cae de la espalda al piso, sin atravesar el tronco ni moverse de la cabeza', () => {
    const { pelo, cuerpo, reposo } = persona(0.45), antes = puntos(pelo);
    const altos = antes.filter((p) => p.y > 0.2).length;
    expect(altos).toBeGreaterThan(100); // sin la clave, la mitad del pelo queda en el aire
    caerPelo(pelo, [cuerpo], reposo, 0.01);
    pelo.updateMorphTargets(); pelo.morphTargetInfluences[pelo.geometry.userData.cae] = 1;
    const ahora = puntos(pelo), de = pelo.geometry.attributes.position;
    for (const [i, p] of ahora.entries()) {
      expect(p.y).toBeGreaterThan(0.0119);
      if (de.getY(i) > 1.53) expect(p.distanceTo(antes[i])).toBeLessThan(1e-6);
      if (de.getY(i) < 1.25) { expect(p.y).toBeLessThan(0.1); expect(Math.hypot(p.x, p.y - 0.16)).toBeGreaterThan(0.13); }
    }
    const N = pelo.geometry.morphAttributes.normal.at(-1), n = pelo.geometry.attributes.normal;
    for (let i = 0; i < n.count; i++) expect(new THREE.Vector3().fromBufferAttribute(n, i).add(new THREE.Vector3().fromBufferAttribute(N, i)).length()).toBeCloseTo(1, 4);
  });
  it('el pelo corto queda igual', () => {
    const { pelo, cuerpo, reposo } = persona(0.12);
    caerPelo(pelo, [cuerpo], reposo, 0.01);
    expect(pelo.geometry.userData.cae).toBeUndefined();
    expect(pelo.geometry.morphAttributes.position).toBeUndefined();
  });
  it('sube a medida que el cuerpo gira: nada boca arriba ni sentada, todo de lado', () => {
    expect(pesoDelPelo(BOCA_ARRIBA)).toBe(0);
    expect(pesoDelPelo(new THREE.Quaternion())).toBe(0);
    expect(pesoDelPelo(DE_LADO)).toBe(1);
    let antes = 0; for (let t = 0; t <= 1; t += 0.05) { const p = pesoDelPelo(BOCA_ARRIBA.clone().slerp(DE_LADO, t)); expect(p).toBeGreaterThanOrEqual(antes); antes = p; }
  });
});
