# Paisaje de Marte — Vite + Three.js

## Context
Carpeta casi vacía (CLAUDE.md, README.md, .git). Clase: simulación de Perseverance. Primer paso visible: paisaje marciano "de película" (dunas, rocas, cielo caramelo con polvo, sol de tarde cálido, sombras suaves, Fobos y Deimos). Algo en pantalla en <2 min, luego mejorar. Verificación automática con `npm run check`.

Hallazgos: Node 26 / npm 11. **Chrome no instalado** en este equipo; sí está Microsoft Edge (`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`) y caché Playwright con chromium-1223 ya descargado.

## Pasos

### 0. Guardar plan
- Copiar este plan tal cual a `plan.md` en la raíz del proyecto (pedido del usuario).

### 1. Arranque rápido (meta: <2 min)
- `package.json` a mano (sin `npm create`, más rápido): deps `three`, devDeps `vite`, `playwright` (instalar con `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`, nada que descargar).
- Scripts: `dev: vite --host 127.0.0.1 --port 5173`, `check: node scripts/check.mjs`.
- `index.html` + `src/main.js` mínimo: cámara, sol direccional cálido, niebla, plano con color óxido → `npm run dev` en background enseguida. Tú abres `http://localhost:5173` en Simple Browser de VS Code; Vite recarga solo.
- `.gitignore`: `node_modules`, `dist`, `check-output/`.

### 2. Escena completa (`src/` modular)
- `src/main.js` — renderer (ACESFilmic tone mapping, sRGB, `PCFSoftShadowMap`), cámara baja tipo cine, `OrbitControls`, loop, resize.
- `src/terrain.js` — `PlaneGeometry` grande con dunas: ruido (simplex propio, sin deps) + ondas sinusoidales en dirección del viento para crestas; colores por vértice (óxido/ocre/sombra).
- `src/rocks.js` — `IcosahedronGeometry` deformada con ruido, `InstancedMesh`, escala variada, apoyadas sobre altura del terreno, castShadow.
- `src/sky.js` — esfera con shader: degradado caramelo→marrón polvoriento, halo azulado alrededor del sol (atardecer marciano real es azul cerca del sol), bruma en horizonte. `FogExp2` color caramelo para polvo.
- `src/moons.js` — Fobos (más grande, irregular) y Deimos (pequeño) como esferas deformadas en el cielo, emissive tenue.
- `src/dust.js` — `Points` con partículas de polvo flotante animadas.
- Luz: `DirectionalLight` cálida baja (tarde) con sombras suaves (shadow radius, bias), `HemisphereLight` caramelo/óxido de relleno.

### 3. `npm run check` — `scripts/check.mjs`
- Levanta Vite propio vía API `createServer` en puerto libre (no depende del dev abierto), o reutiliza si se pasa URL.
- Playwright `chromium.launch({ channel: 'chrome' })`; si falla (no hay Chrome) → `channel: 'msedge'` (navegador del sistema, sin descargas). Headless con `--use-angle=swiftshader --enable-unsafe-swiftshader` para WebGL.
- Recoge `console` error/warning + `pageerror` + requests fallidas; espera flag `window.__sceneReady` puesto tras primer frame.
- Guarda `check-output/screenshot.png`, imprime errores, exit code 1 si hay errores.

### 4. Rondas de revisión (máx. 3)
Tras escena completa: `npm run check` → leer captura con Read → corregir (color, composición, lunas visibles en cuadro, sombras) → repetir. Listo cuando 0 errores y captura muestra dunas, rocas, cielo caramelo con polvo, sol cálido, sombras y dos lunas.

### 5. Bitácora
Marcar "Escena base" y "Ambiente" (parcial) en `CLAUDE.md`; anotar Vite + Edge fallback.

## Verificación
- `npm run dev` corriendo; página visible en navegador de VS Code.
- `npm run check` → salida "0 errores" + `check-output/screenshot.png` revisada visualmente.
