// Run by the daily job (or by hand: node build.mjs). Puts into data.json the things a browser cannot read
// live or should not work out every visit. If a source fails, yesterday's figures for it are kept.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { RIVERS, SOURCES, percentile, mean, compare, yearMeans, parseYearly, parseSea } from './core.js';

const thisYear = new Date().getUTCFullYear(), lastYear = thisYear - 1;
const old = JSON.parse(await readFile('data.json', 'utf8').catch(() => '{}'));
await mkdir('raw', { recursive: true });

async function fetchText(url) {
  for (let attempt = 1; ; attempt++) {
    let res, wait = 5000; // a dropped connection or failed lookup: try again shortly
    try {
      res = await fetch(url, { headers: { 'user-agent': 'climate-app-build' }, signal: AbortSignal.timeout(60000) });
      if (res.ok) return await res.text();
      if (res.status === 429) wait = 65000; // the free service limits requests per minute
    } catch (error) { if (attempt === 4) throw error; }
    if (attempt === 4) throw new Error(`${res.status} ${url}`);
    await new Promise(r => setTimeout(r, wait));
  }
}
// Finished years never change, so they are downloaded once and kept.
async function kept(name, url) {
  try { return await readFile(`raw/${name}`, 'utf8'); } catch { /* not downloaded yet */ }
  const text = await fetchText(url);
  await writeFile(`raw/${name}`, text);
  return text;
}
const failed = [];
async function part(key, work) {
  try { return await work(); }
  catch (error) { failed.push(`${key}: ${error.message}`); return old[key]; }
}
const r1 = v => Math.round(v * 10) / 10;

const rivers = await part('rivers', async () => {
  const out = [];
  for (const [i, [name, lat, lon]] of RIVERS.entries()) {
    const { daily } = JSON.parse(await kept(`river_${i}_${lastYear}.json`, `https://flood-api.open-meteo.com/v1/flood?latitude=${lat}&longitude=${lon}&daily=river_discharge&start_date=1997-01-01&end_date=${lastYear}-12-31`));
    const months = Array.from({ length: 12 }, () => []), years = {};
    daily.time.forEach((t, j) => {
      const v = daily.river_discharge[j];
      if (v === null) return;
      months[+t.slice(5, 7) - 1].push(v);
      (years[t.slice(0, 4)] ??= []).push(v);
    });
    out.push({ name, lat, lon,
      p10: months.map(m => r1(percentile(m, 10))), p50: months.map(m => r1(percentile(m, 50))), p90: months.map(m => r1(percentile(m, 90))),
      years: Object.entries(years).filter(([, v]) => v.length >= 360).map(([y, v]) => [+y, r1(mean(v)), r1(Math.max(...v))]) });
  }
  return out;
});

const karachi = await part('karachi', async () => yearMeans((await fetchText('https://psmsl.org/data/obtaining/rlr.monthly.data/204.rlrdata'))
  .split('\n').map(l => l.split(';').map(Number)).filter(c => c[1] > 0).map(c => [Math.floor(c[0]), c[1]]), 11));
const sea = await part('sea', async () => parseSea(await fetchText(SOURCES.sea())));
const temp = await part('temp', async () => parseYearly(await fetchText(SOURCES.temp(thisYear))));
const co2 = await part('co2', async () => parseYearly(await fetchText(SOURCES.co2())));

// ---- far-away patterns, and whether each has mattered for Pakistan's own rain since 1961 ----
const monthly = {}; // key -> { "1961-7": value }
const latest = {};
const SEASONS = ['DJF', 'JFM', 'FMA', 'MAM', 'AMJ', 'MJJ', 'JJA', 'JAS', 'ASO', 'SON', 'OND', 'NDJ'];
const INDEX = {
  oni: ['https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt', text => text.split('\n').map(l => l.trim().split(/\s+/)).filter(c => /^\d{4}$/.test(c[1])).map(c => [+c[1], SEASONS.indexOf(c[0]) + 1, +c[3]])],
  iod: ['https://www.cpc.ncep.noaa.gov/products/international/ocean_monitoring/indian/IODMI/mnth.ersstv5.clim19912020.dmi_current.txt', text => text.split('\n').map(l => l.trim().split(/\s+/).map(Number))
    .filter(c => c.length === 5 && c[0] > 1900).map(c => [c[0], c[1], c[4]])],
  nao: ['https://www.cpc.ncep.noaa.gov/products/precip/CWlink/pna/norm.nao.monthly.b5001.current.ascii', text => text.split('\n').map(l => l.trim().split(/\s+/).map(Number)).filter(c => c.length === 3 && c[0] > 1800)],
};
for (const [key, [url, parse]] of Object.entries(INDEX)) {
  try {
    const rows = parse(await fetchText(url));
    monthly[key] = Object.fromEntries(rows.map(([y, m, v]) => [`${y}-${m}`, v]));
    latest[key] = rows.at(-1);
  } catch (error) { failed.push(`${key}: ${error.message}`); }
}

const PLACES = [[33.68, 73.05], [34.01, 71.58], [31.55, 74.34], [30.2, 71.47], [27.56, 68.21], [26.24, 68.41]];
const climate = await part('links', async () => {
  if (Object.keys(monthly).length < 3) throw new Error('an index is missing');
  const monsoon = {}, winter = {}, summer = {};
  for (const [i, [lat, lon]] of PLACES.entries()) {
    const { daily } = JSON.parse(await kept(`place_${i}_${lastYear}.json`, `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&daily=precipitation_sum,temperature_2m_max&start_date=1961-01-01&end_date=${lastYear}-12-31&timezone=auto`));
    daily.time.forEach((t, j) => {
      const y = +t.slice(0, 4), m = +t.slice(5, 7), rain = daily.precipitation_sum[j] / PLACES.length;
      if (m >= 7 && m <= 9) monsoon[y] = (monsoon[y] ?? 0) + rain;
      if (m === 12 || m <= 3) winter[m === 12 ? y + 1 : y] = (winter[m === 12 ? y + 1 : y] ?? 0) + rain; // Dec belongs to the next year's winter
      if (m >= 4 && m <= 6) (summer[y] ??= []).push(daily.temperature_2m_max[j]);
    });
  }
  const years = Object.keys(monsoon).map(Number).filter(y => y > 1961);
  const average = (key, list) => { const v = list.map(([y, m]) => monthly[key][`${y}-${m}`]); return v.every(x => x !== undefined) ? mean(v) : undefined; };
  const summerIndex = (key, y) => (key === 'oni' ? monthly.oni[`${y}-8`] : average(key, [[y, 7], [y, 8], [y, 9]])); // ONI month 8 = July-September
  const winterIndex = (key, y) => (key === 'oni' ? monthly.oni[`${y}-1`] : average(key, [[y - 1, 12], [y, 1], [y, 2], [y, 3]]));
  const links = Object.keys(INDEX).flatMap(key => [
    { key, season: 'monsoon', ...pick(compare(years.map(y => ({ x: summerIndex(key, y), y: monsoon[y] })))) },
    { key, season: 'winter', ...pick(compare(years.map(y => ({ x: winterIndex(key, y), y: winter[y] })))) },
  ]);
  return { links, enso: {
    monsoon: compare(years.map(y => ({ x: summerIndex('oni', y), y: monsoon[y] }))),
    // Heat before the monsoon follows the winter just gone, so it is set against that winter's index.
    summer: compare(years.map(y => ({ x: winterIndex('oni', y), y: mean(summer[y]) }))),
    years: `${years[0]}–${years.at(-1)}`,
  } };
});
function pick({ r, clear }) { return { r, clear }; }

// part() hands back old.links on failure, so read both pieces from whichever shape arrived.
const links = climate?.links ?? old.links, ensoStats = climate?.enso ?? old.enso;
const month = (y, m) => new Date(Date.UTC(y, m - 1)).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const oniRows = monthly.oni ? Object.entries(monthly.oni).slice(-14).map(([k, v]) => { const [y, m] = k.split('-').map(Number); return [`${SEASONS[m - 1]} ${y}`, v]; }) : old.enso?.latest;
const state = (v, limit, up, down) => (v >= limit ? up : v <= -limit ? down : 'neutral');
const index = (key, title, why, limit, up, down, when) => {
  if (!latest[key]) return old.indices?.find(i => i.key === key);
  const [y, m, v] = latest[key];
  return { key, title, why, value: Math.round(v * 100) / 100, when: when(y, m), state: state(v, limit, up, down) };
};
const indices = [
  index('oni', 'El Niño and La Niña (Pacific Ocean)', 'A warm or cool Pacific shifts rain around the world.', 0.5, 'El Niño', 'La Niña', (y, m) => `${SEASONS[m - 1]} ${y}`),
  index('iod', 'Indian Ocean Dipole', 'Whether the western or eastern Indian Ocean is warmer changes how much moisture drifts our way.', 0.4, 'positive (west warmer)', 'negative', month),
  index('nao', 'North Atlantic Oscillation', 'A pressure see-saw over the Atlantic that helps steer winter storms toward the Karakoram and Hindu Kush.', 0.5, 'positive', 'negative', month),
].filter(Boolean);

await writeFile('data.json', JSON.stringify({ built: new Date().toISOString().slice(0, 10), rivers, karachi, sea, temp, co2, links, indices, enso: { ...ensoStats, latest: oniRows } }));
console.log('links', JSON.stringify(links));
console.log('indices', JSON.stringify(indices.map(i => [i.key, i.value, i.when, i.state])));
if (failed.length) console.log('KEPT OLD DATA FOR:', failed.join(' | '));
