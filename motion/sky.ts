export type Rgb = [number, number, number];

export interface SkyPalette {
  top: Rgb;
  mid: Rgb;
  low: Rgb;
  cloud: Rgb;
  glow: Rgb;
  stars: number;
  aurora: number;
}

export const hex = (h: string): Rgb => {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export const SKIES: Record<string, SkyPalette> = {
  dawn: { top: hex('#B9B2F2'), mid: hex('#FFE3EC'), low: hex('#FFE8C2'), cloud: hex('#FFF4F6'), glow: hex('#FFD98A'), stars: 0, aurora: 0 },
  day: { top: hex('#9FCBFF'), mid: hex('#D6E9FF'), low: hex('#FFE3EC'), cloud: hex('#FFFFFF'), glow: hex('#FFD98A'), stars: 0, aurora: 0 },
  golden: { top: hex('#8FBDF5'), mid: hex('#FFE3EC'), low: hex('#FFCB7A'), cloud: hex('#FFF1DC'), glow: hex('#FFB86B'), stars: 0, aurora: 0 },
  twilight: { top: hex('#141B3D'), mid: hex('#3A3470'), low: hex('#F3A6C8'), cloud: hex('#6B5FA8'), glow: hex('#F3A6C8'), stars: 0.45, aurora: 0 },
  night: { top: hex('#070B1C'), mid: hex('#141B3D'), low: hex('#3A3470'), cloud: hex('#2E2A5E'), glow: hex('#6FB1FF'), stars: 1, aurora: 0 },
  aurora: { top: hex('#05091A'), mid: hex('#0E1A33'), low: hex('#1F3A5C'), cloud: hex('#22305A'), glow: hex('#6FE3C1'), stars: 0.8, aurora: 1 },
};

export const OLED_SKIES: Record<string, SkyPalette> = {
  dawn: { top: hex('#000000'), mid: hex('#000000'), low: hex('#3A2350'), cloud: hex('#241A3A'), glow: hex('#FFB9A0'), stars: 0.7, aurora: 0 },
  day: { top: hex('#000000'), mid: hex('#000000'), low: hex('#0D3568'), cloud: hex('#0B2448'), glow: hex('#6FB1FF'), stars: 0.75, aurora: 0 },
  golden: { top: hex('#000000'), mid: hex('#000000'), low: hex('#4A230C'), cloud: hex('#33200F'), glow: hex('#FFB86B'), stars: 0.65, aurora: 0 },
  twilight: { top: hex('#000000'), mid: hex('#000000'), low: hex('#46204C'), cloud: hex('#261A48'), glow: hex('#F3A6C8'), stars: 0.85, aurora: 0 },
  night: { top: hex('#000000'), mid: hex('#000000'), low: hex('#0A1230'), cloud: hex('#0A0E1C'), glow: hex('#4C6BB8'), stars: 1, aurora: 0 },
  aurora: { top: hex('#000000'), mid: hex('#000000'), low: hex('#062420'), cloud: hex('#071A20'), glow: hex('#6FE3C1'), stars: 0.9, aurora: 1.15 },
};

const CLOCK: Array<[number, keyof typeof SKIES]> = [[0, 'night'], [5, 'night'], [6.5, 'dawn'], [8.5, 'day'], [16, 'day'], [18, 'golden'], [19.5, 'twilight'], [21, 'night'], [24, 'night']];

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function mixPalette(a: SkyPalette, b: SkyPalette, t: number): SkyPalette {
  return {
    top: mixRgb(a.top, b.top, t), mid: mixRgb(a.mid, b.mid, t), low: mixRgb(a.low, b.low, t),
    cloud: mixRgb(a.cloud, b.cloud, t), glow: mixRgb(a.glow, b.glow, t),
    stars: a.stars + (b.stars - a.stars) * t, aurora: a.aurora + (b.aurora - a.aurora) * t,
  };
}

export function clockPalette(date = new Date(), skies = SKIES): SkyPalette {
  const hour = date.getHours() + date.getMinutes() / 60;
  for (let i = 0; i < CLOCK.length - 1; i++) {
    const [h0, p0] = CLOCK[i];
    const [h1, p1] = CLOCK[i + 1];
    if (hour >= h0 && hour < h1) {
      const t = (hour - h0) / (h1 - h0);
      const eased = t * t * (3 - 2 * t);
      return mixPalette(skies[p0], skies[p1], eased);
    }
  }
  return skies.night;
}

export function paletteFor(name: string, date = new Date(), oled = false): SkyPalette {
  const skies = oled ? OLED_SKIES : SKIES;
  if (name === 'clock') return clockPalette(date, skies);
  if (name === 'stars') return skies.night;
  return skies[name] ?? skies.day;
}

export function isDark(p: SkyPalette): boolean {
  const lum = (c: Rgb) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return lum(p.mid) < 0.45;
}

const isBlack = (p: SkyPalette) => p.top.every((v) => v === 0);

export function cssGradient(p: SkyPalette): string {
  const c = (rgb: Rgb) => `rgb(${rgb.map((v) => Math.round(v * 255)).join(' ')})`;
  if (isBlack(p)) {
    return `radial-gradient(170% 150% at 50% 236%, #000 98.4%, ${c(p.low)} 99.8%, ${c(p.glow)} 100%, ${c(mixRgb(p.low, p.glow, 0.3))} 101.4%, ${c(p.low)} 104%, #000 120%)`;
  }
  return `linear-gradient(180deg, ${c(p.top)} 0%, ${c(p.mid)} 55%, ${c(p.low)} 100%)`;
}

const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
const FRAG = `
precision mediump float;
uniform vec2 res; uniform float t; uniform float climb; uniform vec2 wind;
uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 cloud; uniform vec3 glow; uniform float stars; uniform float aurora;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(h(i), h(i+vec2(1,0)), u.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), u.x), u.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ v += a*n(p); p = p*2.03 + 7.1; a *= 0.5; } return v; }
vec3 orbit(vec2 uv, float ar){
  vec2 p = vec2((uv.x - 0.5) * ar + wind.x * 0.012, uv.y + climb * 0.35 + wind.y * 0.006);
  float d = length(p - vec2(0.0, -2.86)) - 3.0;
  float lobe = 0.16 + 0.84 * exp(-pow((p.x - 0.12) * 1.25, 2.0));
  float air = max(d, 0.0);
  float haze = 0.8 + 0.4 * fbm(vec2(p.x * 2.4 + t * 0.012, air * 7.0 - t * 0.008));
  vec3 sky = low * exp(-air * 5.2) * (0.35 + 0.65 * lobe) * haze;
  sky += glow * exp(-air * 17.0) * 0.62 * lobe * haze;
  sky += mix(glow, vec3(1.0), 0.55) * exp(-air * 120.0) * 0.9 * lobe * step(0.01, glow.r + glow.g + glow.b);
  vec3 ground = glow * exp(min(d, 0.0) * 46.0) * 0.2 * lobe;
  vec2 grid = vec2(uv.x * ar, uv.y) * 74.0;
  vec2 cell = floor(grid);
  float seed = h(cell);
  vec2 offset = vec2(h(cell + 3.1), h(cell + 7.7)) * 0.6 + 0.2;
  float big = step(0.996, seed);
  float point = smoothstep(0.1 + 0.07 * big, 0.0, length(fract(grid) - offset)) * step(0.972, seed);
  float star = point * (0.35 + 0.65 * big) * (0.72 + 0.28 * sin(t * 1.3 + seed * 900.0));
  sky += mix(vec3(0.78, 0.86, 1.0), vec3(1.0), h(cell + 1.7)) * star * stars * smoothstep(0.1, 0.55, d);
  if (aurora > 0.0) {
    float sway = fbm(vec2(p.x * 1.6 + t * 0.03, t * 0.02));
    float ribbon = fbm(vec2(p.x * 5.0 + sway * 3.0, uv.y * 0.8 - t * 0.03));
    float curtain = smoothstep(0.04, 0.26, d) * smoothstep(0.92, 0.3, d + sway * 0.22) * smoothstep(0.38, 0.78, ribbon);
    sky += mix(vec3(0.16, 0.92, 0.66), vec3(0.52, 0.36, 1.0), clamp(d * 1.5, 0.0, 1.0)) * curtain * 0.5 * aurora;
  }
  return mix(ground, sky, smoothstep(-0.0025, 0.0025, d));
}
void main(){
  vec2 uv = gl_FragCoord.xy / res; float ar = res.x / res.y;
  if (top.r + top.g + top.b < 0.01) {
    vec3 night = orbit(uv, ar);
    night += (h(gl_FragCoord.xy + fract(t)) - 0.5) / 255.0 * step(0.004, max(night.r, max(night.g, night.b)));
    gl_FragColor = vec4(night, 1.0);
    return;
  }
  float y = clamp(uv.y + climb * 0.35, 0.0, 1.0);
  vec3 col = mix(low, mid, smoothstep(0.0, 0.55, y));
  col = mix(col, top, smoothstep(0.5, 1.0, y));
  vec2 sp = vec2(uv.x * ar, uv.y) * 90.0;
  vec2 cell = floor(sp);
  vec2 offset = vec2(h(cell + 3.1), h(cell + 7.7)) * 0.6 + 0.2;
  float seed = h(cell);
  float glint = smoothstep(0.09, 0.0, length(fract(sp) - offset)) * step(0.985, seed);
  float star = glint * (0.6 + 0.4 * sin(t * 1.5 + seed * 60.0));
  col += vec3(star) * stars * smoothstep(0.25, 0.7, uv.y);
  if (aurora > 0.0) {
    float band = fbm(vec2(uv.x * 2.5 + t * 0.03, uv.y * 1.2 - t * 0.02));
    float curtain = smoothstep(0.35, 0.75, uv.y) * smoothstep(1.0, 0.65, uv.y) * smoothstep(0.45, 0.8, band);
    col += mix(vec3(0.20, 0.95, 0.70), vec3(0.55, 0.40, 1.0), uv.x) * curtain * 0.55 * aurora;
  }
  vec2 q = vec2(uv.x * ar, uv.y) * 2.2 + wind * 0.15;
  float drift = t * 0.018;
  float bandMask = 1.0 - smoothstep(0.05, 0.62 + climb * 0.5, uv.y + climb * 0.9);
  float c1 = fbm(q + vec2(drift, climb * 1.4));
  float c2 = fbm(q * 2.1 + vec2(-drift * 1.6, climb * 2.2) + 3.0);
  float clouds = smoothstep(0.42, 0.78, c1 * 0.65 + c2 * 0.45) * bandMask;
  float high = smoothstep(0.62, 0.9, fbm(q * 0.7 + vec2(drift * 0.6, 9.0))) * smoothstep(0.55, 0.95, uv.y) * 0.3;
  vec3 lit = mix(cloud, glow, 0.16 * (1.0 - uv.y));
  col = mix(col, lit, clamp(clouds * 0.92 + high, 0.0, 1.0));
  float rays = pow(max(0.0, 1.0 - distance(uv, vec2(0.82, 1.05)) * 1.1), 3.0) * 0.35 * (1.0 - stars);
  col += glow * rays;
  col += (h(gl_FragCoord.xy + fract(t)) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;

export interface SkyOptions {
  palette: () => SkyPalette;
  climb?: () => number;
  quality?: number;
}

export interface SkyHandle {
  stop(): void;
}

export function startSky(canvas: HTMLCanvasElement, options: SkyOptions): SkyHandle | null {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  };
  const vs = compile(gl.VERTEX_SHADER, VERT);
  const fs = compile(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;
  const prog = gl.createProgram()!;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = Object.fromEntries(['res', 't', 'climb', 'wind', 'top', 'mid', 'low', 'cloud', 'glow', 'stars', 'aurora'].map((k) => [k, gl.getUniformLocation(prog, k)]));

  let quality = Math.min(window.devicePixelRatio, 1.25) * (options.quality ?? 0.6);
  let raf = 0;
  let last = performance.now();
  let slow = 0;
  let current = options.palette();
  const wind = { x: 0, y: 0, tx: 0, ty: 0 };
  const onMove = (e: PointerEvent) => { wind.tx = (e.clientX / innerWidth - 0.5) * 2; wind.ty = (e.clientY / innerHeight - 0.5) * 2; };
  addEventListener('pointermove', onMove, { passive: true });
  let visible = true;
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
  io.observe(canvas);

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (!visible || document.hidden) { last = now; return; }
    const dt = now - last;
    last = now;
    if (dt > 34) { if (++slow > 20 && quality > 0.3) { quality *= 0.8; slow = 0; } } else slow = Math.max(0, slow - 1);
    const w = Math.max(1, Math.round(canvas.clientWidth * quality));
    const h = Math.max(1, Math.round(canvas.clientHeight * quality));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
    const wanted = options.palette();
    current = isBlack(wanted) || isBlack(current) ? wanted : mixPalette(current, wanted, 0.04);
    wind.x += (wind.tx - wind.x) * 0.03;
    wind.y += (wind.ty - wind.y) * 0.03;
    gl.uniform2f(u.res, w, h);
    gl.uniform1f(u.t, now / 1000);
    gl.uniform1f(u.climb, options.climb?.() ?? 0);
    gl.uniform2f(u.wind, wind.x, wind.y);
    gl.uniform3fv(u.top, current.top);
    gl.uniform3fv(u.mid, current.mid);
    gl.uniform3fv(u.low, current.low);
    gl.uniform3fv(u.cloud, current.cloud);
    gl.uniform3fv(u.glow, current.glow);
    gl.uniform1f(u.stars, current.stars);
    gl.uniform1f(u.aurora, current.aurora);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  raf = requestAnimationFrame(frame);
  return { stop: () => { cancelAnimationFrame(raf); removeEventListener('pointermove', onMove); io.disconnect(); } };
}
