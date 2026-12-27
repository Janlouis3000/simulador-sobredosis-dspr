// Imágenes de los pasos de la naloxona. Se dibujan en Blender con luz, piel y cabello realistas
// (blender/ilustrar_naloxona.py → src/assets/naloxona_<paso>.webp). El dispositivo es genérico, sin marca ni logotipo.
// El paso de la tríada lleva una foto por signo, con su nombre, y aparte la de la cianosis, que es otro signo.
import { useT } from '../idioma';

const IMAGENES = Object.fromEntries(Object.entries(import.meta.glob<string>('../../assets/naloxona_*.webp', { query: '?url', import: 'default', eager: true }))
  .map(([ruta, url]) => [/naloxona_(\w+)\.webp$/.exec(ruta)?.[1] ?? ruta, url]));

export const TRIADA = ['pupilas', 'respiracion', 'conciencia'] as const;

/** Baja las imágenes de un paso antes de que haga falta, para que "Siguiente" la muestre de una vez. */
export function precargarIlustracion(id: string): void {
  const url = IMAGENES[id];
  if (url) new Image().src = url;
}

/** Foto pequeña de un signo, al lado de su texto (por eso va sin texto alternativo). */
export function MiniaturaSigno({ id }: { id: string }) {
  return <img src={IMAGENES[id]} alt="" width={960} height={720} loading="lazy" decoding="async" />;
}

/** Foto de un signo de la tríada, con su texto alternativo (página de inicio y paso 1). */
export function FotoSigno({ id }: { id: (typeof TRIADA)[number] }) {
  const { t } = useT();
  return <img className="ilustracion" src={IMAGENES[`triada_${id}`]} alt={t(`naloxona.alt.triada.${id}`)} width={960} height={720} />;
}

export function IlustracionNaloxona({ id, alt }: { id: string; alt: string }) {
  const { t } = useT();
  if (id !== 'triada') return <img className="ilustracion" src={IMAGENES[id]} alt={alt} width={960} height={720} />;
  return (
    <div className="fotos-triada" role="group" aria-label={alt}>
      {TRIADA.map((k) => (
        <figure key={k}>
          <FotoSigno id={k} />
          <figcaption>{t(`folleto.triada.${k}`)}</figcaption>
        </figure>
      ))}
      <figure className="otro-signo">
        <img className="ilustracion" src={IMAGENES['cianosis']} alt={t('naloxona.alt.cianosis')} width={960} height={720} />
        <figcaption>{t('folleto.otros.pie')}</figcaption>
      </figure>
    </div>
  );
}
