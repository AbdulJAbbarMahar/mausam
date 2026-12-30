import { fromPower, RIVERS, CUSECS, sum, mean, yearly, trend, rainCompare, riverStatus, fogAt, band, arrivals, kilometres } from './core.js';
import { motorway, URGENT } from './official.js';
import { getJson, baked, om, day, clock, num, nowInPakistan, CITIES } from './data.js';
import { chart, esc } from './chart.js';
import { icon, setSky } from './art.js';
import { home } from './home.js';
import { map } from './map.js';
import { drivers } from './drivers.js';
import { placeSearch } from './search.js';
import { disasters, series, emissions, seaNow } from './world.js';

const TABS = { today: ['partly', 'Home'], map: ['dust', 'Map'], travel: ['road', 'Road'], why: ['air', 'Why'], rivers: ['umbrella', 'Rivers'],
  rain: ['rain', 'Rain'], climate: ['thermo', 'Climate'], world: ['fog', 'World'], help: ['storm', 'Help'] };
const OWN = 'My own trip';
const ROUTES = {
  'M-2 Lahore – Islamabad': [['Lahore (Thokar)', 31.47, 74.24], ['Sheikhupura', 31.71, 73.98], ['Pindi Bhattian', 31.9, 73.27], ['Kot Momin', 32.19, 73.03], ['Bhera', 32.48, 72.91], ['Kallar Kahar', 32.78, 72.7], ['Chakri', 33.3, 72.75], ['Islamabad', 33.6, 72.85]],
  'M-1 Islamabad – Peshawar': [['Islamabad', 33.66, 72.85], ['Burhan', 33.83, 72.66], ['Swabi', 34.07, 72.47], ['Rashakai', 34.09, 72.05], ['Peshawar', 34.01, 71.65]],
  'M-3 Lahore – Abdul Hakeem': [['Lahore (Faizpur)', 31.56, 74.2], ['Nankana', 31.37, 73.72], ['Jaranwala', 31.33, 73.42], ['Samundri', 31.06, 72.95], ['Darkhana', 30.72, 72.37], ['Abdul Hakeem', 30.55, 72.13]],
  'M-4 Pindi Bhattian – Multan': [['Pindi Bhattian', 31.9, 73.27], ['Faisalabad', 31.45, 73.13], ['Gojra', 31.15, 72.69], ['Shorkot', 30.83, 72.07], ['Abdul Hakeem', 30.55, 72.13], ['Multan', 30.22, 71.55]],
  'M-5 Multan – Sukkur': [['Multan', 30.1, 71.45], ['Jalalpur Pirwala', 29.5, 71.22], ['Uch Sharif', 29.23, 71.06], ['Zahir Pir', 28.81, 70.52], ['Rahim Yar Khan', 28.42, 70.3], ['Ghotki', 28.01, 69.32], ['Sukkur', 27.72, 68.9]],
  'M-9 Karachi – Hyderabad': [['Karachi', 25.02, 67.3], ['Nooriabad', 25.17, 67.8], ['Hyderabad', 25.4, 68.3]],
  'M-11 Lahore – Sialkot': [['Lahore', 31.62, 74.3], ['Muridke', 31.8, 74.25], ['Gujranwala', 32.15, 74.4], ['Sambrial', 32.47, 74.35], ['Sialkot', 32.49, 74.53]],
  'N-5 Lahore – Multan': [['Lahore', 31.38, 74.2], ['Phool Nagar', 31.2, 73.95], ['Okara', 30.81, 73.45], ['Sahiwal', 30.66, 73.11], ['Mian Channu', 30.44, 72.35], ['Multan', 30.22, 71.55]],
};

const $ = (s, root = document) => root.querySelector(s);
let place = JSON.parse(localStorage.getItem('place') || 'null') || { name: 'Lahore', lat: 31.55, lon: 74.34 };
let shown = null; // which tab+place is on screen
const here = () => ({ latitude: place.lat, longitude: place.lon, timezone: 'auto' });
const card = (parent, html = '', cls = '') => { const c = document.createElement('div'); c.className = `card ${cls}`; c.innerHTML = html; parent.appendChild(c); return c; };
const fail = (box, error) => card(box, `<strong>Could not load this.</strong> ${esc(error.message)}`, 'alert');
const block = async (box, work) => { // one part failing must not blank the others
  const holder = document.createElement('div'); box.appendChild(holder);
  holder.innerHTML = '<p class="soft">Loading…</p>';
  try { await work(holder); }
  catch (e) { console.error(e); holder.innerHTML = ''; fail(holder, e); }
};


// Points about every 40 km on a straight line between two places.
function straight(from, to) {
  const km = kilometres([from.lat, from.lon], [to.lat, to.lon]), n = Math.min(14, Math.max(1, Math.ceil(km / 40)));
  return Array.from({ length: n + 1 }, (_, i) => [i === 0 ? from.name : i === n ? to.name : `About ${Math.round(km * i / n)} km on`, from.lat + (to.lat - from.lat) * i / n, from.lon + (to.lon - from.lon) * i / n]);
}

/* ---------- Road travel ---------- */
const ROAD = { title: 'Is the road safe to travel?', fog: { High: 'High fog risk: avoid this time if you can', Some: 'Some fog risk: check before you go', Low: 'Low fog risk' },
  bad: 'Motorway Police: closure or fog notice on this road', good: 'Motorway Police: no closure or fog notice on this road now', down: 'Could not reach the Motorway Police feed. Call 130.',
  note: 'Open or closed comes live from the Motorway Police. The fog chance is this app’s own estimate. Call <a href="tel:130">130</a> before you leave; in fog season they advise travelling between 10 am and 6 pm.' };
function liveStatus(el, m, code) {
  const t = ROAD;
  if (!m) { card(el, `<strong>${t.down}</strong>`, 'alert serious'); return; }
  const mine = m.list.filter(a => !code || a.route_name === code), urgent = mine.filter(a => URGENT.includes(a.category)), rest = mine.filter(a => !URGENT.includes(a.category));
  const row = a => `<li><strong>${esc(a.title)}</strong>${esc(a.location_display)}<br><span class="note">${esc(a.message)}</span></li>`;
  card(el, `<strong>${urgent.length ? t.bad : t.good}</strong>${urgent.length ? `<ul>${urgent.slice(0, 8).map(row).join('')}</ul>` : ''}${rest.length ? `<details><summary><span dir="ltr">Road works and diversions (${rest.length})</span></summary><ul>${rest.slice(0, 20).map(row).join('')}</ul></details>` : ''}<p class="note" dir="ltr">NHMP, updated ${esc(m.updated)}</p>`,
    `alert ${urgent.length ? 'serious' : 'fine'}`);
}

async function travel(box) {
  box.innerHTML = `<h2>${ROAD.title}</h2>`;
  const start = nowInPakistan();
  const controls = card(box, `<div class="row"><label>Road <select id="route">${Object.keys(ROUTES).map(r => `<option>${r}</option>`).join('')}<option>${OWN}</option></select></label>
    <label><input type="checkbox" id="back"> Other direction</label> <label>Leaving <select id="when"></select></label></div>
    <p class="note">${ROAD.note}</p>`);
  const own = document.createElement('div'); own.className = 'row'; own.hidden = true; controls.appendChild(own);
  const ends = {};
  for (const [key, label] of [['from', 'From: any town or village'], ['to', 'To: any town or village']]) {
    const holder = document.createElement('div'); own.appendChild(holder);
    placeSearch(holder, label, p => { ends[key] = p; if (ends.from && ends.to) draw(); });
  }
  const out = document.createElement('div'); box.appendChild(out);
  const when = $('#when', controls);
  const draw = async () => {
    const chosen = when.value;
    out.innerHTML = '';
    await block(out, async el => {
      const name = $('#route', controls).value;
      own.hidden = name !== OWN;
      if (name === OWN && !(ends.from && ends.to)) { el.innerHTML = '<p>Choose where you start and where you are going.</p>'; return; }
      const road = name === OWN ? straight(ends.from, ends.to) : ROUTES[name];
      const points = $('#back', controls).checked ? [...road].reverse() : road;
      const [{ fog }, list, live] = await Promise.all([baked('models.json'), getJson(om('api', 'forecast', { latitude: points.map(p => p[1]).join(), longitude: points.map(p => p[2]).join(), forecast_days: 3, hourly: 'temperature_2m,relative_humidity_2m,dew_point_2m,wind_speed_10m,precipitation,wind_gusts_10m' })), motorway().catch(() => null)]);
      const sites = Array.isArray(list) ? list : [list];
      const times = sites[0].hourly.time, first = times.indexOf(start);
      if (!when.options.length) for (let i = first; i < first + 48 && i < times.length; i++) when.add(new Option(clock(times[i]), times[i]));
      const leaving = times.indexOf(chosen || when.value);
      const risk = (site, i) => fogAt(fog, site.hourly, i);
      const trip = arrivals(points, leaving).map((i, k) => {
        const j = Math.min(i, times.length - 1), h = sites[k].hourly;
        const extra = [h.precipitation[j] >= 4 && 'heavy rain', h.wind_gusts_10m[j] >= 60 && 'strong wind', h.temperature_2m[j] >= 42 && 'extreme heat', h.temperature_2m[j] <= 0 && 'ice possible'].filter(Boolean);
        return { place: points[k][0], at: times[j], p: risk(sites[k], j), extra };
      });
      el.innerHTML = '';
      liveStatus(el, live, name === OWN ? null : name.split(' ')[0]);
      const worstPoint = trip.reduce((a, b) => (b.p > a.p ? b : a));
      const level = band(fog, worstPoint.p);
      card(el, `<strong>${ROAD.fog[level]}</strong><span>${level === 'Low' ? '' : `Highest near ${esc(worstPoint.place)} around ${clock(worstPoint.at)}.`}</span>`, `alert ${level === 'High' ? 'serious' : level === 'Low' ? 'fine' : ''}`);
      card(el, `<div class="scroll"><table><tr><th>Place</th><th>You pass</th><th>Fog risk</th><th>Also</th></tr>${trip.map(t =>
        `<tr><td>${esc(t.place)}</td><td>${clock(t.at)}</td><td><span class="${band(fog, t.p)}">${band(fog, t.p)}</span></td><td>${t.extra.join(', ') || '–'}</td></tr>`).join('')}</table></div>`);
      const starts = Array.from({ length: 40 }, (_, k) => first + k);
      const worst = starts.map(s => Math.max(...arrivals(points, s).map((i, k) => risk(sites[k], Math.min(i, times.length - 1)) ?? 0)) * 100);
      const best = starts.filter((s, k) => worst[k] < fog.some * 100);
      const g = card(el);
      chart(g, { title: 'Worst fog chance on the way, by the time you leave', unit: '%', labels: starts.map(s => clock(times[s])), series: [{ name: 'Fog chance', values: worst.map(Math.round), type: 'bar', color: 'var(--s1)', paint: v => (v >= fog.high * 100 ? 'var(--bad)' : v >= fog.some * 100 ? 'var(--warn)' : 'var(--ok)') }] });
      const hit = k => Math.round(100 * fog.report.bands[k].happened);
      g.insertAdjacentHTML('beforeend', `<p>${best.length ? `First low-risk time to leave: <strong>${clock(times[best[0]])}</strong>.` : 'No low-risk departure in the next 40 hours.'}</p>
        <p class="note">How far to trust it, tested on months the model had not learned from: hours marked High were foggy at airports ${hit('high')}% of the time, Some ${hit('some')}%, Low ${hit('low')}%. Weaker where airports rarely report fog, as in the south. Fog can form suddenly.</p>`);
    });
  };
  for (const id of ['#route', '#back', '#when']) $(id, controls).addEventListener('change', draw);
  await Promise.all([draw(), block(box, async el => {
    const now = await getJson('https://mesonet.agron.iastate.edu/api/1/currents.json?network=PK__ASOS', 0.25);
    const fresh = now.data.filter(s => s.vsby !== null && Date.now() - new Date(s.utc_valid).getTime() < 3 * 3600e3).sort((a, b) => a.vsby - b.vsby);
    el.innerHTML = '';
    card(el, `<h3>Visibility measured at airports just now</h3>${fresh.length ? `<div class="scroll"><table><tr><th>Airport</th><th>You can see</th><th>Time</th></tr>${fresh.map(s => {
      const km = s.vsby * 1.609;
      return `<tr><td>${esc(s.name)}</td><td class="${km < 1 ? 'High' : ''}">${km < 1 ? `${num(km * 1000)} m (fog)` : `${num(km, 1)} km`}</td><td>${new Date(s.utc_valid).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Karachi' })}</td></tr>`;
    }).join('')}</table></div>` : '<p>No recent airport reports.</p>'}`);
  })]);
}

/* ---------- Rivers ---------- */
async function rivers(box) {
  box.innerHTML = '<h2>Rivers</h2>';
  card(box, '<strong>Not a flood warning.</strong> These are computer estimates that do not know what dams and barrages release. In our check they ranked 2010 as the worst flood year but <strong>missed the 2022 floods</strong>, and they can be several times too low. For real levels use the <a href="https://ffd.pmd.gov.pk/" target="_blank" rel="noopener">Flood Forecasting Division</a> and <a href="https://www.ndma.gov.pk/" target="_blank" rel="noopener">NDMA</a>.', 'alert serious');
  await block(box, async el => {
    const [data, list] = await Promise.all([baked('data.json'), getJson(om('flood-api', 'flood', { latitude: RIVERS.map(r => r[1]).join(), longitude: RIVERS.map(r => r[2]).join(), daily: 'river_discharge', past_days: 30, forecast_days: 30 }), 6)]);
    const today_ = nowInPakistan().slice(0, 10);
    const rows = data.rivers.map((r, k) => {
      const d = list[k].daily, i = d.time.indexOf(today_), month = +today_.slice(5, 7);
      const ahead = d.river_discharge.slice(i).filter(v => v !== null);
      return { r, d, now: d.river_discharge[i], status: riverStatus(d.river_discharge[i], r, month), peak: ahead.length ? Math.max(...ahead) : null };
    });
    el.innerHTML = '';
    const table = card(el, `<div class="scroll"><table><tr><th>River and place</th><th>Now, thousand cusecs</th><th>For this month</th><th>Highest in next 30 days</th></tr>${rows.map((x, k) =>
      `<tr><td><button data-k="${k}">${esc(x.r.name)}</button></td><td>${num(x.now === null ? null : x.now * CUSECS / 1000, 1)}</td><td class="${x.status.split(' ')[0]}">${x.status}</td><td>${num(x.peak === null ? null : x.peak * CUSECS / 1000, 1)}</td></tr>`).join('')}</table></div><p class="note">“Usual” compares with the same month from 1997 to ${data.rivers[0].years.at(-1)[0]} in the same model. Choose a river for its chart.</p>`);
    const detail = card(el);
    const open = k => {
      const { r, d } = rows[k];
      detail.innerHTML = '';
      const usual = key => d.time.map(t => r[key][+t.slice(5, 7) - 1] * CUSECS / 1000);
      chart(detail, { title: `${r.name}: last 30 days and next 30`, unit: 'thousand cusecs', labels: d.time.map(day), series: [
        { name: 'Estimated flow', values: d.river_discharge.map(v => (v === null ? null : v * CUSECS / 1000)), color: 'var(--s1)' },
        { name: 'Usual', values: usual('p50'), color: 'var(--soft)', dash: true },
        { name: 'High (1 day in 10)', values: usual('p90'), color: 'var(--s2)', dash: true }] });
      const rows_ = r.years.map(([year, value]) => ({ year, value: value * CUSECS / 1000 }));
      chart(detail, { title: 'Is it drying? Average flow each year', unit: 'thousand cusecs', labels: rows_.map(x => String(x.year)), series: [{ name: 'Average flow', values: rows_.map(x => x.value), color: 'var(--s1)', type: 'bar' }] });
      const t = trend(rows_);
      detail.insertAdjacentHTML('beforeend', `<p>${t.clear ? `The model shows a clear ${t.perDecade < 0 ? 'fall' : 'rise'} of about ${num(Math.abs(t.perDecade), 1)} thousand cusecs per ten years.` : 'No clear rise or fall since 1997: the ups and downs between years are larger than any trend.'}</p>
        <p class="note">${/Ravi|Sutlej/.test(r.name) ? 'Under the 1960 Indus Waters Treaty the Ravi, Beas and Sutlej were allotted to India, which holds much of their water upstream; the model does not see those dams. India announced in April 2025 that it was holding the treaty in abeyance.' : 'Dams, barrages and canals change real flows and are not in this model.'}</p>`);
    };
    table.addEventListener('click', e => { const k = e.target.dataset?.k; if (k !== undefined) { open(+k); detail.scrollIntoView({ behavior: 'smooth' }); } });
    open(5);
  });
}

/* ---------- history shared by rain and climate ---------- */
// Long histories count heavily against the free service's allowance, so the years that no longer change
// are kept for a month and only the last one or two are fetched again each day.
// shortcut: a new place still costs ~1/3 of the hourly allowance; bake the listed cities into files if users hit it.
const history = async () => {
  const end = new Date(Date.now() - 6 * 864e5).toISOString().slice(0, 10), split = +end.slice(0, 4) - 2;
  const part = (from, to, hours) => getJson(om('archive-api', 'archive', { ...here(), start_date: from, end_date: to, daily: 'precipitation_sum,temperature_2m_max,temperature_2m_min' }), hours);
  try {
    const [old, recent] = await Promise.all([part('1961-01-01', `${split}-12-31`, 24 * 30), part(`${split + 1}-01-01`, end, 24)]);
    return { from: 1961, source: 'ERA5 (Copernicus)', daily: Object.fromEntries(Object.keys(old.daily).map(k => [k, old.daily[k].concat(recent.daily[k])])) };
  } catch (error) { // the first service is busy or down: NASA's covers every point from 1981
    console.warn(error.message);
    const nasa = await getJson(`https://power.larc.nasa.gov/api/temporal/daily/point?${new URLSearchParams({ parameters: 'T2M_MAX,T2M_MIN,PRECTOTCORR', community: 'AG', latitude: place.lat, longitude: place.lon, start: '19810101', end: end.replaceAll('-', ''), format: 'JSON' })}`, 24);
    return { from: 1981, source: 'NASA POWER', ...fromPower(nasa) };
  }
};

/* ---------- Rain and drought ---------- */
async function rain(box) {
  box.innerHTML = `<h2>Rain and drought in ${esc(place.name)}</h2>`;
  await block(box, async el => {
    const { daily: d, source } = await history();
    el.innerHTML = '';
    const windows = [[30, 'Last month'], [90, 'Last 3 months'], [180, 'Last 6 months'], [365, 'Last year']].map(([n, period]) => ({ period, ...rainCompare(d.time, d.precipitation_sum, n) }));
    card(el, `<div class="scroll"><table><tr><th>Period</th><th>Rain</th><th>Usual</th><th></th></tr>${windows.map(w =>
      `<tr><td>${w.period}</td><td>${num(w.now)} mm</td><td>${num(w.normal)} mm</td><td><strong>${w.label}</strong>${w.pct === null ? '' : ` (${w.pct}%)`}</td></tr>`).join('')}</table></div>
      <p class="note">Up to ${day(windows[0].until)}. Usual means the same dates in 1991–2020. Estimated by ${source} from a weather model, not from a rain gauge.</p>`);
    let dry = 0;
    for (let i = d.precipitation_sum.length - 1; i >= 0 && !(d.precipitation_sum[i] >= 1); i--) if (d.precipitation_sum[i] !== null) dry++;
    card(el, `${num(dry)} days since the last day with at least 1 mm of rain.`);
    const monsoon = yearly(d.time, d.precipitation_sum, sum, { months: [7, 8, 9], minDays: 92 });
    const normal = mean(monsoon.filter(y => y.year >= 1991 && y.year <= 2020).map(y => y.value));
    const g = card(el);
    chart(g, { title: 'Monsoon rain (July to September) each year', unit: 'mm', labels: monsoon.map(y => String(y.year)), series: [
      { name: 'Rain', values: monsoon.map(y => y.value), color: 'var(--s1)', type: 'bar' },
      { name: 'Usual (1991–2020)', values: monsoon.map(() => normal), color: 'var(--s2)', dash: true }] });
    g.insertAdjacentHTML('beforeend', `<p>Wettest: ${[...monsoon].sort((a, b) => b.value - a.value).slice(0, 3).map(y => `<strong>${y.year}</strong> (${num(y.value)} mm)`).join(', ')}.</p>`);
  });
  await block(box, async el => {
    const s = await getJson(om('seasonal-api', 'seasonal', { ...here(), monthly: 'temperature_2m_anomaly,precipitation_anomaly' }), 24);
    el.innerHTML = '';
    const m = s.monthly, months = m.time.map(t => new Date(t.slice(0, 10) + 'T00:00').toLocaleDateString('en-GB', { month: 'short', year: '2-digit' }));
    const g = card(el, '<h2>The months ahead</h2><p class="note">A rough lean, not a forecast. Months ahead, such outlooks are often wrong.</p>');
    chart(g, { title: 'Warmer (+) or cooler (−) than usual', unit: '°C', labels: months, series: [{ name: 'Difference', values: m.temperature_2m_anomaly, type: 'bar', color: 'var(--s2)', paint: v => (v >= 0 ? 'var(--s2)' : 'var(--s1)') }] });
    chart(g, { title: 'Wetter (+) or drier (−) than usual', unit: 'mm', labels: months, series: [{ name: 'Difference', values: m.precipitation_anomaly, type: 'bar', color: 'var(--s1)', paint: v => (v >= 0 ? 'var(--s1)' : 'var(--s2)') }] });
  });
}

/* ---------- Changing climate ---------- */
// The whole record, and the recent decades where change is usually faster.
function trendText(rows, unit, since = 1991) {
  const say = t => (t?.clear ? `<strong>${t.perDecade > 0 ? '+' : '−'}${num(Math.abs(t.perDecade), 2)} ${esc(unit)}</strong> every ten years` : 'no clear change');
  const recent = rows.filter(r => r.year >= since);
  return `<p>Since ${rows[0].year}: ${say(trend(rows))}.${rows[0].year < since ? ` Since ${since}: ${say(trend(recent))}.` : ''}</p>`;
}
function measure(parent, title, unit, rows, round = 1) {
  const g = card(parent);
  chart(g, { title, unit, labels: rows.map(r => String(r.year)), series: [{ name: title, values: rows.map(r => +r.value.toFixed(round)), color: 'var(--s1)' }], height: 180 });
  g.insertAdjacentHTML('beforeend', trendText(rows, unit));
}
async function climate(box) {
  box.innerHTML = `<h2>How ${esc(place.name)} has changed</h2>`;
  await block(box, async el => {
    const { daily: d, source } = await history();
    el.innerHTML = '';
    const count = test => v => v.filter(test).length;
    measure(el, 'Average daytime high', '°C', yearly(d.time, d.temperature_2m_max, mean), 2);
    measure(el, 'Days of 40 °C or more', 'days', yearly(d.time, d.temperature_2m_max, count(v => v >= 40)), 0);
    measure(el, 'Hot nights (never below 28 °C)', 'nights', yearly(d.time, d.temperature_2m_min, count(v => v >= 28)), 0);
    measure(el, 'Cold nights (below 10 °C)', 'nights', yearly(d.time, d.temperature_2m_min, count(v => v < 10)), 0);
    measure(el, 'Rain in the year', 'mm', yearly(d.time, d.precipitation_sum, sum), 0);
    measure(el, 'Very wet days (50 mm or more)', 'days', yearly(d.time, d.precipitation_sum, count(v => v >= 50)), 0);
    card(el, `<p class="note">From ${esc(source)}, a reconstruction of past weather on a grid of 25 to 50 km. Old rain figures are less reliable, and city heat is smoothed out.</p>`);
  });
  const ask = document.createElement('button'); ask.textContent = 'Show the outlook to 2050';
  box.appendChild(ask);
  ask.onclick = async () => {
    ask.remove();
    await block(box, async el => {
      const models = ['MRI_AGCM3_2_S', 'EC_Earth3P_HR', 'MPI_ESM1_2_XR'];
      const c = await getJson(om('climate-api', 'climate', { ...here(), models: models.join(), start_date: '1991-01-01', end_date: '2050-12-31', daily: 'temperature_2m_max,precipitation_sum' }), 24 * 30);
      el.innerHTML = '';
      const d = c.daily;
      const change = (key, reduce) => {
        const per = models.map(m => { // each model against its own 1991-2020, so their offsets cancel
          const rows = yearly(d.time, d[`${key}_${m}`], reduce);
          const base = mean(rows.filter(r => r.year <= 2020).map(r => r.value));
          return new Map(rows.map(r => [r.year, r.value - base]));
        });
        const years = [...per[0].keys()].filter(y => per.every(p => p.has(y)));
        const at = years.map(y => per.map(p => p.get(y)));
        return { years, mid: at.map(mean), low: at.map(v => Math.min(...v)), high: at.map(v => Math.max(...v)) };
      };
      for (const [title, key, reduce, unit] of [['Change in average daytime high', 'temperature_2m_max', mean, '°C'], ['Change in yearly rain', 'precipitation_sum', sum, 'mm']]) {
        const s = change(key, reduce);
        const g = card(el);
        chart(g, { title: `${title}, compared with 1991–2020`, unit, labels: s.years.map(String), band: s, series: [{ name: 'Average of 3 models', values: s.mid, color: 'var(--s1)' }] });
        const late = mean(s.mid.filter((_, i) => s.years[i] >= 2036));
        g.insertAdjacentHTML('beforeend', `<p>2036–2050 average: <strong>${late > 0 ? '+' : ''}${num(late, 1)} ${unit}</strong>. The shaded band is how much the three models disagree.</p>`);
      }
      card(el, '<p class="note">CMIP6 HighResMIP projections, which assume high greenhouse gas emissions. They show the direction over decades, never the weather of a given year.</p>');
    });
  };
}

/* ---------- El Niño and heat ---------- */
async function enso(box) {
  box.innerHTML = '<h2>El Niño and La Niña in detail</h2>';
  await block(box, async el => {
    const { enso: e } = await baked('data.json');
    el.innerHTML = '';
    const [label, value] = e.latest.at(-1);
    const state = value >= 1.5 ? 'a strong El Niño' : value >= 0.5 ? 'El Niño' : value <= -0.5 ? 'La Niña' : 'neutral';
    const g = card(el, `<p>Latest reading (${esc(label)}): <span class="big">${value > 0 ? '+' : ''}${value}</span> · the Pacific is in <strong>${state}</strong>.</p>`);
    chart(g, { title: 'Pacific index: above +0.5 is El Niño, below −0.5 is La Niña', unit: '°C', labels: e.latest.map(x => x[0]), series: [{ name: 'Index', values: e.latest.map(x => x[1]), type: 'bar', color: 'var(--s2)', paint: v => (v >= 0 ? 'var(--s2)' : 'var(--s1)') }] });
    g.insertAdjacentHTML('beforeend', '<p>For what comes next, read <a href="https://cpc.ncep.noaa.gov/products/analysis_monitoring/enso_advisory/ensodisc.shtml" target="_blank" rel="noopener">NOAA’s latest El Niño outlook</a>.</p>');
    const m = e.monsoon;
    card(el, `<h3>What it has meant for Pakistan’s monsoon, ${esc(e.years)}</h3><table><tr><th>Summer</th><th>Years</th><th>Average July–September rain</th></tr>
      <tr><td>El Niño</td><td>${m.elNino.n}</td><td>${num(m.elNino.mean)} mm</td></tr><tr><td>Neutral</td><td>${m.neutral.n}</td><td>${num(m.neutral.mean)} mm</td></tr><tr><td>La Niña</td><td>${m.laNina.n}</td><td>${num(m.laNina.mean)} mm</td></tr></table>
      <p>${m.clear ? 'A real pattern: monsoons tend to be weaker in El Niño summers and stronger in La Niña summers.' : 'No clear pattern.'} It is a tendency, not a rule.</p>
      <h3>Heat before the monsoon</h3><p>Average April–June daytime high after an El Niño winter: ${num(e.summer.elNino.mean, 1)} °C; after a La Niña winter: ${num(e.summer.laNina.mean, 1)} °C. ${e.summer.clear ? '' : '<strong>No clear link.</strong> Severe heat happens in both.'}</p>
      <p class="note">Our own calculation (${esc(e.years)}) from NOAA’s index and estimated weather at Islamabad, Peshawar, Lahore, Multan, Larkana and Nawabshah.</p>`);
    card(el, `<h3>Why was 2026 so hot?</h3><p>La Niña faded in early 2026 and El Niño built up from mid-year, so the April–June heat came <em>between</em> the two. The direct cause was high pressure that <strong>trapped hot air near the ground</strong> (a “heat dome”).
      <a href="https://aljazeera.com/news/2026/5/8/a-calamity-why-is-a-record-heatwave-sweeping-south-asia" target="_blank" rel="noopener">Report</a>. Scientists at World Weather Attribution found that climate change made the 15–29 April heat about <a href="https://news.mongabay.com/short-article/climate-change-triples-chance-of-deadly-2026-south-asia-pre-monsoon-heatwave-report" target="_blank" rel="noopener">three times more likely</a>.</p>`);
  });
}

/* ---------- Why: the drivers, then El Niño in detail ---------- */
async function why(box) {
  const top = document.createElement('div'), more = document.createElement('div');
  box.append(top, more);
  await Promise.all([block(top, drivers), enso(more)]);
}

/* ---------- Seas and world ---------- */
async function world(box) {
  box.innerHTML = '<h2>Seas and the world</h2>';
  await block(box, async el => {
    const list = await disasters();
    el.innerHTML = '';
    card(el, `<h3>Disasters near Pakistan right now</h3>${list.length ? `<ul>${list.map(x => `<li><a href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.title)}</a> (${esc(x.level)})</li>`).join('')}</ul>` : '<p>No orange or red alert from GDACS (UN and EU).</p>'}`);
  });
  await block(box, async el => {
    const list = await seaNow();
    el.innerHTML = '';
    card(el, `<h3>Our sea today</h3><table>${list.map(s => `<tr><td>${s.name}</td><td>${num(s.sea_surface_temperature, 1)} °C water</td><td>${num(s.wave_height, 1)} m waves</td></tr>`).join('')}</table>`);
  });
  await block(box, async el => {
    const data = await baked('data.json');
    const items = [
      ['World temperature, compared with the 20th century', 'temp', '°C', 'NOAA. Pakistan did little to cause this warming but is among the countries hit hard by it.'],
      ['Carbon dioxide in the air', 'co2', 'ppm', 'Measured at Mauna Loa, Hawaii. It is the main driver of the warming.'],
      ['World sea level, measured by satellite', 'sea', 'mm', 'NOAA. Zero is an arbitrary starting line; the rise is what matters.'],
      ['Sea level at Karachi’s tide gauge', 'karachi', 'mm', 'Measured against the land, with many missing years. Low coastland in the Indus delta is exposed to a rising sea.']];
    const got = await Promise.all(items.map(([, key]) => (key === 'karachi' ? { rows: data.karachi, live: false } : series(key))));
    el.innerHTML = '';
    items.forEach(([title, key, unit, note], i) => {
      const rows = got[i].rows.map(([year, value]) => ({ year, value }));
      const g = card(el);
      chart(g, { title, unit, labels: rows.map(r => String(r.year)), series: [{ name: title, values: rows.map(r => r.value), color: 'var(--s1)' }], height: 180 });
      g.insertAdjacentHTML('beforeend', `${key === 'karachi' ? '<p>The old gauge has gaps and jumps, so no rate is shown. The satellite chart above is the reliable one.</p>' : trendText(rows, unit)}<p class="note">${esc(note)} ${got[i].live ? 'Read live.' : `Saved copy from ${esc(data.built)}.`}</p>`);
    });
  });
  await block(box, async el => {
    const list = await emissions();
    el.innerHTML = '';
    const g = card(el);
    chart(g, { title: `Carbon dioxide per person, ${list[0].year}`, unit: 't', labels: list.map(r => r.name), series: [{ name: 'Tonnes a year', values: list.map(r => +r.value.toFixed(2)), color: 'var(--s2)', type: 'bar' }], height: 200 });
    g.insertAdjacentHTML('beforeend', '<p class="note">World Bank. Read live.</p>');
  });
}

/* ---------- Help ---------- */
const HELP = [['Flood', 'Move to higher ground early. Never walk or drive through moving water. Keep away from fallen power lines. Boil or treat drinking water afterwards.'],
  ['Heat', 'Stay out of the sun from 11 to 4, drink water often, check on old people and children. Hot dry skin, confusion or fainting is heatstroke: call 1122 and cool the person at once.'],
  ['Smog and fog', 'On bad air days wear a fitted N95 mask and keep windows shut. In fog drive slowly with low beam and fog lights, leave a long gap, and do not stop on the carriageway.'],
  ['Earthquake', 'Drop, cover under something sturdy, hold on. Afterwards expect smaller shocks and stay out of damaged buildings.']];
const ASKED = { fog: 'Fog (in one hour)', rain: 'Rain', storm: 'Thunderstorm', dust: 'Blowing dust', haze: 'Very hard to see', hot: '40°C or hotter' };
function help(box) {
  box.innerHTML = `<h2>In an emergency</h2>
  <div class="card"><p class="big"><a href="tel:1122">1122</a> Rescue</p><p><a href="tel:115">115</a> Edhi ambulance<br><a href="tel:15">15</a> Police<br><a href="tel:130">130</a> Motorway Police<br><a href="tel:051111157157">051-111-157-157</a> NDMA helpline</p>
  <p>Official sources: <a href="https://www.ndma.gov.pk/" target="_blank" rel="noopener">NDMA</a> · <a href="https://www.pmd.gov.pk/" target="_blank" rel="noopener">Pakistan Meteorological Department</a> · <a href="https://ffd.pmd.gov.pk/" target="_blank" rel="noopener">Flood Forecasting Division</a> · <a href="https://aqi.punjab.gov.pk/" target="_blank" rel="noopener">AQI Punjab</a></p></div>
  <div class="card">${HELP.map(([h, p]) => `<h3>${h}</h3><p>${p}</p>`).join('')}</div>
  <div class="card"><h3>Put Mausam on your phone</h3><p>Android: open this page in Chrome, tap ⋮, then “Add to Home screen” or “Install app”.</p><p>iPhone: open this page in Safari, tap Share, then “Add to Home Screen”.</p><p><a href="https://github.com/AbdulJAbbarMahar/mausam/releases/download/widget/mausam-widget.apk">Android home screen widget</a>: time, date and weather. Open the downloaded file and allow the install.</p></div>
  <div class="card"><h3>What this app cannot do</h3><ul><li>Predict floods, cloudbursts, glacier lake bursts or earthquakes.</li><li>Send alerts to your phone while it is closed.</li><li>Forecast the weather reliably more than about a week ahead.</li><li>Replace a ground monitor for air quality, or a gauge for rain and rivers.</li></ul></div>
  <div class="card trust"></div>`;
  baked('models.json').then(m => {
    const rows = Object.entries({ fog: m.fog, ...m.days }).map(([k, v]) => `<tr><td>${ASKED[k]}</td><td>${Math.round(100 * v.report.caught)}%</td><td>${Math.round(100 * v.report.bands.high.happened)}%</td><td>${Math.round(100 * v.report.bands.low.happened)}%</td></tr>`);
    $('.trust', box).innerHTML = `<h3>How much to trust the chances</h3><div class="scroll"><table><tr><th>Question</th><th>Real events it warned of</th><th>“Watch out” came true</th><th>“Unlikely” but happened</th></tr>${rows.join('')}</table></div>
      <p class="note">Tested on months each model had not learned from, at nine airports. Learned again every week; last on ${esc(m.trained)}.</p>`;
  }).catch(() => $('.trust', box).remove());
}

/* ---------- navigation ---------- */
const VIEWS = { today: box => block(box, el => home(el, place, choose)), map: box => map(box, choose), travel, why, rivers, rain, climate, world, help };
function show(force) {
  const tab = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'today';
  const key = `${tab}|${place.lat},${place.lon}`;
  for (const id in VIEWS) $(`#${id}`).hidden = id !== tab;
  for (const a of $('#tabs').children) a.setAttribute('aria-current', a.dataset.tab === tab ? 'page' : 'false');
  if (key === shown && !force) return;
  if (shown?.split('|')[0] !== tab) scrollTo(0, 0);
  shown = key;
  const old = $(`#${tab}`), fresh = old.cloneNode(false); // a new element, so a slow answer for the old place lands nowhere
  old.replaceWith(fresh);
  Promise.resolve(VIEWS[tab](fresh)).catch(e => fail(fresh, e));
}
function choose(next) {
  place = next;
  localStorage.setItem('place', JSON.stringify(place));
  show();
}
function labels() {
  $('#tabs').innerHTML = Object.entries(TABS).map(([id, [art, name]]) => `<a href="#${id}" data-tab="${id}">${icon(art)}<span>${name}</span></a>`).join('');
}
placeSearch($('#search'), 'Search any city, village, desert, peak or dam', p => { choose(p); if (location.hash !== '#today') location.hash = 'today'; });
$('#locate').onclick = () => navigator.geolocation?.getCurrentPosition(
  p => choose({ name: 'My location', lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2) }),
  () => { $('#note').textContent = 'Location was not shared.'; });
addEventListener('hashchange', () => show());
addEventListener('beforeinstallprompt', e => { // Android and desktop offer to install; iPhone uses the steps on the Help tab
  e.preventDefault();
  $('#install').hidden = false;
  $('#install').onclick = () => { e.prompt(); $('#install').hidden = true; };
});
navigator.serviceWorker?.register('sw.js').catch(() => {});
setSky('partly', false);
labels();
show();
// If the daily update ever stops, say so instead of showing old figures as current.
baked('data.json').then(d => {
  if (Date.now() - new Date(d.built) > 45 * 864e5) $('#note').textContent = `Saved figures (rivers usual levels, ocean indices) have not updated since ${d.built}. Live weather is still current.`;
}).catch(() => {});
