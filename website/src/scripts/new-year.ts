const LAMPS = ['#FFC857', '#6FB1FF', '#F3A6C8', '#FFF1C9', '#A78BFA'];
const SWAG = 132;
const LAMPS_PER_SWAG = 4;
const SHARPNESS = 1.5;
const NARROW = 760;
const WIDTH = 1600;
const GROUND = 226;
const NIGHT_SPARKS = ['#FFD27A', '#F3A6C8', '#8FC1FF', '#FFFFFF', '#B9A5FF'];
const DAY_SPARKS = ['#C98A12', '#D4568C', '#2F6BFF', '#7A5BD6', '#FFFFFF'];
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const HAT = `<g class="party-hat">
  <path d="M24.600 12.600 34.600-7.400 40.200 13.400c-4.600 2-11 1.800-15.600-.800z" fill="#2F6BFF"/>
  <path d="M27.600 6.600 38 5.200l1 3.800-13.200 1.200zM31-.200l5.200-.800.900 3.200-7.700 1.200z" fill="#FFD98A"/>
  <path d="M24.200 12c4.800 3 11.600 3.200 16.400 1.200l.300 1.900c-5.200 2.200-12.400 1.900-17.400-1.300z" fill="#F3A6C8"/>
  <circle cx="34.700" cy="-7.800" r="3" fill="#FFD98A"/><circle cx="33.800" cy="-8.800" r="1" fill="#FFF6E0"/>
</g>`;

const chance = (seed: number) => {
  const wave = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
  return wave - Math.floor(wave);
};

function towers(kind: string, narrowest: number, lowest: number, highest: number, seed: number, withWindows: boolean): string {
  let blocks = '';
  let windows = '';
  let x = -10;
  for (let index = 0; x < WIDTH + 10; index++) {
    const width = narrowest + Math.round(chance(seed + index) * narrowest);
    const height = lowest + Math.round(chance(seed + index + 0.5) * (highest - lowest));
    const top = GROUND + 20 - height;
    const roof = chance(seed + index + 0.25);
    blocks += `M${x} ${GROUND + 34}V${top}${roof > 0.8 ? `l${width / 2}-16 ${width / 2} 16` : roof > 0.6 ? `h${width / 2 - 2}v-20h4v20h${width / 2 - 2}` : `h${width}`}V${GROUND + 34}z`;
    if (withWindows) {
      for (let row = top + 12; row < GROUND - 6; row += 15) {
        for (let column = x + 9; column < x + width - 12; column += 13) {
          if (chance(row * 3.1 + column * 1.7) > 0.52) windows += `M${column} ${row}h5v7h-5z`;
        }
      }
    }
    x += width + (withWindows ? 5 + Math.round(chance(seed + index + 0.75) * 16) : 0);
  }
  return `<path class="${kind}" d="${blocks}"/>${windows ? `<path class="lit" d="${windows}"/>` : ''}`;
}

const CLOCK = `<g transform="translate(1236 0)"><path class="near" d="M-26 246V74l26-44 26 44v172z"/><path class="near" d="M-2 34h4V8h-4z"/><circle class="face" cy="98" r="17"/><path class="hands" d="M0 98V86M0 98V89"/><path class="lit" d="M-12 134h7v12h-7zM5 134h7v12H5zM-12 158h7v12h-7zM5 158h7v12H5z"/></g>`;

const CITY = `<svg viewBox="0 0 ${WIDTH} 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${towers('far', 44, 70, 172, 3, false)}${towers('near', 46, 44, 124, 19, true)}${CLOCK}<path class="ground" d="M0 230c260-26 520-14 780-4s560 4 820-14v48H0z"/></svg>`;

function element(className: string, content = ''): HTMLElement {
  const made = Object.assign(document.createElement('div'), { className, innerHTML: content });
  made.setAttribute('aria-hidden', 'true');
  return made;
}

function hangLights() {
  const nav = document.querySelector<HTMLElement>('.nav-shell .nav');
  if (!nav) return;
  nav.querySelector('.party-lights')?.remove();
  const width = nav.clientWidth - 72;
  const swags = Math.max(2, Math.round(width / SWAG));
  const step = width / swags;
  let wire = 'M0 0';
  let lamps = '';
  for (let swag = 0; swag < swags; swag++) {
    const start = swag * step;
    wire += `Q${start + step / 2} 24 ${start + step} 0`;
    for (let i = 0; i < LAMPS_PER_SWAG; i++) {
      const along = (i + 0.5) / LAMPS_PER_SWAG;
      const index = swag * LAMPS_PER_SWAG + i;
      lamps += `<g transform="translate(${(start + along * step).toFixed(1)} ${(48 * along * (1 - along)).toFixed(1)})" style="--c:${LAMPS[index % LAMPS.length]};--d:${-((index * 0.83) % 4.2).toFixed(2)}s"><path class="cap" d="M-1.600-.500h3.200V4h-3.200z"/><circle class="lamp" cy="8" r="4.600"/></g>`;
    }
  }
  nav.append(element('party-lights', `<svg width="${width}" height="40" viewBox="0 0 ${width} 40"><path class="wire" d="${wire}"/>${lamps}</svg>`));
}

function dressKites() {
  document.querySelectorAll<SVGSVGElement>('svg[viewBox="14 4 36 58"]').forEach((kite) => {
    if (!kite.querySelector('.party-hat')) kite.insertAdjacentHTML('beforeend', HAT);
  });
}

function greet(hero: HTMLElement) {
  if (hero.querySelector('.city')) return;
  const city = element('city', CITY);
  if (innerWidth < NARROW) city.querySelector('svg')?.setAttribute('preserveAspectRatio', 'xMaxYMax slice');
  hero.append(city);
  const year = new Date().toLocaleDateString('en', { timeZone: 'Europe/Berlin', year: 'numeric' });
  const month = Number(new Date().toLocaleDateString('en', { timeZone: 'Europe/Berlin', month: 'numeric' }));
  const heading = hero.querySelector('h1');
  if (heading) heading.before(Object.assign(document.createElement('p'), { className: 'new-year-wish', textContent: `Happy New Year ${Number(year) + (month === 12 ? 1 : 0)} from Vane Labs` }));
}

interface Spark { x: number; y: number; vx: number; vy: number; age: number; span: number; colour: string; width: number }

let burning = 0;

function lightFireworks(hero: HTMLElement) {
  cancelAnimationFrame(burning);
  hero.querySelector('.fireworks')?.remove();
  if (calm.matches) return;
  const canvas = Object.assign(document.createElement('canvas'), { className: 'fireworks' });
  canvas.setAttribute('aria-hidden', 'true');
  hero.prepend(canvas);
  const pen = canvas.getContext('2d');
  if (!pen) return;
  const scale = Math.min(SHARPNESS, devicePixelRatio);
  let width = 0;
  let height = 0;
  let sparks: Spark[] = [];
  const fit = () => {
    width = hero.clientWidth;
    height = hero.clientHeight;
    canvas.width = width * scale;
    canvas.height = height * scale;
  };
  const burst = () => {
    const isDark = document.documentElement.hasAttribute('data-dark');
    const colours = isDark ? NIGHT_SPARKS : DAY_SPARKS;
    const main = colours[Math.floor(Math.random() * colours.length)];
    const second = colours[Math.floor(Math.random() * colours.length)];
    const side = Math.random();
    const isNarrow = width < NARROW;
    const x = width * (isNarrow ? 0.12 + side * 0.76 : side < 0.5 ? 0.05 + side * 0.44 : 0.72 + (side - 0.5) * 0.46);
    const y = height * (0.14 + Math.random() * (isNarrow ? 0.14 : 0.3));
    const power = (isNarrow ? 90 : 130) + Math.random() * 90;
    const count = 44 + Math.floor(Math.random() * 26);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.1;
      const force = power * (i % 3 === 0 ? 0.55 : 0.92 + Math.random() * 0.16);
      sparks.push({ x, y, vx: Math.cos(angle) * force, vy: Math.sin(angle) * force, age: 0, span: 1.3 + Math.random() * 0.7, colour: i % 3 === 0 ? second : main, width: 1.6 + Math.random() * 1.1 });
    }
  };
  fit();
  let isSeen = true;
  const watcher = new IntersectionObserver(([entry]) => { isSeen = entry.isIntersecting; });
  watcher.observe(hero);
  let last = performance.now();
  let next = last + 500;
  const frame = (now: number) => {
    if (!canvas.isConnected) { watcher.disconnect(); return; }
    burning = requestAnimationFrame(frame);
    const passed = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!isSeen) return;
    if (hero.clientWidth !== width || hero.clientHeight !== height) fit();
    if (now > next) {
      burst();
      next = now + 1100 + Math.random() * 1700;
    }
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    pen.clearRect(0, 0, width, height);
    pen.lineCap = 'round';
    sparks = sparks.filter((spark) => spark.age < spark.span);
    for (const spark of sparks) {
      const drag = Math.exp(-1.7 * passed);
      spark.age += passed;
      spark.vx *= drag;
      spark.vy = spark.vy * drag + 46 * passed;
      spark.x += spark.vx * passed;
      spark.y += spark.vy * passed;
      const left = 1 - spark.age / spark.span;
      pen.globalAlpha = Math.min(1, left * 1.8);
      pen.strokeStyle = spark.colour;
      pen.lineWidth = spark.width;
      pen.beginPath();
      pen.moveTo(spark.x, spark.y);
      pen.lineTo(spark.x - spark.vx * 0.075, spark.y - spark.vy * 0.075);
      pen.stroke();
    }
    pen.globalAlpha = 1;
  };
  burning = requestAnimationFrame(frame);
}

const hero = () => document.querySelector<HTMLElement>('main > .hero');
let watching = false;

export function celebrate() {
  hangLights();
  dressKites();
  const place = hero();
  if (place) {
    greet(place);
    lightFireworks(place);
  }
  if (watching) return;
  watching = true;
  let settling = 0;
  addEventListener('resize', () => {
    clearTimeout(settling);
    settling = window.setTimeout(() => { if (document.querySelector('.party-lights')) hangLights(); }, 200);
  });
  calm.addEventListener('change', () => { const now = hero(); if (now?.querySelector('.city')) lightFireworks(now); });
}

export function putAway() {
  cancelAnimationFrame(burning);
  document.querySelectorAll('.party-lights, .party-hat, .city, .new-year-wish, .fireworks').forEach((decoration) => decoration.remove());
}
