// Gráfica de una serie en canvas: línea 2px, área tenue, ejes discretos,
// punto del último valor y cruceta + tooltip al pasar el ratón.
const ACCENT = '#f2a65a';
const INK_SOFT = 'rgba(255, 236, 220, 0.55)';
const GRID = 'rgba(255, 236, 220, 0.12)';

export function createChart(canvas, { format, xLabel = (x) => `Sol ${Math.round(x)}` }) {
  const ctx = canvas.getContext('2d');
  const tip = document.createElement('div');
  tip.className = 'mc-tip';
  canvas.parentElement.append(tip);
  let points = [], hover = null;
  const PAD = { l: 4, r: 8, t: 6, b: 14 };

  function scales() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const xs = points.map((p) => p.sol), ys = points.map((p) => p.value);
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    let y0 = Math.min(...ys), y1 = Math.max(...ys);
    const pad = (y1 - y0) * 0.08 || 1; y0 -= pad; y1 += pad;
    return {
      w, h, x0, x1, y0, y1,
      X: (x) => PAD.l + ((x - x0) / (x1 - x0 || 1)) * (w - PAD.l - PAD.r),
      Y: (y) => PAD.t + (1 - (y - y0) / (y1 - y0)) * (h - PAD.t - PAD.b),
    };
  }

  function draw() {
    const dpr = devicePixelRatio || 1;
    canvas.width = canvas.clientWidth * dpr; canvas.height = canvas.clientHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    if (points.length < 2) return;
    const { w, h, x0, x1, X, Y, y1 } = scales();
    // línea base y etiquetas de eje (recesivas)
    ctx.strokeStyle = GRID; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(PAD.l, h - PAD.b + 0.5); ctx.lineTo(w - PAD.r, h - PAD.b + 0.5); ctx.stroke();
    ctx.fillStyle = INK_SOFT; ctx.font = '10px system-ui, sans-serif'; ctx.textBaseline = 'bottom';
    ctx.textAlign = 'left'; ctx.fillText(xLabel(x0), PAD.l, h);
    ctx.textAlign = 'right'; ctx.fillText(xLabel(x1), w - PAD.r, h);
    // área + línea
    const grad = ctx.createLinearGradient(0, PAD.t, 0, h - PAD.b);
    grad.addColorStop(0, 'rgba(242,166,90,0.28)'); grad.addColorStop(1, 'rgba(242,166,90,0)');
    ctx.beginPath();
    points.forEach((p, i) => (i ? ctx.lineTo(X(p.sol), Y(p.value)) : ctx.moveTo(X(p.sol), Y(p.value))));
    const path = new Path2D(); points.forEach((p, i) => (i ? path.lineTo(X(p.sol), Y(p.value)) : path.moveTo(X(p.sol), Y(p.value))));
    ctx.lineTo(X(x1), h - PAD.b); ctx.lineTo(X(x0), h - PAD.b); ctx.closePath();
    ctx.fillStyle = grad; ctx.fill();
    ctx.strokeStyle = ACCENT; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke(path);
    // último valor: punto con anillo del color del fondo
    const last = points.at(-1);
    dot(X(last.sol), Y(last.value));
    if (hover) {
      ctx.strokeStyle = 'rgba(255,236,220,0.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(X(hover.sol) + 0.5, PAD.t); ctx.lineTo(X(hover.sol) + 0.5, h - PAD.b); ctx.stroke();
      dot(X(hover.sol), Y(hover.value));
    }
    void y1;
  }
  function dot(x, y) {
    ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fillStyle = ACCENT; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#1e1410'; ctx.stroke();
  }

  canvas.addEventListener('pointermove', (e) => {
    if (points.length < 2) return;
    const { X } = scales();
    const mx = e.offsetX;
    hover = points.reduce((best, p) => (Math.abs(X(p.sol) - mx) < Math.abs(X(best.sol) - mx) ? p : best));
    tip.textContent = `${xLabel(hover.sol)} · ${format(hover.value)}`;
    tip.style.left = `${Math.min(Math.max(X(hover.sol), 50), canvas.clientWidth - 50)}px`;
    tip.style.opacity = 1;
    draw();
  });
  canvas.addEventListener('pointerleave', () => { hover = null; tip.style.opacity = 0; draw(); });
  new ResizeObserver(draw).observe(canvas);

  return {
    setData(data) { points = data; draw(); },
    append(p) {
      // tiempo real: sustituye el último punto si es del mismo sol (no crece sin límite)
      if (points.length && Math.floor(points.at(-1).sol) === Math.floor(p.sol)) points[points.length - 1] = p;
      else points.push(p);
      draw();
    },
  };
}
