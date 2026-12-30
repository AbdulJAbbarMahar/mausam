// Drawn art: small weather icons, the big hero picture and the moving sky behind the page.
const svg = (body, cls = 'icon') => `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const cloud = (fill = '#fff') => `<path class="drift" fill="${fill}" d="M18 46h28a10 10 0 0 0 1-20 15 15 0 0 0-28-3 12 12 0 0 0-1 23z"/>`;
const sun = (cx = 32, cy = 32, r = 11) => `<g class="spin" style="transform-origin:${cx}px ${cy}px" stroke="#ffd35a" stroke-width="3">${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path d="M${cx} ${cy - r - 4}v-5" transform="rotate(${a} ${cx} ${cy})"/>`).join('')}</g><circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffd35a"/>`;
const moon = (x = 0, y = 0) => `<path transform="translate(${x} ${y})" fill="#f4f0d0" d="M38 14a19 19 0 1 0 14 29 16 16 0 0 1-14-29z"/>`;
const drops = stroke => [22, 32, 42].map((x, i) => `<path class="fall" style="animation-delay:${i * 0.3}s" stroke="${stroke}" stroke-width="3" d="M${x} 50l-2 6"/>`).join('');
const bars = stroke => [42, 50, 58].map((y, i) => `<path class="drift" style="animation-delay:${i * 0.7}s" stroke="${stroke}" stroke-width="3" d="M${12 + i * 3} ${y}h${38 - i * 4}"/>`).join('');

export function icon(kind, night = false, cls) {
  const sky = night ? moon(2, -2) : sun();
  const body = {
    clear: sky,
    heat: sun(32, 32, 14),
    partly: (night ? moon(8, -8) : sun(40, 22, 9)) + cloud(),
    cloudy: `<g transform="translate(8 -8) scale(.85)">${cloud('#c5d3e6')}</g>${cloud()}`,
    rain: `<g transform="translate(0 -8)">${cloud()}</g>${drops('#9fd0ff')}`,
    storm: `<g transform="translate(0 -10)">${cloud('#c5d3e6')}</g><path class="flash" fill="#ffd35a" d="M34 36l-9 14h7l-3 12 12-17h-7l4-9z"/>`,
    snow: `<g transform="translate(0 -8)">${cloud()}</g>${[22, 32, 42].map((x, i) => `<circle class="fall" style="animation-delay:${i * 0.4}s" cx="${x}" cy="52" r="2.5" fill="#fff"/>`).join('')}`,
    fog: `<g transform="translate(0 -12)">${cloud()}</g>${bars('#e6eef8')}`,
    smog: `<g transform="translate(0 -12)">${cloud('#c9bfae')}</g>${bars('#e0cfae')}`,
    dust: sun(32, 22, 9) + bars('#e8c48a'),
    air: '<path stroke="currentColor" stroke-width="4" d="M8 24h30a7 7 0 1 0-7-7M8 34h42a7 7 0 1 1-7 7M8 44h18"/>',
    umbrella: '<path stroke="currentColor" stroke-width="4" d="M8 32a24 22 0 0 1 48 0zM32 32v18a6 6 0 0 1-12 0M32 6v4"/>',
    road: '<path stroke="currentColor" stroke-width="4" d="M22 8L10 56M42 8l12 48M32 12v7M32 29v8M32 47v8"/>',
    thermo: '<path stroke="currentColor" stroke-width="4" d="M26 38V12a6 6 0 0 1 12 0v26a12 12 0 1 1-12 0zM32 24v22"/><circle cx="32" cy="48" r="5" fill="currentColor"/>',
    sunny: sun(),
  }[kind] ?? sky;
  return svg(body, cls);
}

// The big picture in the middle: soft, ragged clouds made with an SVG noise filter.
export function hero(kind, night) {
  const tone = kind === 'storm' ? ['#d7dfec', '#8796ad'] : kind === 'dust' ? ['#f1ddbb', '#c59f6c'] : kind === 'smog' ? ['#e4dccd', '#a89c87'] : ['#ffffff', '#cdddf3'];
  const puffs = [[150, 150, 70], [225, 115, 85], [300, 150, 68], [105, 178, 48], [355, 180, 44], [215, 175, 80], [280, 185, 60]];
  const big = `<g filter="url(#fluff)" fill="url(#shade)">${puffs.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>`;
  const orb = night ? '<path transform="translate(231 -9) scale(3)" fill="#f4f0d0" d="M38 14a19 19 0 1 0 14 29 16 16 0 0 1-14-29z"/>' : '<circle class="pulse" cx="330" cy="90" r="78" fill="url(#glow)"/><circle cx="330" cy="90" r="46" fill="#ffd35a"/>';
  const rain = ['rain', 'storm'].includes(kind), flakes = kind === 'snow';
  const falling = rain || flakes ? Array.from({ length: 26 }, (_, i) => {
    const x = 100 + (i * 37) % 270, y = 232 + (i * 17) % 40;
    return flakes ? `<circle class="fall" style="animation-delay:${(i % 9) * 0.2}s" cx="${x}" cy="${y}" r="3" fill="#fff"/>` : `<path class="fall" style="animation-delay:${(i % 9) * 0.11}s" d="M${x} ${y}l-6 22" stroke="#cfe6ff" stroke-width="2"/>`;
  }).join('') : '';
  const bolt = kind === 'storm' ? '<path class="flash" fill="#ffe27a" d="M232 205l-34 52h24l-12 40 46-62h-26l16-30z"/>' : '';
  const haze = ['fog', 'smog', 'dust'].includes(kind) ? [215, 245, 272].map((y, i) => `<rect class="drift" style="animation-delay:${i}s" x="${60 + i * 22}" y="${y}" width="${340 - i * 40}" height="10" rx="5" fill="${tone[0]}" opacity=".7"/>`).join('') : '';
  const showCloud = !['clear', 'heat'].includes(kind), showOrb = ['clear', 'heat', 'partly'].includes(kind);
  return `<svg class="hero-art" viewBox="0 0 460 300" aria-hidden="true">
    <defs><filter id="fluff" x="-40%" y="-40%" width="180%" height="180%"><feTurbulence type="fractalNoise" baseFrequency=".018" numOctaves="4" seed="7"/><feDisplacementMap in="SourceGraphic" scale="58"/><feGaussianBlur stdDeviation="3.5"/></filter>
    <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop offset=".25" stop-color="${tone[0]}"/><stop offset="1" stop-color="${tone[1]}"/></linearGradient>
    <radialGradient id="glow"><stop offset="0" stop-color="#ffd35a" stop-opacity=".8"/><stop offset="1" stop-color="#ffd35a" stop-opacity="0"/></radialGradient></defs>
    ${showOrb ? `<g${showCloud ? '' : ' transform="translate(-100 60)"'}>${orb}</g>` : ''}<g class="float">${showCloud ? big : ''}${bolt}</g>${falling}${haze}</svg>`;
}

const still = matchMedia('(prefers-reduced-motion: reduce)');
let particles = [], running = false, state = { kind: 'clear', night: false };

export function setSky(kind, night) {
  state = { kind, night };
  document.body.dataset.sky = night && ['clear', 'partly', 'heat'].includes(kind) ? 'night' : kind;
  document.body.classList.toggle('night', night);
  const canvas = document.getElementById('sky');
  const n = { rain: 130, storm: 180, snow: 90, dust: 120, fog: 14, smog: 14, clear: night ? 110 : 0, partly: night ? 70 : 6, cloudy: 9 }[kind] ?? 0;
  particles = Array.from({ length: n }, () => ({ x: Math.random(), y: Math.random(), z: 0.4 + Math.random() * 0.6 }));
  const draw = () => {
    const w = canvas.width = innerWidth, h = canvas.height = innerHeight, c = canvas.getContext('2d'), { kind } = state, t = performance.now() / 1000;
    for (const p of particles) {
      if (kind === 'rain' || kind === 'storm') {
        const y = ((p.y + t * p.z * 0.9) % 1) * h, x = p.x * w - y * 0.12;
        c.strokeStyle = `rgba(200,225,255,${p.z * 0.45})`; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 3, y + 20 * p.z); c.stroke();
      } else if (kind === 'snow' || kind === 'dust') {
        const y = ((p.y + t * p.z * (kind === 'snow' ? 0.07 : 0.01)) % 1) * h, x = ((p.x + t * (kind === 'dust' ? 0.05 * p.z : 0) + Math.sin(t + p.y * 9) * 0.01) % 1) * w;
        c.fillStyle = kind === 'snow' ? `rgba(255,255,255,${p.z * 0.8})` : `rgba(240,205,150,${p.z * 0.6})`; c.beginPath(); c.arc(x, y, p.z * (kind === 'snow' ? 3.5 : 2), 0, 7); c.fill();
      } else if (['fog', 'smog', 'cloudy', 'partly'].includes(kind) && !(kind === 'partly' && state.night)) {
        const x = ((p.x + t * p.z * 0.008) % 1.4 - 0.2) * w, y = p.y * h, r = 140 + p.z * 190;
        const g = c.createRadialGradient(x, y, 0, x, y, r), tone = kind === 'smog' ? '214,200,170' : '255,255,255';
        g.addColorStop(0, `rgba(${tone},${kind === 'fog' || kind === 'smog' ? 0.17 : 0.09})`); g.addColorStop(1, `rgba(${tone},0)`);
        c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
      } else { // stars
        c.fillStyle = `rgba(255,255,255,${0.35 + 0.35 * Math.sin(t * p.z * 2 + p.x * 40)})`; c.fillRect(p.x * w, p.y * h * 0.75, p.z * 2, p.z * 2);
      }
    }
  };
  const loop = () => { draw(); if (particles.length && !still.matches) requestAnimationFrame(loop); else running = false; };
  if (!running) { running = true; loop(); }
}
