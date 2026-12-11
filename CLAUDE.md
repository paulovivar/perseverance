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
- [ ] Modelo del rover.
- [ ] Movimiento.
- [ ] Cierre y demostración.
