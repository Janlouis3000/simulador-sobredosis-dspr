// Personas de la demostración de la naloxona: ilustraciones 2D planas en SVG, hechas en código y por capas (sombra en
// el piso, ropa, cuello, cabeza, sombras suaves, pelo, oreja y rasgos). Siguen el estilo de las demás ilustraciones
// del simulador: contorno azul marino, colores planos y sombras de un solo tono, sin degradados ni imágenes externas.
//
// Hay dos personas: la que recibe la naloxona (acostada boca arriba, de perfil) y quien la ayuda (otro tono de piel y
// ropa dorada, el color de las flechas de acción; sus manos son las de los pasos del dispositivo).
//
// Todo se dibuja en un solo sistema de "unidades de la cabeza" (unas 4 por cm; el piso en y = 127): los pasos de la
// boquilla muestran de cerca la cabeza y el hombro, y el paso de vigilar muestra a las dos personas enteras, a escala.
import { useId } from 'react';

export const NAVY = '#1C2854';
// Persona que recibe la naloxona.
const PIEL = '#d9a57f', PIEL_SOMBRA = '#bf8462', PIEL_LUZ = '#ebc3a0', PIEL_LINEA = '#9a6247', LABIOS = '#b4695b', MEJILLA = '#d98a73';
const PELO = '#3b2a20', PELO_LUZ = '#634633';
const ROPA = '#6f93c4', ROPA_SOMBRA = '#56789f', ROPA_LUZ = '#8aaad6';
const PANTALON = '#3f5578', PANTALON_SOMBRA = '#33476a';
// Quien ayuda: otro tono de piel (así sus dedos se distinguen sobre la cara) y ropa dorada.
export const MANO = '#a5704f', MANO_SOMBRA = '#8a5a3e';
export const MANGA = '#e5bc44';
const MANGA_SOMBRA = '#c79c2a', PELO_RESCATE = '#211915', PANTALON_RESCATE = '#4b5262';

type Punto = [number, number];

/** Contorno de un brazo alrededor de una línea quebrada, con su ancho en cada punto y los extremos redondeados. */
function extremidad(p: Punto[], w: number[]): string {
  const n = p.length, izq: Punto[] = [], der: Punto[] = [], dir: Punto[] = [];
  for (let i = 0; i < n; i++) {
    const a = p[Math.max(0, i - 1)]!, b = p[Math.min(n - 1, i + 1)]!;
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    const d: Punto = [dx / l, dy / l], r = w[i]! / 2;
    dir.push(d);
    izq.push([p[i]![0] - d[1] * r, p[i]![1] + d[0] * r]);
    der.push([p[i]![0] + d[1] * r, p[i]![1] - d[0] * r]);
  }
  const f = (q: Punto) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
  const fin: Punto = [p[n - 1]![0] + dir[n - 1]![0] * w[n - 1]! * 0.7, p[n - 1]![1] + dir[n - 1]![1] * w[n - 1]! * 0.7];
  const ini: Punto = [p[0]![0] - dir[0]![0] * w[0]! * 0.7, p[0]![1] - dir[0]![1] * w[0]! * 0.7];
  return `M${f(izq[0]!)} ${izq.slice(1).map((q) => 'L' + f(q)).join(' ')} Q${f(fin)} ${f(der[n - 1]!)} ` +
    `${der.slice(0, -1).reverse().map((q) => 'L' + f(q)).join(' ')} Q${f(ini)} ${f(izq[0]!)} Z`;
}

// ---------- Persona acostada boca arriba, de perfil ----------
// La coronilla queda a la izquierda, la cara hacia el techo y el cuerpo hacia la derecha. La entrada de la fosa nasal
// queda cerca de (117, 45): ahí apunta la boquilla (EN_NARIZ en IlustracionNaloxona.tsx).

// Contorno de la cabeza, de la nuca (sobre el piso) por la coronilla, la frente, la nariz, los labios y el mentón
// hasta debajo del mentón. El relleno lo cierra por dentro del cuello (ángulo de la mandíbula), sin trazo.
const CONTORNO =
  'M112 124 Q96 127.6 80 126.6 C57 126 41 110 41 88 C41 64 58 49 82 47 C88 46.5 93 45.5 97 45.6 ' +
  'Q101 48.5 104 47.5 Q109 44 112 39.5 Q114.5 35.5 117 35.5 Q120.5 36.5 120 40.5 Q119.5 44 121.5 46 ' +
  'Q124 46 126 44.8 Q128 44.5 128.6 46.6 Q130.5 46 132.5 45.8 Q134.5 46.5 135.5 48.5 ' +
  'Q138 45 142 44.6 Q147.5 45 148 50.5 Q148.6 56 151 61';
const CABEZA = CONTORNO + ' L128 86 L112 124 Z';
// Pelo corto: cubre la coronilla y la nuca, con la línea del pelo en la frente, la patilla delante de la oreja y el
// borde detrás de la oreja hasta la nuca.
const PELO_CORTO =
  'M77 46.4 C57 48 39.8 63 39.5 88 C39.4 110 55 127.4 80 127.4 L121 125.4 Q119.5 110 112 104.5 ' +
  'Q101 104 96 98 Q91.5 91 95.5 85 Q98 81.5 101.5 81.5 Q91 76 85.5 66 Q80.5 56 77 46.4 Z';
// Sombra debajo de la mandíbula, en coordenadas de la cabeza: se dibuja dentro de la cabeza y dentro del cuello (gira
// con la cabeza). Deja con luz una franja de la garganta, del mentón al cuello de la camisa.
const SOMBRA_MANDIBULA =
  'M153 59 Q141 77 124 85 Q111 92 101 104 L90 180 L150 180 L140 130 Q136 104 146 86 Q152 74 162 66 Z';
// Oreja: el eje largo va de la coronilla al mentón (aquí, horizontal), entre la ceja y la base de la nariz.
const OREJA = 'M97 84 Q92.5 85 93.4 91.5 C94.5 99 103 100.2 110 99.6 Q118 99 120.6 95 Q122 91 117 89.2 Q110 88.2 106 86 Q101 83.8 97 84 Z';

// Cuerpo, de los hombros a los muslos. Los pasos de cerca solo ven el principio (el marco corta el resto).
const CAMISA = 'M148 127 Q154 100 172 76 Q186 64 212 56 C246 46 292 42 334 46 C372 50 404 56 432 60 L432 127 Z';
const CAMISA_BORDE = 'M148 127 Q154 100 172 76 Q186 64 212 56 C246 46 292 42 334 46 C372 50 404 56 432 60 L432 127';
const PANTALON_FORMA = 'M424 127 L424 60 Q456 54 496 60 Q548 68 640 82 L640 127 Z';
const MANGA_CORTA = 'M176 127 Q175 104 190 95 Q200 90 216 89 L262 90 Q270 92 270 108 L270 127 Z';
const BRAZO = 'M250 127 L250 92 Q290 93 330 98 Q372 102 410 106 L410 127 Z';
const MANO_PERSONA = 'M404 127 L404 104 Q420 99 436 104 Q450 110 452 120 Q452 127 446 127 Z';

// Pose de la cabeza: cuello (relleno y línea de la garganta) y giro. Inclinada, la cabeza rueda hacia atrás sobre la
// parte de atrás del cráneo (que sigue en el piso) y el mentón sube; el cuello se estira hasta el cuello de la camisa.
const POSES = {
  neutra: {
    giro: undefined as string | undefined,
    cuello: 'M106 126 L152 126 Q156 100 172 76 Q160 68 151 61 L128 86 L110 120 Z',
    garganta: 'M151 61 Q160 68 172.5 76.5',
  },
  inclinada: {
    giro: 'rotate(-15 82 126.5)',
    cuello: 'M104 126 L152 126 Q156 100 172 76 Q152 60 131.7 45.4 L116 75.5 L108 116 Z',
    garganta: 'M131.7 45.4 Q152 60 172.5 76.5',
  },
};
export type PoseCabeza = keyof typeof POSES;

interface PropsPersona {
  pose?: PoseCabeza;
  /** Multiplica el grueso de las líneas: el paso de vigilar dibuja a la persona a un tercio y las engruesa. */
  k?: number;
  /** Con false se omiten los detalles que a escala pequeña solo ensucian (pestañas, brillos, mechones). */
  detalle?: boolean;
}

export function PerfilAcostado({ pose = 'neutra', k = 1, detalle = true }: PropsPersona) {
  const recorte = `cabeza-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const p = POSES[pose];
  const l = (color: string, ancho: number) => ({ fill: 'none', stroke: color, strokeWidth: ancho * k, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });
  return (
    <g strokeLinejoin="round">
      <ellipse cx={330} cy={127.6} rx={300} ry={3.2 * k} fill={NAVY} opacity={0.1} />
      {/* Piernas (pantalón) y camisa, con la mitad de abajo en sombra */}
      <path d={PANTALON_FORMA} fill={PANTALON} />
      <path d="M424 127 L424 108 Q520 110 640 113 L640 127 Z" fill={PANTALON_SOMBRA} />
      <path d="M424 60 Q456 54 496 60 Q548 68 640 82" {...l(NAVY, 2.2)} />
      <path d={CAMISA} fill={ROPA} />
      <path d="M148 127 Q151 112 156 104 Q260 106 432 104 L432 127 Z" fill={ROPA_SOMBRA} />
      <path d="M262 50 Q270 60 266 72 M362 55 Q368 63 364 72" {...l(ROPA_SOMBRA, 1.8)} />
      {/* Cuello: la sombra debajo de la mandíbula sigue a la cabeza (así no queda una costura) y la garganta queda
          con luz; después, el cuello redondo de la camisa */}
      <defs><clipPath id={`${recorte}-cuello`}><path d={p.cuello} /></clipPath></defs>
      <path d={p.cuello} fill={PIEL} />
      <g clipPath={`url(#${recorte}-cuello)`}>
        <path d={SOMBRA_MANDIBULA} transform={p.giro} fill={PIEL_SOMBRA} opacity={0.8} />
      </g>
      <path d={p.garganta} {...l(NAVY, 2)} />
      <path d="M149.8 126 Q155.6 100.5 172.8 77.2" {...l(ROPA_SOMBRA, 4)} />
      <path d={CAMISA_BORDE} {...l(NAVY, 2.2)} />
      {/* Brazo a lo largo del cuerpo, con la manga corta encima */}
      <path d={BRAZO} fill={PIEL} />
      <path d="M250 127 L250 114 Q330 116 410 118 L410 127 Z" fill={PIEL_SOMBRA} opacity={0.6} />
      <path d="M258 92 Q290 93 330 98 Q372 102 410 106" {...l(NAVY, 2)} />
      <path d="M330 100 Q335 110 331 119" {...l(PIEL_LINEA, 1.5)} />
      <path d={MANO_PERSONA} fill={PIEL} stroke={NAVY} strokeWidth={2 * k} />
      <path d="M424 104 Q434 110 436 121 M414 103.5 Q423 112 424 123" {...l(PIEL_LINEA, 1.4)} />
      <path d={MANGA_CORTA} fill={ROPA_LUZ} />
      <path d="M184 124 Q184 110 192 104 M262 94 L263 124" {...l(ROPA, 2)} />
      <path d="M176 127 Q175 104 190 95 Q200 90 216 89 L262 90 Q270 92 270 108 L270 127" {...l(NAVY, 2)} />
      <g transform={p.giro}>
        <defs><clipPath id={recorte}><path d={CABEZA} /></clipPath></defs>
        <path d={CABEZA} fill={PIEL} />
        {/* Sombras suaves: debajo de la mandíbula, la cuenca del ojo y la mejilla */}
        <g clipPath={`url(#${recorte})`}>
          <path d={SOMBRA_MANDIBULA} fill={PIEL_SOMBRA} opacity={0.8} />
          <ellipse cx={101.5} cy={54.5} rx={6.5} ry={5} fill={PIEL_SOMBRA} opacity={0.45} />
          <ellipse cx={115} cy={59} rx={7.5} ry={4.2} fill={MEJILLA} opacity={0.32} />
          <path d="M121 47.5 Q124.5 49.6 127.8 48.6" {...l(PIEL_SOMBRA, 2.6)} />
        </g>
        {/* Luz en la frente, la nariz y el mentón */}
        {detalle && (
          <g>
            <path d="M81 49.4 Q90 48.4 97.5 48.4" {...l(PIEL_LUZ, 2.4)} />
            <path d="M106.5 45.2 Q110.5 41.6 114 37.8" {...l(PIEL_LUZ, 1.8)} />
            <path d="M139.5 47 Q143.5 46.4 146 48.4" {...l(PIEL_LUZ, 1.8)} />
          </g>
        )}
        <path d={CONTORNO} {...l(NAVY, 2.2)} />
        {/* Mandíbula, en un tono de la piel (más suave que el contorno) */}
        <path d="M147.2 55.5 Q141.5 76 128.5 85.5" {...l(PIEL_LINEA, 1.5)} />
        {/* Pelo con un brillo en la coronilla */}
        <path d={PELO_CORTO} fill={PELO} stroke={NAVY} strokeWidth={2 * k} />
        <path d="M62 53.5 Q48 62 45.5 82 Q51 67 64.5 57.5 Z" fill={PELO_LUZ} />
        {detalle && <path d="M71 51.5 Q63 56 58 63 M52.5 98 Q55 110 66 118" {...l(PELO_LUZ, 1.4)} />}
        {/* Oreja */}
        <path d={OREJA} fill={PIEL} stroke={NAVY} strokeWidth={1.7 * k} />
        <ellipse cx={108} cy={93} rx={6.2} ry={3} fill={PIEL_SOMBRA} opacity={0.75} />
        {detalle && <path d="M98.5 88 Q97.5 95.5 105.5 96.4" {...l(PIEL_LINEA, 1.3)} />}
        {/* Ceja y ojo cerrado (de perfil van de la frente hacia atrás, en vertical) */}
        <path d="M97.6 48.2 Q94.4 52 95.6 57.4 Q97 57.8 97.4 56.6 Q96.9 52.5 99.2 48.6 Z" fill={PELO} />
        <path d="M102.6 50.8 Q106.8 54.2 103.6 58.8" {...l(NAVY, 1.7)} />
        {detalle && <path d="M105.3 52.8 L107.6 52.6 M105.9 55.4 L108.2 55.8" {...l(NAVY, 1.1)} />}
        {/* Ala de la nariz y fosa nasal */}
        {detalle && <path d="M113 41.5 Q113.5 44.8 117.5 45" {...l(PIEL_LINEA, 1.5)} />}
        {detalle && <ellipse cx={119.2} cy={44.2} rx={1.7} ry={0.9} transform="rotate(-30 119.2 44.2)" fill="#5a3a2c" />}
        {/* Labios y comisura */}
        <path d="M121.6 46 Q124 46 126 44.8 Q128 44.5 128.6 46.6 Q125.4 48.6 121.8 47.2 Z" fill={LABIOS} />
        <path d="M128.6 46.6 Q130.5 46 132.5 45.8 Q134.5 46.5 135.5 48.5 Q132 49.8 128.6 47.4 Z" fill={LABIOS} opacity={0.85} />
        {detalle && <path d="M128.6 46.8 Q128.6 49 127 50.6" {...l(PIEL_LINEA, 1.4)} />}
      </g>
    </g>
  );
}

// ---------- Quien vigila: de rodillas detrás de la persona, mirándole la cara y con la mano en su hombro ----------
// Sentada sobre los talones e inclinada hacia la cabeza de la persona. Mismas unidades que la persona acostada.
function QuienVigila({ k }: { k: number }) {
  const l = (color: string, ancho: number) => ({ fill: 'none', stroke: color, strokeWidth: ancho * k, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });
  const borde = { stroke: NAVY, strokeWidth: 2.2 * k };
  return (
    <g strokeLinejoin="round">
      {/* Muslo y caderas (casi todo queda detrás de la persona acostada) */}
      <path d="M412 36 Q360 36 316 48 Q294 58 294 84 L294 127 L508 127 L508 52 Q510 2 478 -27 Z" fill={PANTALON_RESCATE} {...borde} />
      {/* Cuello, torso y cabeza inclinada hacia la cara de la persona */}
      <path d="M262 -186 L284 -206 L318 -176 L276 -160 Z" fill={MANO} {...borde} />
      <path d="M478 -27 C450 -84 384 -152 322 -173 Q300 -190 276 -176 Q250 -150 258 -107 Q330 -30 412 43 Z" fill={MANGA} {...borde} />
      <path d="M478 -27 C450 -84 384 -152 322 -173 Q312 -180 302 -181 Q350 -110 440 10 Z" fill={MANGA_SOMBRA} />
      <g transform="translate(236 -220) rotate(-55)">
        <path d="M18 44 C34 34 44 10 40 -14 C36 -38 14 -50 -10 -48 C-28 -46 -38 -34 -38 -18 Q-36 -12 -38 -8 L-46 6 Q-46 10 -40 11 Q-42 14 -41 17 Q-43 20 -40 23 Q-40 32 -32 40 Q-24 46 -12 44 Q2 44 18 44 Z"
          fill={MANO} {...borde} />
        <path d="M-37 -20 C-36 -42 -14 -54 8 -50 C34 -45 46 -18 38 8 Q32 26 22 34 Q20 18 12 8 Q4 -6 -14 -12 Q-28 -14 -37 -20 Z" fill={PELO_RESCATE} stroke={NAVY} strokeWidth={2 * k} />
        <circle cx={30} cy={-44} r={15} fill={PELO_RESCATE} stroke={NAVY} strokeWidth={2 * k} />
        <ellipse cx={12} cy={4} rx={6.5} ry={9.5} fill={MANO} stroke={NAVY} strokeWidth={1.6 * k} />
        <ellipse cx={-27} cy={-6} rx={3.2} ry={2.4} fill={NAVY} />
        <path d="M-34 -16 Q-27 -20 -19 -17" {...l(PELO_RESCATE, 1.8)} />
        <path d="M-40 18 Q-36 19.5 -33 18" {...l(NAVY, 1.4)} />
      </g>
      {/* Brazo hasta el hombro de la persona, con la manga corta */}
      <path d={extremidad([[292, -150], [246, -40], [212, 34]], [40, 30, 24])} fill={MANO} {...borde} />
      <path d={extremidad([[296, -160], [276, -104]], [52, 46])} fill={MANGA} {...borde} />
    </g>
  );
}

/** Mano de quien vigila sobre el hombro de la persona: va encima de la camisa, así que se dibuja después. */
function ManoQueVigila({ k }: { k: number }) {
  return (
    <g strokeLinejoin="round">
      <path d="M190 44 Q204 34 222 40 Q234 46 228 56 Q214 66 194 60 Q182 52 190 44 Z" fill={MANO} stroke={NAVY} strokeWidth={2.2 * k} />
      <path d="M200 58 Q204 50 202 42 M212 60 Q216 52 214 42" fill="none" stroke={MANO_SOMBRA} strokeWidth={1.6 * k} strokeLinecap="round" />
    </g>
  );
}

/** Persona boca arriba con la vía aérea abierta (cabeza inclinada) y otra persona que la vigila, a un tercio. */
export function PersonaVigilada() {
  const k = 2.4;
  return (
    <g transform="translate(-2 85.1) scale(0.33)">
      <QuienVigila k={k} />
      <PerfilAcostado pose="inclinada" k={k} detalle={false} />
      <ManoQueVigila k={k} />
    </g>
  );
}
