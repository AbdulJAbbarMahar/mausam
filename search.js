// Type-ahead over every place in Pakistan; anywhere else in the world through Open-Meteo.
import { getJson, baked, num } from './data.js';
import { esc } from './chart.js';

const fold = s => s.normalize('NFKD').replace(/[̀-ͯ'`‘’-]/g, '').toLowerCase().trim();

async function find(query) {
  const q = fold(query), letter = /^[a-z]/.test(q) ? q[0] : '_';
  const rows = await baked(`places/${letter}.json`).catch(() => []);
  const starts = [], has = [];
  for (const p of rows) { // already sorted by population, so big places come first
    const name = fold(p[0]);
    if (name.startsWith(q)) starts.push(p); else if (name.includes(q)) has.push(p);
    if (starts.length >= 12) break;
  }
  return starts.concat(has).slice(0, 12);
}

export function placeSearch(holder, label, onPick) {
  holder.classList.add('search');
  holder.innerHTML = `<input type="search" placeholder="${esc(label)}" aria-label="${esc(label)}" autocomplete="off"><div class="found" hidden></div>`;
  const input = holder.querySelector('input'), list = holder.querySelector('.found');
  const pick = place => { list.hidden = true; input.value = place.name; onPick(place); };
  const add = (name, detail, place) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `${esc(name)} <small>${esc(detail)}</small>`;
    b.onclick = () => pick(place);
    list.appendChild(b);
  };
  let latest = 0;
  input.addEventListener('input', async () => {
    const mine = ++latest, query = input.value.trim();
    if (query.length < 2) { list.hidden = true; return; }
    const found = await find(query);
    if (mine !== latest) return;
    list.innerHTML = '';
    for (const [name, where, lat, lon, kind, pop] of found) add(name, `${kind}${where ? ` · ${where}` : ''}${pop > 1000 ? ` · ${num(pop)} people` : ''}`, { name, lat, lon });
    const world = document.createElement('button');
    world.type = 'button';
    world.textContent = `Search the whole world for “${query}”`;
    world.onclick = async () => {
      try {
        const r = await getJson(`https://geocoding-api.open-meteo.com/v1/search?${new URLSearchParams({ name: query, count: 8 })}`, 24);
        list.innerHTML = r.results ? '' : '<p>No place found.</p>';
        for (const p of r.results ?? []) add(p.name, [p.admin1, p.country].filter(Boolean).join(', '), { name: p.name, lat: +p.latitude.toFixed(3), lon: +p.longitude.toFixed(3) });
      } catch (error) { list.innerHTML = `<p>${esc(error.message)}</p>`; }
    };
    list.appendChild(world);
    list.hidden = false;
  });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') list.querySelector('button')?.click(); if (e.key === 'Escape') list.hidden = true; });
  document.addEventListener('click', e => { if (!holder.contains(e.target)) list.hidden = true; });
}
