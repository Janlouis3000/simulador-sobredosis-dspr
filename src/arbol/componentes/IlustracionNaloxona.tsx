// Ilustraciones SVG de los pasos de la naloxona nasal, hechas en código (sin imágenes externas). El dispositivo
// tiene la forma del spray nasal de 4 mg: boquilla, cuerpo blanco con dos apoyos para los dedos y émbolo de color
// abajo. Es un dibujo genérico, sin marca ni logotipo. Cada ilustración lleva su texto alternativo como título.
// La persona que recibe la naloxona y quien la ayuda están en PersonaDemo.tsx; las manos de aquí son de quien ayuda.
import { useId } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { MANGA, MANO, MANO_SOMBRA, NAVY, PerfilAcostado, PersonaVigilada } from './PersonaDemo';

const GOLD = '#e5bc44', SKY = '#8ACFF3', ROJO = '#b42318';
const EMBOLO = '#c2185b', CUERPO = '#ffffff', SOMBRA = '#dfe5f0';

type Mano = 'ninguna' | 'pulgar' | 'completa';

/** Un dedo: un trazo grueso con contorno. `pliegues` son las rayas de las articulaciones y `base` ([x, y, radio]) borra el contorno donde nace de la palma. */
function Dedo({ d, ancho = 16, pliegues, base }: { d: string; ancho?: number; pliegues?: string; base?: [number, number, number] }) {
  return (
    <g fill="none" strokeLinecap="round">
      <path d={d} stroke={NAVY} strokeWidth={ancho + 4} />
      <path d={d} stroke={MANO} strokeWidth={ancho} />
      {base && <circle cx={base[0]} cy={base[1]} r={base[2]} fill={MANO} />}
      {pliegues && <path d={pliegues} stroke={MANO_SOMBRA} strokeWidth={1.6} />}
    </g>
  );
}

/**
 * Dispositivo de pie: (x, y) es la punta de la boquilla; el cuerpo queda hacia abajo. `presion` (0 a 1) sube el
 * émbolo. `mano` dibuja una mano derecha vista por la palma: el pulgar en el émbolo y, si es 'completa', el índice y
 * el dedo del corazón a cada lado de la boquilla (protocolo DSPR, paso 5); con 'pulgar', esos dos dedos siguen abiertos.
 */
function Dispositivo({ x, y, rot = 0, escala = 1, presion = 0, mano = 'ninguna' }: { x: number; y: number; rot?: number; escala?: number; presion?: number; mano?: Mano }) {
  const sube = 9 * presion;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${escala})`} strokeLinejoin="round">
      {/* Detrás del dispositivo: manga, palma y los dedos anular y meñique doblados */}
      {mano !== 'ninguna' && (
        <g>
          <path d="M-20 114 Q2 120 24 113 L28 134 Q2 142 -24 135 Z" fill={MANGA} stroke={NAVY} strokeWidth={2} />
          <path d="M-18 117 Q-20 108 -30 98 Q-42 84 -37 62 Q-30 50 0 50 Q30 50 36 64 Q42 82 32 98 Q24 108 23 116 Q2 122 -18 117 Z" fill={MANO} stroke={NAVY} strokeWidth={2} />
          <path d="M-20 84 Q-10 100 -8 114" fill="none" stroke={MANO_SOMBRA} strokeWidth={1.6} strokeLinecap="round" />
          <Dedo d="M-31 104 Q-41 101 -39 92" ancho={12} pliegues="M-36 97 L-31 101" />
          <Dedo d="M-34 90 Q-46 86 -43 74" ancho={14} pliegues="M-41 81 L-35 86" />
        </g>
      )}
      {/* Émbolo */}
      <rect x={-6.5} y={50 - sube} width={13} height={30} rx={4} fill={EMBOLO} stroke={NAVY} strokeWidth={2} />
      {/* Cuerpo: hombros para los dedos y dos patas, con el émbolo en el medio */}
      <path d="M-8 30 Q-25 30 -25 46 L-25 66 Q-25 71 -20 71 L-16 71 Q-11 71 -11 66 L-11 59 Q-11 52 -4 52 L4 52 Q11 52 11 59 L11 66 Q11 71 16 71 L20 71 Q25 71 25 66 L25 46 Q25 30 8 30 Z" fill={CUERPO} stroke={NAVY} strokeWidth={2.2} />
      <path d="M15 36 Q21 39 21 47 L21 66" fill="none" stroke={SOMBRA} strokeWidth={3} strokeLinecap="round" />
      <rect x={-17} y={40} width={34} height={6} rx={3} fill={EMBOLO} opacity={0.85} />
      {/* Boquilla */}
      <path d="M-6.5 32 L-6.5 7 Q-6.5 0 0 0 Q6.5 0 6.5 7 L6.5 32 Z" fill={CUERPO} stroke={NAVY} strokeWidth={2.2} />
      <path d="M2.5 6 L2.5 28" stroke={SOMBRA} strokeWidth={2.5} strokeLinecap="round" />
      {/* Índice (derecha) y dedo del corazón (izquierda) */}
      {mano === 'completa' && (
        <>
          <Dedo base={[-26, 80, 9]} d="M-30 74 L-36 50 Q-38 27 -17 22" pliegues="M-41 57 L-31 55 M-37 33 L-28 38" />
          <Dedo base={[27, 81, 8.5]} d="M30 74 L35 52 Q37 30 17 24" pliegues="M30 56 L40 59 M28 39 L36 35" />
        </>
      )}
      {mano === 'pulgar' && (
        <>
          <Dedo base={[-26, 78, 9]} d="M-30 72 L-44 48 Q-50 32 -42 15" pliegues="M-49 50 L-40 46 M-53 32 L-43 32" />
          <Dedo base={[27, 79, 8.5]} d="M30 73 L43 52 Q50 37 43 21" pliegues="M39 50 L48 54 M43 36 L53 37" />
        </>
      )}
      {/* Pulgar: la yema debajo del émbolo */}
      {mano !== 'ninguna' && <Dedo d={`M29 101 Q18 ${95 - sube / 2} 0 ${90.5 - sube}`} ancho={18} base={[23, 105, 9]} pliegues={`M17 ${88 - sube / 2} L13 ${98 - sube / 2}`} />}
    </g>
  );
}

/** Empaque individual (blíster): bandeja con el dispositivo dentro. */
function Blister({ x, y, abierto = false, children }: { x: number; y: number; abierto?: boolean; children?: ReactNode }) {
  return (
    <g transform={`translate(${x} ${y})`} strokeLinejoin="round">
      <rect x={-38} y={0} width={76} height={104} rx={9} fill="#e9edf4" stroke={NAVY} strokeWidth={2} />
      <path d="M-16 12 Q-28 12 -28 26 L-28 84 Q-28 92 -18 92 L18 92 Q28 92 28 84 L28 26 Q28 12 16 12 Z" fill="#f7f9fc" stroke="#aab3c5" strokeWidth={1.5} />
      {children}
      {abierto
        ? <path d="M38 0 L10 0 Q30 8 38 30 Z" fill="#cfd6e3" stroke={NAVY} strokeWidth={2} />
        : <path d="M-38 9 Q-38 0 -29 0 L29 0 Q38 0 38 9" fill="none" stroke={NAVY} strokeWidth={2} />}
    </g>
  );
}

function Piso() {
  return <path d="M8 127 H192" stroke={NAVY} strokeWidth={3} strokeLinecap="round" opacity={0.25} />;
}
function Flecha({ d, m }: { d: string; m: string }) {
  return <path d={d} fill="none" stroke={GOLD} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" markerEnd={`url(#${m})`} />;
}
function Rocio({ x, y }: { x: number; y: number }) {
  return (
    <g fill={SKY} stroke={NAVY} strokeWidth={1.2} opacity={0.9}>
      <circle cx={x} cy={y} r={5} /><circle cx={x - 10} cy={y - 9} r={4} /><circle cx={x + 9} cy={y - 10} r={4.5} /><circle cx={x - 2} cy={y - 20} r={3.5} /><circle cx={x + 14} cy={y - 22} r={3} /><circle cx={x - 15} cy={y - 23} r={2.5} />
    </g>
  );
}

// El dispositivo entra a la fosa nasal desde el lado de la boca, inclinado hacia la coronilla.
const EN_NARIZ = { x: 117, y: 45, rot: 222, escala: 0.6 };

const ESCENAS: Record<string, (m: string) => ReactElement> = {
  empaque: (m) => (
    <g>
      <Blister x={78} y={16} abierto><Dispositivo x={0} y={20} escala={0.86} /></Blister>
      <Flecha m={m} d="M124 24 Q150 30 158 58" />
      <Dispositivo x={160} y={66} escala={0.74} rot={12} />
    </g>
  ),
  no_probar: () => (
    <g>
      <Dispositivo x={60} y={30} mano="completa" presion={1} escala={0.8} />
      <Rocio x={60} y={20} />
      <circle cx={146} cy={62} r={34} fill="#fff" stroke={ROJO} strokeWidth={7} />
      <path d="M123 39 L169 85" stroke={ROJO} strokeWidth={7} strokeLinecap="round" />
      <Dispositivo x={146} y={38} escala={0.6} />
    </g>
  ),
  pulgar: (m) => (<g><Dispositivo x={100} y={0} mano="pulgar" /><Flecha m={m} d="M36 122 Q58 118 84 100" /></g>),
  dedos: (m) => (<g><Dispositivo x={100} y={0} mano="completa" /><Flecha m={m} d="M40 0 Q58 0 71 10" /><Flecha m={m} d="M160 0 Q142 0 129 11" /></g>),
  cabeza: (m) => (<g><Piso /><PerfilAcostado pose="inclinada" /><Flecha m={m} d="M52 34 Q30 44 26 70" /></g>),
  introducir: (m) => (<g><Piso /><PerfilAcostado /><Dispositivo {...EN_NARIZ} mano="completa" /><Flecha m={m} d="M192 12 L167 40" /></g>),
  presionar: (m) => (<g><Piso /><PerfilAcostado /><Dispositivo {...EN_NARIZ} mano="completa" presion={1} /><Flecha m={m} d="M190 2 L176 18" /></g>),
  // La mano saca el dispositivo de la nariz (texto alternativo del paso).
  retirar: (m) => (<g><Piso /><PerfilAcostado /><Dispositivo x={138} y={26} rot={222} escala={0.6} presion={1} mano="completa" /><Flecha m={m} d="M160 48 Q176 42 188 22" /></g>),
  // Persona boca arriba con la vía aérea abierta mientras otra persona la vigila (texto alternativo del paso).
  continuar: () => (<g><Piso /><PersonaVigilada /></g>),
  nuevo: (m) => (
    <g>
      <circle cx={50} cy={58} r={32} fill="#fff" stroke={NAVY} strokeWidth={3} />
      <path d="M50 58 L50 36 M50 58 L66 66" stroke={NAVY} strokeWidth={4} strokeLinecap="round" />
      <text x={50} y={116} textAnchor="middle" fontSize={17} fontWeight={700} fill={NAVY} fontFamily="Poppins, sans-serif">3 min</text>
      <Flecha m={m} d="M88 58 H102" />
      <Blister x={156} y={12}><Dispositivo x={0} y={20} escala={0.86} /></Blister>
    </g>
  ),
};

export function IlustracionNaloxona({ id, alt }: { id: string; alt: string }) {
  const tituloId = useId();
  const marcador = `punta-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const escena = ESCENAS[id];
  return (
    <svg className="ilustracion" viewBox="0 -10 200 150" role="img" aria-labelledby={tituloId}>
      <title id={tituloId}>{alt}</title>
      <defs>
        <marker id={marcador} viewBox="0 0 10 10" refX={5} refY={5} markerWidth={4} markerHeight={4} orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 Z" fill={GOLD} />
        </marker>
      </defs>
      <rect x={0} y={-10} width={200} height={150} rx={10} fill="#eef1f6" />
      {escena ? escena(marcador) : null}
    </svg>
  );
}
