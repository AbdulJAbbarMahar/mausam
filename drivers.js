// What Pakistan's weather depends on, read live from the places and seas it comes from.
// The list of drivers follows NDMA's seasonal outlooks and published research (see README).
import { getJson, baked, om, num } from './data.js';
import { esc } from './chart.js';
import { icon } from './art.js';
import { upstreamTrend, windFrom } from './core.js';

const SPOTS = { kabul: [34.53, 69.17], herat: [34.35, 62.2], tehran: [35.69, 51.39], islamabad: [33.68, 73.05], lahore: [31.55, 74.34], siberia: [50, 90], tibet: [33, 88],
  karakoram: [35.8, 76.4], hindukush: [35.9, 71.8], himalaya: [34.6, 75.3], arabian: [18, 65], bengal: [17, 88] };
const RIVERS_IN = [['Indus, from Ladakh and Tibet', 34.2, 77.6], ['Chenab, from Jammu', 32.9, 74.74], ['Jhelum, from Kashmir', 34.2, 74.36], ['Sutlej, from India', 31.42, 76.45], ['Kabul, from Afghanistan', 34.43, 70.45]];
const sum = a => a.reduce((s, v) => s + (v ?? 0), 0);

export async function drivers(box) {
  box.innerHTML = '<h2>What drives our weather</h2><div class="skeleton">…</div>';
  const names = Object.keys(SPOTS), lat = names.map(n => SPOTS[n][0]).join(), lon = names.map(n => SPOTS[n][1]).join();
  const air = [[31.63, 74.87], [28.61, 77.21], [31.0, 61.5], [26.9, 70.9]]; // Amritsar, Delhi, Sistan, Thar
  const safe = p => p.catch(() => null);
  const [wx, hi, sea, dirty, flows, data] = await Promise.all([
    safe(getJson(om('api', 'forecast', { latitude: lat, longitude: lon, current: 'temperature_2m,pressure_msl,snow_depth,freezing_level_height,wind_direction_10m,wind_speed_10m', daily: 'precipitation_sum,snowfall_sum', forecast_days: 7 }))),
    safe(getJson(om('api', 'forecast', { latitude: 33.68, longitude: 73.05, hourly: 'wind_speed_200hPa', forecast_days: 3 }))),
    safe(getJson(om('marine-api', 'marine', { latitude: '18,17', longitude: '65,88', current: 'sea_surface_temperature' }))),
    safe(getJson(om('air-quality-api', 'air-quality', { latitude: air.map(a => a[0]).join(), longitude: air.map(a => a[1]).join(), current: 'pm2_5,dust' }))),
    safe(getJson(om('flood-api', 'flood', { latitude: RIVERS_IN.map(r => r[1]).join(), longitude: RIVERS_IN.map(r => r[2]).join(), daily: 'river_discharge', past_days: 7, forecast_days: 8 }), 6)),
    safe(baked('data.json')),
  ]);
  const at = Object.fromEntries(names.map((n, i) => [n, wx?.[i]]));
  const cards = [];
  const card = (art, title, status, level, why, facts = '') => cards.push(`<article class="glass driver l${level}">${icon(art)}<h3>${title}</h3><strong>${status}</strong><p>${why}</p>${facts ? `<p class="soft">${facts}</p>` : ''}</article>`);

  if (wx) {
    const west = ['tehran', 'herat', 'kabul'].map(n => ({ n, mm: sum(at[n].daily.precipitation_sum) }));
    const wetDay = at.kabul.daily.time.findIndex((t, i) => ['herat', 'kabul'].some(n => at[n].daily.precipitation_sum[i] >= 3));
    card('rain', 'Storms from the west', wetDay < 0 ? 'Nothing big on the way this week' : wetDay === 0 ? 'A wet system is near now' : `A wet system may arrive in ${wetDay} day${wetDay > 1 ? 's' : ''}`, wetDay >= 0 && wetDay <= 2 ? 1 : 0,
      'Winter and spring rain and mountain snow mostly come from “western disturbances”: storms that travel from the Mediterranean across Iran and Afghanistan.',
      `Next 7 days: ${west.map(w => `${w.n[0].toUpperCase()}${w.n.slice(1)} ${num(w.mm)} mm`).join(' · ')}`);
  }
  if (hi) {
    const jet = Math.max(...hi.hourly.wind_speed_200hPa.filter(v => v !== null));
    card('air', 'The jet stream', jet >= 180 ? 'Very fast: western storms can move in quickly' : jet >= 100 ? 'Blowing over the north' : 'Weak or far away', jet >= 180 ? 1 : 0,
      'A river of fast wind about 12 km up. It steers the western storms, and in summer moves north to let the monsoon in.', `Strongest over Islamabad in 3 days: ${num(jet)} km/h`);
  }
  if (wx) {
    const snow = ['karakoram', 'hindukush', 'himalaya'].map(n => at[n]);
    const fresh = sum(snow.map(s => sum(s.daily.snowfall_sum))) / 3, freeze = Math.max(...snow.map(s => s.current.freezing_level_height));
    card('snow', 'Himalaya, Karakoram and Hindu Kush', freeze > 5000 ? 'Glaciers melting fast: watch for sudden floods in the north' : fresh >= 20 ? 'Heavy new snow: avalanche and road risk' : 'No unusual mountain danger seen', freeze > 5000 || fresh >= 20 ? 2 : 0,
      'The mountains stop icy air from the north, force the monsoon to drop its rain, and store the snow and ice that feed the Indus.',
      `Snow on the ground (model): ${['Karakoram', 'Hindu Kush', 'Kashmir side'].map((n, i) => `${n} ${num(100 * snow[i].current.snow_depth)} cm`).join(' · ')}. New snow this week about ${num(fresh)} cm. Freezing height up to ${num(freeze)} m.`);
    const press = at.siberia.current.pressure_msl;
    card('thermo', 'Cold from Siberia and Central Asia', press >= 1035 ? 'A strong cold high: cold waves are possible' : 'Not strong at the moment', press >= 1035 ? 1 : 0,
      'In winter a heavy mass of cold air builds over Siberia. When strong, it pushes cold waves south and holds fog over the plains.', `Pressure there now: ${num(press)} hPa. Tibetan Plateau (its summer heat drives the monsoon): ${num(at.tibet.current.temperature_2m)} °C.`);
  }
  if (sea && wx) {
    const [a, b] = [sea].flat().map(s => s.current.sea_surface_temperature);
    card('storm', 'Arabian Sea and Bay of Bengal', a >= 28 ? 'Arabian Sea is warm enough to feed cyclones' : 'Seas are quiet for now', a >= 28 ? 1 : 0,
      'Summer monsoon moisture comes from these two seas, and cyclones form on them.',
      `Sea surface: Arabian ${num(a, 1)} °C, Bengal ${num(b, 1)} °C. Rain there this week: ${num(sum(at.arabian.daily.precipitation_sum))} mm and ${num(sum(at.bengal.daily.precipitation_sum))} mm.`);
  }
  if (dirty && wx) {
    const [amritsar, delhi, sistan, thar] = dirty.map(d => d.current);
    const from = at.lahore.current.wind_direction_10m, towardUs = from >= 45 && from <= 180;
    card('smog', 'Smoke from across the border', amritsar.pm2_5 >= 55 && towardUs ? 'Wind is carrying smoky air toward Lahore' : amritsar.pm2_5 >= 55 ? 'Smoky next door, but the wind is not bringing it' : 'Air next door is fairly clean', amritsar.pm2_5 >= 55 && towardUs ? 2 : 0,
      'Crop burning, traffic and factories on both sides of the border fill the Punjab plain; still winter air traps it.',
      `Fine dust: Amritsar ${num(amritsar.pm2_5)}, Delhi ${num(delhi.pm2_5)} µg/m³. Wind at Lahore from the ${windFrom(from)}.`);
    const dusty = Math.max(sistan.dust, thar.dust);
    card('dust', 'Dust from Iran, Afghanistan and Thar', dusty >= 200 ? 'Dust storms upwind' : 'Little dust upwind', dusty >= 200 ? 1 : 0, 'Strong dry winds lift dust from Sistan and the Thar desert into Balochistan, Sindh and Punjab.', `Dust now: Sistan ${num(sistan.dust)}, Thar ${num(thar.dust)} µg/m³`);
  }
  if (flows) {
    const rows = RIVERS_IN.map((r, i) => ({ name: r[0], t: upstreamTrend(flows[i].daily.river_discharge) }));
    const rising = rows.filter(r => r.t === 'Rising').length;
    card('umbrella', 'Water coming in from upstream', rising ? `${rising} of 5 rivers rising next week` : 'No sharp rise expected next week', rising ? 1 : 0,
      'Most river water enters from India, China and Afghanistan. What they release from dams is not in any free forecast.', rows.map(r => `${r.name}: <b>${r.t}</b>`).join('<br>'));
  }
  if (data?.indices) {
    const link = (key, season) => data.links.find(l => l.key === key && l.season === season);
    const say = (key, season, more, less) => { const l = link(key, season); return !l?.clear ? `no clear link to ${season} rain` : `${season} rain tends to be ${l.r > 0 ? more : less} when this is high`; };
    for (const i of data.indices) {
      card('partly', i.title, `${i.value > 0 ? '+' : ''}${i.value} in ${i.when}: ${i.state}`, 0, i.why,
        `Checked against 1961–2025: ${say(i.key, 'monsoon', 'heavier', 'lighter')}; ${say(i.key, 'winter', 'heavier', 'lighter')}.`);
    }
  }
  box.innerHTML = `<h2>What drives our weather</h2><p>Pakistan’s weather is made far beyond its borders. Each card shows what that source is doing now.</p>
    <div class="drivers">${cards.join('')}</div><p class="soft">Live model estimates. The status lines are simple rules of thumb, not official forecasts. ${esc(data?.built ? `Ocean indices updated ${data.built}.` : '')}</p>`;
}
