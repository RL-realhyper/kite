const STORAGE_KEY = 'kite-cursor';
const GRID = 16;
const TRAIL_PIXEL = 4;
const PALETTE: Record<string, string> = { o: '#0E1A33', w: '#FFFFFF', b: '#6FB1FF', d: '#2F6BFF', y: '#FFD98A', r: '#F3A6C8', c: '#D0303F', s: '#D9E6F8', g: '#E0A021' };

const ARROW = [
  'oo..............', 'obo.............', 'obbo............', 'obbbo...........', 'obbbbo..........', 'obbbbbo.........',
  'owbbbbbo........', 'owwbbbbbo.......', 'owwwbbbbbo......', 'owwwwbooooo.....', 'owwowbo.........', 'owo.owbo........',
  'oo..owwo........', '.....owbo.......', '.....oooo.......', '................',
];
const ARROW_DOWN = [
  '................', '.oo.............', '.odo............', '.oddo...........', '.odddo..........', '.oddddo.........',
  '.odddddo........', '.oddddddo.......', '.obddddddo......', '.obbbdooooo.....', '.obbobdo........', '.obo.obdo.......',
  '.oo..obbo.......', '......oooo......', '................', '................',
];
const HAND_A = [
  '.....oo.........', '....owwo........', '....owwo........', '....owwo........', '....owwooo......', '....owwowwooo...',
  '.oo.owwowwowwo..', 'owwoowwowwowwoo.', 'owwwowwwwwwwwowo', '.owwowwwwwwwwwwo', '..owwwwwwwwwwwwo', '..owwwwwwwwwwwo.',
  '...owwwwwwwwwwo.', '....obbbbbbbbo..', '....oddddddddo..', '....oooooooooo..',
];
const HAND_B = [
  '................', '.....oo.........', '....owwo........', '....owwo........', '....owwooo......', '....owwowwooo...',
  '.oo.owwowwowwo..', 'owwoowwowwowwoo.', 'owwwowwwwwwwwowo', '.owwowwwwwwwwwwo', '..owwwwwwwwwwwwo', '..owwwwwwwwwwwo.',
  '...owwwwwwwwwwo.', '....oyyyyyyyyo..', '....obbbbbbbbo..', '....oooooooooo..',
];
const CARET = [
  '..ooooooooo.....', '..owwwowwwo.....', '..oooowoooo.....', '.....owo........', '.....owo........', '.....obo........', '.....obo........', '.....odo........',
  '.....odo........', '.....obo........', '.....obo........', '.....owo........', '..oooowoooo.....', '..owwwowwwo.....', '..ooooooooo.....', '................',
];

const HAND_CUFF_ROW = 13;

interface Pixel { x: number; y: number; vx: number; vy: number; life: number; span: number; color: string; size: number; flake?: boolean }

interface Costume {
  arrow: string[];
  pressed: string[];
  hands: string[][];
  caret: string[];
  trail: string[];
  burst: string[];
  snows: boolean;
}

function recolour(rows: string[], colourAt: (x: number, y: number) => string): string[] {
  return rows.map((row, y) => [...row].map((cell, x) => ('.o'.includes(cell) ? cell : colourAt(x, y))).join(''));
}

const candyCane = (x: number, y: number) => ((x + y) % 5 < 3 ? 'c' : 'w');
const candyPole = (_x: number, y: number) => (y % 4 < 2 ? 'c' : 'w');
const mitten = (_x: number, y: number) => {
  if (y < HAND_CUFF_ROW) return 'c';
  return y === HAND_CUFF_ROW ? 'w' : 's';
};

const RETRO: Costume = {
  arrow: ARROW,
  pressed: ARROW_DOWN,
  hands: [HAND_A, HAND_B],
  caret: CARET,
  trail: ['#6FB1FF', '#FFD98A', '#F3A6C8', '#FFFFFF'],
  burst: ['#2F6BFF', '#FFD98A'],
  snows: false,
};

const CHRISTMAS: Costume = {
  arrow: recolour(ARROW, candyCane),
  pressed: recolour(ARROW_DOWN, candyCane),
  hands: [recolour(HAND_A, mitten), recolour(HAND_B, mitten)],
  caret: recolour(CARET, candyPole),
  trail: ['#FFFFFF', '#BFDDFF', '#8FBDF5'],
  burst: ['#D0303F', '#FFD98A', '#2F9E6B', '#FFFFFF'],
  snows: true,
};

const goldLeaf = (x: number, y: number) => ((x + y) % 6 < 2 ? 'w' : (x + y) % 6 < 4 ? 'y' : 'g');

const NEW_YEAR: Costume = {
  ...RETRO,
  arrow: recolour(ARROW, goldLeaf),
  pressed: recolour(ARROW_DOWN, goldLeaf),
  trail: ['#FFD98A', '#FFFFFF', '#E0A021'],
  burst: ['#FFD98A', '#F3A6C8', '#6FB1FF', '#FFFFFF'],
};

const costumeOfToday = () => {
  const page = document.documentElement;
  if (page.hasAttribute('data-christmas')) return CHRISTMAS;
  return page.hasAttribute('data-newyear') ? NEW_YEAR : RETRO;
};

function paint(rows: string[], scale: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = GRID * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  rows.forEach((row, y) => [...row].forEach((cell, x) => {
    const color = PALETTE[cell];
    if (!color) return;
    ctx.fillStyle = color;
    ctx.fillRect(x * scale, y * scale, scale, scale);
  }));
  return canvas.toDataURL('image/png');
}

function cursorValue(rows: string[], hotX: number, hotY: number, fallback: string): string {
  const normal = paint(rows, 2);
  const sharp = paint(rows, 4);
  return `image-set(url(${normal}) 1x, url(${sharp}) 2x) ${hotX * 2} ${hotY * 2}, ${fallback}`;
}

class RetroCursor {
  private sheet = new CSSStyleSheet();
  private canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d');
  private pixels: Pixel[] = [];
  private frame = 0;
  private lastX = 0;
  private lastY = 0;
  private lastTime = 0;
  private travelled = 0;
  private readonly hand: string[];
  private handFrame = 0;
  private handTimer = 0;
  private readonly moving = !matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(readonly costume: Costume) {
    this.hand = costume.hands.map((rows, lift) => cursorValue(rows, 5, lift, 'pointer'));
  }

  start() {
    this.sheet.replaceSync(`
      html, body { --cursor-arrow: ${cursorValue(this.costume.arrow, 0, 0, 'default')}; --cursor-press: ${cursorValue(this.costume.pressed, 1, 1, 'default')}; --cursor-text: ${cursorValue(this.costume.caret, 6, 8, 'text')}; }
      html, html * { cursor: var(--cursor-arrow) !important; }
      html a, html a *, html button, html button *, html summary, html summary *, html label, html [role='button'] { cursor: var(--cursor-hand) !important; }
      html input, html textarea, html [contenteditable='true'] { cursor: var(--cursor-text) !important; }
      html.cursor-pressed, html.cursor-pressed * { cursor: var(--cursor-press) !important; }
    `);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, this.sheet];
    this.showHand(0);
    this.canvas.setAttribute('aria-hidden', 'true');
    Object.assign(this.canvas.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: '2147483000' });
    if (this.moving) document.documentElement.append(this.canvas);
    this.resize();
    addEventListener('resize', this.resize, { passive: true });
    addEventListener('pointermove', this.onMove, { passive: true });
    addEventListener('pointerdown', this.onDown, { passive: true });
    addEventListener('pointerup', this.onUp, { passive: true });
    addEventListener('pointercancel', this.onUp, { passive: true });
  }

  stop() {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => sheet !== this.sheet);
    document.documentElement.style.removeProperty('--cursor-hand');
    document.documentElement.classList.remove('cursor-pressed');
    this.canvas.remove();
    cancelAnimationFrame(this.frame);
    clearInterval(this.handTimer);
    removeEventListener('resize', this.resize);
    removeEventListener('pointermove', this.onMove);
    removeEventListener('pointerdown', this.onDown);
    removeEventListener('pointerup', this.onUp);
    removeEventListener('pointercancel', this.onUp);
  }

  private showHand(index: number) {
    this.handFrame = index;
    document.documentElement.style.setProperty('--cursor-hand', this.hand[index]);
  }

  private resize = () => {
    this.canvas.width = innerWidth;
    this.canvas.height = innerHeight;
  };

  private overLink(target: EventTarget | null) {
    return target instanceof Element && target.closest('a, button, summary, label, [role="button"]') !== null;
  }

  private onMove = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || !this.moving) return;
    const link = this.overLink(event.target);
    if (link && !this.handTimer) {
      this.handTimer = window.setInterval(() => this.showHand(1 - this.handFrame), 220);
    } else if (!link && this.handTimer) {
      clearInterval(this.handTimer);
      this.handTimer = 0;
      this.showHand(0);
    }
    this.travelled += Math.hypot(event.clientX - this.lastX, event.clientY - this.lastY);
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    if (this.travelled < 14) return;
    this.travelled = 0;
    const { trail, snows } = this.costume;
    this.add({ x: event.clientX + 10, y: event.clientY + 18, vx: (Math.random() - 0.5) * 26, vy: 24 + Math.random() * 26, life: 0, span: snows ? 900 : 520, color: trail[Math.floor(Math.random() * trail.length)], size: TRAIL_PIXEL, flake: snows });
  };

  private onDown = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    document.documentElement.classList.add('cursor-pressed');
    if (!this.moving) return;
    const { burst } = this.costume;
    for (let i = 0; i < 8; i++) {
      const angle = (Math.PI / 4) * i;
      this.add({ x: event.clientX, y: event.clientY, vx: Math.cos(angle) * 130, vy: Math.sin(angle) * 130, life: 0, span: 340, color: burst[i % burst.length], size: i % 2 ? TRAIL_PIXEL : TRAIL_PIXEL + 2 });
    }
  };

  private onUp = () => document.documentElement.classList.remove('cursor-pressed');

  private add(pixel: Pixel) {
    this.pixels.push(pixel);
    if (this.pixels.length > 90) this.pixels.shift();
    if (this.frame) return;
    this.lastTime = performance.now();
    this.frame = requestAnimationFrame(this.draw);
  }

  private draw = (now: number) => {
    const elapsed = Math.min(48, now - this.lastTime);
    this.lastTime = now;
    const { ctx, canvas } = this;
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    this.pixels = this.pixels.filter((pixel) => pixel.life < pixel.span);
    for (const pixel of this.pixels) {
      pixel.life += elapsed;
      pixel.x += (pixel.vx * elapsed) / 1000;
      pixel.y += (pixel.vy * elapsed) / 1000;
      ctx.globalAlpha = Math.max(0, Math.ceil((1 - pixel.life / pixel.span) * 4) / 4);
      ctx.fillStyle = pixel.color;
      const left = Math.round(pixel.x / 2) * 2;
      const top = Math.round(pixel.y / 2) * 2;
      if (pixel.flake) {
        ctx.fillRect(left - 4, top, 10, 2);
        ctx.fillRect(left, top - 4, 2, 10);
        ctx.fillRect(left - 2, top - 2, 6, 6);
      } else {
        ctx.fillRect(left, top, pixel.size, pixel.size);
      }
    }
    ctx.globalAlpha = 1;
    this.frame = this.pixels.length ? requestAnimationFrame(this.draw) : 0;
  };
}

let cursor: RetroCursor | null = null;

const supported = () => matchMedia('(hover: hover) and (pointer: fine)').matches && 'adoptedStyleSheets' in document;
const wanted = () => localStorage.getItem(STORAGE_KEY) !== 'off';

function sync() {
  if (cursor && cursor.costume !== costumeOfToday()) {
    cursor.stop();
    cursor = null;
  }
  if (wanted() && supported()) {
    if (!cursor) {
      cursor = new RetroCursor(costumeOfToday());
      cursor.start();
    }
  } else {
    cursor?.stop();
    cursor = null;
  }
}

function bindToggle() {
  const toggle = document.querySelector<HTMLButtonElement>('[data-cursor-toggle]');
  if (!toggle) return;
  toggle.hidden = !supported();
  const label = () => { toggle.setAttribute('aria-pressed', String(wanted())); };
  label();
  toggle.addEventListener('click', () => {
    localStorage.setItem(STORAGE_KEY, wanted() ? 'off' : 'on');
    sync();
    label();
  });
}

document.addEventListener('astro:page-load', () => { sync(); bindToggle(); });
document.addEventListener('astro:after-swap', () => { cursor?.stop(); cursor = null; sync(); });
