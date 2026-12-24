import { LitElement, css, nothing } from 'lit';
import { html } from '../lib/i18n';
import { unsafeSVG } from 'lit/directives/unsafe-svg.js';
import { iconSvg } from '../lib/icons';

export const scrollbars = css`
  ::-webkit-scrollbar, :host::-webkit-scrollbar { width: 10px; height: 10px; }
  ::-webkit-scrollbar-track, :host::-webkit-scrollbar-track { margin: 10px 0; background: transparent; }
  ::-webkit-scrollbar-thumb, :host::-webkit-scrollbar-thumb { min-height: 44px; border: 3px solid transparent; border-radius: 999px; background: color-mix(in srgb, var(--kite-theme-text-secondary) 34%, transparent) padding-box; }
  ::-webkit-scrollbar-thumb:hover, :host::-webkit-scrollbar-thumb:hover { border-width: 2px; background-color: color-mix(in srgb, var(--kite-theme-text-secondary) 62%, transparent); }
  ::-webkit-scrollbar-button, ::-webkit-scrollbar-corner, :host::-webkit-scrollbar-button, :host::-webkit-scrollbar-corner { display: none; background: transparent; }
`;

export const focusRing = css`
  ${scrollbars}
  :focus-visible { outline: 2px solid var(--kite-ui-focus); outline-offset: 2px; }
`;

export class KiteIcon extends LitElement {
  static properties = { name: { type: String }, size: { type: Number } };
  name = 'info';
  size = 20;
  static styles = css`
    :host { display: inline-flex; flex: none; color: inherit; }
    span { display: block; }
    svg { display: block; }
  `;
  render() {
    return html`<span style="width:${this.size}px;height:${this.size}px">${unsafeSVG(iconSvg(this.name))}</span>`;
  }
}

export class KiteSwitch extends LitElement {
  static properties = { checked: { type: Boolean, reflect: true }, disabled: { type: Boolean, reflect: true }, label: { type: String } };
  checked = false;
  disabled = false;
  label = '';
  static styles = [focusRing, css`
    button {
      all: unset; position: relative; width: 44px; height: 26px; border-radius: 999px; cursor: pointer; flex: none;
      background: var(--kite-switch-track, var(--kite-theme-bg-surface-sunken)); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle);
      transition: background var(--kite-motion-duration-fast) var(--kite-motion-easing-standard);
    }
    button::after {
      content: ''; position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%;
      background: var(--kite-switch-knob, var(--kite-theme-bg-surface-strong)); box-shadow: 0 1px 3px rgb(14 26 51 / 0.25);
      transition: transform var(--kite-motion-duration-base) cubic-bezier(0.34, 1.56, 0.64, 1), background var(--kite-motion-duration-fast);
    }
    :host([checked]) button { background: var(--kite-ui-accent-strong); box-shadow: none; }
    :host([checked]) button::after { transform: translateX(18px); background: var(--kite-ui-on-accent, var(--kite-theme-text-on-accent)); }
    :host([disabled]) button { opacity: 0.45; cursor: not-allowed; }
  `];
  private toggle() {
    if (this.disabled) return;
    this.checked = !this.checked;
    this.dispatchEvent(new CustomEvent('change', { detail: this.checked, bubbles: true, composed: true }));
  }
  render() {
    return html`<button role="switch" aria-checked=${String(this.checked)} aria-label=${this.label} ?disabled=${this.disabled} @click=${this.toggle}></button>`;
  }
}

export class KiteButton extends LitElement {
  static properties = { tone: { type: String, reflect: true }, icon: { type: String }, disabled: { type: Boolean, reflect: true } };
  tone: 'primary' | 'secondary' | 'ghost' | 'danger' = 'secondary';
  icon = '';
  disabled = false;
  static styles = [focusRing, css`
    button {
      all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 8px; cursor: pointer; white-space: nowrap;
      padding: 9px 18px; border-radius: 999px; font: 500 14px/1.3 var(--kite-font-family-ui);
      background: var(--kite-theme-bg-surface); color: var(--kite-theme-text-primary); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle);
      transition: transform var(--kite-motion-duration-fast) var(--kite-motion-easing-standard), box-shadow var(--kite-motion-duration-fast), background var(--kite-motion-duration-fast);
    }
    button:hover { background: var(--kite-theme-bg-surface-strong); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle), 0 6px 18px -6px var(--kite-theme-shadow-color); }
    button:active { transform: scale(0.97); }
    :host([tone='primary']) button { background: var(--kite-ui-accent-strong); color: var(--kite-ui-on-accent, var(--kite-theme-text-on-accent)); box-shadow: none; }
    :host([tone='primary']) button:hover { box-shadow: 0 0 24px -4px var(--kite-ui-accent); }
    :host([tone='ghost']) button { background: transparent; box-shadow: none; color: var(--kite-theme-text-link); padding-inline: 10px; }
    :host([tone='ghost']) button:hover { background: color-mix(in srgb, var(--kite-theme-accent-lavender) 60%, transparent); }
    :host([tone='danger']) button { color: color-mix(in srgb, #D92B4B 72%, var(--kite-theme-text-primary)); }
    :host([disabled]) button { opacity: 0.5; cursor: not-allowed; }
  `];
  render() {
    return html`<button ?disabled=${this.disabled}>${this.icon ? html`<kite-icon name=${this.icon} size="18"></kite-icon>` : nothing}<slot></slot></button>`;
  }
}

export interface ChoiceOption { value: string; label: string; description?: string }

export class KiteSelect extends LitElement {
  static properties = { value: { type: String }, options: { attribute: false }, label: { type: String } };
  value = '';
  options: ChoiceOption[] = [];
  label = '';
  static styles = [focusRing, css`
    select {
      appearance: none; min-width: var(--kite-select-width, 190px); padding: 9px 38px 9px 14px; border-radius: var(--kite-radius-control); cursor: pointer;
      font: 400 14px/1.3 var(--kite-font-family-ui); color: var(--kite-theme-text-primary);
      background: var(--kite-theme-bg-surface-sunken) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%236B7A99' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6.5 9.5 12 15 17.5 9.5'/%3E%3C/svg%3E") no-repeat right 12px center;
      border: 1px solid var(--kite-theme-border-subtle);
    }
    select:hover { border-color: var(--kite-ui-accent); }
    option { background: var(--kite-theme-bg-surface-strong); color: var(--kite-theme-text-primary); }

    @supports (appearance: base-select) {
      select, select::picker(select) { appearance: base-select; }
      select {
        display: inline-flex; align-items: center; justify-content: space-between; gap: 12px; padding: 9px 12px 9px 14px;
        background: var(--kite-theme-bg-surface-sunken);
        transition: border-color var(--kite-motion-duration-fast), box-shadow var(--kite-motion-duration-fast);
      }
      select:open { border-color: var(--kite-ui-accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--kite-ui-accent) 22%, transparent); }
      select::picker-icon {
        content: ''; width: 16px; height: 16px; flex: none; background: var(--kite-theme-text-secondary);
        mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6.5 9.5 12 15 17.5 9.5'/%3E%3C/svg%3E");
        transition: rotate var(--kite-motion-duration-base) var(--kite-motion-easing-emphasized);
      }
      select:open::picker-icon { rotate: 180deg; }
      select::picker(select) {
        box-sizing: border-box; min-width: anchor-size(width); max-height: min(340px, 60vh); margin-block: 6px; padding: 6px; overflow: auto; overscroll-behavior: contain;
        border: 1px solid var(--kite-theme-border-luminous); border-radius: 18px; color: var(--kite-theme-text-primary);
        background: var(--kite-glass-sheen), var(--kite-glass-bg); backdrop-filter: var(--kite-glass-filter);
        box-shadow: 0 24px 60px -24px var(--kite-theme-shadow-color), 0 6px 18px -10px rgb(7 11 28 / 0.35);
        scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--kite-ui-accent) 55%, transparent) transparent;
        opacity: 0; transform: translateY(-6px) scale(0.96); transform-origin: 50% 0; filter: blur(8px);
        transition: opacity 200ms, filter 200ms, transform 260ms cubic-bezier(0.34, 1.25, 0.64, 1), overlay 200ms allow-discrete, display 200ms allow-discrete;
      }
      select:open::picker(select) { opacity: 1; transform: none; filter: none; }
      @starting-style { select:open::picker(select) { opacity: 0; transform: translateY(-6px) scale(0.96); filter: blur(8px); } }
      option {
        display: flex; align-items: center; gap: 10px; min-height: 36px; padding: 7px 12px; border-radius: 12px; background: none; cursor: pointer; outline: none;
        transition: background var(--kite-motion-duration-fast);
      }
      option::checkmark {
        order: 1; content: ''; width: 16px; height: 16px; margin-inline-start: auto; flex: none; background: var(--kite-ui-accent);
        mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='5 12.5 10 17.5 19 7.5'/%3E%3C/svg%3E");
      }
      option:hover, option:focus-visible { background: color-mix(in srgb, var(--kite-theme-accent-lavender) 55%, transparent); }
      option:checked { font-weight: 600; background: color-mix(in srgb, var(--kite-ui-accent) 16%, transparent); }
      option:focus-visible { box-shadow: inset 0 0 0 2px var(--kite-ui-focus); }
      :host-context([data-reduce-transparency='true']) select::picker(select) { background: var(--kite-theme-bg-surface-strong); backdrop-filter: none; }
      :host-context([data-motion='off']) select::picker(select), :host-context([data-motion='reduced']) select::picker(select) { transition: none; transform: none; filter: none; }
    }
    @media (forced-colors: active) { option:checked { background: Highlight; color: HighlightText; } }
  `];
  private change(e: Event) {
    this.value = (e.target as HTMLSelectElement).value;
    this.dispatchEvent(new CustomEvent('change', { detail: this.value, bubbles: true, composed: true }));
  }
  render() {
    return html`<select aria-label=${this.label} @change=${this.change}>${this.options.map((o) => html`<option value=${o.value} ?selected=${o.value === this.value}>${o.label}</option>`)}</select>`;
  }
}

export class KiteRadioGroup extends LitElement {
  static properties = { value: { type: String }, options: { attribute: false }, label: { type: String } };
  value = '';
  options: ChoiceOption[] = [];
  label = '';
  static styles = [focusRing, css`
    :host { display: block; }
    label { display: flex; gap: 14px; align-items: flex-start; padding: 12px 14px; margin-inline: -14px; cursor: pointer; border-radius: 14px; transition: background var(--kite-motion-duration-fast); }
    label:hover { background: color-mix(in srgb, var(--kite-theme-accent-lavender) 35%, transparent); }
    input { appearance: none; margin: 2px 0 0; width: 20px; height: 20px; flex: none; border-radius: 50%; border: 2px solid var(--kite-theme-text-secondary); display: grid; place-content: center; cursor: pointer; }
    input::before { content: ''; width: 10px; height: 10px; border-radius: 50%; transform: scale(0); background: var(--kite-ui-accent-strong); transition: transform var(--kite-motion-duration-fast) cubic-bezier(0.34, 1.56, 0.64, 1); }
    input:checked { border-color: var(--kite-ui-accent-strong); }
    input:checked::before { transform: scale(1); }
    .t { font: 500 14px/1.4 var(--kite-font-family-ui); }
    .d { font: 400 13px/1.45 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); }
  `];
  private pick(value: string) {
    this.value = value;
    this.dispatchEvent(new CustomEvent('change', { detail: value, bubbles: true, composed: true }));
  }
  render() {
    const name = `r${Math.random().toString(36).slice(2)}`;
    return html`<div role="radiogroup" aria-label=${this.label}>${this.options.map((o) => html`
      <label><input type="radio" name=${name} .checked=${o.value === this.value} @change=${() => this.pick(o.value)} />
        <span><div class="t">${o.label}</div>${o.description ? html`<div class="d">${o.description}</div>` : nothing}</span></label>`)}</div>`;
  }
}

export class KiteSegmented extends LitElement {
  static properties = { value: { type: String }, options: { attribute: false }, label: { type: String } };
  value = '';
  options: ChoiceOption[] = [];
  label = '';
  static styles = [focusRing, css`
    div { display: inline-flex; padding: var(--kite-choice-space, 4px); gap: var(--kite-choice-gap, 4px); border-radius: var(--kite-choice-corner, 999px); background: var(--kite-theme-bg-surface-sunken); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle); }
    button { all: unset; cursor: pointer; padding: 7px var(--kite-choice-side, 16px); border-radius: calc(var(--kite-choice-corner, 999px) - 3px); font: var(--kite-choice-weight, 500) 13px/1.3 var(--kite-font-family-ui); white-space: nowrap; color: var(--kite-theme-text-secondary); transition: background var(--kite-motion-duration-fast), color var(--kite-motion-duration-fast); }
    button[aria-checked='true'] { background: var(--kite-theme-bg-surface-strong); color: var(--kite-theme-text-primary); box-shadow: 0 4px 12px -4px var(--kite-theme-shadow-color); }
  `];
  private pick(value: string) {
    this.value = value;
    this.dispatchEvent(new CustomEvent('change', { detail: value, bubbles: true, composed: true }));
  }
  render() {
    return html`<div role="radiogroup" aria-label=${this.label}>${this.options.map((o) => html`<button role="radio" aria-checked=${String(o.value === this.value)} @click=${() => this.pick(o.value)}>${o.label}</button>`)}</div>`;
  }
}

export class KiteSlider extends LitElement {
  static properties = { value: { type: Number }, min: { type: Number }, max: { type: Number }, step: { type: Number }, unit: { type: String }, label: { type: String } };
  value = 100;
  min = 0;
  max = 100;
  step = 1;
  unit = '';
  label = '';
  static styles = [focusRing, css`
    :host { display: inline-flex; align-items: center; gap: 12px; }
    input { appearance: none; width: 200px; height: 6px; border-radius: 3px; background: linear-gradient(90deg, var(--kite-ui-accent-strong) var(--p), var(--kite-theme-bg-surface-sunken) var(--p)); cursor: pointer; }
    input::-webkit-slider-thumb { appearance: none; width: 20px; height: 20px; border-radius: 50%; background: var(--kite-theme-bg-surface-strong); border: 2px solid var(--kite-ui-accent-strong); box-shadow: 0 2px 6px rgb(14 26 51 / 0.2); }
    output { min-width: 52px; font: 500 13px/1 var(--kite-font-family-mono); color: var(--kite-theme-text-secondary); text-align: right; }
  `];
  private input(e: Event) {
    this.value = Number((e.target as HTMLInputElement).value);
    this.dispatchEvent(new CustomEvent('change', { detail: this.value, bubbles: true, composed: true }));
  }
  render() {
    const p = ((this.value - this.min) / (this.max - this.min)) * 100;
    return html`<input type="range" aria-label=${this.label} min=${this.min} max=${this.max} step=${this.step} .value=${String(this.value)} style="--p:${p}%" @input=${this.input} /><output>${this.value}${this.unit}</output>`;
  }
}

customElements.define('kite-icon', KiteIcon);
customElements.define('kite-switch', KiteSwitch);
customElements.define('kite-button', KiteButton);
customElements.define('kite-select', KiteSelect);
customElements.define('kite-radio-group', KiteRadioGroup);
customElements.define('kite-segmented', KiteSegmented);
customElements.define('kite-slider', KiteSlider);
