// Punto de entrada de index.html. Antes de mostrar la aplicación, valida el árbol y su contenido: si hay errores,
// los muestra y no arranca (nodos sin destino, ramas inalcanzables, textos faltantes, etc.).
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles.css';
import './arbol.css';
import es from '../content/locales/es-PR.json';
import { arbolDe } from '../sim/arbol/registro';
import { validateDecisionTree } from '../sim/arbol/validar';
import { CASOS_ARBOL } from '../sim/casos/casos';
import { App } from './App';
import { DIALOGOS } from './contexto';

const raiz = document.getElementById('raiz');
if (!raiz) throw new Error('Falta el elemento #raiz');

// Las letras (Google Fonts) se piden sin detener la página: con una red que no contesta, antes quedaba en blanco.
const letras = document.querySelector<HTMLLinkElement>('link[data-letras]');
if (letras) {
  const usar = () => { letras.media = 'all'; };
  if (letras.sheet) usar(); else letras.addEventListener('load', usar);
}

// Dentro de un iframe: avisa a la página que lo contiene la altura del contenido para que ajuste el marco
// (docs/despliegue.md). Solo envía un número; nada de lo que la persona escoge.
if (window.self !== window.top) {
  let altura = 0;
  const avisar = () => {
    // El alto de la página, no scrollHeight: ese nunca baja del alto del marco, y el marco crecía y ya no se encogía.
    altura = Math.ceil(document.documentElement.getBoundingClientRect().height);
    window.parent.postMessage({ tipo: 'dspr-simulador-altura', altura }, '*');
  };
  new ResizeObserver(avisar).observe(document.body);
  // Si el marco toma esa altura, la "ventana" es tan alta como la página: las medidas en vh dependían de sí mismas y la escena
  // cambiaba de tamaño en cada paso. Con esta marca, arbol.css usa medidas fijas y Simulacion.tsx sube la página de afuera.
  window.addEventListener('resize', () => { if (altura > 0 && Math.abs(window.innerHeight - altura) <= 1) document.documentElement.dataset.marco = 'ajustado'; });
}

const problemas = Object.values(CASOS_ARBOL).map((caso) =>
  validateDecisionTree(arbolDe(caso), { caso, dialogos: DIALOGOS, textos: es }));
const errores = problemas.flatMap((p) => p.errores);
if (import.meta.env.DEV) for (const a of problemas.flatMap((p) => p.advertencias)) console.warn(`[árbol] ${a.codigo}: ${a.mensaje}`);

createRoot(raiz).render(
  <StrictMode>
    {errores.length
      ? (
        <div className="panel" role="alert">
          <h1>{(es as Record<string, string>)['app.error_contenido']}</h1>
          <ul>{errores.map((e, i) => <li key={i}><code>{e.codigo}</code> {e.mensaje}</li>)}</ul>
        </div>
      )
      : <App />}
  </StrictMode>,
);
