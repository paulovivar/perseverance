import './viewer.css';
import catalog from './photos.json';

// Visor de fotos reales: obturador + flash, la foto "baja" de Marte línea por línea y se revela,
// queda grande y quieta. Clic = ampliar, Esc = volver al juego, ← → = más fotos de esa cámara.
export function createPhotoViewer() {
  const el = document.createElement('div');
  el.id = 'viewer';
  el.hidden = true;
  el.innerHTML = `
    <div class="v-blade v-top"></div><div class="v-blade v-bottom"></div>
    <div class="v-flash"></div>
    <figure class="v-frame">
      <div class="v-photo"><img alt=""><div class="v-scan"></div><div class="v-status"></div></div>
      <figcaption>
        <div class="v-line"><b class="v-cam"></b><span class="v-sol"></span><span class="v-ago"></span><span class="v-count"></span></div>
        <div class="v-credit"></div>
      </figcaption>
      <div class="v-hint">Clic: ampliar · ← → más fotos de esta cámara · Esc: volver al juego</div>
    </figure>`;
  document.body.append(el);
  const $ = (s) => el.querySelector(s);
  const img = $('img');

  let cam = null, photos = [], index = 0;
  const state = (s) => { el.dataset.state = s; };

  const agoText = (utc) => {
    const d = Math.floor((Date.now() - Date.parse(utc)) / 86400000);
    return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`;
  };

  function show(i, revealSeconds) {
    index = (i + photos.length) % photos.length;
    const p = photos[index];
    el.classList.remove('revealed');
    el.style.setProperty('--reveal', `${revealSeconds}s`);
    state('loading');
    $('.v-status').textContent = 'Recibiendo desde Marte…';
    $('.v-cam').textContent = cam.name;
    $('.v-sol').textContent = `Sol ${p.sol}`;
    $('.v-ago').textContent = agoText(p.utc);
    $('.v-count').textContent = `${index + 1} de ${photos.length}`;
    $('.v-credit').textContent = `Foto real de Perseverance · ${p.instrument} · ${p.credit}`;
    img.onload = () => {
      $('.v-status').textContent = '';
      void img.offsetWidth; // reinicia la transición
      el.classList.add('revealed');
      // "Lista" cuando el revelado terminó de verdad (no por reloj); sin animaciones, de inmediato
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) state('ready');
      else state('revealing');
    };
    img.onerror = () => {
      $('.v-status').textContent = 'No llegó la foto (sin conexión con la NASA). Prueba con ← →';
      state('error');
      console.warn(`Foto no disponible: ${p.image}`);
    };
    img.src = p.image;
  }

  // Sonido de obturador sintetizado (ruido corto); solo suena si el navegador lo permite
  let audio;
  function click() {
    try {
      audio ??= new AudioContext();
      const len = audio.sampleRate * 0.05;
      const buf = audio.createBuffer(1, len, audio.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 4;
      for (const at of [0, 0.11]) {
        const src = audio.createBufferSource(); src.buffer = buf;
        const g = audio.createGain(); g.gain.value = 0.35;
        src.connect(g).connect(audio.destination); src.start(audio.currentTime + at);
      }
    } catch { /* sin audio: no pasa nada */ }
  }

  function open(camera) {
    cam = camera;
    photos = catalog.cameras[camera.key];
    el.hidden = false;
    el.classList.remove('zoomed', 'shoot');
    void el.offsetWidth;
    el.classList.add('shoot'); // anima obturador y flash
    click();
    show(0, 2.8);
  }
  function close() {
    el.hidden = true;
    el.classList.remove('zoomed', 'revealed', 'shoot');
    state('closed');
  }

  img.addEventListener('transitionend', (e) => {
    if (e.propertyName === 'clip-path' && el.classList.contains('revealed')) state('ready');
  });

  $('.v-photo').addEventListener('click', () => el.classList.toggle('zoomed'));

  // Mientras el visor está abierto, el teclado es suyo (no maneja el rover ni oculta el panel)
  addEventListener('keydown', (e) => {
    if (el.hidden) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight') show(index + 1, 1.4);
    else if (e.key === 'ArrowLeft') show(index - 1, 1.4);
  }, true);

  state('closed');
  window.photoViewer = { open, close, get state() { return el.dataset.state; }, get image() { return { src: img.src, width: img.naturalWidth, height: img.naturalHeight }; } };
  return { open, close, isOpen: () => !el.hidden };
}
