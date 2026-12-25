// Peso del cuerpo sobre el piso (solo visual).
//
// Un cuerpo acostado se aplana donde se apoya: la espalda, las nalgas, los brazos y la ropa se extienden contra el piso.
// La malla es rígida: tocaba en unos pocos puntos y debajo de la cintura, los codos y las rodillas quedaba un hueco por
// el que se veía el piso. Aquí, en la tarjeta gráfica, lo que mira hacia abajo y está a menos de ALTO del piso baja hasta
// apoyarse. Depende solo de la altura, así que sirve para todas las posiciones y para los cambios entre ellas, sin
// ajustes por personaje. Los costados (que no miran hacia abajo) no se mueven: la silueta es la misma.
// Los brazos y las manos ceden menos: son delgados, y con la misma altura un antebrazo levantado se veía cortado por debajo.
// Las orejas no ceden: aplanadas, su borde quedaba arrugado y de lado se veía detrás de la mandíbula.
import { BufferAttribute, Vector3 } from 'three';
import { enOreja } from './malla.js';

const ALTO = 0.085, ALTO_BRAZO = 0.036; // m

/**
 * Hasta qué altura cede cada vértice (atributo apAlto), según cuánto lo mueven los huesos de los brazos. media (opcional):
 * altura de la media o la caña del zapato con el cuerpo de pie, en reposo. La piel que queda dentro no cede, porque el
 * zapato tampoco: si no, la pantorrilla del caso 3 asomaba por debajo de la media.
 */
export function marcarApoyo(malla, media = null) {
  const g = malla.geometry; if (g.attributes.apAlto) return;
  const { skinIndex: si, skinWeight: sw, uv } = g.attributes, piel = malla.material.name === 'Piel', out = new Float32Array(si.count), v = new Vector3();
  const brazo = malla.skeleton.bones.map((b) => /^(el[LR]|hand_|thumb|index|middle|ring|pinky)/.test(b.name) ? 1 : 0);
  for (let i = 0; i < si.count; i++) {
    let w = 0; for (let j = 0; j < 4; j++) w += sw.getComponent(i, j) * brazo[si.getComponent(i, j)];
    out[i] = ALTO + (ALTO_BRAZO - ALTO) * Math.min(1, w);
    if (piel) out[i] = Math.max(0.001, out[i] * Math.min(1, Math.max(0, enOreja(uv.getX(i), uv.getY(i)) - 1) / 0.5));
    if (media !== null) {
      const y = malla.getVertexPosition(i, v).applyMatrix4(malla.matrixWorld).y;
      out[i] = Math.max(0.001, out[i] * Math.min(1, Math.max(0, (y - media) / 0.04)));
    }
  }
  g.setAttribute('apAlto', new BufferAttribute(out, 1));
}

export function apoyarMaterial(m) {
  const antes = m.onBeforeCompile, clave = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => {
    antes.call(m, sh, r);
    const a = '#include <skinning_vertex>';
    if (!sh.vertexShader.includes(a)) { console.warn('apoyo.js: el shader de three cambió'); return; }
    sh.vertexShader = 'attribute float apAlto;\n' + sh.vertexShader.replace(a, /* glsl */`${a}
  #ifdef USE_SKINNING
  {
    float apY = ( modelMatrix * vec4( transformed, 1.0 ) ).y;
    if ( apY < apAlto ) {
      float apB = smoothstep( 0.05, 0.75, - inverseTransformDirection( normalize( transformedNormal ), viewMatrix ).y );
      float apK = max( apY, 0.0 ) / apAlto;
      float apD = ( apAlto * pow( apK, 2.4 ) - max( apY, 0.0 ) ) * apB;
      vec3 apX = modelMatrix[ 0 ].xyz;
      transformed += ( vec3( 0.0, apD, 0.0 ) * mat3( modelMatrix ) ) / dot( apX, apX );
    }
  }
  #endif`);
  };
  m.customProgramCacheKey = () => `${clave.call(m)}|apoyo`;
}
