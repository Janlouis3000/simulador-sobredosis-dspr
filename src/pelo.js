// Pelo largo: cae por su peso cuando la persona queda de lado (solo visual).
//
// El pelo sigue a los huesos de la espalda. De pie, sentada y boca arriba está bien, pero de lado quedaba pegado a la espalda,
// en el aire, como una tabla. Aquí se simula una vez por modelo, con la persona ya de lado, una cortina gruesa: unas columnas a
// lo ancho de la espalda y una fila cada 3 cm, que caen al piso sin atravesar el cuerpo. El pelo sigue a la cortina, y el
// resultado se guarda como una clave de forma: después no cuesta nada. scene.js la sube a medida que el cuerpo gira
// (pesoDelPelo). Con el pelo corto no hace nada.
// Ejes, con la persona de lado: la cabeza hacia -z, la espalda hacia -x y el piso hacia -y. Todo en metros.
import { BufferAttribute, Matrix4, Quaternion, Vector3 } from 'three';
import { verticesBase } from './malla.js';

const LARGO = 0.2; // bajo la nuca. Con menos, el pelo no llega a la espalda
const COLUMNAS = 9, FILA = 0.03;
const GRUESO = 0.014; // la mitad del grueso del pelo: lo que la cortina se separa del cuerpo y del piso
const ATADO = 0.09; // en este tramo desde la nuca el mechón se dobla de a poco
const CELDA = 0.015, ESPALDA = /^(neck|head|chest|spine|clavicle_[lr]|sh[LR])/;
const suave = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

/** Cuánto ha caído el pelo (0 a 1), según el giro del cuerpo: 0 boca arriba o sentada, 1 de lado, con el hombro derecho arriba. */
const _derecha = new Vector3();
export const pesoDelPelo = (giro) => suave((_derecha.set(-1, 0, 0).applyQuaternion(giro).y - 0.45) / 0.45);

/**
 * Deja caer una cortina de ancho × filas nudos (x, y, z seguidos). Dinámica basada en posiciones (Müller y otros, 2007): el
 * mechón no se estira, y a lo ancho los mechones se juntan. atado: de 0 a 1, cuánto se queda cada nudo en su lugar
 * (1, fijo: la cabeza). apoyar(X, i) saca del cuerpo y del piso el nudo que empieza en X[i], y dice si lo tocó.
 */
export function cortina(desde, ancho, atado, apoyar, { pasos = 72, vueltas = 6, alisa = 8 } = {}) {
  const X = Float64Array.from(desde), antes = X.slice(), n = X.length / 3, U = [];
  const unir = (p, q, min, max, fuerza) => {
    if (q >= n || atado[p] === 1 && atado[q] === 1) return;
    const l = Math.hypot(X[p * 3] - X[q * 3], X[p * 3 + 1] - X[q * 3 + 1], X[p * 3 + 2] - X[q * 3 + 2]);
    U.push(p * 3, q * 3, l * min, l * max, fuerza * (atado[q] === 1 ? 1 : atado[p] === 1 ? 0 : 0.5), fuerza * (atado[p] === 1 ? 1 : atado[q] === 1 ? 0 : 0.5));
  };
  for (let i = 0; i < n; i++) {
    unir(i, i + ancho, 1, 1, 1); // a lo largo del mechón
    unir(i, i + 2 * ancho, 0.93, 1, 0.35); // que no se quiebre
    if ((i + 1) % ancho) { unir(i, i + 1, 0.6, 1.05, 1); unir(i, i + ancho + 1, 0.6, 1.12, 0.5); unir(i + 1, i + ancho, 0.6, 1.12, 0.5); }
  }
  const E = Float64Array.from(U), G = 9.8 / 1600, EMPUJE = 1.2 / 1600; // 40 pasos por segundo
  for (let paso = 0; paso < pasos; paso++) {
    for (let i = 0; i < n; i++) {
      if (atado[i] === 1) continue;
      for (let j = i * 3; j < i * 3 + 3; j++) { const x = X[j]; X[j] += (x - antes[j]) * 0.93; antes[j] = x; }
      X[i * 3 + 1] -= G;
      if (paso < 17) X[i * 3] -= EMPUJE; // al girar el cuerpo, el pelo se queda atrás
    }
    for (let k = 0; k < vueltas; k++) {
      for (let e = 0; e < E.length; e += 6) {
        const a = E[e], b = E[e + 1], x = X[b] - X[a], y = X[b + 1] - X[a + 1], z = X[b + 2] - X[a + 2], l = Math.sqrt(x * x + y * y + z * z) || 1e-6;
        const s = l < E[e + 2] ? 1 - E[e + 2] / l : l > E[e + 3] ? 1 - E[e + 3] / l : 0; if (!s) continue;
        const wa = s * E[e + 4], wb = s * E[e + 5];
        X[a] += x * wa; X[a + 1] += y * wa; X[a + 2] += z * wa; X[b] -= x * wb; X[b + 1] -= y * wb; X[b + 2] -= z * wb;
      }
      for (let i = 0; i < n; i++) {
        if (atado[i] === 1) continue;
        if (atado[i]) for (let j = i * 3; j < i * 3 + 3; j++) X[j] += (desde[j] - X[j]) * atado[i] / 2;
        if (apoyar(X, i * 3) && k === vueltas - 1) for (let j = i * 3; j < i * 3 + 3; j++) antes[j] += (X[j] - antes[j]) * 0.5; // roce
      }
    }
  }
  // Se alisa: con los pliegues de la cortina, más finos que un mechón, quedaban puntas levantadas y huecos negros.
  for (let k = 0; k < alisa; k++) {
    const Y = X.slice();
    for (let i = 0; i < n; i++) {
      if (atado[i] === 1) continue;
      const v = [i - ancho, i + ancho < n ? i + ancho : -1, i % ancho ? i - 1 : -1, (i + 1) % ancho ? i + 1 : -1].filter((q) => q >= 0);
      for (let j = 0; j < 3; j++) X[i * 3 + j] = (Y[i * 3 + j] + v.reduce((s, q) => s + Y[q * 3 + j], 0) / v.length) / 2;
      apoyar(X, i * 3);
    }
  }
  return X;
}

const huesoDe = ({ skinIndex: si, skinWeight: sw }, i) => { let k = 0; for (let j = 1; j < 4; j++) if (sw.getComponent(i, j) > sw.getComponent(i, k)) k = j; return si.getComponent(i, k); };

// Hasta dónde llega el cuerpo hacia atrás (por altura y largo) y hacia arriba (por ancho y largo), en celdas, en un cubo de
// 1.5 m alrededor de la nuca. Devuelve una función que saca del cuerpo el punto que empieza en X[i] y dice si estaba adentro.
function relieve(cuerpo, centro) {
  const L = Math.ceil(1.5 / CELDA), atras = new Float32Array(L * L).fill(Infinity), arriba = new Float32Array(L * L).fill(-Infinity), v = new Vector3();
  const [cx, cy, cz] = centro.toArray().map((x) => x - 0.75), en = (a, b) => { const p = Math.floor(a / CELDA), q = Math.floor(b / CELDA); return p < 1 || q < 1 || p > L - 2 || q > L - 2 ? -1 : p * L + q; };
  for (const o of cuerpo) {
    if (!/^(Piel|Ropa)/.test(o.material.name)) continue;
    const vale = o.skeleton.bones.map((b) => ESPALDA.test(b.name));
    for (let i = 0, n = verticesBase(o); i < n; i++) {
      if (!vale[huesoDe(o.geometry.attributes, i)]) continue;
      o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
      const p = en(v.y - cy, v.z - cz), q = en(v.x - cx, v.z - cz); // y las celdas de al lado, para que no queden huecos
      for (let a = -L; a <= L; a += L) for (let b = -1; b <= 1; b++) {
        if (p >= 0 && v.x < atras[p + a + b]) atras[p + a + b] = v.x;
        if (q >= 0 && v.y > arriba[q + a + b]) arriba[q + a + b] = v.y;
      }
    }
  }
  return (X, i, margen) => {
    const p = en(X[i + 1] - cy, X[i + 2] - cz), q = en(X[i] - cx, X[i + 2] - cz); if (p < 0 || q < 0) return false;
    const a = X[i] - atras[p] + margen, b = arriba[q] + margen - X[i + 1]; if (!(a > 0 && b > 0)) return false;
    if (a < b * 1.5) X[i] -= a; else X[i + 1] += b;
    return true;
  };
}

/**
 * Agrega al pelo largo la clave de forma de cómo cae, y guarda su número en geometry.userData.cae. La persona tiene que estar
 * ya de lado, con el esqueleto al día. cuerpo: las demás mallas. reposo: la matriz de cada hueso de pie. piso: su altura.
 */
export function caerPelo(o, cuerpo, reposo, piso) {
  const g = o.geometry, { position: pos, normal: nor, skinIndex: si, skinWeight: sw } = g.attributes, n = pos.count;
  if (g.userData.cae !== undefined || !nor || !reposo.head) return;
  const v = new Vector3(), r = new Vector3(), nuca = reposo.head.elements[13], { bones, boneInverses } = o.skeleton;
  // De pie (R): da la columna y la fila de cada punto.
  const dePie = bones.map((b, i) => new Matrix4().multiplyMatrices(reposo[b.name], boneInverses[i]).multiply(o.bindMatrix)), R = new Float32Array(n * 3);
  let izq = Infinity, der = -Infinity, puntas = Infinity;
  for (let i = 0; i < n; i++) {
    r.fromBufferAttribute(pos, i).applyMatrix4(dePie[huesoDe(g.attributes, i)]).toArray(R, i * 3);
    if (r.y < nuca) { izq = Math.min(izq, r.x); der = Math.max(der, r.x); puntas = Math.min(puntas, r.y); }
  }
  if (!(nuca - puntas > LARGO)) return;
  const A = COLUMNAS, alto = nuca + FILA, B = Math.ceil((alto - puntas) / FILA) + 1, dx = (der - izq) / (A - 1), dy = (alto - puntas) / (B - 1);
  // De lado (W): cada nudo es el promedio del pelo que tiene cerca.
  const W = new Float32Array(n * 3), desde = new Float64Array(A * B * 3), peso = new Float64Array(A * B);
  for (let i = 0, base = verticesBase(o); i < n; i++) {
    o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).toArray(W, i * 3);
    const x = (R[i * 3] - izq) / dx, y = (alto - R[i * 3 + 1]) / dy; if (y < -3 || i >= base) continue;
    for (let b = Math.max(0, Math.floor(y) - 1); b <= Math.min(B - 1, Math.floor(y) + 2); b++) for (let a = 0; a < A; a++) {
      const k = Math.exp(-(((a - x) * dx) ** 2 + ((b - y) * dy) ** 2) / (2 * 0.022 ** 2)) + 1e-7, q = b * A + a;
      peso[q] += k; for (let j = 0; j < 3; j++) desde[q * 3 + j] += W[i * 3 + j] * k;
    }
  }
  for (let j = 0; j < desde.length; j++) desde[j] /= peso[Math.floor(j / 3)];
  const bajoNuca = (b) => nuca - alto + b * dy, atado = Array.from(peso, (_, q) => { const f = bajoNuca(Math.floor(q / A)); return f <= 0 ? 1 : 0.5 * (1 - suave(f / ATADO)); });
  const sacar = relieve(cuerpo, v.setFromMatrixPosition(bones.find((b) => b.name === 'neck').matrixWorld)), suelo = piso + GRUESO;
  const X = cortina(desde, A, atado, (P, i) => {
    const toca = sacar(P, i, GRUESO); if (P[i + 1] >= suelo) return toca;
    P[i + 1] = suelo; return true;
  });
  // Cuánto gira cada nudo: el pelo gira con la cortina, no solo se corre. Lo de afuera, que daba a la espalda (-x), en el piso
  // queda hacia arriba.
  const t = new Vector3(), N = new Vector3(), marco = (T, a, b, cae) => {
    const p = (Math.max(0, b - 1) * A + a) * 3, q = (Math.min(B - 1, b + 1) * A + a) * 3;
    t.set(T[q] - T[p], T[q + 1] - T[p + 1], T[q + 2] - T[p + 2]).normalize(); N.set(cae - 1, cae, 0).normalize(); N.addScaledVector(t, -N.dot(t)).normalize();
    return new Matrix4().makeBasis(t, new Vector3().crossVectors(N, t), N);
  };
  const giros = Array.from(peso, (_, q) => {
    const a = q % A, b = Math.floor(q / A), f = bajoNuca(b), cae = f <= 0 ? 0 : 0.9 * suave((desde[q * 3 + 1] - X[q * 3 + 1]) / 0.08) * suave(f / 0.12);
    return new Quaternion().setFromRotationMatrix(marco(X, a, b, cae).multiply(marco(desde, a, b, 0).transpose()));
  });
  // De la cortina a cada punto del pelo, y del mundo a los ejes de la malla: la inversa de lo que hacen sus huesos.
  const huesos = bones.map((b, i) => new Matrix4().multiplyMatrices(b.matrixWorld, boneInverses[i])), fuera = new Matrix4().multiplyMatrices(o.matrixWorld, o.bindMatrixInverse);
  const P = new Float32Array(n * 3), Q = new Float32Array(n * 3), M = new Matrix4(), K = new Matrix4(), I = new Matrix4(), qa = new Quaternion(), qb = new Quaternion(), antes = new Vector3(), ahora = new Vector3();
  for (let i = 0; i < n; i++) {
    if (nuca - R[i * 3 + 1] <= -0.02) continue;
    const x = Math.max(0, Math.min(A - 1.001, (R[i * 3] - izq) / dx)), y = Math.max(0, Math.min(B - 1.001, (alto - R[i * 3 + 1]) / dy)), a = Math.floor(x), b = Math.floor(y), u = x - a, w = y - b, q = b * A + a;
    antes.set(0, 0, 0); ahora.set(0, 0, 0);
    for (const [k, c] of [[q, (1 - u) * (1 - w)], [q + 1, u * (1 - w)], [q + A, (1 - u) * w], [q + A + 1, u * w]]) { antes.addScaledVector(v.fromArray(desde, k * 3), c); ahora.addScaledVector(v.fromArray(X, k * 3), c); }
    qa.slerpQuaternions(giros[q], giros[q + 1], u).slerp(qb.slerpQuaternions(giros[q + A], giros[q + A + 1], u), w);
    M.elements.fill(0);
    for (let j = 0; j < 4; j++) { const s = sw.getComponent(i, j); if (s) { const e = huesos[si.getComponent(i, j)].elements; for (let k = 0; k < 16; k++) M.elements[k] += e[k] * s; } }
    K.multiplyMatrices(fuera, M).multiply(o.bindMatrix).setPosition(0, 0, 0); K.elements[15] = 1; I.copy(K).invert();
    r.fromArray(W, i * 3); v.copy(r).sub(antes).applyQuaternion(qa).add(ahora); v.y = Math.max(piso + 0.002, v.y);
    v.sub(r).applyMatrix4(I).toArray(P, i * 3);
    r.fromBufferAttribute(nor, i); v.copy(r).applyMatrix4(K).applyQuaternion(qa).applyMatrix4(I).normalize().sub(r).toArray(Q, i * 3);
  }
  const ya = g.morphAttributes.position ?? [], nuevo = (x) => new BufferAttribute(x, 3);
  g.morphAttributes.normal = [...(g.morphAttributes.normal ?? ya.map(() => nuevo(new Float32Array(n * 3)))), nuevo(Q)];
  g.morphAttributes.position = [...ya, nuevo(P)]; g.morphTargetsRelative = true;
  g.userData.cae = ya.length;
}
