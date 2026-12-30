// A small SVG chart: bars or lines, one axis, a band for ranges, a pointer read-out and a table underneath.
const NS = 'http://www.w3.org/2000/svg';
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function node(name, attrs, parent) {
  const n = document.createElementNS(NS, name);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  return parent.appendChild(n);
}

function ticks(min, max) {
  const raw = (max - min || 1) / 4, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map(m => m * mag).find(s => s >= raw);
  const out = [];
  for (let v = Math.floor(min / step) * step; v < max + step; v += step) out.push(+v.toFixed(6));
  return out;
}

export function chart(box, { title, labels, series, band, unit = '', height = 220 }) {
  const holder = document.createElement('div');
  holder.innerHTML = `<h3>${esc(title)}</h3>` + (series.length > 1
    ? `<div class="soft">${series.map(s => `<span class="key" style="background:${s.color}"></span>${esc(s.name)}`).join('')}</div>` : '') + '<div class="chart"></div>';
  box.appendChild(holder);
  const wrap = holder.querySelector('.chart');
  const W = Math.max(280, wrap.clientWidth || 600), H = height, L = 46, R = 8, T = 8, B = 22;
  const svg = node('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': title }, wrap);
  const all = [...series.flatMap(s => s.values), ...(band ? [...band.low, ...band.high] : [])].filter(v => v !== null && v !== undefined);
  if (!all.length) { wrap.textContent = 'No data.'; return; }
  const bars = series.some(s => s.type === 'bar');
  const tk = ticks(Math.min(...all, ...(bars ? [0] : [])), Math.max(...all, ...(bars ? [0] : [])));
  const lo = tk[0], hi = tk.at(-1), n = labels.length, step = (W - L - R) / n;
  const x = i => L + step * (i + 0.5), y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  for (const v of tk) {
    node('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: 'var(--line)' }, svg);
    node('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end' }, svg).textContent = v.toLocaleString('en');
  }
  const every = Math.ceil(n / Math.max(3, Math.floor(W / 90)));
  for (let i = 0; i < n; i += every) node('text', { x: x(i), y: H - 6, 'text-anchor': 'middle' }, svg).textContent = labels[i];
  if (band) {
    const pts = [...band.high.map((v, i) => `${x(i)},${y(v)}`), ...band.low.map((v, i) => `${x(i)},${y(v)}`).reverse()];
    node('polygon', { points: pts.join(' '), fill: 'var(--s1)', opacity: 0.18 }, svg);
  }
  for (const s of series) {
    if (s.type === 'bar') {
      s.values.forEach((v, i) => {
        if (v === null || v === undefined) return;
        const fill = typeof s.paint === 'function' ? s.paint(v, i) : s.color;
        node('rect', { x: x(i) - Math.max(1, step - 2) / 2, width: Math.max(1, step - 2), y: Math.min(y(v), y(0)), height: Math.abs(y(v) - y(0)), rx: Math.min(3, step / 4), fill }, svg);
      });
    } else {
      let d = '', pen = 'M';
      s.values.forEach((v, i) => {
        if (v === null || v === undefined) { pen = 'M'; return; }
        d += `${pen}${x(i)},${y(v)}`; pen = 'L';
      });
      node('path', { d, fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-dasharray': s.dash ? '5 4' : 'none' }, svg);
    }
  }
  const cross = node('line', { y1: T, y2: H - B, stroke: 'var(--soft)', visibility: 'hidden' }, svg);
  const tip = document.createElement('div');
  tip.className = 'tip'; tip.hidden = true; wrap.appendChild(tip);
  const show = v => (v === null || v === undefined ? '–' : `${(+v).toLocaleString('en', { maximumFractionDigits: 2 })} ${unit}`);
  svg.addEventListener('pointermove', e => {
    const r = svg.getBoundingClientRect();
    const i = Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - r.left) * W / r.width - L) / step)));
    cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
    tip.hidden = false;
    tip.innerHTML = `<b>${esc(labels[i])}</b><br>` + series.map(s => `${series.length > 1 ? esc(s.name) + ': ' : ''}${show(s.values[i])}`).join('<br>')
      + (band ? `<br>range ${show(band.low[i])} to ${show(band.high[i])}` : '');
    const px = x(i) * r.width / W;
    tip.style.left = `${px > r.width / 2 ? px - tip.offsetWidth - 8 : px + 8}px`;
  });
  svg.addEventListener('pointerleave', () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); });
  const table = document.createElement('details');
  table.innerHTML = '<summary class="soft">Show as a table</summary>';
  table.addEventListener('toggle', () => {
    if (!table.open || table.querySelector('table')) return;
    table.insertAdjacentHTML('beforeend', `<div class="scroll" style="max-height:220px;overflow:auto"><table><tr><th></th>${series.map(s => `<th>${esc(s.name)}</th>`).join('')}</tr>${labels.map((l, i) =>
      `<tr><td>${esc(l)}</td>${series.map(s => `<td>${show(s.values[i])}</td>`).join('')}</tr>`).join('')}</table></div>`);
  });
  holder.appendChild(table);
}
