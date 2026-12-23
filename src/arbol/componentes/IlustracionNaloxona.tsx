// Imágenes de los pasos de la naloxona. Se dibujan en Blender con luz, piel y cabello realistas
// (blender/ilustrar_naloxona.py → src/assets/naloxona_<paso>.webp). El dispositivo es genérico, sin marca ni logotipo.
// El paso de la tríada lleva tres fotos, cada una con su nombre.
import { useT } from '../idioma';

const IMAGENES = Object.fromEntries(Object.entries(import.meta.glob<string>('../../assets/naloxona_*.webp', { query: '?url', import: 'default', eager: true }))
  .map(([ruta, url]) => [/naloxona_(\w+)\.webp$/.exec(ruta)?.[1] ?? ruta, url]));

export const TRIADA = ['pupilas', 'respiracion', 'conciencia'] as const;
export type SignoTriada = (typeof TRIADA)[number];

/** Baja las imágenes de un paso antes de que haga falta, para que "Siguiente" la muestre de una vez. */
export function precargarIlustracion(id: string): void {
  const url = IMAGENES[id];
  if (url) new Image().src = url;
}

/** Foto pequeña de un signo, al lado de su texto (por eso va sin texto alternativo). */
export function MiniaturaTriada({ signo }: { signo: SignoTriada }) {
  return <img src={IMAGENES[`triada_${signo}`]} alt="" width={960} height={720} loading="lazy" decoding="async" />;
}

export function IlustracionNaloxona({ id, alt }: { id: string; alt: string }) {
  const { t } = useT();
  if (id !== 'triada') return <img className="ilustracion" src={IMAGENES[id]} alt={alt} width={960} height={720} />;
  return (
    <div className="fotos-triada" role="group" aria-label={alt}>
      {TRIADA.map((k) => (
        <figure key={k}>
          <img className="ilustracion" src={IMAGENES[`triada_${k}`]} alt={t(`naloxona.alt.triada.${k}`)} width={960} height={720} />
          <figcaption>{t(`folleto.triada.${k}`)}</figcaption>
        </figure>
      ))}
    </div>
  );
}
