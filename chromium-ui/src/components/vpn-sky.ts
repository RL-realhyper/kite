import { css } from 'lit';
import { html } from '../lib/i18n';

export type VpnStatus = 'off' | 'connecting' | 'on';
export const VPN_SKY: Record<VpnStatus, string> = {
  off: 'linear-gradient(180deg, var(--kite-theme-bg-sky-bottom), var(--kite-theme-bg-surface-sunken))',
  connecting: 'linear-gradient(180deg, color-mix(in srgb, var(--kite-theme-accent-lavender) 80%, transparent), var(--kite-theme-bg-sky-bottom))',
  on: 'linear-gradient(180deg, var(--kite-theme-bg-sky-top), #FFE3EC 65%, #FFD98A)',
};

export const vpnSkyStyles = css`
    .sky { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 12px; height: 220px; margin-top: 16px; padding-bottom: 20px; border-radius: 22px; overflow: hidden;
      transition: background 1.2s var(--kite-motion-easing-standard); }
    :host-context([data-theme='twilight']) .sky.on, :host-context([data-theme='oled']) .sky.on { background: linear-gradient(180deg, #141B3D, #3A3470 60%, #F3A6C8) !important; }
    .scene { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; }
    .cloud { fill: #fff; opacity: 0.55; animation: drift 38s linear infinite; }
    .cloud.far { opacity: 0.35; animation-duration: 56s; animation-delay: -20s; }
    @keyframes drift { from { transform: translateX(-120px); } to { transform: translateX(380px); } }
    .line { fill: none; stroke: var(--kite-theme-text-primary); stroke-width: 1.25; stroke-linecap: round; opacity: 0.35;
      d: path('M100 178 C 122 212, 168 186, 180 122'); transition: d 1.4s cubic-bezier(0.34, 1.2, 0.64, 1); }
    .connecting .line { d: path('M202 88 C 200 104, 186 110, 180 122'); }
    .on .line { d: path('M230 60 C 224 88, 194 102, 180 122'); opacity: 0.5; }
    .anchor { transform: translate(100px, 178px); transition: transform 1.4s cubic-bezier(0.34, 1.2, 0.64, 1); }
    .connecting .anchor { transform: translate(202px, 88px); }
    .on .anchor { transform: translate(230px, 60px); }
    .body { transform: rotate(-78deg) scale(0.78); transition: transform 1.4s cubic-bezier(0.34, 1.2, 0.64, 1); }
    .connecting .body { animation: flutter 0.9s ease-in-out infinite; }
    .on .body { animation: soar 4.5s ease-in-out infinite; }
    @keyframes flutter { 0%, 100% { transform: rotate(-16deg); } 50% { transform: rotate(10deg); } }
    @keyframes soar { 0%, 100% { transform: rotate(6deg); } 50% { transform: rotate(-4deg) translateY(-2px); } }
    .tail { transform-origin: 0 16px; }
    .connecting .tail, .on .tail { animation: sway 1.6s ease-in-out infinite; }
    @keyframes sway { 0%, 100% { transform: rotate(8deg); } 50% { transform: rotate(-10deg); } }
    :host-context([data-motion='off']) .scene *, :host-context([data-motion='reduced']) .cloud, :host-context([data-motion='reduced']) .tail { animation: none !important; transition: none !important; }
    .power { position: relative; display: grid; place-items: center; width: 72px; height: 72px; border-radius: 50%; border: none; cursor: pointer; z-index: 1;
      background: var(--kite-theme-bg-surface-strong); color: var(--kite-theme-accent-default); box-shadow: inset 0 0 0 2px var(--kite-theme-border-subtle), 0 8px 20px -8px var(--kite-theme-shadow-color);
      transition: background 300ms, box-shadow 300ms, transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1); }
    .power:active { transform: scale(0.94); }
    .on .power { background: var(--kite-ui-accent-strong); color: var(--kite-theme-text-on-accent); box-shadow: 0 0 32px -4px var(--kite-theme-accent-default); }
    .on .power::after { content: ''; position: absolute; inset: 0; border-radius: 50%; border: 2px solid var(--kite-theme-accent-default); animation: ripple 1s ease-out 1; }
    @keyframes ripple { to { transform: scale(1.8); opacity: 0; } }
    .connecting .power { box-shadow: inset 0 0 0 2px var(--kite-theme-accent-default); }
    .status { position: relative; z-index: 1; font: 500 14px/1 var(--kite-font-family-ui); }
    .on .status { color: #0E1A33; }
`;

export const vpnScene = html`
  <svg class="scene" viewBox="0 0 360 240" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
    <g class="cloud"><ellipse cx="40" cy="46" rx="26" ry="9"/><ellipse cx="52" cy="39" rx="14" ry="10"/><ellipse cx="32" cy="41" rx="10" ry="7"/></g>
    <g class="cloud far"><ellipse cx="10" cy="96" rx="20" ry="6"/><ellipse cx="18" cy="91" rx="10" ry="7"/></g>
    <path class="line"/>
    <g class="anchor"><g transform="scale(1.4)"><g class="body">
      <g class="tail">
        <path d="M0 16c-7 8 7 13 0 21s-7 13 0 20" fill="none" stroke="#F3A6C8" stroke-width="1.5" stroke-linecap="round"/>
        <path d="M0 27l-5-3v6zM0 27l5-3v6z" fill="#FFD98A"/><path d="M0 47l-5-3v6zM0 47l5-3v6z" fill="#F3A6C8"/>
      </g>
      <path d="M0-30L-16-14H0z" fill="#BFDDFF"/><path d="M0-30L16-14H0z" fill="#6FB1FF"/>
      <path d="M-16-14L0 16V-14z" fill="#6FB1FF"/><path d="M16-14L0 16V-14z" fill="#2F6BFF"/>
      <path d="M0-30V16M-16-14H16" stroke="#fff" stroke-opacity="0.75" stroke-width="1" stroke-linecap="round"/>
      <circle r="1.6" fill="#fff"/>
    </g></g></g>
  </svg>`;
