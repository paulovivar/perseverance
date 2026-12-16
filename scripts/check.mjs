// npm run check: abre la escena en un navegador invisible, guarda captura y lista errores.
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const OUT = 'check-output';
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

async function launch() {
  for (const channel of ['chrome', 'msedge']) {
    try {
      const browser = await chromium.launch({ channel, headless: true, args: ARGS });
      console.log(`Navegador: ${channel}`);
      return browser;
    } catch {
      console.log(`(${channel} no disponible)`);
    }
  }
  throw new Error('No se encontró Chrome ni Edge instalados.');
}

const server = await createServer({ server: { port: 5199, strictPort: false }, logLevel: 'error' });
await server.listen();
const url = server.resolvedUrls.local[0];
const problems = [];
const logs = [];
let browser;

try {
  browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (m) => {
    // Avisos de rendimiento del driver por leer píxeles para la captura: ruido, se ignoran
    if (m.text().includes('GPU stall due to ReadPixels')) return;
    if (m.type() === 'log') logs.push(m.text());
    if (m.type() === 'error' || m.type() === 'warning') problems.push(`[${m.type()}] ${m.text()}`);
  });
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`[http ${r.status()}] ${r.url()}`); });
  page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`));
  page.on('requestfailed', (r) => problems.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText}`));

  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__sceneReady === true, null, { timeout: 60000 });
  // Prueba de manejo: avanzar y girar un poco para ver movimiento y huellas
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(6000);
  await page.keyboard.down('KeyA');
  await page.waitForTimeout(3000);
  await page.keyboard.up('KeyA');
  await page.waitForTimeout(3000);
  await page.keyboard.up('KeyW');
  const pos = await page.evaluate(() => window.rover?.position.toArray().map((v) => +v.toFixed(2)));
  const nTracks = await page.evaluate(() => window.tracks?.count);
  logs.push(`Posición del rover tras la prueba: ${pos} · huellas: ${nTracks}`);
  // Prueba de choque: poner el rover frente a la roca grande más cercana y acelerar contra ella
  const setup = await page.evaluate(() => {
    const r = window.rover, { colliders, state } = r.userData;
    const rock = colliders.filter((c) => c.r > 0.6)
      .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
    const gap = 1.2 + rock.r + 0.75 + 0.6; // radio rover + roca + desplazamiento círculo + margen
    const dir = Math.atan2(rock.x, rock.z); // venir desde el lado del origen
    r.position.x = rock.x - Math.sin(dir) * gap;
    r.position.z = rock.z - Math.cos(dir) * gap;
    state.heading = dir; state.speed = 0;
    window.__rock = rock;
    return { rock: [rock.x, rock.z, rock.r].map((v) => +v.toFixed(2)) };
  });
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(8000);
  await page.keyboard.up('KeyW');
  const crash = await page.evaluate(() => {
    const r = window.rover, rock = window.__rock, h = r.userData.state.heading;
    const fx = Math.sin(h), fz = Math.cos(h);
    // Distancia mínima (círculo del rover más cercano) a la roca menos la suma de radios
    const gaps = r.userData.bodyCircles.map((c) =>
      Math.hypot(r.position.x + fx * c.off - rock.x, r.position.z + fz * c.off - rock.z) - c.r - rock.r);
    return Math.min(...gaps);
  });
  logs.push(`Choque: roca ${setup.rock} · separación final ${crash.toFixed(3)} m (≥ 0 = no la atraviesa)`);
  if (crash < -0.05) problems.push(`[check] El rover atravesó la roca (separación ${crash.toFixed(2)} m)`);
  // Dirección: girar en el lugar (solo A) orienta las 4 ruedas de las esquinas en diagonal
  await page.evaluate(() => { window.rover.userData.state.speed = 0; });
  await page.keyboard.down('KeyA');
  await page.waitForTimeout(5000);
  const steer = await page.evaluate(() => window.rover.userData.wheels.map((w) => ({
    x: w.position.x, z: w.position.z, deg: (w.rotation.y * 180) / Math.PI,
  })));
  await page.keyboard.up('KeyA');
  const corners = steer.filter((w) => Math.abs(w.z) > 0.5), middle = steer.filter((w) => Math.abs(w.z) <= 0.5);
  // En cada lado, la delantera y la trasera apuntan en sentidos opuestos (forman la diagonal)
  const sideOk = [1, -1].every((side) => {
    const [f, r] = [1, -1].map((end) => corners.find((w) => Math.sign(w.x) === side && Math.sign(w.z) === end));
    return f && r && Math.sign(f.deg) !== Math.sign(r.deg);
  });
  const steerOk = corners.length === 4 && corners.every((w) => Math.abs(w.deg) > 20) && sideOk
    && middle.every((w) => Math.abs(w.deg) < 1);
  logs.push(`Dirección (girar en el lugar): esquinas ${corners.map((w) => `${w.deg.toFixed(0)}°`).join(' ')} · medio ${middle.map((w) => `${w.deg.toFixed(0)}°`).join(' ')} ${steerOk ? '✓' : '✗'}`);
  if (!steerOk) problems.push('[check] Las ruedas de las esquinas no se orientan al girar');

  // Control de misión: los 4 datos reales cargados y la tecla T lo oculta
  await page.waitForFunction(() => window.mission?.ready === true, null, { timeout: 30000 })
    .catch(() => problems.push('[check] El control de misión no cargó los 4 datos a tiempo'));
  const mission = await page.evaluate(() => [...document.querySelectorAll('#mission .mc-card')].map((c) => ({
    key: c.dataset.key, name: c.querySelector('.mc-name').textContent,
    value: c.querySelector('.mc-value').textContent, raw: window.mission.values[c.dataset.key],
  })));
  logs.push('Control de misión:');
  for (const m of mission) {
    logs.push(`  ${Number.isFinite(m.raw) ? '✓' : '✗'} ${m.name}: ${m.value}`);
    if (!Number.isFinite(m.raw)) problems.push(`[check] Sin valor: ${m.name}`);
  }
  if (mission.length !== 4) problems.push(`[check] Se esperaban 4 datos y hay ${mission.length}`);
  // Espera a que termine la animación (el navegador invisible va lento) y mide dónde quedó
  const panelOut = () => {
    const el = document.getElementById('mission');
    return el.getBoundingClientRect().left >= innerWidth && getComputedStyle(el).opacity === '0';
  };
  const waitFor = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 10000 }).then(() => true, () => false);
  await page.keyboard.press('KeyT');
  const hiddenAfterT = await waitFor(panelOut);
  await page.keyboard.press('KeyT');
  const shownAgain = await waitFor((f) => !new Function(`return (${f})()`)(), panelOut.toString());
  logs.push(`  Tecla T: ${hiddenAfterT ? 'oculta ✓' : 'NO oculta ✗'} · otra vez T: ${shownAgain ? 'vuelve ✓' : 'NO vuelve ✗'}`);
  if (!hiddenAfterT || !shownAgain) problems.push('[check] La tecla T no oculta/muestra el control de misión');
  await page.waitForTimeout(1000);
  await mkdir(OUT, { recursive: true });
  await page.screenshot({ path: `${OUT}/screenshot.png` });
  console.log(`Captura: ${OUT}/screenshot.png`);

  // Fotos reales: clic en el punto brillante de cada cámara → la foto se revela y se guarda la captura
  await page.keyboard.press('KeyT'); // ocultar el panel para que no tape nada
  await page.waitForTimeout(800);
  logs.push('Fotos de las cámaras:');
  for (const key of await page.evaluate(() => window.photoSpots.keys)) {
    const p = await page.evaluate((k) => window.photoSpots.screen(k), key);
    await page.mouse.move(p.x, p.y);
    await page.waitForTimeout(400);
    const tip = await page.evaluate(() => {
      const t = document.getElementById('spot-tip');
      return t.classList.contains('on') ? t.querySelector('b')?.textContent : null;
    });
    await page.mouse.down(); await page.mouse.up(); // clic real sobre el punto
    const opened = await page.waitForFunction(() => window.photoViewer.state === 'ready', null, { timeout: 30000 })
      .then(() => true, () => false);
    const img = await page.evaluate(() => window.photoViewer.image);
    const real = opened && img.width > 300 && img.src.includes('/nasa/mars2020-raw-images/');
    await page.screenshot({ path: `${OUT}/foto-${key}.png` });
    logs.push(`  ${real ? '✓' : '✗'} ${key}: nombre al pasar el mouse "${tip ?? '—'}" · foto ${img.width}×${img.height} · ${OUT}/foto-${key}.png`);
    if (!tip) problems.push(`[check] No aparece el nombre al pasar el mouse sobre ${key}`);
    if (!real) problems.push(`[check] La cámara ${key} no abrió una foto real (estado ${await page.evaluate(() => window.photoViewer.state)})`);
    if (key === 'navcam') { // flechas: otra foto de la misma cámara
      const before = img.src;
      await page.keyboard.press('ArrowRight');
      const next = await page.waitForFunction((b) => window.photoViewer.state === 'ready' && window.photoViewer.image.src !== b, before, { timeout: 30000 })
        .then(() => true, () => false);
      logs.push(`  ${next ? '✓' : '✗'} flecha →: otra foto de la misma cámara`);
      if (!next) problems.push('[check] La flecha → no cambió de foto');
    }
    await page.keyboard.press('Escape');
    const closed = await page.waitForFunction(() => window.photoViewer.state === 'closed', null, { timeout: 3000 }).then(() => true, () => false);
    if (!closed) problems.push(`[check] Esc no cerró el visor (${key})`);
  }
} catch (e) {
  problems.push(`[check] ${e.message}`);
} finally {
  await browser?.close();
  await server.close();
}

if (logs.length) console.log(`\nMensajes de la página:\n${logs.join('\n')}`);
const errors = problems.filter((p) => !p.startsWith('[warning]'));
console.log(problems.length ? `\nConsola:\n${problems.join('\n')}` : '\nConsola limpia.');
console.log(`\n${errors.length} errores, ${problems.length - errors.length} avisos.`);
process.exit(errors.length ? 1 : 0);
