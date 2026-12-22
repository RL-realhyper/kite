import { html } from '../lib/i18n';
import { CHANNEL_KITES, currentChannel } from '../lib/channel';

export function kiteDrawing() {
  const k = CHANNEL_KITES[currentChannel()];
  return html`<svg class="kite" viewBox="14 4 36 58">
    <defs>
      <linearGradient id="kl" x1="17" y1="5" x2="32" y2="43" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color=${k.leftTop}/><stop offset="1" stop-color=${k.leftBottom}/></linearGradient>
      <linearGradient id="kr" x1="47" y1="5" x2="32" y2="43" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color=${k.rightTop}/><stop offset="1" stop-color=${k.rightBottom}/></linearGradient>
    </defs>
    <path d="M31.2 5.6L17 19 31.2 42.2z" fill="url(#kl)"/><path d="M32.8 5.6L47 19 32.8 42.2z" fill="url(#kr)"/>
    <g class="tail"><path d="M32 43c1.2 5-5.2 5.6-3.6 10.2 1.2 3.4 5.6 3.4 5.6 7.8" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/>
      <path d="M26.4 49.2l3.2 1.6-3.2 1.6z" fill="#FFD98A"/><path d="M32.8 49.2l-3.2 1.6 3.2 1.6z" fill="#FFD98A"/><path d="M30.6 56.2l3.2 1.6-3.2 1.6z" fill="#FFD98A"/><path d="M37 56.2l-3.2 1.6 3.2 1.6z" fill="#FFD98A"/></g>
  </svg>`;
}
