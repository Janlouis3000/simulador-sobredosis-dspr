// Posproceso en tiempo real de la escena 3D. Va en cada cuadro, sobre lo que se está jugando; no hay nada grabado.
//
// La escena se dibuja primero en una textura con luz lineal (las luces fuertes no se cortan en blanco) y suavizado de
// bordes, y de ahí salen:
//   1. Oclusión: lo que queda metido entre dos superficies (el cuello en la camisa, el brazo contra el costado, la mano
//      en el piso) recibe menos luz. Se calcula con la profundidad, a media resolución, y se suaviza sin cruzar bordes.
//   2. Profundidad de campo: solo se desenfoca el fondo, nunca la persona ni nada que esté delante de ella. Los signos
//      (labios, pupilas, abdomen) y las acciones siempre quedan nítidos.
//   3. Brillo: un halo tenue en lo que de verdad brilla (la ventana, la lámpara).
//   4. Rayo de luz: el sol de la ventana en el aire del cuarto (iluminacion.js). Es muy poco, más tenue cerca del piso, y se
//      apaga al acercar la cámara: entre el ojo y la cara o el abdomen no hay bruma.
//   5. Revelado: viñeta suave, la misma curva de color de los materiales (detalle.js) y un tramado de menos de un nivel de
//      color, para que los degradados no se vean a franjas.
// A propósito no hay desenfoque de movimiento ni destellos de lente: taparían lo que la persona tiene que evaluar.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { SOL_GLSL, VENTANA } from './iluminacion.js';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const PROF = /* glsl */`
  uniform sampler2D tProf; uniform vec2 uCerca; // near y far
  float lejos( vec2 uv ) { float z = textureLod( tProf, uv, 0.0 ).x; return uCerca.x * uCerca.y / ( uCerca.y - z * ( uCerca.y - uCerca.x ) ); }
`;
// La oclusión se guarda con la profundidad de su punto (1/z en 16 bits, más fina de cerca): los pases que la suavizan y la
// usan leen una textura en vez de dos.
const PARES = /* glsl */`
  vec2 guarda( float z ) { float v = clamp( 0.05 / z, 0.0, 1.0 ) * 255.0; return vec2( floor( v ) / 255.0, fract( v ) ); }
  float saca( vec2 g ) { return 0.05 / max( g.x + g.y / 255.0, 1e-6 ); }
`;
const pase = (uniforms, fragmentShader, extra) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
const u = (value) => ({ value });

export function crearPosproceso(R, { muestras = 4 } = {}) {
  const media = { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false };
  const escena = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: muestras, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
  const sinHDR = { type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: false };
  const ocl = new THREE.WebGLRenderTarget(4, 4, sinHDR), oclB = ocl.clone();
  const fondo = new THREE.WebGLRenderTarget(4, 4, media), fondoB = fondo.clone();
  const brilloA = new THREE.WebGLRenderTarget(4, 4, media), brilloB = brilloA.clone();

  const comunes = { tProf: u(escena.depthTexture), uCerca: u(new THREE.Vector2(0.05, 30)) };
  const uTan = u(new THREE.Vector2()), uPaso = u(new THREE.Vector2()), uFoco = u(new THREE.Vector2(3, 0));

  // Oclusión: 12 muestras en espiral alrededor de cada punto (estimador de "Scalable Ambient Obscurance", McGuire 2012).
  // El radio crece con la distancia: de lejos cuenta el cuerpo contra el piso (17 cm); de cerca, los dedos y los pliegues
  // (3 a 5 cm). Con el mismo radio en la vista de la cara, los ojos, el cuello y las yemas de los dedos quedaban tiznados.
  const mOcl = pase({ ...comunes, uTan, uPaso }, /* glsl */`
    varying vec2 vUv; uniform vec2 uTan, uPaso; ${PROF} ${PARES}
    vec3 punto( vec2 uv ) { float z = lejos( uv ); return vec3( ( uv * 2.0 - 1.0 ) * uTan * z, - z ); }
    void main() {
      vec3 p = punto( vUv );
      vec2 g = guarda( - p.z );
      if ( - p.z > 12.0 ) { gl_FragColor = vec4( 1.0, g, 1.0 ); return; }
      // Normal con el vecino más parecido de cada lado, para no inventar bordes redondeados.
      vec3 a = punto( vUv + vec2( uPaso.x, 0.0 ) ) - p, b = p - punto( vUv - vec2( uPaso.x, 0.0 ) );
      vec3 c = punto( vUv + vec2( 0.0, uPaso.y ) ) - p, d = p - punto( vUv - vec2( 0.0, uPaso.y ) );
      vec3 n = normalize( cross( abs( a.z ) < abs( b.z ) ? a : b, abs( c.z ) < abs( d.z ) ? c : d ) );
      float R = clamp( - 0.085 * p.z, 0.025, 0.17 ), R2 = R * R;
      vec2 r = R / ( uTan * - p.z ) * 0.5;
      // El giro se repite cada 4 × 4 puntos y el suavizado promedia justo 4 × 4: no queda grano.
      vec2 b4 = mod( floor( gl_FragCoord.xy ), 4.0 ); float giro = mod( b4.x * 5.0 + b4.y * 4.0 + b4.x * b4.y * 2.0, 16.0 ) / 16.0 * 6.2832;
      float s = 0.0;
      for ( int i = 0; i < 12; i ++ ) {
        float k = ( float( i ) + 0.5 ) / 12.0, t = giro + float( i ) * 2.3999632;
        vec3 v = punto( vUv + vec2( cos( t ), sin( t ) ) * r * k ) - p;
        float vv = dot( v, v ), f = max( 1.0 - vv / R2, 0.0 );
        s += f * f * f * max( ( dot( v, n ) - 0.02 * R + 0.0015 * p.z ) / ( vv + 0.014 * R2 ), 0.0 );
      }
      gl_FragColor = vec4( max( 0.2, 1.0 - s * R * 0.105 ), g, 1.0 );
    }`);
  const mSuave = pase({ t: u(null), uPaso: u(new THREE.Vector2()), uEje: u(new THREE.Vector2()) }, /* glsl */`
    varying vec2 vUv; uniform sampler2D t; uniform vec2 uPaso, uEje; ${PARES}
    void main() {
      vec3 c = textureLod( t, vUv, 0.0 ).rgb;
      float z = saca( c.gb ), s = c.r, total = 1.0;
      for ( int i = - 2; i <= 2; i ++ ) {
        if ( i == 0 ) continue;
        vec3 q = textureLod( t, vUv + uEje * uPaso * float( i ), 0.0 ).rgb;
        float w = ( abs( i ) == 2 ? 0.5 : 1.0 ) * max( 0.0, 1.0 - abs( saca( q.gb ) - z ) / ( 0.03 * z ) );
        s += q.r * w; total += w;
      }
      gl_FragColor = vec4( s / total, c.gb, 1.0 );
    }`);

  // Cuánto se desenfoca un punto: nada hasta uFoco.x metros de la cámara, y sube hasta uFoco.y más atrás.
  const CDC = 'uniform vec2 uFoco; float cdc( float z ) { return uFoco.y > 0.0 ? smoothstep( 0.0, 1.0, ( z - uFoco.x ) / uFoco.y ) : 0.0; }';
  // Color del fondo multiplicado por su desenfoque: así la persona (desenfoque 0) nunca mancha el fondo.
  const mFondo = pase({ ...comunes, uFoco, t: u(escena.texture) }, `varying vec2 vUv; uniform sampler2D t; ${PROF} ${CDC}
    void main() { float k = cdc( lejos( vUv ) ); gl_FragColor = vec4( min( textureLod( t, vUv, 0.0 ).rgb, vec3( 6.0 ) ) * k, k ); }`);
  const mLente = pase({ t: u(fondo.texture), uPaso: u(new THREE.Vector2()) }, /* glsl */`
    varying vec2 vUv; uniform sampler2D t; uniform vec2 uPaso;
    void main() {
      vec4 s = textureLod( t, vUv, 0.0 );
      float r = max( s.a, 0.0 );
      if ( r == 0.0 ) { gl_FragColor = s; return; } // la persona y lo que está delante: nítido, no hay nada que sumar
      for ( int i = 1; i < 22; i ++ ) {
        float k = sqrt( float( i ) / 22.0 ), g = float( i ) * 2.3999632;
        s += textureLod( t, vUv + vec2( cos( g ), sin( g ) ) * k * r * uPaso, 0.0 );
      }
      gl_FragColor = s;
    }`);
  const mBrillo = pase({ t: u(null), uPaso: u(new THREE.Vector2()), uCorte: u(0) }, /* glsl */`
    varying vec2 vUv; uniform sampler2D t; uniform vec2 uPaso; uniform float uCorte;
    void main() {
      vec3 s = vec3( 0.0 ); float total = 0.0;
      for ( int i = - 5; i <= 5; i ++ ) {
        float w = exp( - float( i * i ) / 9.0 ); vec3 c = min( textureLod( t, vUv + uPaso * float( i ), 0.0 ).rgb, vec3( 8.0 ) );
        s += ( uCorte > 0.0 ? c * smoothstep( uCorte, uCorte * 1.8, max( c.r, max( c.g, c.b ) ) ) : c ) * w; total += w;
      }
      gl_FragColor = vec4( s / total, 1.0 );
    }`);
  const mFinal = pase({ ...comunes, uFoco, tEscena: u(escena.texture), tOcl: u(ocl.texture), tFondo: u(fondoB.texture), tBrillo: u(brilloA.texture),
    uPaso, uUsa: u(new THREE.Vector3()), toneMappingExposure: u(1), ventana: u(VENTANA), uTan, uOjo: u(new THREE.Vector3()), uGiro: u(new THREE.Matrix3()),
    uSol: u(new THREE.Vector3()), uHaz: u(new THREE.Vector3()) }, /* glsl */`
    varying vec2 vUv; uniform sampler2D tEscena, tOcl, tFondo, tBrillo; uniform vec3 uUsa, uOjo, uSol, uHaz; uniform vec2 uPaso, uTan; uniform mat3 uGiro; ${PROF} ${PARES} ${CDC} ${SOL_GLSL}
    #include <tonemapping_pars_fragment>
    // Cuánto aire con sol cruza la mirada. El haz de la ventana es un prisma: se calcula dónde entra y dónde sale la mirada y
    // se suman seis puntos en medio. No hay ruido ni franjas, porque no se camina a ciegas por el cuarto.
    float haz( vec3 d, float z ) {
      vec2 p = enVentana( vec4( uOjo, 1.0 ) ), v = enVentana( vec4( d, 0.0 ) );
      v = mix( v, vec2( 1e-4 ), lessThan( abs( v ), vec2( 1e-4 ) ) );
      vec2 h = ventana.m.xy + 0.05, t0 = ( - h * sign( v ) - p ) / v, t1 = ( h * sign( v ) - p ) / v;
      float a = max( max( t0.x, t0.y ), 0.0 ), b = min( min( t1.x, t1.y ), z ), s = 0.0;
      if ( b <= a ) return 0.0;
      for ( int i = 0; i < 6; i ++ ) {
        float t = mix( a, b, ( float( i ) + 0.5 ) / 6.0 );
        vec2 k = 1.0 - smoothstep( ventana.m.xy - 0.05, ventana.m.xy + 0.05, abs( p + v * t ) );
        s += k.x * k.y * mix( 0.3, 1.0, clamp( ( uOjo.y + d.y * t ) / 2.0, 0.0, 1.0 ) );
      }
      float r = length( d );
      return s / 6.0 * ( b - a ) * r / pow( 1.2025 - 0.9 * dot( d / r, uSol ), 1.5 ); // se ve más mirando hacia la ventana
    }
    // La oclusión está a media resolución: se toman los cuatro puntos vecinos y cuentan los que están a la misma distancia.
    // Con la interpolación normal, la sombra del piso se metía en la orilla de los dedos y quedaba dentada.
    float oclusion( float z ) {
      vec2 q = vUv / uPaso - 0.5, f = fract( q ), b = ( floor( q ) + 0.5 ) * uPaso; float s = 0.0, total = 0.0;
      for ( int i = 0; i < 4; i ++ ) {
        vec2 e = vec2( i & 1, i >> 1 ), p = b + e * uPaso, k = mix( 1.0 - f, f, e );
        vec3 v = textureLod( tOcl, p, 0.0 ).rgb;
        float w = ( k.x * k.y + 0.02 ) / ( 0.002 + abs( saca( v.gb ) - z ) / z );
        s += v.r * w; total += w;
      }
      return s / total;
    }
    void main() {
      vec4 t = textureLod( tEscena, vUv, 0.0 ); vec3 c = t.rgb; float z = lejos( vUv ), zf = z, ve = 1.0;
      // Donde una manga se desvanece (alfa entre 1 y 2, ver desvanecer en detalle.js) se ve en parte lo que tiene detrás:
      // ve, cuánto se ve la manga; zf, a qué distancia está el fondo, lo más lejano a 7 cm a la redonda.
      if ( t.a > 1.005 && t.a < 1.995 ) {
        ve = t.a - 1.0;
        for ( int i = 0; i < 8; i ++ ) { float g = float( i ) * 0.7854; zf = max( zf, lejos( vUv + vec2( cos( g ), sin( g ) ) * 0.035 / ( uTan * z ) ) ); }
      }
      if ( uUsa.x > 0.0 ) {
        // Rebotes (Jimenez y otros, 2016): en una superficie clara la sombra del rincón no es gris, es de su color.
        float o = mix( 1.0, oclusion( z ), uUsa.x * ve );
        vec3 al = clamp( c, 0.0, 0.9 ), a = 2.0404 * al - 0.3324, b = - 4.7951 * al + 0.6417, d = 2.7552 * al + 0.6903;
        c *= max( vec3( o ), ( ( o * a + b ) * o + d ) * o );
      }
      if ( uUsa.y > 0.0 ) {
        vec4 f = textureLod( tFondo, vUv, 0.0 );
        c = mix( c, f.rgb / max( f.a, 1e-3 ), smoothstep( 0.02, 0.25, mix( cdc( zf ), cdc( z ), ve ) ) * step( 1e-3, f.a ) );
      }
      c += textureLod( tBrillo, vUv, 0.0 ).rgb * uUsa.z;
      vec2 e = vUv * 2.0 - 1.0;
      if ( uHaz.r > 0.0 ) {
        vec3 d = uGiro * vec3( e * uTan, - 1.0 ); float h = haz( d, min( z, 9.0 ) );
        if ( ve < 1.0 ) h = mix( haz( d, min( zf, 9.0 ) ), h, ve );
        c += uHaz * h;
      }
      e.y *= uTan.y / uTan.x; float vin = 1.0 + 0.2 * dot( e, e ); c /= vin * vin;
      c = sRGBTransferOETF( vec4( CustomToneMapping( c ), 1.0 ) ).rgb; // la exposición la multiplica la curva
      float n = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
      gl_FragColor = vec4( c + ( n - 0.5 ) / 255.0, 1.0 );
    }`);

  const quad = new FullScreenQuad(mFinal);
  const pasar = (m, destino) => { quad.material = m; R.setRenderTarget(destino); quad.render(R); };
  const tam = new THREE.Vector2();
  let ancho = 0, alto = 0;
  function medir() {
    R.getDrawingBufferSize(tam);
    if (tam.x === ancho && tam.y === alto) return;
    ancho = tam.x; alto = tam.y;
    const w2 = Math.max(1, ancho >> 1), h2 = Math.max(1, alto >> 1), w4 = Math.max(1, ancho >> 2), h4 = Math.max(1, alto >> 2);
    escena.setSize(ancho, alto);
    for (const t of [ocl, oclB, fondo, fondoB]) t.setSize(w2, h2);
    for (const t of [brilloA, brilloB]) t.setSize(w4, h4);
    uPaso.value.set(1 / w2, 1 / h2); mSuave.uniforms.uPaso.value.set(1 / w2, 1 / h2);
    mLente.uniforms.uPaso.value.set(0.011 * alto / ancho, 0.011); // radio del desenfoque: 1.1 % del alto
  }

  return {
    destino: escena,
    /** nivel: el de calidad.js. foco: metros de la cámara a lo que se mira (0 = sin profundidad de campo). haz: { sol: hacia
     *  la luz, color } del rayo de luz, o null. */
    dibujar(scene, cam, { nivel, foco = 0, luzFuera = 0.12, haz = null }) {
      medir();
      comunes.uCerca.value.set(cam.near, cam.far);
      const ty = Math.tan(cam.fov * Math.PI / 360); uTan.value.set(ty * cam.aspect, ty);
      R.setRenderTarget(escena); R.render(scene, cam);
      const conOcl = nivel.oclusion, conFondo = nivel.profundidad && foco > 0;
      if (conOcl) {
        pasar(mOcl, ocl);
        mSuave.uniforms.t.value = ocl.texture; mSuave.uniforms.uEje.value.set(1, 0); pasar(mSuave, oclB);
        mSuave.uniforms.t.value = oclB.texture; mSuave.uniforms.uEje.value.set(0, 1); pasar(mSuave, ocl);
      }
      if (conFondo) {
        uFoco.value.set(foco + Math.max(0.35, foco * 0.4), Math.max(1.2, foco * 1.5)); // la persona entera queda nítida
        pasar(mFondo, fondo); pasar(mLente, fondoB);
      }
      const ub = mBrillo.uniforms;
      if (nivel.brillo) {
        ub.t.value = escena.texture; ub.uCorte.value = 1.05; ub.uPaso.value.set(4 / ancho, 0); pasar(mBrillo, brilloB);
        ub.t.value = brilloB.texture; ub.uCorte.value = 0; ub.uPaso.value.set(0, 6 / alto); pasar(mBrillo, brilloA);
      }
      mFinal.uniforms.uUsa.value.set(conOcl ? 1 : 0, conFondo ? 1 : 0, nivel.brillo ? luzFuera : 0);
      const uf = mFinal.uniforms;
      uf.toneMappingExposure.value = R.toneMappingExposure;
      if (haz) { uf.uOjo.value.setFromMatrixPosition(cam.matrixWorld); uf.uGiro.value.setFromMatrix4(cam.matrixWorld); uf.uSol.value.copy(haz.sol).normalize(); uf.uHaz.value.copy(haz.color); }
      else uf.uHaz.value.set(0, 0, 0);
      pasar(mFinal, null);
    },
    /** Compila sus shaders por adelantado (ver compilando() en scene.js), cada uno con el destino y la geometría con que se dibuja
     *  (el triángulo de FullScreenQuad): con otros, three arma un programa distinto y el bueno se compilaba en el primer cuadro. */
    compilar() {
      const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), g = new THREE.BufferGeometry(), rt = R.getRenderTarget();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 2, 0, 0, 2, 0], 2));
      const todo = [[mOcl, ocl], [mSuave, ocl], [mFondo, fondo], [mLente, fondoB], [mBrillo, brilloA], [mFinal, null]]
        .map(([m, destino]) => { R.setRenderTarget(destino); return R.compileAsync(new THREE.Mesh(g, m), cam); });
      R.setRenderTarget(rt);
      return Promise.all(todo);
    },
  };
}
