// ================= Mascarilla de barrera =================
// La mascarilla transparente con la que se dan las respiraciones de rescate (así las pidió la persona a cargo). Solo cambia lo
// que se ve. No es un archivo: se arma aquí, ajustada a la cara de cada persona, y no copia ninguna marca.
//
// La punta angosta va en el puente de la nariz y la base, entre el labio de abajo y la barbilla. Tiene tres partes: el borde
// blando, que se aplasta contra la piel y la sigue; la cúpula transparente, con una pestaña donde aprietan los dedos, por la
// que se siguen viendo los labios; y la válvula por donde sopla quien ayuda.
//
// Ejes de la mascarilla: x hacia la izquierda de la persona, y hacia la frente y z hacia afuera de la cara. t es el ángulo
// alrededor del borde: 0 en el puente de la nariz, 90 grados del lado izquierdo de la persona y 180 junto a la barbilla.
import * as THREE from 'three';
import { plasticoClaro, solido, translucida } from './detalle.js';

const VUELTA = 56, RADIO = 0.008; // puntos alrededor del borde y su grueso (m)
const APLASTA = 0.0025; // lo que se hunde el borde donde la cara sobresale más (m)
const CUPULA = 0.031; // de la pestaña a la boca de la cúpula (m); la nariz sobresale unos 2 cm menos
const BOCA = 0.0108; // radio de la salida de la cúpula, donde encaja la válvula (m)
const contorno = (t, H) => [1.05 * H * Math.sin(t) * (1 - 0.3 * Math.cos(t)), H * Math.cos(t)];
// Corte del borde, en ángulos (0, hacia afuera; 90, arriba, bajo la pestaña; -90, contra la piel).
const CORTE = [90, 135, 180, -140, -90, -40, 0, 45];
// Corte de la cúpula: [hacia afuera del borde, sobre la pestaña] en metros. Lo que sigue sube en curva hasta la salida.
const PESTANA = [[0.0072, 0], [0.0077, 0.0007], [0.0071, 0.0014], [0.0015, 0.0014], [-0.005, 0.0015], [-0.0066, 0.0024]], SUBE = 9;
// Válvula: [radio, altura] desde la salida de la cúpula, en metros.
const VALVULA = [[0.0113, -0.001], [0.0122, 0.0005], [0.0122, 0.0045], [0.0158, 0.006], [0.0166, 0.0072], [0.0166, 0.0128], [0.0158, 0.014], [0.0112, 0.0146], [0.0106, 0.0158], [0.0104, 0.0278], [0.0098, 0.0288], [0.0086, 0.0284], [0.0081, 0.027], [0.0078, 0.02], [0, 0.0195]];

/**
 * Ajusta la mascarilla a una cara. S: la superficie (crearSuperficie, manos.js); solo: cuál de sus partes es la piel. arriba y
 * abajo: el puente de la nariz y el pliegue bajo el labio, sobre la piel; frente: hacia dónde mira la cara (todo en el mundo).
 * Devuelve su lugar (matriz), las mallas en los ejes de la mascarilla y su superficie, para apoyar los dedos.
 */
export function ajustarMascarilla(S, solo, { arriba, abajo, frente }) {
  const Y = arriba.clone().sub(abajo), H = Y.length() / 2; Y.normalize();
  const Z = frente.clone().addScaledVector(Y, -frente.dot(Y)).normalize(), X = new THREE.Vector3().crossVectors(Y, Z);
  const O = arriba.clone().add(abajo).multiplyScalar(0.5), lugar = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(O), va = Z.clone().negate(), p = new THREE.Vector3(), n = new THREE.Vector3();
  // Altura de la piel bajo un punto: lo primero que toca un rayo que baja hacia la cara.
  const alto = (x, y) => { const l = S.rayo(p.set(x, y, 0.12).applyMatrix4(lugar), va, 0.2, solo); return Number.isFinite(l) ? 0.12 - l : null; };

  // Contorno, hacia dónde queda afuera en cada punto y altura de la piel en tres franjas del borde.
  const borde = [];
  for (let i = 0; i < VUELTA; i++) {
    const t = i / VUELTA * 2 * Math.PI, [x, y] = contorno(t, H), [ax, ay] = contorno(t - 0.01, H), [bx, by] = contorno(t + 0.01, H), l = Math.hypot(bx - ax, by - ay);
    const fx = (ay - by) / l, fy = (bx - ax) / l, pieles = [-0.7, 0, 0.7].map((k) => alto(x + fx * k * RADIO, y + fy * k * RADIO));
    borde.push({ t, x, y, fx, fy, piel: pieles.map((z, k) => z ?? pieles[1] ?? pieles[2 - k] ?? -0.02) });
  }
  // La parte dura no se dobla: su orilla es una curva suave (la media, la inclinación y cuánto bajan las mejillas). Lo que falta
  // hasta la piel lo rellena el borde blando.
  const suma = (f) => borde.reduce((s, b) => s + b.piel[1] * f(b.t), 0) / VUELTA, a = [suma(() => 1), 2 * suma((t) => Math.cos(t)), 2 * suma((t) => Math.cos(2 * t)), 2 * suma((t) => Math.cos(3 * t))];
  const curva = (t) => a[0] + a[1] * Math.cos(t) + a[2] * Math.cos(2 * t) + a[3] * Math.cos(3 * t);
  const sube = Math.max(...borde.map((b) => b.piel[1] - curva(b.t))) - APLASTA;
  for (const b of borde) b.z = curva(b.t) + sube + 2 * RADIO; // altura de la pestaña
  const boca = [0, -0.06 * H, (borde[0].z + borde[VUELTA / 2].z) / 2 + CUPULA];

  // Una malla que da la vuelta: por cada punto del contorno, una fila de puntos (el corte). cerrada: el corte también da la vuelta.
  const malla = (cortes, cerrada) => {
    const m = cortes[0].length, P = new Float32Array(VUELTA * m * 3), T = [];
    cortes.forEach((c, i) => c.forEach((q, j) => P.set(q, (i * m + j) * 3)));
    for (let i = 0; i < VUELTA; i++) for (let j = 0; j < (cerrada ? m : m - 1); j++) { const s = ((i + 1) % VUELTA) * m, k = (j + 1) % m, b = i * m; T.push(b + j, b + k, s + j, s + j, b + k, s + k); }
    return { P, T, m };
  };
  const blando = malla(borde.map(({ x, y, fx, fy, z, piel }) => CORTE.map((g) => {
    const r = Math.cos(g * Math.PI / 180), s = Math.sin(g * Math.PI / 180), medio = (z + piel[1]) / 2;
    const abajo = piel[1] + (r > 0 ? piel[2] - piel[1] : piel[1] - piel[0]) * Math.max(-1, Math.min(1, r / 0.7)) - 0.0002;
    return [x + fx * r * RADIO, y + fy * r * RADIO, s >= 0 ? medio + (z - medio) * s : medio + (abajo - medio) * Math.sqrt(-s)];
  })), true);
  // Donde la piel se mete en el borde (los lados de la nariz), el borde cede.
  for (let i = 0; i < blando.P.length; i += 3) {
    p.fromArray(blando.P, i).applyMatrix4(lugar);
    const d = S.distancia(p.x, p.y, p.z, 0.01, solo);
    if (d < -0.0002) { p.addScaledVector(S.normal(n), -0.0002 - d); p.sub(O); blando.P[i] = p.dot(X); blando.P[i + 1] = p.dot(Y); blando.P[i + 2] = p.dot(Z); }
  }
  const dura = malla(borde.map(({ t, x, y, fx, fy, z }) => {
    const c = PESTANA.map(([r, h]) => [x + fx * r, y + fy * r, z + h]), [ix, iy, iz] = c[c.length - 1], bx = boca[0] + BOCA * Math.sin(t), by = boca[1] + BOCA * Math.cos(t);
    for (let k = 1; k <= SUBE; k++) { const g = k / SUBE * Math.PI / 2, f = 0.55 * (1 - Math.cos(g)) + 0.45 * k / SUBE; c.push([ix + (bx - ix) * f, iy + (by - iy) * f, iz + (boca[2] - iz) * Math.sin(g)]); }
    c.push([bx, by, boca[2] + 0.004]);
    return c;
  }), false);

  // La superficie donde se apoyan los dedos: las dos mallas juntas, en el mundo.
  const nb = blando.P.length / 3, nt = nb + dura.P.length / 3, v = new Float32Array(nt * 3), tri = new Int32Array([...blando.T, ...dura.T.map((i) => i + nb)]), orilla = new Uint8Array(tri.length);
  for (let i = 0; i < nt; i++) p.fromArray(i < nb ? blando.P : dura.P, (i < nb ? i : i - nb) * 3).applyMatrix4(lugar).toArray(v, i * 3);
  return { H, lugar, borde, boca, blando, dura, zona: { n: nt, tri, junta: Int32Array.from({ length: nt }, (_, i) => i), orilla }, v };
}

/** Un punto de la pestaña, donde se apoya una yema: el ángulo t (grados) y a cuánto de su centro. En los ejes de la mascarilla. */
export function enPestana(A, grados, fuera = 0.002, out = new THREE.Vector3()) {
  const x = ((grados / 360 % 1) + 1) % 1 * VUELTA, i = Math.floor(x), f = x - i, a = A.borde[i], b = A.borde[(i + 1) % VUELTA], m = (k) => a[k] + (b[k] - a[k]) * f;
  return out.set(m('x') + m('fx') * fuera, m('y') + m('fy') * fuera, m('z') + 0.0014);
}

/** La mascarilla para la escena. poner(ajuste): la forma para una cara; ver(x): cuánto se ve, de 0 a 1. */
export function crearMascarilla() {
  const raiz = new THREE.Group(), geo = () => new THREE.BufferGeometry(); raiz.name = 'mascarilla'; raiz.visible = false; raiz.matrixAutoUpdate = false;
  const blando = new THREE.Mesh(geo(), new THREE.MeshStandardMaterial({ name: 'Borde', color: '#cfd6d8', roughness: 0.38, metalness: 0 }));
  const dura = new THREE.Mesh(geo(), new THREE.MeshStandardMaterial({ name: 'Plastico', color: '#f3f6f7', roughness: 0.14, metalness: 0, envMapIntensity: 1.3 }));
  const valvula = new THREE.Group(), torno = (perfil, color, extra) => { const o = new THREE.Mesh(new THREE.LatheGeometry(perfil.map((q) => new THREE.Vector2(...q)), 28).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color, roughness: 0.34, metalness: 0, ...extra })); valvula.add(o); return o; };
  torno(VALVULA, '#e9eced', { name: 'Valvula' }); torno([[0.0166, 0.0086], [0.0171, 0.009], [0.0171, 0.011], [0.0166, 0.0114]], '#8acff3', { name: 'Aro' });
  translucida(blando.material); plasticoClaro(dura.material);
  blando.renderOrder = 1; dura.renderOrder = 1.5; raiz.add(blando, dura, valvula);
  const solidas = [...valvula.children]; for (const o of solidas) translucida(o.material);
  const todas = [blando, dura, ...solidas];
  for (const o of todas) { o.frustumCulled = false; o.castShadow = o !== dura; o.receiveShadow = o !== dura; }
  return {
    raiz, mallas: todas,
    poner(A) {
      for (const [o, m] of [[blando, A.blando], [dura, A.dura]]) {
        o.geometry.dispose(); o.geometry = geo(); o.geometry.setAttribute('position', new THREE.BufferAttribute(m.P, 3)); o.geometry.setIndex(m.T); o.geometry.computeVertexNormals();
      }
      valvula.position.fromArray(A.boca);
    },
    /** La lleva una mano: donde queda en los ejes de ella (enMano). */
    con(mano, enMano) { mano.updateMatrix(); raiz.matrix.multiplyMatrices(mano.matrix, enMano); raiz.matrixWorldNeedsUpdate = true; return this; },
    ver(x) {
      raiz.visible = x > 0.01; dura.material.opacity = x;
      blando.material.opacity = 0.5 * x; // el borde deja ver la piel
      for (const o of solidas) { o.material.opacity = x; solido(o.material, x >= 1); }
      for (const o of todas) o.castShadow = o !== dura && x > 0.5;
    },
  };
}
