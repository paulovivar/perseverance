# Simulación 3D de Perseverance

## Objetivo de hoy (11 de diciembre de 2026)

Construir, en una clase de 60 minutos, una simulación en 3D de Perseverance, el rover de la NASA que está en Marte.

## Cómo trabajar

- Responder en español.
- Priorizar algo que funcione y se vea en pantalla desde temprano; añadir detalle después.
- Explicar brevemente las decisiones, porque es una clase.
- Al terminar cada paso, actualizar la sección "Bitácora" de este archivo.

## Enfoque técnico (propuesta, por confirmar)

- Three.js en el navegador, sin paso de compilación.
- Rover modelado con geometrías básicas (cajas, cilindros), sin depender de modelos externos.

## Plan de la clase (60 minutos)

| Minutos | Paso | Resultado esperado |
|---------|------|--------------------|
| 0–10 | Escena base | Cámara, luces y suelo marciano visibles |
| 10–25 | Modelo del rover | Chasis, 6 ruedas, mástil con cámaras, brazo robótico |
| 25–40 | Movimiento | Conducir con el teclado; las ruedas giran |
| 40–50 | Ambiente | Terreno con relieve, rocas, cielo |
| 50–60 | Cierre | Ajustes, demostración y repaso |

## Bitácora

- [x] Crear `CLAUDE.md` con objetivo y plan.
- [x] Escena base: Vite + Three.js r187 (`npm run dev`, puerto 5173). Plan en `plan.md`.
- [x] Ambiente: dunas (`src/terrain.js`, `heightAt(x,z)` para apoyar objetos; llanura en el origen para el rover), rocas, cielo caramelo con halo azulado, sol de tarde con sombras suaves, Fobos y Deimos, polvo flotante.
- [x] `npm run check`: Playwright headless (Chrome si existe; aquí no hay, usa Edge), captura en `check-output/screenshot.png`, lista errores de consola. Ronda 2: 0 errores.
- [x] Modelo del rover: GLB oficial de la NASA en `public/models/perseverance.glb` (Draco → decodificador en `public/draco/`). Ya viene en metros: 2,70 × 3,10 × 1,84 m, ruedas r = 0,26 m. `src/rover.js` separa `Wheels_objs` en 6 ruedas para girarlas. Environment map hecho con el cielo para los metales.
- [x] Movimiento: WASD/flechas, rover se inclina según el terreno, ruedas giran, huellas (`src/tracks.js`), cámara lo sigue y se puede orbitar.
- Cámaras del rover (en consola y en `window.rover.userData.cameras`): `lens` (SuperCam), `Mastcam_Z_cams`, `NavCams`, `hazcams_front`, `hazcams_rear`, `WATSON`, `Up_Look_Camera`, `Down_Look_Camera`.
- [x] Ruedas aclaradas (material `aluminum` → aluminio cepillado; suelo del environment map más claro).
- [x] Choques con rocas: rocas con escala > 0,3 tienen círculo de colisión (`rocks.userData.colliders`); rover = 2 círculos (adelante/atrás), se empuja fuera y rebota. `npm run check` incluye prueba de choque.
- [x] Control de misión (`src/mission/`, tecla T): patrón Open MCT (objeto con key/name/units/format + proveedores `request`/`subscribe` en `telemetry.js`). Datos reales: distancia, altura (`elev_geoid`) e inclinación (`tilt`) del JSON MMGIS de la NASA; tiempo de luz calculado con órbitas JPL (`lightTime.js`, validado: aterrizaje 11,4 min). Registros con `dist_total_m = 0` (intermedios) se descartan.
  - La NASA da 403 a navegadores "HeadlessChrome" → se lee vía proxy de Vite (`vite.config.js`, `/nasa/...`) con User-Agent propio. Solo funciona con `npm run dev`/`check`, no en `vite build` estático.
  - `npm run check` confirma los 4 valores y que T oculta/muestra.
  - Alineado con Open MCT real (tras leer nasa/openmct, ver `docs/mapa-del-repo.html`): objetos `{identifier, type, name}`, metadatos `values[]` con `unit` (singular) y hints `domain` (utc, sol) / `range` (valor), proveedor de metadatos aparte, proveedores por capacidad (último gana), `request(o, {start, end})`, suscripción compartida, datos `{utc, sol, value}`.
- [x] Dirección de las ruedas: las 4 de las esquinas se orientan según la velocidad de su punto (`v = (ω·z, 0, velocidad − ω·x)`), las 2 del medio son fijas. Curva = Ackermann (la interior dobla más); en el lugar = diagonal ±46°. Ruedas con `rotation.order = 'YXZ'` (rodar en X, orientar en Y). `npm run check` lo prueba.
- [x] Fotos reales (`src/photos/`): 4 puntos brillantes sobre `Mastcam_Z_cams`, `NavCams`, `hazcams_front`, `WATSON` (sprites sin depthTest, objetivo de clic 22 px). Clic → obturador + flash + revelado línea por línea; clic amplía, Esc vuelve, ← → más fotos. Juego en pausa con el visor abierto.
  - Fotos elegidas a mano (`photos.json`, 18 fotos, soles 2063–2068) tras mirar 192 candidatas de la API raw_images: solo color (Mastcam `L0_RGB`, Navcam/Hazcam productos `F`), sin calibración, sol ni cielo vacío. Se cargan por el proxy `/nasa`.
  - `npm run check`: clic real en cada cámara, foto lista solo tras `transitionend`, captura `check-output/foto-<cámara>.png`, prueba → y Esc.
- [ ] Cierre y demostración.
