const BULBS = ['#E5484D', '#FFC857', '#3FB27F', '#6FB1FF', '#FFF6E0'];
const SWAG = 118;
const BULBS_PER_SWAG = 4;
const FLAKE_AREA = 21000;
const MOST_FLAKES = 80;
const SHARPNESS = 1.5;
const NARROW = 760;

interface Flake { x: number; y: number; size: number; speed: number; sway: number; phase: number; crystal: boolean }

const flakes: Flake[] = [];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let falling = 0;

const HAT = `<g class="hat">
  <path d="M25.4 11.4C26 3.4 30 -4.6 37.4 -5.6c4.6-.5 7.6 2.2 8.4 6.4-2.8-1.8-5.4-1.2-6 1.6-.5 2.6-.4 5.6-.5 9z" fill="#D0303F"/>
  <path d="M39.3 11.4c.1-3.4 0-6.4.5-9 .3-1.3 1-2.1 2-2.4-3.400-1.700-6.600.600-7.200 4.200-.4 2.400-.3 4.800-.3 7.200z" fill="#A91F30"/>
  <rect x="23.600" y="8.800" width="17.200" height="4.800" rx="2.400" fill="#FFF"/>
  <rect x="23.600" y="11.200" width="17.200" height="2.400" rx="1.200" fill="#D9E6F8"/>
  <circle cx="46" cy="2.600" r="2.700" fill="#FFF"/><path d="M43.700 4a2.700 2.700 0 0 0 4.900-.900 3.400 3.400 0 0 1-4.900.900z" fill="#D9E6F8"/>
</g>`;

const pine = (x: number, y: number, size: number) => `<g class="pine" transform="translate(${x} ${y}) scale(${size})">
  <path class="trunk" d="M-3-8h6V2h-6z"/>
  <path class="leaves" d="M0-78 17-50H9l16 22H13L31-6h-62l18-22h-12l16-22h-8z"/>
  <path class="snow" d="M0-78 9-63c-3 4-5 0-8 2s-6 2-10-2zM-15-28l6-8c4 4 7 0 10 2s6 0 9-3l5 9c-4 4-7 0-11 2s-8 2-10-1-6 2-9-1zM-31-6l7-9c4 5 9 1 13 3s8 1 12-1 9 2 13-1l10 0 7 8c-6 4-10 0-16 2s-10-2-17 0-12 0-17-1-8 1-12-1z"/>
</g>`;

const HILLS = `<svg viewBox="0 0 1600 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <path class="far" d="M0 150C180 90 330 96 520 138s330 44 520-6 380-54 560 6v122H0z"/>
  ${[[120, 128, 0.62], [168, 122, 0.8], [226, 118, 0.6], [1010, 146, 0.7], [1062, 134, 0.9], [1120, 122, 0.66], [1450, 112, 0.74], [1508, 120, 0.56]].map(([x, y, s]) => pine(x, y, s)).join('')}
  <path class="mid" d="M0 196c230-62 430-40 640-8s430 22 610-18 250-22 350-6v96H0z"/>
  <g class="house" transform="translate(1290 166)">
    <path class="walls" d="M-30-34h60V2h-60z"/><path class="roof" d="M-40-32 0-64l40 32c-6 6-12 1-19 3s-14 2-21 0-15 1-22-1-12 3-18-2z"/>
    <path class="chimney" d="M14-66h10v16l-10-8z"/><path class="chimneysnow" d="M12-70h14v6H12z"/>
    <path class="window" d="M-19-23h14v13h-14zM6-23h14V2H6z"/>
  </g>
  ${[[1210, 176, 0.95], [1368, 172, 1.1], [1420, 178, 0.8], [58, 196, 1.15], [330, 182, 0.9]].map(([x, y, s]) => pine(x, y, s)).join('')}
  <path class="near" d="M0 226c260-40 520-20 780-4s560 6 820-22v60H0z"/>
</svg>`;

const PILE = `<svg viewBox="0 0 400 24" preserveAspectRatio="none" aria-hidden="true"><path class="under" d="M4 12C20 2 60 3 110 3h200c40 0 74-2 86 9 4 6-4 10-12 8-9-2-14 4-24 3s-15-7-28-6-18 6-32 5-22-6-38-5-24 7-40 5-20-6-36-5-22 6-38 5-20-6-34-5-20 5-34 4-18-5-30-3-20 5-32 2-20-3-14-8z"/><path class="top" d="M4 10C20 0 60 1 110 1h200c40 0 74-2 86 9 4 5-4 8-12 6-9-2-14 4-24 3s-15-7-28-6-18 6-32 5-22-6-38-5-24 7-40 5-20-6-36-5-22 6-38 5-20-6-34-5-20 5-34 4-18-5-30-3-20 5-32 2-20-3-14-6z"/></svg>`;

function element(className: string, content = ''): HTMLElement {
  const made = Object.assign(document.createElement('div'), { className, innerHTML: content });
  made.setAttribute('aria-hidden', 'true');
  return made;
}

function hangLights() {
  const nav = document.querySelector<HTMLElement>('.nav-shell .nav');
  if (!nav) return;
  nav.querySelector('.lights')?.remove();
  const width = nav.clientWidth - 72;
  const swags = Math.max(2, Math.round(width / SWAG));
  const step = width / swags;
  let wire = 'M0 0';
  let bulbs = '';
  for (let swag = 0; swag < swags; swag++) {
    const start = swag * step;
    wire += `Q${start + step / 2} 22 ${start + step} 0`;
    for (let i = 0; i < BULBS_PER_SWAG; i++) {
      const along = (i + 0.5) / BULBS_PER_SWAG;
      const x = start + along * step;
      const y = 44 * along * (1 - along);
      const index = swag * BULBS_PER_SWAG + i;
      const tilt = ((index * 37) % 25) - 12;
      bulbs += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${tilt})" style="--c:${BULBS[index % BULBS.length]};--d:${-((index * 0.73) % 3.6).toFixed(2)}s"><circle class="halo" cy="8" r="11"/><path class="cap" d="M-1.800-.500h3.600V3h-3.600z"/><path class="bulb" d="M0 14c-2.700-2.200-3.800-4.400-3.800-6.600C-3.800 4.800-2.200 3 0 3s3.800 1.800 3.800 4.400C3.800 9.600 2.700 11.800 0 14z"/></g>`;
    }
  }
  nav.append(element('lights', `<svg width="${width}" height="40" viewBox="0 0 ${width} 40"><path class="wire" d="${wire}"/>${bulbs}</svg>`));
}

function dressKites() {
  document.querySelectorAll<SVGSVGElement>('svg[viewBox="14 4 36 58"]').forEach((kite) => {
    if (!kite.querySelector('.hat')) kite.insertAdjacentHTML('beforeend', HAT);
  });
}

function pileSnow() {
  document.querySelectorAll<HTMLElement>('.photo, .glass.count, .platforms > *, .nightly.glass, .elsewhere.glass').forEach((card) => {
    if (!card.querySelector(':scope > .pile')) card.append(element('pile', PILE));
  });
}

function greet() {
  const hero = document.querySelector<HTMLElement>('main > .hero');
  if (!hero || hero.querySelector('.hills')) return;
  const hills = element('hills', HILLS);
  if (innerWidth < NARROW) hills.querySelector('svg')?.setAttribute('preserveAspectRatio', 'xMaxYMax slice');
  hero.append(hills);
  const heading = hero.querySelector('h1');
  if (heading) heading.before(Object.assign(document.createElement('p'), { className: 'wish', textContent: 'Merry Christmas from Vane Labs' }));
}

function drawing(size: number, draw: (pen: CanvasRenderingContext2D, middle: number) => void): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const pen = canvas.getContext('2d');
  if (pen) draw(pen, size / 2);
  return canvas;
}

function letItSnow() {
  cancelAnimationFrame(falling);
  document.querySelector('.snowfall')?.remove();
  if (calm.matches) return;
  const canvas = Object.assign(document.createElement('canvas'), { className: 'snowfall' });
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  const pen = canvas.getContext('2d');
  if (!pen) return;
  const scale = Math.min(SHARPNESS, devicePixelRatio);
  const shade = () => (document.documentElement.hasAttribute('data-dark') ? 'rgb(255 255 255 / 0)' : 'rgb(74 116 186 / 0.5)');
  let shadow = shade();
  const ball = () => drawing(32, (brush, middle) => {
    const soft = brush.createRadialGradient(middle, middle, 0, middle, middle, middle);
    soft.addColorStop(0, '#FFF');
    soft.addColorStop(0.55, 'rgb(255 255 255 / 0.92)');
    soft.addColorStop(0.72, shadow);
    soft.addColorStop(1, 'rgb(255 255 255 / 0)');
    brush.fillStyle = soft;
    brush.fillRect(0, 0, 32, 32);
  });
  const star = () => drawing(48, (brush, middle) => {
    brush.translate(middle, middle);
    brush.lineCap = 'round';
    for (const [width, colour] of [[5, shadow], [2.6, '#FFF']] as const) {
      brush.lineWidth = width;
      brush.strokeStyle = colour;
      for (let arm = 0; arm < 6; arm++) {
        brush.beginPath();
        brush.moveTo(0, 0); brush.lineTo(0, -19);
        brush.moveTo(-5, -16); brush.lineTo(0, -11); brush.lineTo(5, -16);
        brush.stroke();
        brush.rotate(Math.PI / 3);
      }
    }
  });
  let pictures = [ball(), star()];
  let width = 0;
  let height = 0;
  const fit = () => {
    width = innerWidth;
    height = innerHeight;
    canvas.width = width * scale;
    canvas.height = height * scale;
    const wanted = Math.min(MOST_FLAKES, Math.round((width * height) / FLAKE_AREA));
    flakes.length = Math.min(flakes.length, wanted);
    while (flakes.length < wanted) {
      const near = Math.random();
      flakes.push({ x: Math.random(), y: Math.random() * height, size: 3 + near * near * 8, speed: 22 + near * 38, sway: 8 + Math.random() * 22, phase: Math.random() * 6.3, crystal: Math.random() < 0.16 });
    }
  };
  fit();
  let last = performance.now();
  const frame = (now: number) => {
    if (!canvas.isConnected) return;
    falling = requestAnimationFrame(frame);
    if (innerWidth !== width || innerHeight !== height) fit();
    if (shade() !== shadow) {
      shadow = shade();
      pictures = [ball(), star()];
    }
    const passed = Math.min(0.05, (now - last) / 1000);
    last = now;
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    pen.clearRect(0, 0, width, height);
    for (const flake of flakes) {
      flake.y += flake.speed * passed;
      if (flake.y > height + 20) {
        flake.y = -20;
        flake.x = Math.random();
      }
      const turn = flake.phase + now / 1700;
      const x = flake.x * width + Math.sin(turn) * flake.sway;
      const size = flake.crystal ? flake.size * 1.7 + 6 : flake.size;
      pen.globalAlpha = flake.crystal ? 0.85 : 0.55 + flake.size / 26;
      pen.setTransform(scale, 0, 0, scale, x * scale, flake.y * scale);
      if (flake.crystal) pen.rotate(turn / 3);
      pen.drawImage(pictures[Number(flake.crystal)], -size / 2, -size / 2, size, size);
    }
  };
  falling = requestAnimationFrame(frame);
}

let watching = false;

export function celebrate() {
  hangLights();
  dressKites();
  pileSnow();
  greet();
  letItSnow();
  if (watching) return;
  watching = true;
  let settling = 0;
  addEventListener('resize', () => {
    clearTimeout(settling);
    settling = window.setTimeout(hangLights, 200);
  });
  calm.addEventListener('change', letItSnow);
}

export function putAway() {
  cancelAnimationFrame(falling);
  document.querySelectorAll('.lights, .hat, .pile, .hills, .wish, .snowfall').forEach((decoration) => decoration.remove());
}
