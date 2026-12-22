import { css } from 'lit';
import { html } from '../lib/i18n';
import { skyPreview } from '../settings/widgets';

const line = (width: number) => html`<i class="ln" style="width:${width}%"></i>`;
const FACES = [['A', '#7C5CFF'], ['W', '#2F6BFF'], ['H', '#F2994A'], ['K', '#2DA37A']];
const HELLOS = ['Hello', 'Hallo', 'Bonjour', 'こんにちは', 'Hola', 'Olá', '안녕하세요', 'Ciao', 'Hej', 'Merhaba'];
const YEARS = ['2009', '2016', '2024'];

export interface Story { id: string; wide?: boolean; title: string; text: string; action?: string; place?: string; art: () => unknown }

export const STORIES: Story[] = [
  {
    id: 'profiles', wide: true, title: 'A profile for every part of your life',
    text: 'Keep work, home and other people apart. Each profile has its own bookmarks, history, passwords and look.',
    action: 'Make a profile', place: 'profiles/new',
    art: () => html`<div class="faces">${FACES.map(([letter, color]) => html`<b style="background:${color}${color === '#F2994A' ? ';color:#0E1A33' : ''}">${letter}</b>`)}</div>`,
  },
  {
    id: 'black', title: 'Pure black, real stars', text: 'A theme for OLED screens where dark pixels are switched off.',
    action: 'Try the theme', place: 'appearance',
    art: () => html`<div class="night"><span></span></div>`,
  },
  {
    id: 'block', title: 'Point at it and it’s gone', text: 'Right-click a page and choose Block this element. It stays hidden on that site.',
    art: () => html`<div class="sheet">${line(56)}${line(82)}<em></em>${line(74)}${line(38)}</div>`,
  },
  {
    id: 'shot', title: 'Take just the part you need', text: 'Screenshots of an area, what you see or the whole page, saved on your device.',
    art: () => html`<div class="sheet">${line(44)}${line(88)}${line(70)}${line(80)}${line(52)}<span class="crop"><kite-icon name="camera" size="18"></kite-icon></span></div>`,
  },
  {
    id: 'past', title: 'Look up a site that’s gone', text: 'When a site no longer exists, Kite offers to look for an older copy in the Wayback Machine.',
    art: () => html`<div class="years">${YEARS.map((year) => html`<span>${line(60)}${line(84)}<b>${year}</b></span>`)}</div>`,
  },
  {
    id: 'languages', title: 'Kite in your words', text: 'Choose Kite’s language, the ones you read and the ones it checks, all in one place.',
    action: 'Choose languages', place: 'languages',
    art: () => html`<div class="words">${HELLOS.map((word) => html`<span>${word}</span>`)}</div>`,
  },
  {
    id: 'photo', wide: true, title: 'Wake up somewhere new', text: 'Put a new photo from Unsplash on your new tab page every day. It is off until you choose it.',
    action: 'Choose a sky', place: 'newtab',
    art: () => html`<div class="scene"><span style="background:${skyPreview('photos', false)}"></span></div>`,
  },
];

export const storyStyles = css`
  .story { position: relative; display: flex; flex-direction: column; overflow: hidden; border-radius: 26px; background: var(--kite-theme-bg-surface-strong); box-shadow: 0 0 0 1px var(--kite-theme-border-subtle), 0 24px 50px -38px var(--kite-theme-shadow-color);
    transition: transform var(--kite-motion-duration-base) var(--kite-motion-easing-emphasized); }
  .story:hover { transform: translateY(-4px); }
  .art { position: relative; height: 168px; margin: 8px 8px 0; overflow: hidden; border-radius: 19px; background: linear-gradient(170deg, color-mix(in srgb, var(--kite-ui-accent) 20%, var(--kite-theme-bg-surface-sunken)), var(--kite-theme-bg-surface-sunken) 75%); }
  .say { display: flex; flex: 1; flex-direction: column; gap: 6px; padding: 16px 20px 20px; }
  .say h3 { margin: 0; font: 600 17px/1.3 var(--kite-font-family-ui); letter-spacing: -0.01em; }
  .say p { margin: 0; font-size: 14px; line-height: 1.5; color: var(--kite-theme-text-secondary); }
  .go { all: unset; align-self: flex-start; display: inline-flex; align-items: center; gap: 4px; margin-top: auto; padding-top: 8px; cursor: pointer; font: 600 14px/1.4 var(--kite-font-family-ui); color: var(--kite-theme-text-link); }
  .go kite-icon { transition: transform var(--kite-motion-duration-fast) var(--kite-motion-easing-standard); }
  .go:hover kite-icon { transform: translateX(4px); }
  .wide { grid-column: span 2; }
  @media (min-width: 760px) {
    .wide { display: grid; grid-template-columns: 0.82fr 1fr; }
    .wide .say { order: -1; justify-content: center; padding: 28px 8px 28px 28px; }
    .wide .say h3 { font: 400 32px/1.08 var(--kite-font-family-display); letter-spacing: 0; }
    .wide .say p { font-size: 15px; }
    .wide .go { margin-top: 6px; }
    .wide .art { height: auto; min-height: 250px; margin: 8px; }
  }
  @media (max-width: 759px) { .wide { grid-column: auto; } }

  .faces { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }
  .faces b { display: grid; place-items: center; width: 78px; height: 78px; margin: 0 -9px; border-radius: 50%; font: 600 28px/1 var(--kite-font-family-ui); color: #FFFFFF; box-shadow: 0 0 0 4px var(--kite-theme-bg-surface-strong), 0 18px 30px -16px var(--kite-theme-shadow-color); transition: transform 520ms var(--kite-motion-easing-emphasized); }
  .story:hover .faces b:nth-child(1) { transform: translateX(-22px) rotate(-8deg); } .story:hover .faces b:nth-child(2) { transform: translate(-7px, -12px); }
  .story:hover .faces b:nth-child(3) { transform: translate(7px, -12px); } .story:hover .faces b:nth-child(4) { transform: translateX(22px) rotate(8deg); }

  .night { position: absolute; inset: 0; background: radial-gradient(1.5px 1.5px at 18% 24%, #fff, transparent), radial-gradient(1px 1px at 34% 52%, #cfd9ff, transparent), radial-gradient(1.5px 1.5px at 52% 20%, #fff, transparent), radial-gradient(1px 1px at 66% 44%, #fff, transparent), radial-gradient(2px 2px at 80% 26%, #cfd9ff, transparent), radial-gradient(1px 1px at 90% 58%, #fff, transparent), #000; }
  .night span { position: absolute; left: -30%; right: -30%; top: 74%; aspect-ratio: 1; border-radius: 50%; background: #000; box-shadow: 0 -2px 6px #CFE3FF, 0 -10px 34px #2F6BFF, 0 -30px 90px rgb(124 92 255 / 0.6); transition: transform 900ms var(--kite-motion-easing-emphasized); }
  .story:hover .night span { transform: translateY(-12px); }

  .ln { display: block; height: 7px; border-radius: 7px; background: color-mix(in srgb, var(--kite-theme-text-primary) 16%, transparent); }
  .sheet { position: absolute; inset: 24px 16% -20px; display: flex; flex-direction: column; gap: 11px; padding: 20px; border-radius: 16px; background: var(--kite-theme-bg-surface-strong); box-shadow: 0 20px 40px -26px var(--kite-theme-shadow-color); }
  .sheet em { height: 40px; border-radius: 10px; background: color-mix(in srgb, #F3A6C8 34%, transparent); outline: 2px dashed #E0579B; outline-offset: 3px; transition: opacity 420ms, transform 520ms var(--kite-motion-easing-emphasized), filter 420ms; }
  .story:hover .sheet em { opacity: 0; transform: scale(0.86); filter: blur(8px); }
  .crop { position: absolute; left: 20%; top: 26%; display: grid; place-items: center; width: 60%; height: 56%; border-radius: 10px; border: 2px solid var(--kite-ui-accent); background: color-mix(in srgb, var(--kite-ui-accent) 16%, transparent); box-shadow: 0 0 0 200px color-mix(in srgb, var(--kite-theme-bg-canvas) 55%, transparent); transition: transform 620ms var(--kite-motion-easing-emphasized); }
  .sheet:has(.crop) { overflow: hidden; }
  .crop kite-icon { padding: 8px; border-radius: 50%; background: var(--kite-ui-accent-strong); color: var(--kite-ui-on-accent, #FFFFFF); }
  .story:hover .crop { transform: scale(1.16); }

  .years span { position: absolute; left: 50%; top: 34px; display: grid; align-content: start; gap: 9px; width: 118px; height: 150px; margin-left: -59px; padding: 16px; box-sizing: border-box; border-radius: 14px; background: var(--kite-theme-bg-surface-strong); box-shadow: 0 0 0 1px var(--kite-theme-border-subtle), 0 18px 30px -20px var(--kite-theme-shadow-color); transform-origin: 50% 130%; transition: transform 620ms var(--kite-motion-easing-emphasized); }
  .years b { margin-top: 6px; font: 400 26px/1 var(--kite-font-family-display); color: var(--kite-theme-text-primary); }
  .years span:nth-child(1) { transform: rotate(-22deg) translateY(12px); } .years span:nth-child(2) { transform: rotate(22deg) translateY(12px); }
  .story:hover .years span:nth-child(1) { transform: rotate(-30deg) translateY(12px); } .story:hover .years span:nth-child(2) { transform: rotate(30deg) translateY(12px); } .story:hover .years span:nth-child(3) { transform: translateY(-8px); }

  .words { position: absolute; inset: 0; display: flex; flex-wrap: wrap; align-content: center; justify-content: center; gap: 8px; padding: 0 14px; }
  .words span { padding: 6px 13px; border-radius: 999px; background: var(--kite-theme-bg-surface-strong); font: 500 14px/1.3 var(--kite-font-family-ui); box-shadow: 0 0 0 1px var(--kite-theme-border-subtle); transition: transform 420ms cubic-bezier(0.34, 1.56, 0.64, 1); }
  .story:hover .words span:nth-child(odd) { transform: translateY(-5px); } .story:hover .words span:nth-child(even) { transform: translateY(5px); }

  .scene { position: absolute; inset: 0; }
  .scene span { position: absolute; inset: 0; transition: transform 1400ms var(--kite-motion-easing-emphasized); }
  .story:hover .scene span { transform: scale(1.07); }
`;
