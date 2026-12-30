// Getting data: every request is cached, and the last good answer is used if a service is down.
export async function getText(url, hours = 1) {
  const store = 'caches' in window ? await caches.open('mausam') : null;
  const hit = await store?.match(url);
  if (hit && Date.now() - +hit.headers.get('x-at') < hours * 3600e3) return hit.text();
  let res;
  try { res = await fetch(url, { signal: AbortSignal.timeout(40000) }); }
  catch { if (hit) return hit.text(); throw new Error('No connection to the data service. Check your internet and try again.'); }
  if (!res.ok) {
    if (hit) return hit.text();
    const why = (await res.json().catch(() => ({}))).reason; // says whether to wait a minute, an hour or a day
    throw new Error(res.status === 429 ? why || 'The free data service is busy. Try again later.' : `The data service answered ${res.status}.`);
  }
  const text = await res.text();
  await store?.put(url, new Response(text, { headers: { 'x-at': String(Date.now()) } }));
  return text;
}
export const getJson = async (url, hours) => { const t = await getText(url, hours); return t ? JSON.parse(t) : null; }; // GDACS answers "nothing" with an empty body

const memo = {};
export const baked = name => (memo[name] ??= fetch(name, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(`${name} is missing`); return r.json(); }));

export const om = (host, path, params) => `https://${host}.open-meteo.com/v1/${path}?${new URLSearchParams({ timezone: 'Asia/Karachi', ...params })}`;

export const day = d => new Date(d.slice(0, 10) + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export const clock = t => `${new Date(t.slice(0, 10) + 'T00:00').toLocaleDateString('en-GB', { weekday: 'short' })} ${t.slice(11, 16)}`;
export const num = (v, d = 0) => (v === null || v === undefined ? '–' : (+v).toLocaleString('en', { maximumFractionDigits: d }));
export const nowInPakistan = () => new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 13) + ':00';
export const CITIES = { Islamabad: [33.68, 73.05], Lahore: [31.55, 74.34], Karachi: [24.86, 67.01], Peshawar: [34.01, 71.58], Quetta: [30.18, 66.98], Multan: [30.2, 71.47], Sukkur: [27.7, 68.86], Gilgit: [35.92, 74.31] };
