// node test.mjs            calculations, plus a replay of known floods and heatwaves (downloads once into raw/)
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import * as c from './core.js';

assert.equal(c.percentile([1, 2, 3, 4], 50), 2.5);
assert.equal(c.mean([2, null, 4]), 3);
const rising = Array.from({ length: 30 }, (_, i) => ({ year: 1990 + i, value: i + (i % 3) }));
assert.ok(c.trend(rising).clear && c.trend(rising).perDecade > 9);
assert.equal(c.trend(rising.map((r, i) => ({ ...r, value: i % 2 }))).clear, false);
assert.deepEqual(c.yearly(['2020-07-01', '2020-08-01', '2021-07-01'], [1, 2, 3], c.sum, { minDays: 2 }), [{ year: 2020, value: 3 }]);

// Rain: every day 1 mm in 1991-2020, 2 mm in the year asked about, so "much wetter".
const time = [], rain = [];
for (let d = new Date('1991-01-01T00:00Z'); d <= new Date('2021-03-01T00:00Z'); d.setUTCDate(d.getUTCDate() + 1)) {
  time.push(d.toISOString().slice(0, 10)); rain.push(d.getUTCFullYear() === 2021 ? 2 : 1);
}
assert.deepEqual([c.rainCompare(time, rain, 30).pct, c.rainCompare(time, rain, 30).label], [200, 'Much wetter than usual']);

const stats = { p10: Array(12).fill(10), p50: Array(12).fill(100), p90: Array(12).fill(200) };
assert.deepEqual([5, 60, 100, 150, 300, null].map(v => c.riverStatus(v, stats, 8)), ['Far below usual', 'Below usual', 'Usual', 'Above usual', 'Far above usual', 'No data']);

const hot = c.alerts({ time: ['a', 'b', 'c'], apparent_temperature_max: [41, 51, 30], temperature_2m_min: [5, -1, 5], precipitation_sum: [0, null, 0] });
assert.deepEqual(hot.map(a => [a.title, a.first, a.days, a.peak]), [['Extreme heat', 'a', 2, 51], ['Freezing', 'b', 1, -1]]);

assert.ok(Math.abs(c.wetBulb(20, 50) - 13.7) < 0.1);
assert.equal(c.airAdvice(228)[0], 'Very unhealthy');
assert.ok(Math.abs(c.kilometres([31.55, 74.34], [33.68, 73.05]) - 267) < 5);
assert.deepEqual(c.arrivals([['a', 31, 73], ['b', 32, 73]], 4), [4, 6]);

const models = JSON.parse(await readFile('models.json')), fog = models.fog;
assert.ok(Math.abs(c.fogChance(fog, ...fog.example.input) - fog.example.chance) < 0.002, 'app and training script disagree on fog');
assert.ok(fog.some < fog.high);
const sample = { time: [] };
for (const [k, name] of c.DAY_VARS.entries()) sample[name] = models.example.hours.map(row => row[k]);
sample.time = models.example.hours.map((_, h) => `${models.example.date}T${String(h).padStart(2, '0')}:00`);
const inputs = c.dayFeatures(sample, models.example.date);
assert.equal(c.dayFeatures(sample, '2000-01-01'), null);
assert.ok(Object.keys(models.days).length > 0, 'no day model survived');
for (const [name, m] of Object.entries(models.days)) assert.ok(Math.abs(c.chance(m, inputs) - models.example.chance[name]) < 0.005, `app and training script disagree on ${name}`);
assert.ok(c.inPolygon([31.5, 74.3], [[30, 73], [33, 73], [33, 76], [30, 76]]) && !c.inPolygon([24.9, 67], [[30, 73], [33, 73], [33, 76], [30, 76]]));
assert.ok(c.inPakistan({ lat: 24.86, lon: 67.01 }) && !c.inPakistan({ lat: 51.5, lon: 0 }));
assert.equal(c.skyKind({ code: 1, temp: 9, visibility: 5000, pm25: 120 }), 'smog');
assert.deepEqual([c.skyKind({ code: 95, temp: 30 }), c.skyKind({ code: 0, temp: 41 }), c.skyKind({ code: 61, temp: 20 })], ['storm', 'heat', 'rain']);
assert.deepEqual([c.airLevel(40), c.airLevel(120), c.airLevel(250), c.airLevel(undefined)], [0, 1, 2, null]);
assert.equal(c.upstreamTrend([...Array(7).fill(10), ...Array(8).fill(20)]), 'Rising');
assert.equal(c.windFrom(350), 'north');
assert.deepEqual(c.parseYearly('#x\nYear,Anomaly\n2024,1.29\n2025,-99\n'), c.parseYearly('#x\nYear,Anomaly\n2024,1.29\n2025,-99\n'));
const nasa = c.fromPower({ properties: { parameter: { T2M_MAX: { 20260101: 20, 20260102: -999 }, T2M_MIN: { 20260101: 5, 20260102: 6 }, PRECTOTCORR: { 20260101: 0, 20260102: 1 } } } });
assert.deepEqual([nasa.daily.time[1], nasa.daily.temperature_2m_max], ['2026-01-02', [20, null]]);
const places = JSON.parse(await readFile('places/top.json'));
assert.ok(places.filter(p => p[4] === 'district').length > 140 && places.some(p => p[0] === 'Thar Desert'));
assert.ok(places.every(p => p[2] > 23 && p[2] < 38 && p[3] > 60 && p[3] < 79), 'a place lies outside Pakistan');
console.log('calculations: all passed');

/* ---------- replay of known events ---------- */
const data = JSON.parse(await readFile('data.json'));
await mkdir('raw', { recursive: true });
async function era5(name, lat, lon, start, end, daily, saved = name) { // saved: a file build.mjs already downloaded
  for (const file of [saved, name]) try { return JSON.parse(await readFile(`raw/${file}.json`)).daily; } catch {}
  const res = await fetch(`https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&start_date=${start}&end_date=${end}&daily=${daily}&timezone=auto`, { signal: AbortSignal.timeout(60000) });
  assert.ok(res.ok, `${name}: ${res.status}`);
  const text = await res.text(); await writeFile(`raw/${name}.json`, text); return JSON.parse(text).daily;
}
const rank = (rows, year, key) => 1 + rows.filter(r => r[key] > rows.find(x => x.year === year)[key]).length;
for (const river of ['Indus at Sukkur', 'Indus at Guddu', 'Kabul at Nowshera']) {
  const rows = data.rivers.find(r => r.name === river).years.map(([year, avg, peak]) => ({ year, avg, peak }));
  console.log(`${river}: flood peak rank of ${rows.length} years: 2010 = ${rank(rows, 2010, 'peak')}, 2022 = ${rank(rows, 2022, 'peak')}`);
}
for (const [name, lat, lon, saved] of [['Larkana', 27.56, 68.21, `place_4_${new Date().getUTCFullYear() - 1}`], ['Nawabshah', 26.24, 68.41, `place_5_${new Date().getUTCFullYear() - 1}`]]) {
  let d;
  try { d = await era5(`event_rain_${name}`, lat, lon, '1961-01-01', '2025-12-31', 'precipitation_sum', saved); }
  catch (error) { console.log(`${name}: skipped, ${error.message}`); continue; }
  const rows = c.yearly(d.time, d.precipitation_sum, c.sum, { months: [7, 8, 9], minDays: 92 });
  console.log(`${name}: 2022 monsoon rank ${rank(rows, 2022, 'value')} of ${rows.length} (${Math.round(rows.find(r => r.year === 2022).value)} mm)`);
  assert.equal(rank(rows, 2022, 'value'), 1);
}
for (const [label, lat, lon, start, end] of [['Karachi heatwave June 2015', 24.86, 67.01, '2015-06-15', '2015-06-30'], ['Nawabshah heat April 2026', 26.24, 68.41, '2026-04-15', '2026-04-29'], ['Lahore heat April 2026', 31.55, 74.34, '2026-04-15', '2026-04-29']]) {
  let d;
  try { d = await era5(`event_${label.replaceAll(' ', '_')}`, lat, lon, start, end, 'apparent_temperature_max,temperature_2m_max,precipitation_sum'); }
  catch (error) { console.log(`${label}: skipped, ${error.message}`); continue; }
  const heat = c.alerts(d).find(a => a.title.includes('heat'));
  console.log(`${label}: hottest ${Math.max(...d.temperature_2m_max)}°C; app would show ${heat ? `"${heat.title}" (${heat.days} days, feels like ${heat.peak}°C)` : 'no heat alert'}`);
}
