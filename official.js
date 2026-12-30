// Live official information, read straight from the source: Met Department warnings and Motorway Police road status.
import { getText, getJson } from './data.js';
import { inPolygon } from './core.js';

const PMD = 'https://cap-sources.s3.amazonaws.com/pk-pmd-en/rss.xml';
const NHMP = 'https://130.nhmp.gov.pk/api/v1/travel-advisory/query?road=all';
const xml = text => new DOMParser().parseFromString(text, 'text/xml');
const tag = (node, name) => node.getElementsByTagNameNS('*', name)[0]?.textContent.trim() ?? '';

// Warnings still in force, those drawn over this place first.
export async function warnings(place) {
  const items = [...xml(await getText(PMD, 0.5)).querySelectorAll('item')].slice(0, 6)
    .filter(i => Date.now() - new Date(i.querySelector('pubDate')?.textContent) < 10 * 864e5);
  const found = await Promise.all(items.map(async item => {
    const url = item.querySelector('link').textContent.trim();
    if (!url.startsWith('https://cap-sources.s3.amazonaws.com/')) return null;
    const doc = xml(await getText(url, 24));
    if (tag(doc, 'status') !== 'Actual' || tag(doc, 'msgType') === 'Cancel' || new Date(tag(doc, 'expires')) < Date.now()) return null;
    const areas = [...doc.getElementsByTagNameNS('*', 'polygon')].map(p => p.textContent.trim().split(/\s+/).map(pair => pair.split(',').map(Number)));
    return { title: tag(doc, 'headline'), text: tag(doc, 'description'), advice: tag(doc, 'instruction'), severity: tag(doc, 'severity'),
      until: tag(doc, 'expires'), here: areas.some(a => inPolygon([place.lat, place.lon], a)), url };
  }));
  return found.filter(Boolean).sort((a, b) => b.here - a.here);
}

// Road status as the Motorway Police publish it now. Kept for five minutes only.
export async function motorway() {
  const d = await getJson(NHMP, 1 / 12);
  return { updated: d.route.last_updated, expires: d.route.expires_at, list: d.advisories ?? [] };
}
export const URGENT = ['road_closure', 'partial_closure', 'fog', 'weather'];
