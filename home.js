// The home screen: what it is like outside, and what to do about it.
import { alerts, dailyMean, wetBulb, skyKind, airLevel, rainLevel, sunLevel, tempLevel, fogAt, band, chance, dayFeatures, kilometres, inPakistan } from './core.js';
import { warnings as official, motorway, URGENT } from './official.js';
import { getJson, baked, om, day, num, CITIES } from './data.js';
import { icon, hero, setSky } from './art.js';
import { WORDS as w } from './words.js';
import { esc } from './chart.js';
import { disasters } from './world.js';

const HOURLY = 'temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,wind_speed_10m,weather_code,precipitation_probability,visibility,is_day,wind_gusts_10m,precipitation,cloud_cover,pressure_msl,cape';
const part = hour => (hour < 5 ? 'night' : hour < 12 ? 'morning' : hour < 17 ? 'day' : hour < 20 ? 'evening' : 'night');

function wave(h, from, w) {
  const hours = Array.from({ length: 25 }, (_, k) => from + k).filter(i => h.temperature_2m[i] !== null && h.time[i]);
  const temps = hours.map(i => h.temperature_2m[i]), lo = Math.min(...temps), hi = Math.max(...temps), step = 62;
  const x = k => 34 + k * step, y = v => 92 - (v - lo) / (hi - lo || 1) * 48;
  let line = `M${x(0)},${y(temps[0])}`;
  for (let k = 1; k < temps.length; k++) line += `C${x(k - 0.5)},${y(temps[k - 1])} ${x(k - 0.5)},${y(temps[k])} ${x(k)},${y(temps[k])}`;
  return `<div class="wave" tabindex="0" role="group" aria-label="${esc(w.hours)}"><svg width="${x(temps.length - 1) + 34}" height="170">
    <path d="${line}" fill="none" stroke="#fff" stroke-width="2.5" opacity=".85"/>${hours.map((i, k) => {
      const hr = +h.time[i].slice(11, 13), rain = h.precipitation_probability[i];
      return `<circle cx="${x(k)}" cy="${y(temps[k])}" r="${k ? 3 : 6}" fill="#fff"/><text x="${x(k)}" y="${y(temps[k]) - 12}" class="big-t">${num(temps[k])}°</text>
        <svg x="${x(k) - 15}" y="102" width="30" height="30">${icon(skyKind({ code: h.weather_code[i], temp: temps[k], visibility: h.visibility[i] }), !h.is_day[i])}</svg>
        <text x="${x(k)}" y="146">${k ? `${String(hr).padStart(2, '0')}:00` : esc(w.now)}</text>${rain >= 20 ? `<text x="${x(k)}" y="163" class="drop">${rain}%</text>` : ''}`;
    }).join('')}</svg></div>`;
}

export async function home(box, place, choose) {
  box.innerHTML = `<div class="skeleton">…</div>`;
  const at = { latitude: place.lat, longitude: place.lon, timezone: 'auto' };
  const [f, air, models] = await Promise.all([
    getJson(om('api', 'forecast', { ...at, past_days: 1, forecast_days: 15,
      current: 'temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_gusts_10m,weather_code,is_day,pressure_msl,visibility,precipitation,snow_depth,freezing_level_height,soil_moisture_0_to_1cm',
      hourly: HOURLY,
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_sum,precipitation_probability_max,wind_gusts_10m_max,uv_index_max,sunrise,sunset,et0_fao_evapotranspiration,snowfall_sum' })),
    getJson(om('air-quality-api', 'air-quality', { ...at, forecast_days: 5, current: 'us_aqi,pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,ozone,carbon_monoxide,dust', hourly: 'pm2_5,dust' })).catch(() => null),
    baked('models.json').catch(() => null),
  ]);

  const c = f.current, h = f.hourly, now = h.time.indexOf(`${c.time.slice(0, 13)}:00`);
  const d = Object.fromEntries(Object.entries(f.daily).map(([k, v]) => [k, v.slice(1)])); // [0] is today; yesterday was only for the fog estimate
  const a = air?.current ?? {};
  const kind = skyKind({ code: c.weather_code, temp: c.temperature_2m, visibility: c.visibility, pm25: a.pm2_5, dust: a.dust });
  const night = !c.is_day, when = part(+c.time.slice(11, 13));
  setSky(kind, night);

  // The five answers people want.
  const feels = tempLevel(d.apparent_temperature_max[0], d.apparent_temperature_min[0]);
  const wet = rainLevel(d.precipitation_sum[0], d.precipitation_probability_max[0], d.weather_code[0]);
  const rough = d.weather_code[0] >= 95 || d.precipitation_sum[0] >= 30 || c.visibility < 500 ? 2 : wet || c.visibility < 1500 ? 1 : 0;
  let travel = { name: 'road', level: rough };
  if (models && now >= 0) {
    const worst = Math.max(...Array.from({ length: 15 }, (_, k) => fogAt(models.fog, h, now + k) ?? 0));
    const level = { High: 2, Some: 1, Low: 0 }[band(models.fog, worst)];
    if (level && level >= rough) travel = { name: 'fog', level };
  }
  const answers = [
    air && airLevel(a.us_aqi) !== null && { art: 'air', level: airLevel(a.us_aqi), text: w.air[airLevel(a.us_aqi)] },
    { art: 'umbrella', level: wet, text: w.rain[wet] },
    { art: 'road', level: travel.level, text: w[travel.name][travel.level], go: 'travel' },
    { art: 'thermo', level: feels[1], text: w.temp[feels[0]][feels[1]] },
    { art: 'sunny', level: sunLevel(d.uv_index_max[0]), text: w.sun[sunLevel(d.uv_index_max[0])] },
  ].filter(Boolean);

  const bulb = h.time.map((t, i) => (h.temperature_2m[i] === null ? null : wetBulb(h.temperature_2m[i], h.relative_humidity_2m[i])));
  d.wet_bulb = d.time.map(date => { const v = bulb.filter((x, i) => x !== null && h.time[i].startsWith(date)); return v.length ? Math.max(...v) : null; });
  if (air) {
    const pm = dailyMean(air.hourly.time, air.hourly.pm2_5);
    d.pm2_5 = d.time.map(date => pm.find(p => p.date === date)?.value ?? null);
    d.dust = d.time.map(date => { const v = air.hourly.dust.filter((x, i) => x !== null && air.hourly.time[i].startsWith(date)); return v.length ? Math.max(...v) : null; });
  }
  const warnings = alerts(d);
  const days = [c.time.slice(0, 10), d.time[1]].map(date => dayFeatures(h, date));
  const chances = !models || days.some(x => !x) ? [] : Object.entries(models.days).map(([name, m]) => ({ name, p: days.map(x => chance(m, x)), m }));
  const far = models && Math.min(...Object.values(models.airports).map(a => kilometres([place.lat, place.lon], a))) > 200;
  const local = inPakistan(place);
  const [line1] = w.headline(w.sky[kind], w.part[when]);
  const spread = Math.min(...d.temperature_2m_min), range = Math.max(...d.temperature_2m_max) - spread || 1;

  box.innerHTML = `
  <div class="hero">
    <div class="hero-text"><h2>${esc(line1)}<span>${esc(w.in(place.name))}</span></h2>
      <p>${esc(answers.filter(x => x.level).map(x => x.text[1]).slice(0, 2).join(' ') || answers[0].text[1])}</p></div>
    ${hero(kind, night)}
    <div class="hero-temp"><div class="temp">${num(c.temperature_2m)}°</div>
      <div>${esc(w.feels)} <b>${num(c.apparent_temperature)}°</b></div>
      <div>${esc(w.wind)} <b>${num(c.wind_speed_10m)} km/h</b></div>
      <div>${esc(w.humidity)} <b>${num(c.relative_humidity_2m)}%</b></div></div>
  </div>
  <div class="cities"></div>
  <h3>${esc(w.todo)}</h3>
  <div class="answers">${answers.map(x => `<${x.go ? `a href="#${x.go}"` : 'div'} class="glass answer l${x.level}">${icon(x.art)}
    <span class="chip">${['✓', '!', '✕'][x.level]} ${esc(w.level[x.level])}</span><strong>${esc(x.text[0])}</strong><span>${esc(x.text[1])}</span></${x.go ? 'a' : 'div'}>`).join('')}</div>
  ${local ? `<h3>${esc(w.official)}</h3><div class="official"><div class="glass">…</div></div><div class="roads"></div>` : ''}
  <h3>${esc(w.alerts)}</h3>
  <div class="warnings">${warnings.length ? warnings.map(x => `<div class="glass warning ${x.severity}"><strong>⚠ ${esc(x.title)}</strong><span>${day(x.first)}${x.days > 1 ? ` · ${x.days} days` : ''}${x.unit === 'storm code' ? '' : ` · ${x.peak} ${esc(x.unit)}`}</span></div>`).join('') : `<div class="glass">✓ ${esc(w.none)}</div>`}</div>
  <div class="world-alerts"></div>
  ${chances.length ? `<h3>${esc(w.chances)}</h3><div class="chances">${chances.map(x => `<div class="glass"><strong>${esc(w.hazard[x.name])}</strong>${x.p.map((p, i) =>
    `<p><span>${esc(i ? w.tomorrow : w.today)}</span><b>${Math.round(100 * p)}%</b><em class="${band(x.m, p)}">${esc(w.odds[band(x.m, p)])}</em></p>`).join('')}</div>`).join('')}</div>
  <p class="soft">${esc(far ? w.far : w.learned)}</p>` : ''}
  <h3>${esc(w.hours)}</h3>
  <div class="glass">${wave(h, now, w)}</div>
  <h3>${esc(w.days)}</h3>
  <div class="glass days">${d.time.map((date, i) => {
    const lo = d.temperature_2m_min[i], hi = d.temperature_2m_max[i], rain = d.precipitation_probability_max[i];
    return `<div class="day-row"><span>${i ? new Date(`${date}T00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' }) : esc(w.today)}</span>
      ${icon(skyKind({ code: d.weather_code[i], temp: hi }))}<span class="drop">${rain >= 20 ? `${rain}%` : ''}</span><span>${num(lo)}°</span>
      <span class="range"><i style="left:${100 * (lo - spread) / range}%;width:${100 * (hi - lo) / range}%"></i></span><b>${num(hi)}°</b></div>`;
  }).join('')}</div>
  <details class="glass more"><summary>${esc(w.more)}</summary><div class="stats"></div><div class="quakes"></div></details>
  <p class="soft">${esc(w.updated(c.time.slice(11, 16)))} · Open-Meteo</p>`;

  const stat = (label, value, hint) => `<div><span>${label}</span><b>${value}</b><small>${hint}</small></div>`;
  const stats = box.querySelector('.stats');
  stats.innerHTML = [
    stat('Wind gusts', `${num(c.wind_gusts_10m)} km/h`, 'Strongest short blasts'),
    stat('Visibility', c.visibility === null ? '–' : `${num(c.visibility / 1000, 1)} km`, 'How far you can see'),
    stat('Air pressure', `${num(c.pressure_msl)} hPa`, 'A quick fall often brings bad weather'),
    stat('Sunrise / sunset', `${d.sunrise[0].slice(11)} / ${d.sunset[0].slice(11)}`, 'Local time'),
    stat('Sun strength', num(d.uv_index_max[0]), 'UV index: 8 and up is very strong'),
    air ? stat('Fine dust PM2.5', `${num(a.pm2_5)} µg/m³`, 'Tiny particles that reach the lungs') : '',
    air ? stat('Coarse dust PM10', `${num(a.pm10)} µg/m³`, 'Dust and soot') : '',
    air ? stat('Nitrogen dioxide', `${num(a.nitrogen_dioxide)} µg/m³`, 'Mostly traffic') : '',
    air ? stat('Sulphur dioxide', `${num(a.sulphur_dioxide)} µg/m³`, 'Burning coal and oil') : '',
    air ? stat('Ozone', `${num(a.ozone)} µg/m³`, 'Irritates lungs on sunny days') : '',
    air ? stat('Carbon monoxide', `${num(a.carbon_monoxide)} µg/m³`, 'Smoke and exhaust') : '',
    stat('Soil wetness', `${num(100 * c.soil_moisture_0_to_1cm)}%`, 'Water in the top soil'),
    stat('Crop water use today', `${num(d.et0_fao_evapotranspiration[0], 1)} mm`, 'What fields lose to sun and wind'),
    stat('Freezing height', `${num(c.freezing_level_height)} m`, 'Snow and glaciers melt below this'),
    c.snow_depth > 0 ? stat('Snow on ground', `${num(100 * c.snow_depth)} cm`, 'Model estimate') : '',
  ].join('');

  // Extras that must never hold up or break the screen.
  if (local) {
    official(place).then(list => {
      const item = x => `<details class="glass warning ${x.here ? 'serious' : ''}"><summary><strong>⚠ ${esc(x.title)}</strong><span>${x.here ? `<span>${esc(w.yourArea)}</span> · ` : ''}until ${day(x.until)}</span></summary><p>${esc(x.text)}</p><p>${esc(x.advice)}</p></details>`;
      const mine = list.filter(x => x.here), rest = list.filter(x => !x.here);
      box.querySelector('.official').innerHTML = (mine.length ? mine.map(item).join('') : `<div class="glass">✓ ${esc(w.officialNone)}</div>`)
        + (rest.length ? `<h4>${esc(w.elsewhere)}</h4>${rest.map(item).join('')}` : '');
    }).catch(() => { box.querySelector('.official').innerHTML = `<div class="glass">${esc(w.officialFail)}</div>`; });
    motorway().then(m => {
      const urgent = m.list.filter(a => URGENT.includes(a.category));
      box.querySelector('.roads').innerHTML = `<h3>${esc(w.motorways)}</h3><a class="glass warning ${urgent.length ? 'serious' : ''}" href="#travel"><strong>${esc(urgent.length ? w.roadIssues(urgent.length) : w.roadClear)}</strong>
        <span>${urgent.slice(0, 3).map(a => esc(a.title)).join(' · ')}</span></a>`;
    }).catch(() => { box.querySelector('.roads').innerHTML = `<h3>${esc(w.motorways)}</h3><a class="glass warning" href="tel:130"><strong>${esc(w.roadDown)}</strong></a>`; });
  }
  const others = Object.entries(CITIES).filter(([n]) => n !== place.name);
  getJson(om('api', 'forecast', { latitude: others.map(o => o[1][0]).join(), longitude: others.map(o => o[1][1]).join(), current: 'temperature_2m,weather_code,is_day' })).then(list => {
    const row = box.querySelector('.cities');
    for (const [k, [name, [lat, lon]]] of others.entries()) {
      const s = [list].flat()[k].current, b = document.createElement('button');
      b.className = 'glass city';
      b.innerHTML = `${icon(skyKind({ code: s.weather_code, temp: s.temperature_2m }), !s.is_day)}<b>${num(s.temperature_2m)}°</b><span>${esc(name)}</span>`;
      b.onclick = () => choose({ name, lat, lon });
      row.appendChild(b);
    }
  }).catch(() => {});
  disasters().then(list => {
    if (list.length) box.querySelector('.world-alerts').innerHTML = list.slice(0, 4).map(x => `<a class="glass warning serious" href="${esc(x.link)}" target="_blank" rel="noopener"><strong>⚠ ${esc(x.title)}</strong><span>${esc(x.level)} alert · GDACS (UN and EU)</span></a>`).join('');
  }).catch(() => {});
  getJson(`https://marine-api.open-meteo.com/v1/marine?${new URLSearchParams({ latitude: place.lat, longitude: place.lon, current: 'sea_surface_temperature,wave_height' })}`).then(m => {
    if (m.current?.sea_surface_temperature != null && place.lat < 26) stats.insertAdjacentHTML('beforeend', stat('Sea temperature', `${num(m.current.sea_surface_temperature, 1)} °C`, 'Warm seas feed storms') + stat('Waves', `${num(m.current.wave_height, 1)} m`, 'Height at the coast'));
  }).catch(() => {});
  getJson(`https://earthquake.usgs.gov/fdsnws/event/1/query?${new URLSearchParams({ format: 'geojson', latitude: place.lat, longitude: place.lon, maxradiuskm: 500, minmagnitude: 4, orderby: 'time', limit: 6, starttime: new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10) })}`).then(q => {
    box.querySelector('.quakes').innerHTML = `<h4>Earthquakes within 500 km, last 30 days (4 and up)</h4>${q.features.length ? `<table>${q.features.map(x =>
      `<tr><td>${num(x.properties.mag, 1)}</td><td>${esc(x.properties.place)}</td><td>${day(new Date(x.properties.time).toISOString())}</td></tr>`).join('')}</table>` : '<p>None.</p>'}`;
  }).catch(() => {});

  if (navigator.share) {
    const share = document.createElement('button');
    share.textContent = '📤';
    share.setAttribute('aria-label', 'Share');
    share.onclick = () => navigator.share({ title: 'Mausam', text: `${place.name}: ${answers.map(x => x.text[0]).join(' · ')}\nForecast only, not an official warning.`, url: location.href }).catch(() => {});
    box.querySelector('.hero-text').appendChild(share);
  }
}
