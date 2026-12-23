// Imágenes de los pasos de la naloxona. Se dibujan en Blender con una mano y una persona de anatomía real
// (blender/ilustrar_naloxona.py → src/assets/naloxona_<paso>.webp). El dispositivo es genérico, sin marca ni logotipo.
// El paso de la tríada usa los mismos iconos del inicio.
import { ICONOS_TRIADA } from './IconosTriada';

const IMAGENES = Object.fromEntries(Object.entries(import.meta.glob<string>('../../assets/naloxona_*.webp', { query: '?url', import: 'default', eager: true }))
  .map(([ruta, url]) => [/naloxona_(\w+)\.webp$/.exec(ruta)?.[1] ?? ruta, url]));

export function IlustracionNaloxona({ id, alt }: { id: string; alt: string }) {
  if (id === 'triada') return <div className="ilustracion triada" role="img" aria-label={alt}>{Object.entries(ICONOS_TRIADA).map(([k, x]) => <span key={k}>{x}</span>)}</div>;
  return <img className="ilustracion" src={IMAGENES[id]} alt={alt} width={960} height={720} />;
}
