# Pedido para Copilot

Copia el texto de abajo en el chat de Copilot. Si usas el chat de Microsoft, adjunta también `simulador-dspr-codigo-esencial.md`. Si usas GitHub Copilot en VS Code, abre la carpeta del proyecto y pégalo en el chat.

---

## Descripción corta (para presentar el proyecto)

Estoy creando un simulador educativo en 3D para el equipo de prevención de sobredosis del Departamento de Salud de Puerto Rico (DSPR). La persona que lo usa encuentra a alguien con una sobredosis por opioides y decide paso a paso qué hacer: llamar al 9-1-1, dar naloxona, ayudar a respirar, hacer RCP y poner a la persona en posición de rescate. El cuerpo responde a cada decisión y al final sale un informe. La meta es que más personas de la comunidad sepan reconocer una sobredosis y actuar a tiempo, para ayudar a reducir las muertes. Es una herramienta educativa en desarrollo y todavía no es una publicación oficial.

Repositorio: https://github.com/Janlouis3000/simulador-sobredosis-dspr

---

## Pedido (para pegar en Copilot)

Estoy creando un simulador educativo en 3D para el equipo de prevención de sobredosis del Departamento de Salud de Puerto Rico. Funciona en el navegador con Vite, Three.js, React y TypeScript. Te comparto el código. Antes de responder, lee `CLAUDE.md` y `.github/copilot-instructions.md`: explican el proyecto y las reglas.

Quiero mejorar tres cosas, en este orden:

1. **Manejo.** Que sea más fácil y natural de usar con ratón, dedo y teclado:
   - los iconos sobre la persona en la escena 3D (`src/arbol/componentes/Escena3D.tsx` y `anclas()` en `src/scene.js`);
   - girar y acercar la cámara, sobre todo en teléfono;
   - el flujo de menús (`src/arbol/App.tsx`) y que siempre quede claro cuál es el próximo paso.
2. **Gráficos 3D.** Que las personas, los escenarios y las animaciones se vean mejor sin que la página pese mucho más ni vaya lenta en un teléfono: luces, sombras, materiales, la mano que da la naloxona, las manos de la RCP y las transiciones entre poses (`src/scene.js`, `src/ambiente.js`).
3. **Gráficas de signos.** Que las gráficas de respiración y oxígeno del simulador clásico se entiendan mejor y que el simulador por pasos también muestre cómo cambian los signos (`src/charts.js`).

Para cada una dame:
- un diagnóstico corto de lo que hay hoy, señalando el archivo y la función;
- de tres a cinco mejoras concretas, ordenadas de mayor a menor impacto, con el esfuerzo aproximado de cada una;
- el código de la primera mejora, listo para probar, y cómo comprobar que funciona.

Reglas que no puedes romper:
- No cambies la información de salud: textos clínicos, pasos del protocolo, contactos ni los valores del motor (`src/engine.js`, `src/sim/config/clinica.ts`). Si ves algo clínico que parece incorrecto, dímelo y no lo cambies.
- Mantén la accesibilidad (WCAG 2.2 AA): todo debe poder hacerse con teclado y con lector de pantalla, y debe respetar la preferencia de movimiento reducido.
- Mantén la marca del DSPR, el español de Puerto Rico y el lenguaje sin estigma.
- No agregues servicios externos ni nada que recoja datos de las personas.
- Después de cada cambio deben pasar `npm test`, `npm run typecheck`, `npm run lint` y `npm run test:e2e`.

Empieza por el manejo. Si te falta ver algún archivo para responder bien, pídemelo antes de suponer.
