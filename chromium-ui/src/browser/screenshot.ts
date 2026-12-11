import { LitElement, css, html, nothing } from 'lit';
import { focusRing } from '../components/controls';
import { textInBox, type Box } from '../lib/page-text';

type Phase = 'select' | 'chosen' | 'capturing';

interface TextDetectorLike { detect(image: ImageBitmapSource): Promise<Array<{ rawValue: string }>> }

export class ScreenshotOverlay extends LitElement {
  static properties = { box: { state: true }, phase: { state: true }, busy: { state: true } };
  box: Box | null = null;
  phase: Phase = 'select';
  busy = '';
  target: HTMLElement | null = null;
  private start: { x: number; y: number } | null = null;

  static styles = [focusRing, css`
    :host { position: fixed; inset: 0; z-index: 60; cursor: crosshair; font-family: var(--kite-font-family-ui); color: var(--kite-theme-text-primary); }
    :host([capturing]) { display: none; }
    .shade { position: absolute; background: rgb(7 11 28 / 0.42); pointer-events: none; }
    .sel { position: absolute; border-radius: 6px; box-shadow: 0 0 0 2px var(--kite-ui-accent), 0 0 0 6px color-mix(in srgb, var(--kite-ui-accent) 30%, transparent); pointer-events: none; }
    .size { position: absolute; transform: translateY(calc(-100% - 8px)); padding: 3px 8px; border-radius: 8px; font: 600 12px/1.4 var(--kite-font-family-mono); background: var(--kite-theme-bg-surface-strong); }
    .bar { position: absolute; display: flex; gap: 6px; padding: 6px; border-radius: 999px; cursor: default; background: var(--kite-glass-bg); -webkit-backdrop-filter: var(--kite-glass-filter); backdrop-filter: var(--kite-glass-filter);
      box-shadow: inset 0 0 0 1px var(--kite-theme-border-luminous), 0 16px 40px -14px rgb(7 11 28 / 0.55); animation: pop var(--kite-motion-duration-base) cubic-bezier(0.34, 1.3, 0.64, 1); }
    @keyframes pop { from { opacity: 0; transform: scale(0.94); filter: blur(10px); } }
    .bar button { all: unset; box-sizing: border-box; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; height: 36px; padding: 0 14px 0 12px; border-radius: 999px; font: 600 13.5px/1 var(--kite-font-family-ui); }
    .bar button:hover, .bar button:focus-visible { background: color-mix(in srgb, var(--kite-theme-accent-lavender) 70%, transparent); }
    .bar button.primary { background: var(--kite-ui-accent-strong, var(--kite-ui-accent)); color: var(--kite-theme-text-on-accent, #fff); }
    .bar button[disabled] { opacity: 0.6; cursor: progress; }
    .bar .hint { display: inline-flex; align-items: center; padding: 0 10px 0 12px; font-size: 13.5px; color: var(--kite-theme-text-secondary); }
    .bar span.lbl { text-box: trim-both cap alphabetic; }
  `];

  private get bounds(): Box {
    const r = (this.target ?? document.body).getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  }

  connectedCallback() {
    super.connectedCallback();
    addEventListener('keydown', this.onKey, true);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    removeEventListener('keydown', this.onKey, true);
  }

  private onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.done(); }
    else if (e.key === 'Enter' && this.phase === 'select') { e.preventDefault(); this.wholePage(); }
  };

  private clamp(x: number, y: number) {
    const b = this.bounds;
    return { x: Math.min(b.right, Math.max(b.left, x)), y: Math.min(b.bottom, Math.max(b.top, y)) };
  }

  private down(e: PointerEvent) {
    if ((e.target as HTMLElement).closest?.('.bar') || e.button !== 0) return;
    this.start = this.clamp(e.clientX, e.clientY);
    this.phase = 'select';
    this.box = null;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  private move(e: PointerEvent) {
    if (!this.start) return;
    const p = this.clamp(e.clientX, e.clientY);
    this.box = { left: Math.min(this.start.x, p.x), top: Math.min(this.start.y, p.y), right: Math.max(this.start.x, p.x), bottom: Math.max(this.start.y, p.y) };
  }

  private up() {
    if (!this.start) return;
    this.start = null;
    if (this.box && this.box.right - this.box.left > 8 && this.box.bottom - this.box.top > 8) this.phase = 'chosen';
    else this.box = null;
  }

  private wholePage() {
    this.box = this.bounds;
    this.phase = 'chosen';
  }

  private done(message = '') {
    this.dispatchEvent(new CustomEvent('screenshot-done', { detail: message, bubbles: true, composed: true }));
  }

  private async copyText() {
    if (!this.box) return;
    const text = textInBox(this.target ?? document.body, this.box);
    if (text.trim()) {
      await navigator.clipboard?.writeText(text);
      this.done(`Copied ${text.split(/\s+/).filter(Boolean).length} words`);
      return;
    }
    this.busy = 'text';
    const image = await this.capture().catch(() => null);
    this.busy = '';
    const detector = (window as unknown as { TextDetector?: new () => TextDetectorLike }).TextDetector;
    if (image && detector) {
      const found = await new detector().detect(image).catch(() => []);
      const recognised = found.map((f) => f.rawValue).join('\n').trim();
      if (recognised) { await navigator.clipboard?.writeText(recognised); this.done('Copied the text Kite recognised in the picture'); return; }
    }
    this.done('No text in that area');
  }

  private async capture(): Promise<HTMLCanvasElement> {
    const box = this.box!;
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: 'browser' }, audio: false, preferCurrentTab: true } as DisplayMediaStreamOptions);
    try {
      this.toggleAttribute('capturing', true);
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      await new Promise((r) => setTimeout(r, 120));
      const scale = video.videoWidth / innerWidth;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round((box.right - box.left) * scale);
      canvas.height = Math.round((box.bottom - box.top) * scale);
      canvas.getContext('2d')!.drawImage(video, box.left * scale, box.top * scale, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
      return canvas;
    } finally {
      stream.getTracks().forEach((t) => t.stop());
      this.toggleAttribute('capturing', false);
    }
  }

  private async image(save: boolean) {
    this.busy = save ? 'save' : 'image';
    try {
      const canvas = await this.capture();
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
      if (!blob) throw new Error('no image');
      if (save) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `Screenshot ${new Date().toISOString().slice(0, 19).replace('T', ' ').replace(/:/g, '.')}.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
        this.done('Screenshot saved to Downloads');
      } else {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        this.done('Screenshot copied');
      }
    } catch {
      this.busy = '';
      this.done('Kite couldn’t take the screenshot');
    }
  }

  private shades(box: Box) {
    const b = this.bounds;
    return html`
      <div class="shade" style="left:${b.left}px;top:${b.top}px;width:${b.right - b.left}px;height:${box.top - b.top}px"></div>
      <div class="shade" style="left:${b.left}px;top:${box.bottom}px;width:${b.right - b.left}px;height:${b.bottom - box.bottom}px"></div>
      <div class="shade" style="left:${b.left}px;top:${box.top}px;width:${box.left - b.left}px;height:${box.bottom - box.top}px"></div>
      <div class="shade" style="left:${box.right}px;top:${box.top}px;width:${b.right - box.right}px;height:${box.bottom - box.top}px"></div>
      <div class="sel" style="left:${box.left}px;top:${box.top}px;width:${box.right - box.left}px;height:${box.bottom - box.top}px"></div>`;
  }

  render() {
    const b = this.bounds;
    const box = this.box;
    const barTop = box ? Math.min(box.bottom + 12, innerHeight - 60) : b.top + 16;
    const barLeft = box ? Math.max(8, Math.min((box.left + box.right) / 2, innerWidth - 8)) : (b.left + b.right) / 2;
    return html`<div style="position:absolute;inset:0" @pointerdown=${this.down} @pointermove=${this.move} @pointerup=${this.up}>
      ${box ? this.shades(box) : html`<div class="shade" style="left:${b.left}px;top:${b.top}px;width:${b.right - b.left}px;height:${b.bottom - b.top}px"></div>`}
      ${box && this.phase === 'select' ? html`<div class="size" style="left:${box.left}px;top:${box.top}px">${Math.round(box.right - box.left)} × ${Math.round(box.bottom - box.top)}</div>` : nothing}
      ${this.phase === 'select' && !this.start
        ? html`<div class="bar" role="toolbar" aria-label="Screenshot" style="left:${barLeft}px;top:${barTop}px;transform:translateX(-50%)">
            <span class="hint">Drag to choose an area</span>
            <button @click=${() => this.wholePage()}><kite-icon name="fullscreen" size="16"></kite-icon><span class="lbl">Whole page</span></button>
            <button @click=${() => this.done()} aria-label="Cancel screenshot"><kite-icon name="close" size="16"></kite-icon><span class="lbl">Cancel</span></button>
          </div>`
        : nothing}
      ${this.phase === 'chosen' && box
        ? html`<div class="bar" role="toolbar" aria-label="Screenshot actions" style="left:${barLeft}px;top:${barTop}px;transform:translateX(-50%)">
            <button class="primary" ?disabled=${Boolean(this.busy)} @click=${() => this.copyText()}><kite-icon name="reader" size="16"></kite-icon><span class="lbl">${this.busy === 'text' ? 'Reading…' : 'Copy text'}</span></button>
            <button ?disabled=${Boolean(this.busy)} @click=${() => this.image(false)}><kite-icon name="copy" size="16"></kite-icon><span class="lbl">${this.busy === 'image' ? 'Capturing…' : 'Copy image'}</span></button>
            <button ?disabled=${Boolean(this.busy)} @click=${() => this.image(true)}><kite-icon name="downloads" size="16"></kite-icon><span class="lbl">Save</span></button>
            <button @click=${() => { this.box = null; this.phase = 'select'; }}><kite-icon name="reload" size="16"></kite-icon><span class="lbl">Again</span></button>
            <button @click=${() => this.done()} aria-label="Cancel screenshot"><kite-icon name="close" size="16"></kite-icon></button>
          </div>`
        : nothing}
    </div>`;
  }
}

customElements.define('kite-screenshot', ScreenshotOverlay);
