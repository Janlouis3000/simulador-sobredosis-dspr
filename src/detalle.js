// Detalle fino de la piel y la tela, y color de cine. Solo cambia lo que se ve.
//
// Piel y tela: a la distancia de la vista de la cara, una textura de 2048 px no alcanza para los poros ni para el hilo de
// la camisa, y todo se veía liso como plástico. Aquí el relieve se calcula en la tarjeta gráfica, en metros y sobre el
// cuerpo en reposo (no se mueve al cambiar de posición, igual que las úlceras). De lejos se apaga solo: un poro más
// pequeño que un píxel solo haría que la imagen titile.
//   - Piel: poros y surcos de unos 0.1 mm, y brillo a parches (la grasa de la piel no es pareja).
//   - Ropa: hilos cruzados en dos direcciones (ruido estirado: una trama perfecta hacía franjas en la pantalla), y la pelusa que aclara la orilla de la tela cuando se mira de lado.
// No toca el color de la piel: la cianosis de labios, uñas y dedos se ve igual.
//
// Color (REVELADO): la curva ACES que ya se usaba, con las sombras un poco hacia azul verdoso y las luces un poco
// cálidas, y algo más de separación en los tonos medios. Va dentro de cada material, así que no hay que dibujar la
// escena dos veces ni se pierde el suavizado de bordes. Es suave a propósito: labios morados y pupilas tienen que leerse
// igual que antes.
const RUIDO = `
float dtH(vec3 p) { p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float dtN(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dtH(i), dtH(i + vec3(1, 0, 0)), f.x), mix(dtH(i + vec3(0, 1, 0)), dtH(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(dtH(i + vec3(0, 0, 1)), dtH(i + vec3(1, 0, 1)), f.x), mix(dtH(i + vec3(0, 1, 1)), dtH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
vec3 dtRelieve(vec3 pos, vec3 n, float h, float cara) {
  vec3 dx = dFdx(pos), dy = dFdy(pos), r1 = cross(dy, n), r2 = cross(n, dx);
  float det = dot(dx, r1) * cara;
  return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
}
`;
// dtP: metros por píxel. dtK: cuánto detalle cabe a esta distancia (1 de cerca, 0 de lejos).
const PIEL = {
  aspereza: `
  float dtBr = dtN(dtPos * 95.0) * 0.6 + dtN(dtPos * 260.0) * 0.4;
  roughnessFactor = clamp(roughnessFactor * mix(1.0, 0.74 + 0.5 * dtBr, 0.85), 0.05, 1.0);`,
  normal: `
  float dtK = 1.0 - smoothstep(0.00035, 0.0011, dtP);
  float dtH1 = dtN(dtPos * 1500.0), dtH2 = dtN(dtPos * 620.0 + 7.0);
  normal = dtRelieve(-vViewPosition, normal, (smoothstep(0.1, 0.75, dtH1) * 0.6 + dtH2) * 0.00008 * dtK, faceDirection);`,
  luz: '',
};
const TELA = {
  aspereza: '',
  normal: `
  float dtK = 1.0 - smoothstep(0.0003, 0.0008, dtP);
  float dtT = dtN(dtPos * vec3(1500.0, 420.0, 1500.0)) + dtN(dtPos * vec3(420.0, 1500.0, 420.0));
  normal = dtRelieve(-vViewPosition, normal, dtT * 0.00007 * dtK + dtN(dtPos * 85.0) * 0.0007 * (1.0 - smoothstep(0.002, 0.006, dtP)), faceDirection);`,
  luz: `
  float dtF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
  totalDiffuse *= 1.0 + 0.55 * dtF;`,
};

const poner = (s, a, b) => {
  if (!s.includes(a)) { console.warn('detalle.js: el shader de three cambió, falta ' + a); return s; }
  return s.replace(a, b);
};

/** Agrega el detalle fino a un material. metros: metros por unidad de la geometría (las mallas vienen cuantizadas). */
export function detalleFino(m, tipo, metros) {
  const D = tipo === 'piel' ? PIEL : TELA, antes = m.onBeforeCompile, clave = m.customProgramCacheKey;
  const u = { value: metros };
  m.onBeforeCompile = (sh, r) => {
    antes.call(m, sh, r);
    sh.uniforms.dtMetros = u;
    sh.vertexShader = 'uniform float dtMetros;\nvarying vec3 dtPos;\n' + poner(sh.vertexShader, '#include <begin_vertex>', '#include <begin_vertex>\n  dtPos = position * dtMetros;');
    let f = 'varying vec3 dtPos;\n' + poner(sh.fragmentShader, '#include <common>', '#include <common>\n' + RUIDO);
    f = poner(f, '#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n  float dtP = length(fwidth(dtPos));${D.aspereza}`);
    f = poner(f, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + D.normal);
    if (D.luz) f = poner(f, 'vec3 totalSpecular =', D.luz + '\n  vec3 totalSpecular =');
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `${clave.call(m)}|detalle-${tipo}`;
}

/** Pone la curva de color en CustomToneMapping de three. Llamar antes de compilar el primer material. */
export function ponerRevelado(THREE) {
  const c = THREE.ShaderChunk, a = 'vec3 CustomToneMapping( vec3 color ) { return color; }';
  if (c.tonemapping_pars_fragment.includes('dspr_revelado')) return THREE.CustomToneMapping;
  if (!c.tonemapping_pars_fragment.includes(a)) return THREE.ACESFilmicToneMapping; // three cambió: queda la curva de antes
  c.tonemapping_pars_fragment = c.tonemapping_pars_fragment.replace(a, `
vec3 CustomToneMapping( vec3 color ) { // dspr_revelado
  vec3 c = ACESFilmicToneMapping(color);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c *= mix(vec3(0.93, 1.0, 1.07), vec3(1.0), smoothstep(0.0, 0.22, l));
  c *= mix(vec3(1.0), vec3(1.004, 1.0, 0.988), smoothstep(0.25, 0.9, l));
  return clamp(mix(c, c * c * (3.0 - 2.0 * c), 0.16), 0.0, 1.0);
}`);
  return THREE.CustomToneMapping;
}
