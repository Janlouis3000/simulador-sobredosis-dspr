// Procedimiento completo de la RCP (lo pidió el equipo de prevención, diciembre de 2026). Los pasos y las fuentes están
// en content/recursos.ts; los textos, en es-PR.json. Se ve en el menú, en el informe y, en modo guiado, durante la RCP.
import { FUENTES_RCP, PASOS_RCP } from '../../content/recursos';
import { useT } from '../idioma';

const NOTAS = [1, 2, 3, 4];

export function PasosRcp() {
  const { t } = useT();
  return (
    <ol className="rcp-pasos">
      {PASOS_RCP.map((id) => <li key={id}><div><b>{t(`rcp.paso.${id}.titulo`)}</b><p>{t(`rcp.paso.${id}`)}</p></div></li>)}
    </ol>
  );
}

export function Rcp() {
  const { t } = useT();
  return (
    <>
      <p className="lead">{t('rcp.intro')}</p>
      <PasosRcp />
      <section className="panel" aria-labelledby="rcp-notas">
        <h2 id="rcp-notas">{t('rcp.notas.titulo')}</h2>
        <ul className="lessons">{NOTAS.map((k) => <li key={k}>{t(`rcp.nota.${k}`)}</li>)}</ul>
      </section>
      <section aria-labelledby="rcp-fuentes" className="note">
        <h2 id="rcp-fuentes" className="titulo-menor">{t('rcp.fuentes')}</h2>
        <ul>{FUENTES_RCP.map((f) => <li key={f.id}><a href={f.href} target="_blank" rel="noopener noreferrer">{t(`rcp.fuente.${f.id}`)}</a></li>)}</ul>
      </section>
    </>
  );
}
