// Instrucciones del simulador (las pidió el equipo de prevención, diciembre de 2026): cómo corre el tiempo, cuánto dura
// un caso, cuánto consume cada acción, qué signos cambian y cómo puede terminar. Los números salen del motor y de la
// configuración clínica: si cambian allí, cambian aquí.
import { EMS_DELAY, T_LIMIT } from '../../engine';
import { CLINICA } from '../../sim/config/clinica';
import { formatoTiempo } from '../../sim/tiempo';
import { useT } from '../idioma';
import { VARS_TIEMPO } from '../temporizador';

type Accion = keyof typeof CLINICA.tiempos;
const AYUDAN: Accion[] = ['comprobarRespuesta', 'evaluarRespiracion', 'mirarPupilas', 'llamar911', 'abrirViaAerea',
  'administrarNaloxona', 'respiracionesRescate', 'rcp', 'posicionLateral', 'vigilar'];
const NO_AYUDAN: Accion[] = ['aguaFria', 'esperarSinActuar', 'dejarDormir'];
const SIGNOS = ['conciencia', 'respiracion', 'pupilas', 'color'];
const DESENLACES = ['sobrevive', 'dano', 'riesgo', 'muerte'];

export function Instrucciones() {
  const { t } = useT();
  const vars = {
    ...VARS_TIEMPO,
    ambulancia: EMS_DELAY / 60,
    dosis: CLINICA.intervaloSegundaDosisS / 60,
    limite: T_LIMIT / 60,
    dispositivos: CLINICA.dispositivosEnKit,
    normal: CLINICA.respiracionNormalMinRpm,
    lenta: CLINICA.respiracionMuyLentaRpm,
  };
  const lista = (claves: string[]) => <ul className="lessons">{claves.map((k) => <li key={k}>{t(k, vars)}</li>)}</ul>;
  const filas = (grupo: string, acciones: Accion[]) => (
    <tbody>
      <tr><th scope="rowgroup" colSpan={2} className="grupo">{t(grupo)}</th></tr>
      {acciones.map((a) => <tr key={a}><th scope="row">{t(`instrucciones.accion.${a}`)}</th><td>{formatoTiempo(CLINICA.tiempos[a])}</td></tr>)}
    </tbody>
  );
  return (
    <>
      <p className="lead">{t('instrucciones.intro')}</p>
      <div className="instrucciones">
        <section className="panel" aria-labelledby="ins-tiempo">
          <h2 id="ins-tiempo">{t('instrucciones.tiempo.titulo')}</h2>
          {lista(['instrucciones.tiempo.1', 'instrucciones.tiempo.2', 'instrucciones.tiempo.3', 'instrucciones.tiempo.4', 'instrucciones.tiempo.5'])}
        </section>
        <section className="panel" aria-labelledby="ins-duracion">
          <h2 id="ins-duracion">{t('instrucciones.duracion.titulo')}</h2>
          {lista(['instrucciones.duracion.1', 'instrucciones.duracion.2'])}
        </section>
        <section className="panel" aria-labelledby="ins-decisiones">
          <h2 id="ins-decisiones">{t('instrucciones.decisiones.titulo')}</h2>
          <p>{t('instrucciones.decisiones.texto')}</p>
          <table className="tabla-tiempos">
            <caption>{t('instrucciones.tabla.titulo')}</caption>
            <thead><tr><th scope="col">{t('instrucciones.tabla.accion')}</th><th scope="col">{t('instrucciones.tabla.tiempo')}</th></tr></thead>
            {filas('instrucciones.tabla.ayudan', AYUDAN)}
            {filas('instrucciones.tabla.no_ayudan', NO_AYUDAN)}
          </table>
        </section>
        <div className="columna">
          <section className="panel" aria-labelledby="ins-signos">
            <h2 id="ins-signos">{t('instrucciones.signos.titulo')}</h2>
            <p>{t('instrucciones.signos.texto')}</p>
            <dl className="signos-lista">
              {SIGNOS.map((k) => (
                <div key={k}><dt>{t(`instrucciones.signos.${k}`)}</dt><dd>{t(`instrucciones.signos.${k}.texto`, vars)}</dd></div>
              ))}
            </dl>
          </section>
          <section className="panel fatal" aria-labelledby="ins-fin">
            <h2 id="ins-fin">{t('instrucciones.fin.titulo')}</h2>
            <p><b>{t('instrucciones.fin.muerte')}</b> {t('instrucciones.fin.texto')}</p>
            {lista(DESENLACES.map((d) => `resultado.desenlace.${d}`))}
            <p className="note">{t('instrucciones.fin.nota')}</p>
          </section>
        </div>
      </div>
    </>
  );
}
