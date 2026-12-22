import hide from '../../../engine/shield/hide.js';
import pick from '../../../engine/shield/picker.js';

type Answer = { block?: string; show?: string; open?: boolean };
type Picker = { close(): void; take(): Answer };
export type Place = { x: number; y: number } | null;

export class ElementPicker {
  private hidden = new Map<string, string[]>();
  private timer = 0;

  constructor(private changed: () => void) {}

  count(host: string) { return this.hidden.get(host)?.length ?? 0; }

  apply(frame: Window, host: string) { hide(frame)(this.hidden.get(host) ?? []); }

  showAgain(frame: Window | null, host: string) {
    this.hidden.delete(host);
    if (frame) this.apply(frame, host);
    this.changed();
  }

  start(frame: Window, host: string, place: Place) {
    clearInterval(this.timer);
    pick(frame)(place);
    this.timer = window.setInterval(() => this.ask(frame, host), 200);
  }

  private ask(frame: Window, host: string) {
    const answer = (frame as Window & { kitePicker?: Picker }).kitePicker?.take();
    if (!answer || answer.open === false) { clearInterval(this.timer); return; }
    const parts = this.hidden.get(host) ?? [];
    if (answer.block) this.hidden.set(host, [...parts, answer.block]);
    else if (answer.show) this.hidden.set(host, parts.filter((part) => part !== answer.show));
    else return;
    this.apply(frame, host);
    this.changed();
  }
}
