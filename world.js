// The wider world, read live from the agencies themselves, so it stays current with no upkeep.
import { SOURCES, parseYearly, parseSea } from './core.js';
import { getJson, getText, baked, om } from './data.js';

export async function disasters() {
  const iso = ms => new Date(ms).toISOString().slice(0, 10);
  const q = await getJson(`https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?${new URLSearchParams({ eventlist: 'EQ;TC;FL;DR;WF;VO', fromDate: iso(Date.now() - 30 * 864e5), toDate: iso(Date.now()), alertlevel: 'Orange;Red' })}`, 3);
  return (q?.features ?? []).filter(f => {
    const [lon, lat] = f.geometry.coordinates, p = f.properties;
    return lat > 12 && lat < 38 && lon > 58 && lon < 80 && Date.now() - new Date(p.todate) < 7 * 864e5; // Pakistan and the sea off it, still going on
  }).map(f => ({ title: f.properties.name, level: f.properties.alertlevel, link: f.properties.url?.report ?? 'https://www.gdacs.org/' }));
}

// A yearly series from its official file; the copy saved by build.mjs stands in when that fails.
export async function series(key) {
  try {
    const text = await getText(SOURCES[key](new Date().getUTCFullYear()), 24);
    const rows = key === 'sea' ? parseSea(text) : parseYearly(text);
    if (rows.length > 20) return { rows, live: true };
  } catch (error) { console.warn(key, error.message); }
  return { rows: (await baked('data.json'))[key], live: false };
}

export async function emissions() {
  const q = await getJson('https://api.worldbank.org/v2/country/PAK;WLD;USA;CHN;IND/indicator/EN.GHG.CO2.PC.CE.AR5?format=json&mrnev=1', 24 * 7);
  return q[1].map(r => ({ name: r.country.value, value: r.value, year: r.date })).sort((a, b) => b.value - a.value);
}

export async function seaNow() {
  const q = await getJson(om('marine-api', 'marine', { latitude: '24.6,25.0', longitude: '66.8,62.2', current: 'sea_surface_temperature,wave_height' }));
  return ['Off Karachi', 'Off Gwadar'].map((name, i) => ({ name, ...[q].flat()[i].current }));
}
