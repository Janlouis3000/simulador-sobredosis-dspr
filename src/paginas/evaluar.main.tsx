import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Evaluar } from './Evaluar';

const raiz = document.getElementById('raiz');
if (!raiz) throw new Error('Falta el elemento #raiz');
createRoot(raiz).render(<StrictMode><Evaluar /></StrictMode>);
