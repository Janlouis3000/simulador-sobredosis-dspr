// Úlceras en las piernas de la persona del caso 3 (xilazina con fentanilo).
//
// El texto del caso (content.js) dice que "tiene heridas abiertas en las piernas, algo que se ve cuando hay
// xilazina". Los CDC incluyen entre los riesgos de la xilazina las heridas en la piel, que pueden infectarse y
// empeorar rápido ("Xylazine", revisada el 16 de mayo de 2024,
// https://www.cdc.gov/overdose-prevention/about/what-you-should-know-about-xylazine.html). Esto solo cambia lo que
// se ve: el motor, el árbol y los textos no cambian.
//
// Se dibujan en la tarjeta gráfica, con un shader sobre el material de la piel (GLSL dentro de cyanosisShader de
// scene.js), y no con una textura: la piel del personaje mide 2048 px para todo el cuerpo y a la canilla le tocan
// unos 10 px por cm, así que una úlcera de 3 cm saldría borrosa. Calculadas en la tarjeta se ven nítidas a cualquier
// distancia, no pesan nada en la descarga, se adaptan a cualquier tono de piel y solo las lleva el caso 3.
//
// Cómo se ven, según las fotos de referencia que compartió la persona a cargo (se usaron solo como referencia;
// no se copia ninguna imagen):
//  - 'granulacion': úlcera ovalada de bordes irregulares con el fondo rojo, húmedo y granuloso, parches amarillos
//    de fibrina, un borde blanquecino macerado y la piel de alrededor más oscura (marrón violáceo) y enrojecida.
//  - 'escara': placa seca de tejido muerto, de marrón oscuro a negro, con grietas, rodeada de fibrina amarilla y un
//    borde rojo.
//  - 'costra': costra marrón grisácea, algo brillante, con piel fina y pequeñas manchas rojizas alrededor.
//  - 'perforada': heridas pequeñas y redondas, hundidas, con el centro rojo oscuro o marrón (las del antebrazo de
//    la primera foto).

// pierna: L o R. t: posición a lo largo de la canilla (0 = rodilla, 1 = tobillo); la media y el zapato tapan desde
// t ≈ 0.78 y el pantalón corto termina sobre la rodilla. ang: grados alrededor de la pierna desde el frente de la
// canilla (positivo hacia afuera). largo y ancho: tamaño total en metros (el largo va a lo largo de la pierna).
// gira: grados que se gira el óvalo sobre la piel.
export const LESIONES = [
  { pierna: 'L', t: 0.52, ang: 10, largo: 0.046, ancho: 0.032, gira: 12, tipo: 'granulacion' },
  { pierna: 'L', t: 0.24, ang: 38, largo: 0.013, ancho: 0.011, gira: 0, tipo: 'perforada' },
  { pierna: 'L', t: 0.31, ang: 55, largo: 0.009, ancho: 0.008, gira: 0, tipo: 'perforada' },
  { pierna: 'R', t: 0.42, ang: -12, largo: 0.036, ancho: 0.024, gira: -15, tipo: 'escara' },
  { pierna: 'R', t: 0.55, ang: 25, largo: 0.019, ancho: 0.013, gira: 30, tipo: 'costra' },
  { pierna: 'R', t: 0.20, ang: -35, largo: 0.011, ancho: 0.009, gira: 0, tipo: 'perforada' },
];
const TIPOS = { granulacion: 0, escara: 1, costra: 2, perforada: 3 };

// Ubica cada lesión sobre la piel del modelo en reposo, en el espacio de la geometría (el atributo position, antes
// de las claves de forma y del esqueleto): así siguen todas las poses sin calcular nada en cada cuadro.
// piel: la SkinnedMesh del material "Piel". Devuelve { n, centro, eje, normal } (arreglos de Vector4 para el
// shader) o null si el modelo no tiene los huesos de las piernas o no se pudo ubicar ninguna. Una lesión que cae
// donde no hay piel (bajo la media o el pantalón) se salta sin quitar las demás.
export function medirUlceras(THREE, piel, lesiones = LESIONES) {
  // bindMatrix es la del momento de atar el esqueleto. bindMatrixInverse no sirve: en el modo "attached" three la
  // recalcula en cada cuadro con la posición actual de la malla (la persona ya acostada en la escena).
  const sk = piel.skeleton, bindInv = piel.bindMatrix.clone().invert();
  const hueso = (nombre) => {
    const i = sk.bones.findIndex((b) => b.name === nombre);
    if (i < 0) return null;
    // Posición del hueso en reposo, en el espacio de la geometría: bindMatrix⁻¹ · (boneInverse)⁻¹ · origen.
    return new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(sk.boneInverses[i]).invert()).applyMatrix4(bindInv);
  };
  const pos = piel.geometry.attributes.position, v = new THREE.Vector3();
  const centro = [], eje = [], normal = [];
  for (const L of lesiones) {
    const rodilla = hueso('knee' + L.pierna), tobillo = hueso('ankle' + L.pierna);
    if (!rodilla || !tobillo) return null;
    const pie = hueso(L.pierna === 'L' ? 'ball_l' : 'ball_r');
    const largo = rodilla.distanceTo(tobillo), axis = tobillo.clone().sub(rodilla).normalize();
    // Frente de la canilla: hacia los dedos del pie (o +z si no está el hueso), sin la parte a lo largo de la pierna.
    const frente = (pie ? pie.clone().sub(tobillo) : new THREE.Vector3(0, 0, 1));
    frente.addScaledVector(axis, -frente.dot(axis)).normalize();
    // Afuera de cada pierna: hacia +x la izquierda y hacia -x la derecha (la persona mira hacia +z).
    const lado = new THREE.Vector3().crossVectors(axis, frente).normalize();
    if (lado.x * (L.pierna === 'L' ? 1 : -1) < 0) lado.negate();
    const a = THREE.MathUtils.degToRad(L.ang);
    const dir = frente.clone().multiplyScalar(Math.cos(a)).addScaledVector(lado, Math.sin(a));
    const p0 = rodilla.clone().addScaledVector(axis, L.t * largo);
    // Distancia de la piel al eje de la pierna en esa dirección: promedio de los vértices de una franja de 4 cm
    // alrededor de esa altura, pesado por lo cerca que quedan de la dirección. La malla de la pierna es de pocos
    // vértices (unos 16 por vuelta), así que casi nunca hay uno justo en la dirección pedida.
    let sp = 0, sr = 0;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).sub(p0);
      const s = v.dot(axis);
      if (Math.abs(s) > 0.02) continue;
      v.addScaledVector(axis, -s);
      const r = v.length(), cos = v.dot(dir) / r;
      if (!(cos > 0.8)) continue;
      const w = ((cos - 0.8) / 0.2) ** 4 * (1 - Math.abs(s) / 0.02);
      sp += w; sr += w * r;
    }
    if (!sp) continue;
    const c = p0.clone().addScaledVector(dir, sr / sp), n = dir.clone();
    // Eje mayor: a lo largo de la pierna, girado `gira` grados sobre la piel.
    const g = THREE.MathUtils.degToRad(L.gira);
    const e = axis.clone().applyAxisAngle(n, g);
    centro.push(new THREE.Vector4(c.x, c.y, c.z, L.largo / 2));
    eje.push(new THREE.Vector4(e.x, e.y, e.z, L.ancho / 2));
    normal.push(new THREE.Vector4(n.x, n.y, n.z, TIPOS[L.tipo]));
  }
  return centro.length ? { n: centro.length, centro, eje, normal } : null;
}

// Declaraciones del shader de fragmentos. ULC_N es la cantidad de lesiones (un #define, para desenrollar el ciclo).
// Las medidas van en metros, en el espacio de reposo (vReposo). Colores en sRGB, pasados a lineal con ulcLin.
export const ULCERAS_DECL = /* glsl */ `
varying vec3 vReposo;
uniform vec4 uUlcC[ULC_N];
uniform vec4 uUlcA[ULC_N];
uniform vec4 uUlcN[ULC_N];
// Ruido de valores: las ocho esquinas del cubo se calculan juntas, en dos vec4. De a una, este shader tardaba el doble en compilar.
float ulcRuido(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  vec3 a = fract(i * 0.3183099 + 0.1) * 17.0, b = fract((i + 1.0) * 0.3183099 + 0.1) * 17.0;
  vec4 X = vec4(a.x, b.x, a.x, b.x), Y = vec4(a.y, a.y, b.y, b.y), S = X + Y;
  vec4 h = mix(fract(X * Y * a.z * (S + a.z)), fract(X * Y * b.z * (S + b.z)), f.z);
  vec2 g = mix(h.xy, h.zw, f.y); return mix(g.x, g.y, f.x);
}
float ulcFbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * ulcRuido(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s / 0.9375; }
vec3 ulcLin(vec3 c) { return pow(c, vec3(2.2)); }
// Normal con relieve a partir de una altura en metros (Mikkelsen 2010, con las derivadas en pantalla sin normalizar,
// así la altura y la posición están en las mismas unidades).
vec3 ulcRelieve(vec3 pos, vec3 n, vec2 dH, float cara) {
  vec3 dx = dFdx(pos), dy = dFdy(pos);
  vec3 r1 = cross(dy, n), r2 = cross(n, dx);
  float det = dot(dx, r1) * cara;
  vec3 grad = sign(det) * (dH.x * r1 + dH.y * r2);
  return normalize(abs(det) * n - grad);
}
`;

// Cuerpo: después del color de la textura (y de la cianosis). Deja ulcH (altura, m), ulcRough/ulcRM (aspereza y
// cuánto la reemplaza) para los pasos de aspereza y normal.
export const ULCERAS_COLOR = /* glsl */ `
  float ulcH = 0.0, ulcRough = 0.0, ulcRM = 0.0, ulcSeca = 0.0;
  {
    vec3 tinte = vec3(1.0);
    vec3 col = vec3(0.0); float mezcla = 0.0;
    // En cada punto se dibuja solo la lesión más cercana, medida en radios. Con todas dentro del ciclo, el ruido se repetía seis veces
    // en el shader y el caso 3 tardaba dos segundos más en abrir; se ve igual. Fuera del alcance de la mancha de alrededor (3 radios,
    // más el borde irregular) o del otro lado de la pierna no hay ninguna.
    vec4 uC = vec4(0.0), uA = vec4(0.0), uN = vec4(0.0); float cual = -1.0, cerca = 13.0;
    for (int i = 0; i < ULC_N; i++) {
      vec3 e = vReposo - uUlcC[i].xyz; float lejos = dot(e, e) / (uUlcC[i].w * uUlcC[i].w);
      if (lejos < cerca && abs(dot(e, uUlcN[i].xyz)) <= 2.0 * uUlcC[i].w) { cerca = lejos; uC = uUlcC[i]; uA = uUlcA[i]; uN = uUlcN[i]; cual = float(i); }
    }
    if (cual >= 0.0) {
      vec3 d = vReposo - uC.xyz;
      float a = uC.w, b = uA.w;
      vec3 N = uN.xyz, A = uA.xyz, B = cross(N, A);
      vec2 q = vec2(dot(d, A) / a, dot(d, B) / b);
      int tipo = int(uN.w + 0.5);
      vec3 p = vReposo + cual * 0.37;
      // Borde irregular: el radio se deforma con ruido (más en las grandes).
      float r = length(q) + (ulcFbm(p * 55.0) - 0.5) * (tipo == 3 ? 0.3 : 0.6) + (ulcRuido(p * 170.0) - 0.5) * 0.12;
      // Piel de alrededor: más oscura, marrón violácea y a manchas (hiperpigmentación), y enrojecida junto al borde.
      float alcance = tipo == 3 ? 2.0 : 3.0;
      float mancha = 0.45 + 0.55 * ulcFbm(p * 85.0 + 4.0);
      float halo = smoothstep(alcance, 1.0, r) * mancha;
      tinte *= mix(vec3(1.0), vec3(0.55, 0.4, 0.43), halo * (tipo == 3 ? 0.6 : 0.9));
      tinte *= mix(vec3(1.0), vec3(1.0, 0.66, 0.64), smoothstep(1.6, 1.0, r) * 0.6);
      // Piel fina y reseca alrededor de las grandes: escamitas claras de 1 a 2 mm, pocas.
      float escama = smoothstep(0.8, 0.86, ulcRuido(p * 800.0)) * smoothstep(0.45, 0.6, ulcRuido(p * 70.0))
        * smoothstep(2.4, 1.3, r) * step(1.06, r) * (tipo == 3 ? 0.0 : 1.0);
      tinte = mix(tinte, tinte * 1.3, escama * 0.4);
      if (tipo == 2) {
        // Manchitas rojizas alrededor de la costra.
        float pap = smoothstep(0.66, 0.74, ulcRuido(p * 320.0)) * smoothstep(2.1, 1.15, r) * step(1.05, r);
        tinte *= mix(vec3(1.0), vec3(0.8, 0.5, 0.48), pap);
      }
      float dentro = 1.0 - smoothstep(0.88, 0.97, r);
      // Orilla macerada: angosta e interrumpida, no un anillo parejo.
      float orilla = smoothstep(0.8, 0.9, r) * (1.0 - smoothstep(0.93, 1.03, r)) * (0.35 + 0.65 * ulcRuido(p * 120.0));
      vec3 c; float rough, h;
      float g = 0.55 * ulcRuido(p * 420.0) + 0.45 * ulcFbm(p * 160.0), f = ulcFbm(p * 120.0 + 3.0);
      if (tipo == 0) {
        // Granulación roja oscura y húmeda, con parches de fibrina amarillo pálido, más hacia el borde.
        c = mix(ulcLin(vec3(0.27, 0.06, 0.06)), ulcLin(vec3(0.52, 0.14, 0.12)), g);
        float fib = smoothstep(0.58, 0.7, f) * smoothstep(0.1, 0.8, r) * 0.85;
        c = mix(c, mix(ulcLin(vec3(0.56, 0.43, 0.22)), ulcLin(vec3(0.66, 0.53, 0.3)), ulcRuido(p * 300.0)), fib);
        c = mix(c, ulcLin(vec3(0.66, 0.5, 0.46)), orilla * 0.55);
        rough = mix(0.32, 0.5, fib);
        h = -0.0024 * smoothstep(0.98, 0.55, r) + 0.0003 * (g - 0.5) + 0.0004 * orilla;
      } else if (tipo == 1) {
        // Escara: placa seca de tejido muerto, de marrón oscuro a negro, con fibrina y un borde rojo alrededor.
        float rp = r + (ulcFbm(p * 90.0 + 7.0) - 0.5) * 0.3;
        float placa = 1.0 - smoothstep(0.66, 0.78, rp);
        float grieta = (1.0 - smoothstep(0.0, 0.05, abs(ulcRuido(p * 210.0) - 0.5))) * 0.45;
        vec3 esc = mix(ulcLin(vec3(0.055, 0.04, 0.035)), ulcLin(vec3(0.17, 0.105, 0.075)), smoothstep(0.35, 0.75, f));
        esc = mix(esc, ulcLin(vec3(0.2, 0.07, 0.05)), grieta);
        // Alrededor de la placa, fibrina amarillo sucio a parches que deja ver el fondo rojo, y rojo hacia el borde.
        vec3 fibrina = mix(ulcLin(vec3(0.45, 0.33, 0.19)), ulcLin(vec3(0.4, 0.1, 0.09)), smoothstep(0.4, 0.56, ulcFbm(p * 150.0 + 11.0)));
        fibrina = mix(fibrina, ulcLin(vec3(0.42, 0.1, 0.09)), smoothstep(0.74, 0.92, r) * (0.6 + 0.4 * g));
        c = mix(fibrina, esc, placa);
        rough = mix(0.42, 0.8, placa);
        ulcSeca = placa * dentro; // al sol, el brillo de la piel la dejaba gris, como un hueco por el que se veía el piso
        h = 0.0009 * placa + 0.0005 * (f - 0.5) * placa - 0.0007 * grieta * placa - 0.0012 * (1.0 - placa) * dentro;
      } else if (tipo == 2) {
        // Costra marrón grisácea, algo brillante.
        c = mix(ulcLin(vec3(0.22, 0.12, 0.08)), ulcLin(vec3(0.36, 0.21, 0.14)), ulcFbm(p * 240.0));
        c = mix(c, ulcLin(vec3(0.55, 0.3, 0.27)), orilla * 0.6);
        rough = 0.62; ulcSeca = 0.7 * dentro;
        h = 0.0007 * smoothstep(0.98, 0.65, r) + 0.00025 * (f - 0.5);
      } else {
        // Pequeña y hundida: centro rojo oscuro o marrón, con un anillo algo más claro.
        c = mix(ulcLin(vec3(0.2, 0.06, 0.05)), ulcLin(vec3(0.45, 0.2, 0.15)), smoothstep(0.3, 0.9, r) * 0.8 + g * 0.2);
        rough = 0.4;
        h = -0.0016 * smoothstep(1.0, 0.45, r);
      }
      col = c; mezcla = dentro; ulcRough = rough; ulcRM = dentro;
      ulcH = h * max(dentro, orilla);
    }
    diffuseColor.rgb *= tinte;
    diffuseColor.rgb = mix(diffuseColor.rgb, col, mezcla);
  }
`;
