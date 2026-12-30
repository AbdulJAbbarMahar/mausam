// The whole country at once: one dot for every district. No borders are drawn; the dots show the shape.
import { getJson, baked, om, num } from './data.js';
import { esc } from './chart.js';

const LAYERS = {
  temp: { label: 'Temperature', unit: '°C', from: 'weather', value: s => s.current.temperature_2m, colour: v => `hsl(${Math.max(0, Math.min(220, 220 - (v + 5) * 4.6))} 90% 60%)`, key: [-5, 10, 20, 30, 42], top: 'Hottest', bottom: 'Coldest' },
  rain: { label: 'Rain today', unit: 'mm', from: 'weather', value: s => s.daily.precipitation_sum[0], colour: v => (v < 0.1 ? 'rgba(255,255,255,.3)' : v < 5 ? '#9fd0ff' : v < 20 ? '#4a9bee' : v < 50 ? '#8a63e8' : '#ff5d8f'), key: [0, 2, 10, 30, 60], top: 'Wettest' },
  air: { label: 'Air quality', unit: 'index', from: 'air', value: s => s.current.us_aqi, colour: v => (v <= 50 ? '#3fd07a' : v <= 100 ? '#f4d03f' : v <= 150 ? '#ff9a4d' : v <= 200 ? '#ff5d5d' : v <= 300 ? '#b36bd6' : '#8e2746'), key: [30, 80, 130, 180, 250], top: 'Worst air', bottom: 'Cleanest air' },
  wind: { label: 'Wind', unit: 'km/h', from: 'weather', value: s => s.current.wind_speed_10m, colour: v => `hsl(180 70% ${Math.max(30, 92 - v * 2)}%)`, key: [0, 8, 16, 24, 32], top: 'Windiest' },
};

export async function map(box, choose) {
  box.innerHTML = '<h2>All of Pakistan, right now</h2><div class="skeleton">…</div>';
  const top = await baked('places/top.json');
  const districts = top.filter(p => p[4] === 'district'), cities = top.filter(p => p[4] === 'city' && p[5] > 900_000);
  const where = { latitude: districts.map(p => p[2]).join(), longitude: districts.map(p => p[3]).join() };
  const ask = {
    weather: () => getJson(om('api', 'forecast', { ...where, current: 'temperature_2m,wind_speed_10m', daily: 'precipitation_sum', forecast_days: 1 })),
    air: () => getJson(om('air-quality-api', 'air-quality', { ...where, current: 'us_aqi' })),
  };
  box.innerHTML = `<h2>All of Pakistan, right now</h2><div class="row layers">${Object.entries(LAYERS).map(([id, l]) => `<button data-layer="${id}">${l.label}</button>`).join('')}</div>
    <div class="glass map"></div><div class="glass extremes"></div><p class="soft">${districts.length} districts. Tap a dot to open it. Values are model estimates for the main town of each district.</p>`;
  const x = lon => (lon - 60.6) * 40, y = lat => (37.3 - lat) * 46;
  const draw = async id => {
    const layer = LAYERS[id], holder = box.querySelector('.map');
    for (const b of box.querySelectorAll('.layers button')) b.setAttribute('aria-pressed', String(b.dataset.layer === id));
    try {
      const data = [await ask[layer.from]()].flat();
      const rows = districts.map((p, i) => ({ p, v: layer.value(data[i]) })).filter(r => r.v !== null && r.v !== undefined);
      holder.innerHTML = `<div class="soft">${layer.key.map(v => `<span class="key" style="background:${layer.colour(v)}"></span>${v}`).join(' ')} ${layer.unit}</div>
        <svg viewBox="0 0 690 635" role="img" aria-label="${layer.label} in each district">${rows.map((r, i) => `<circle data-i="${i}" tabindex="0" cx="${x(r.p[3])}" cy="${y(r.p[2])}" r="11" fill="${layer.colour(r.v)}"><title>${esc(r.p[0])}: ${num(r.v)} ${layer.unit}</title></circle>`).join('')}
        ${cities.map(c => `<text x="${x(c[3]) + 13}" y="${y(c[2]) + 4}">${esc(c[0])}</text>`).join('')}</svg><p class="picked">Tap a district.</p>`;
      const sorted = [...rows].sort((a, b) => b.v - a.v);
      const list = (title, items) => `<div><h3>${title}</h3><ol>${items.map(r => `<li><button data-i="${rows.indexOf(r)}">${esc(r.p[0])}</button> ${num(r.v)} ${layer.unit}</li>`).join('')}</ol></div>`;
      box.querySelector('.extremes').innerHTML = list(layer.top, sorted.slice(0, 5)) + (layer.bottom ? list(layer.bottom, sorted.slice(-5).reverse()) : '');
      const open = e => {
        const i = e.target.dataset?.i;
        if (i === undefined) return;
        const r = rows[i];
        choose({ name: r.p[0], lat: r.p[2], lon: r.p[3] });
        location.hash = 'today';
      };
      holder.onclick = box.querySelector('.extremes').onclick = open;
      holder.onkeydown = e => { if (e.key === 'Enter') open(e); };
      holder.onpointerover = e => { const i = e.target.dataset?.i; if (i !== undefined) holder.querySelector('.picked').textContent = `${rows[i].p[0]}, ${rows[i].p[1]}: ${num(rows[i].v)} ${layer.unit}`; };
    } catch (error) { holder.innerHTML = `<p>${esc(error.message)}</p>`; }
  };
  box.querySelector('.layers').onclick = e => { if (e.target.dataset.layer) draw(e.target.dataset.layer); };
  await draw('temp');
}
