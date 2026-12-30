// Calculations only: no page, no network. Tested by test.mjs.
export const RIVERS = [
  ['Indus at Besham (north)', 34.88, 72.93], ['Kabul at Nowshera', 34.01, 72.04], ['Indus at Kalabagh', 32.95, 71.5],
  ['Indus at Taunsa', 30.46, 70.8], ['Indus at Guddu', 28.42, 69.66], ['Indus at Sukkur', 27.74, 68.85],
  ['Indus at Kotri', 25.39, 68.27], ['Jhelum at Mangla', 33.2, 73.64], ['Chenab at Marala', 32.67, 74.41],
  ['Ravi at Lahore', 31.66, 74.34], ['Sutlej at Ganda Singh Wala', 31.02, 74.53],
];
export const CUSECS = 35.3147; // per m³/s; Pakistan reports river flow in cusecs

const nums = a => a.filter(v => v !== null && v !== undefined && !Number.isNaN(v));
export const sum = a => nums(a).reduce((s, v) => s + v, 0);
export const mean = a => { const n = nums(a); return n.length ? sum(n) / n.length : null; };
export function percentile(values, p) {
  const s = nums(values).sort((a, b) => a - b);
  if (!s.length) return null;
  const i = (s.length - 1) * p / 100, lo = Math.floor(i);
  return s[lo] + (s[Math.ceil(i)] - s[lo]) * (i - lo);
}

// One number per year from daily values; years with too few days are left out.
export function yearly(time, values, reduce, { months, minDays = 360 } = {}) {
  const groups = new Map();
  time.forEach((t, i) => {
    if (values[i] === null || (months && !months.includes(+t.slice(5, 7)))) return;
    const y = +t.slice(0, 4);
    if (!groups.has(y)) groups.set(y, []);
    groups.get(y).push(values[i]);
  });
  return [...groups].filter(([, v]) => v.length >= minDays).map(([year, v]) => ({ year, value: reduce(v) }));
}

// Theil-Sen slope per decade, with the Mann-Kendall test for "is this more than chance?" (95%).
export function trend(rows) {
  const n = rows.length;
  if (n < 10) return null;
  const slopes = [];
  let s = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const d = rows[j].value - rows[i].value;
    s += Math.sign(d);
    slopes.push(d / (rows[j].year - rows[i].year));
  }
  const z = (s - Math.sign(s)) / Math.sqrt(n * (n - 1) * (2 * n + 5) / 18);
  return { perDecade: percentile(slopes, 50) * 10, clear: Math.abs(z) > 1.96 };
}

// Pairs of {x: El Niño index, y: something in Pakistan}: how y averaged in warm, cool and other years.
export function compare(pairs) {
  const rows = pairs.filter(p => p.x !== undefined && p.y !== null);
  const group = keep => { const g = rows.filter(p => keep(p.x)); return { n: g.length, mean: Math.round(10 * mean(g.map(p => p.y))) / 10 }; };
  const mx = mean(rows.map(p => p.x)), my = mean(rows.map(p => p.y));
  const r = sum(rows.map(p => (p.x - mx) * (p.y - my))) / Math.sqrt(sum(rows.map(p => (p.x - mx) ** 2)) * sum(rows.map(p => (p.y - my) ** 2)));
  return {
    all: group(() => true), elNino: group(x => x >= 0.5), neutral: group(x => Math.abs(x) < 0.5), laNina: group(x => x <= -0.5),
    r: Math.round(100 * r) / 100,
    clear: Math.abs(r) * Math.sqrt((rows.length - 2) / (1 - r * r)) > 2, // about 95% confidence
  };
}

// Rain over the last `days`, against the average of the same dates in 1991-2020.
export function rainCompare(time, rain, days, from = 1991, to = 2020) {
  let end = rain.length - 1;
  while (end >= 0 && rain[end] === null) end--;
  const at = new Map(time.map((t, i) => [t, i]));
  const window = i => sum(rain.slice(i - days + 1, i + 1));
  const past = [];
  for (let y = from; y <= to; y++) {
    const md = time[end].slice(5) === '02-29' ? '02-28' : time[end].slice(5);
    const i = at.get(`${y}-${md}`);
    if (i !== undefined && i - days + 1 >= 0) past.push(window(i));
  }
  const now = window(end), normal = mean(past);
  const pct = normal >= 5 ? Math.round(100 * now / normal) : null;
  const label = pct === null ? 'Normally almost no rain' : pct < 50 ? 'Very dry' : pct < 75 ? 'Drier than usual'
    : pct <= 125 ? 'Usual' : pct <= 175 ? 'Wetter than usual' : 'Much wetter than usual';
  return { now, normal, pct, label, until: time[end] };
}

export function riverStatus(value, stats, month) {
  const i = month - 1;
  if (value === null || value === undefined) return 'No data';
  if (value > stats.p90[i]) return 'Far above usual';
  if (value > stats.p50[i] * 1.25) return 'Above usual';
  if (value < stats.p10[i]) return 'Far below usual';
  if (value < stats.p50[i] * 0.75) return 'Below usual';
  return 'Usual';
}

export function dailyMean(time, values) {
  const days = new Map();
  time.forEach((t, i) => {
    const d = t.slice(0, 10);
    if (!days.has(d)) days.set(d, []);
    days.get(d).push(values[i]);
  });
  return [...days].map(([date, v]) => ({ date, value: nums(v).length >= 18 ? mean(v) : null }));
}

const RULES = [
  { key: 'apparent_temperature_max', unit: '°C feels like', levels: [[50, 'serious', 'Extreme heat'], [40, 'warning', 'Dangerous heat']] },
  { key: 'precipitation_sum', unit: 'mm in a day', levels: [[100, 'serious', 'Very heavy rain, flash floods possible'], [50, 'warning', 'Heavy rain']] },
  { key: 'wind_gusts_10m_max', unit: 'km/h gusts', levels: [[90, 'serious', 'Damaging wind'], [60, 'warning', 'Strong wind']] },
  { key: 'temperature_2m_min', unit: '°C', below: true, levels: [[-10, 'serious', 'Severe cold'], [0, 'warning', 'Freezing']] },
  { key: 'wet_bulb', unit: '°C wet-bulb', levels: [[31, 'serious', 'Humid heat that can kill outdoors'], [28, 'warning', 'Dangerous humid heat']] },
  { key: 'weather_code', unit: 'storm code', levels: [[95, 'warning', 'Thunderstorms and lightning']] },
  { key: 'uv_index_max', unit: 'UV index', levels: [[8, 'warning', 'Very strong sun']] },
  { key: 'dust', unit: 'µg/m³ dust', levels: [[600, 'serious', 'Dust storm'], [200, 'warning', 'Dusty air']] },
  { key: 'pm2_5', unit: 'µg/m³ fine dust', levels: [[125, 'serious', 'Very unhealthy air (smog)'], [55, 'warning', 'Unhealthy air']] },
];

// One alert per hazard, at its highest level, with the first day and how many days.
export function alerts(daily) {
  const out = [];
  for (const rule of RULES) {
    const values = daily[rule.key];
    if (!values) continue;
    const hit = (v, limit) => v !== null && v !== undefined && (rule.below ? v <= limit : v >= limit);
    const level = rule.levels.find(([limit]) => values.some(v => hit(v, limit)));
    if (!level) continue;
    const lowest = rule.levels.at(-1)[0];
    const days = values.map((v, i) => [v, daily.time[i]]).filter(([v]) => hit(v, lowest));
    const peak = (rule.below ? Math.min : Math.max)(...days.map(d => d[0]));
    out.push({ severity: level[1], title: level[2], first: days[0][1], days: days.length, peak: Math.round(peak), unit: rule.unit });
  }
  return out;
}

// What train.py learned from airport reports. The input lists below must stay in the same order as in train.py.
export function chance(model, x) {
  const z = x.reduce((s, v, i) => s + model.coef[i] * (v - model.mean[i]) / model.scale[i], model.intercept);
  return 1 / (1 + Math.exp(-z));
}
export const band = (model, p) => (p >= model.high ? 'High' : p >= model.some ? 'Some' : 'Low');
function yearlyWave(time) {
  const d = new Date(time.slice(0, 10) + 'T00:00Z');
  const season = 2 * Math.PI * (Math.round((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5) + 11) / 365.25;
  return [Math.sin(season), Math.cos(season)];
}
// Chance of fog (airport visibility under 1 km) from forecast temperature, humidity, dew point and wind.
export function fogChance(model, temp, rh, dew, wind, time) {
  const hour = 2 * Math.PI * +time.slice(11, 13) / 24, spread = temp - dew;
  return chance(model, [temp, rh, spread, Math.min(spread, 3), wind, Math.min(wind, 6), Math.sin(hour), Math.cos(hour), Math.sin(2 * hour), Math.cos(2 * hour), ...yearlyWave(time)]);
}
// The forecast values a day-by-day question needs, and one day of them boiled down to the model's inputs.
export const DAY_VARS = ['temperature_2m', 'relative_humidity_2m', 'dew_point_2m', 'wind_speed_10m', 'wind_gusts_10m', 'precipitation', 'cloud_cover', 'pressure_msl', 'cape'];
export function dayFeatures(hourly, date) {
  const first = hourly.time.indexOf(`${date}T00:00`);
  if (first < 0) return null;
  const cols = DAY_VARS.map(v => hourly[v].slice(first, first + 24));
  if (cols.some(c => c.length < 24 || c.some(x => x === null || x === undefined))) return null;
  const [temp, rh, dew, wind, gust, rain, cloud, pressure, cape] = cols;
  const max = a => Math.max(...a), min = a => Math.min(...a);
  return [max(temp), min(temp), mean(rh), max(rh), min(rh), mean(dew), mean(wind), min(wind), max(wind), max(gust),
    Math.log1p(sum(rain)), Math.log1p(max(rain)), mean(cloud), mean(pressure), Math.log1p(max(cape)), ...yearlyWave(date)];
}

// Is a [lat, lon] point inside an outline given as [lat, lon] pairs? Used for official warning areas.
export function inPolygon([lat, lon], outline) {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [a, b] = outline[i], [c, d] = outline[j];
    if ((b > lon) !== (d > lon) && lat < (c - a) * (lon - b) / (d - b) + a) inside = !inside;
  }
  return inside;
}

export const inPakistan = p => p.lat > 23.4 && p.lat < 37.2 && p.lon > 60.8 && p.lon < 77.9;

export function kilometres([lat1, lon1], [lat2, lon2]) {
  const r = Math.PI / 180;
  const a = Math.sin((lat2 - lat1) * r / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin((lon2 - lon1) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

// Hour index at which each point of a route is reached: roads wind (+15%) and fog slows traffic (60 km/h).
export function arrivals(points, start, speed = 60) {
  let km = 0;
  return points.map((p, i) => {
    if (i) km += 1.15 * kilometres(points[i - 1].slice(1), p.slice(1));
    return start + Math.floor(km / speed);
  });
}

// Humid heat the body struggles to shed (Stull's wet-bulb approximation, °C).
export function wetBulb(t, rh) {
  return t * Math.atan(0.151977 * Math.sqrt(rh + 8.313659)) + Math.atan(t + rh) - Math.atan(rh - 1.676331)
    + 0.00391838 * rh ** 1.5 * Math.atan(0.023101 * rh) - 4.686035;
}

export function airAdvice(aqi) {
  if (aqi === null || aqi === undefined) return ['No data', ''];
  if (aqi <= 50) return ['Good', 'Fine to be outside.'];
  if (aqi <= 100) return ['Moderate', 'People with asthma should watch for symptoms.'];
  if (aqi <= 150) return ['Unhealthy for some', 'Children, the elderly and people with heart or lung disease: shorten outdoor time.'];
  if (aqi <= 200) return ['Unhealthy', 'Wear a fitted N95 mask outside. Avoid outdoor exercise.'];
  if (aqi <= 300) return ['Very unhealthy', 'Stay indoors with windows shut. N95 mask if you must go out.'];
  return ['Hazardous', 'Stay indoors. Seek medical help for breathing difficulty.'];
}

// ---- plain-language decisions for the home screen (0 fine, 1 careful, 2 danger) ----
export function skyKind({ code = 0, temp, visibility, pm25, dust }) {
  if (code >= 95) return 'storm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if (dust >= 200) return 'dust';
  if (pm25 >= 55) return 'smog';
  if (code === 45 || code === 48 || visibility < 1000) return 'fog';
  if (temp >= 40) return 'heat';
  return code === 3 ? 'cloudy' : code >= 1 ? 'partly' : 'clear';
}
export const airLevel = aqi => (aqi === null || aqi === undefined ? null : aqi <= 100 ? 0 : aqi <= 150 ? 1 : 2);
export const rainLevel = (mm, chance, code) => (code >= 95 || mm >= 30 ? 2 : mm >= 1 || chance >= 50 ? 1 : 0);
export const sunLevel = uv => (uv >= 8 ? 2 : uv >= 6 ? 1 : 0);
export function tempLevel(feelsMax, feelsMin) {
  if (feelsMax >= 40) return ['hot', 2];
  if (feelsMin <= 0) return ['cold', 2];
  if (feelsMax >= 34) return ['hot', 1];
  return feelsMin <= 8 ? ['cold', 1] : ['fine', 0];
}

// ---- yearly series from the official files, shared by the app (live) and build.mjs ----
export function yearMeans(pairs, minCount) {
  const groups = {};
  for (const [y, v] of pairs) (groups[y] ??= []).push(v);
  return Object.entries(groups).filter(([, v]) => v.length >= minCount).map(([y, v]) => [+y, Math.round(10 * mean(v)) / 10]).sort((a, b) => a[0] - b[0]);
}
export const parseYearly = text => text.split('\n').filter(l => /^\d{4},/.test(l)).map(l => l.split(',').slice(0, 2).map(Number));
export const parseSea = (text, thisYear = new Date().getUTCFullYear()) => yearMeans(text.split('\n').filter(l => /^\d/.test(l)).map(l => {
  const [t, ...v] = l.split(',');
  return [Math.floor(+t), mean(v.filter(s => s.trim()).map(Number))];
}).filter(([y]) => y < thisYear), 20);
export const SOURCES = {
  temp: year => `https://www.ncei.noaa.gov/access/monitoring/climate-at-a-glance/global/time-series/globe/land_ocean/tavg/12/12/1880-${year - 1}/data.csv`,
  co2: () => 'https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_annmean_mlo.csv',
  sea: () => 'https://www.star.nesdis.noaa.gov/socd/lsa/SeaLevelRise/slr/slr_sla_gbl_free_all_66.csv',
};

// Next week's flow against the past week's.
export function upstreamTrend(flow) {
  const past = mean(flow.slice(0, 7)), ahead = mean(flow.slice(7));
  if (past === null || ahead === null) return 'No data';
  return ahead > past * 1.3 ? 'Rising' : ahead < past * 0.75 ? 'Falling' : 'Steady';
}
export const windFrom = deg => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(deg / 45) % 8];
export const fogAt = (model, h, i) => (h.temperature_2m[i] === null || h.temperature_2m[i] === undefined ? null
  : fogChance(model, h.temperature_2m[i], h.relative_humidity_2m[i], h.dew_point_2m[i], h.wind_speed_10m[i], h.time[i]));

// NASA POWER daily rows in the shape the history screens use; -999 marks a missing day.
export function fromPower(answer) {
  const p = answer.properties.parameter, days = Object.keys(p.T2M_MAX), col = key => days.map(d => (p[key][d] === -999 ? null : p[key][d]));
  return { daily: { time: days.map(d => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`), precipitation_sum: col('PRECTOTCORR'), temperature_2m_max: col('T2M_MAX'), temperature_2m_min: col('T2M_MIN') } };
}
