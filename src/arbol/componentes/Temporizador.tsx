// Temporizador real de la simulación (equipo de prevención y persona a cargo, diciembre de 2026): cuenta hacia atrás
// desde que se oprime "Comenzar". No mueve el motor: el cuerpo de la persona cambia con el tiempo simulado de cada acción.
// WCAG 2.2.1: se puede pausar y, si se acaba, añadir más tiempo. La hora no se anuncia cada segundo a los lectores de
// pantalla; solo se avisa cuando quedan 5 minutos y 1 minuto.
import { useEffect, useRef, useState } from 'react';
import { mmss, useT } from '../idioma';
import { AVISOS_S } from '../temporizador';

interface Props {
  /** Segundos que quedan al montar o al añadir tiempo (cambia `vuelta`). */
  inicial: number;
  pausado: boolean;
  onPausa: (pausado: boolean) => void;
  onFin: () => void;
  /** Cada segundo que pasa sin pausa, para el informe. */
  onSegundo: () => void;
}

export function Temporizador({ inicial, pausado, onPausa, onFin, onSegundo }: Props) {
  const { t } = useT();
  const [quedan, setQuedan] = useState(inicial);
  const resto = useRef(inicial);
  const avisar = useRef({ onFin, onSegundo });
  useEffect(() => { avisar.current = { onFin, onSegundo }; });

  useEffect(() => {
    if (pausado || resto.current <= 0) return;
    // Con la hora y no sumando pasos: si el navegador atrasa el intervalo (pestaña en segundo plano), no se pierde tiempo.
    const fin = performance.now() + resto.current * 1000;
    let antes = Math.ceil(resto.current);
    const id = window.setInterval(() => {
      resto.current = Math.max(0, (fin - performance.now()) / 1000);
      const s = Math.ceil(resto.current);
      for (; antes > s; antes--) avisar.current.onSegundo();
      setQuedan(s);
      if (resto.current <= 0) { window.clearInterval(id); avisar.current.onFin(); }
    }, 250);
    return () => window.clearInterval(id);
  }, [pausado]);

  const aviso = AVISOS_S.find((a) => quedan <= a && quedan > a - 15);
  return (
    <div className={quedan <= 60 ? 'estado poco' : 'estado'}>
      <span role="timer" aria-live="off"><b>{t('sim.tiempo')}:</b> <span className="reloj">{mmss(quedan)}</span></span>
      {pausado && <span className="en-pausa">{t('tiempo.en_pausa')}</span>}
      {quedan > 0 && (
        <button type="button" className="btn pausar" onClick={() => onPausa(!pausado)}>{t(pausado ? 'tiempo.seguir' : 'tiempo.pausar')}</button>
      )}
      <span className="solo-lector" role="status">{aviso ? (aviso === 60 ? t('tiempo.queda_uno') : t('tiempo.quedan', { n: aviso / 60 })) : ''}</span>
    </div>
  );
}
