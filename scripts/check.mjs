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
let browser;

try {
  browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (m) => {
    // Avisos de rendimiento del driver por leer píxeles para la captura: ruido, se ignoran
    if (m.text().includes('GPU stall due to ReadPixels')) return;
    if (m.type() === 'error' || m.type() === 'warning') problems.push(`[${m.type()}] ${m.text()}`);
  });
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`[http ${r.status()}] ${r.url()}`); });
  page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`));
  page.on('requestfailed', (r) => problems.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText}`));

  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__sceneReady === true, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await mkdir(OUT, { recursive: true });
  await page.screenshot({ path: `${OUT}/screenshot.png` });
  console.log(`Captura: ${OUT}/screenshot.png`);
} catch (e) {
  problems.push(`[check] ${e.message}`);
} finally {
  await browser?.close();
  await server.close();
}

const errors = problems.filter((p) => !p.startsWith('[warning]'));
console.log(problems.length ? `\nConsola:\n${problems.join('\n')}` : '\nConsola limpia.');
console.log(`\n${errors.length} errores, ${problems.length - errors.length} avisos.`);
process.exit(errors.length ? 1 : 0);
