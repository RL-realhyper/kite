import { css, nothing } from 'lit';
import { html, pickLanguage, t, translatedInto } from '../lib/i18n';
import { findLanguages, moved, type Language } from '../lib/language-list';
import { setKiteLanguage, setReadLanguages, setSpelling, setWord, watchLanguages, type Languages } from '../lib/languages';
import { nativeSettings } from '../lib/bridge';
import { currentPlatform } from '../lib/platform';
import { PrefWidget, widgetStyles } from './widgets';

const MOST_SHOWN = 60;
const LONGEST_WORD = 99;

abstract class LanguageWidget extends PrefWidget {
  static properties = { ...PrefWidget.properties, languages: { state: true } };
  languages: Languages | null = null;
  private stopWatching?: () => void;
  connectedCallback() { super.connectedCallback(); this.stopWatching = watchLanguages((languages) => (this.languages = languages)); }
  disconnectedCallback() { super.disconnectedCallback(); this.stopWatching?.(); }
  protected find(code: string): Language {
    return this.languages?.all.find((language) => language.code === code) ?? { code, name: code, own: code };
  }
  protected names({ name, own }: Language) {
    return html`<span class="label">${name}</span>${own !== name ? html`<span class="muted own">${own}</span>` : nothing}`;
  }
}

const listStyles = css`
  .names { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: baseline; column-gap: 10px; }
  .names .label { font-size: 15px; }
  .place { display: grid; place-items: center; flex: none; width: 26px; height: 26px; border-radius: 50%; background: var(--kite-theme-bg-surface-sunken); font: 600 12px/1 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); }
  .first { background: color-mix(in srgb, var(--kite-ui-accent) 16%, transparent); color: var(--kite-theme-text-primary); }
  @keyframes open { from { opacity: 0; transform: translateY(-8px) scale(0.985); filter: blur(8px); } }
  .finder { margin-top: 12px; padding: 12px; border-radius: var(--kite-radius-control); background: var(--kite-theme-bg-surface-sunken); animation: open var(--kite-motion-duration-base) var(--kite-motion-easing-emphasized) both; }
  .finder input { background: var(--kite-theme-bg-surface-strong); }
  .found { display: grid; gap: 2px; max-height: 264px; margin-top: 8px; overflow-y: auto; overscroll-behavior: contain; }
  .pick { all: unset; box-sizing: border-box; display: flex; flex-wrap: wrap; align-items: baseline; column-gap: 10px; width: 100%; padding: 9px 12px; border-radius: 12px; cursor: pointer; transition: background var(--kite-motion-duration-fast); }
  .pick:hover { background: color-mix(in srgb, var(--kite-ui-accent) 12%, transparent); }
  .foot { display: flex; justify-content: flex-end; margin-top: 8px; }
  .restart { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-top: 12px; font: 500 13px/1.5 var(--kite-font-family-ui); }
  p { margin: 0; }
  p + .row, .muted + kite-select { margin-top: 8px; }
  :host-context([data-motion='off']) .finder, :host-context([data-motion='reduced']) .finder { animation: none; }
`;

export class KiteLanguage extends LanguageWidget {
  static styles = [widgetStyles, listStyles];

  private restart() {
    const native = nativeSettings();
    if (native) native.restart();
    else location.reload();
  }

  render() {
    const known = this.languages;
    if (!known) return nothing;
    if (!known.kite?.length || known.chosen === undefined) {
      const system = currentPlatform() === 'mac' ? 'macOS' : 'Linux';
      return html`<p class="muted">${t('Kite follows the language of {0}. It is {1} right now.', system, this.find(known.running).name)}</p>`;
    }
    const options = known.kite.map((code) => this.find(code)).sort((a, b) => a.name.localeCompare(b.name))
      .map(({ code, name, own }) => ({ value: code, label: own === name ? name : `${own} (${name})` }));
    const own = pickLanguage([known.chosen], translatedInto());
    const english = known.chosen.split('-')[0] === 'en';
    return html`<kite-select label="Kite’s language" .value=${known.chosen} .options=${options} @change=${(e: CustomEvent) => setKiteLanguage(e.detail)}></kite-select>
      ${own === 'en' && !english ? html`<p class="muted" style="margin-top:10px">Menus and messages change. Kite’s own pages, like this one, are in English for now.</p>` : nothing}
      ${known.chosen !== known.running ? html`<div class="restart" role="status"><span>Restart Kite to finish this change.</span><kite-button tone="secondary" @click=${() => this.restart()}>Restart now</kite-button></div>` : nothing}`;
  }
}

export class LanguageList extends LanguageWidget {
  static properties = { ...LanguageWidget.properties, adding: { state: true }, words: { state: true } };
  static styles = [widgetStyles, listStyles];
  adding = false;
  words = '';

  private async start() {
    this.words = '';
    this.adding = true;
    await this.updateComplete;
    this.renderRoot.querySelector<HTMLInputElement>('.finder input')?.focus();
  }

  private add(code: string) {
    this.adding = false;
    setReadLanguages([...(this.languages?.read ?? []), code]);
  }

  private finder(all: Language[], read: string[]) {
    const found = findLanguages(all, this.words, read);
    return html`<div class="finder" @keydown=${(e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); this.adding = false; } }}>
      <input type="text" placeholder="Search languages" aria-label="Search languages" .value=${this.words}
        @input=${(e: Event) => (this.words = (e.target as HTMLInputElement).value)}
        @keydown=${(e: KeyboardEvent) => { if (e.key === 'Enter' && found.length) this.add(found[0].code); }} />
      <div class="found">${found.length ? found.slice(0, MOST_SHOWN).map((language) => html`<button class="pick" @click=${() => this.add(language.code)}>${this.names(language)}</button>`) : html`<p class="muted" style="padding:10px 12px">No language found.</p>`}</div>
      <div class="foot"><kite-button tone="ghost" @click=${() => (this.adding = false)}>Cancel</kite-button></div>
    </div>`;
  }

  render() {
    const known = this.languages;
    if (!known) return nothing;
    const { all, read } = known;
    return html`<p class="muted">Sites show the first of these they support. Put your favourite on top.</p>
      ${read.map((code, i) => {
        const language = this.find(code);
        return html`<div class="row"><span class="place ${i === 0 ? 'first' : ''}">${i + 1}</span><span class="names">${this.names(language)}</span>
          <button class="icon-btn" aria-label=${t('Move {0} up', language.name)} ?disabled=${i === 0} @click=${() => setReadLanguages(moved(read, i, -1))}><kite-icon name="chevron-down" size="16" style="transform:rotate(180deg)"></kite-icon></button>
          <button class="icon-btn" aria-label=${t('Move {0} down', language.name)} ?disabled=${i === read.length - 1} @click=${() => setReadLanguages(moved(read, i, 1))}><kite-icon name="chevron-down" size="16"></kite-icon></button>
          <button class="icon-btn" aria-label=${t('Remove {0}', language.name)} ?disabled=${read.length === 1} @click=${() => setReadLanguages(read.filter((other) => other !== code))}><kite-icon name="close" size="16"></kite-icon></button></div>`;
      })}
      ${this.adding ? this.finder(all, read) : html`<div class="actions"><kite-button icon="plus" @click=${() => this.start()}>Add a language</kite-button></div>`}`;
  }
}

export class SpellcheckLangs extends LanguageWidget {
  static styles = [widgetStyles, listStyles];

  private missing() {
    return currentPlatform() === 'win'
      ? 'Windows has no spelling dictionary for this language yet. Add the language in Windows settings.'
      : 'Kite has no spelling dictionary for this language on Linux yet.';
  }

  render() {
    const spelling = this.languages?.spelling;
    if (!this.languages) return nothing;
    if (!spelling) return html`<p class="muted">Your Mac checks spelling with its own dictionaries. Choose them in System Settings, under Keyboard.</p>`;
    if (!spelling.length) return html`<p class="muted">Kite can’t check spelling in the languages you read.</p>`;
    return html`${spelling.map((language) => html`<div class="row"><span class="grow"><span class="names">${this.names(language)}</span>${language.missing ? html`<div class="muted">${this.missing()}</div>` : nothing}</span>
      <kite-switch label=${language.name} ?checked=${language.on} @change=${(e: CustomEvent) => setSpelling(language.code, e.detail)}></kite-switch></div>`)}`;
  }
}

export class SpellingWords extends LanguageWidget {
  static styles = [widgetStyles, css`form { display: flex; gap: 8px; margin-top: 12px; } input[type='text'] { flex: 1; min-width: 0; } .chips { max-height: 220px; overflow-y: auto; }`];

  private add(e: Event) {
    e.preventDefault();
    const field = this.renderRoot.querySelector('input')!;
    const word = field.value.trim();
    if (word && !/\s/.test(word) && word.length <= LONGEST_WORD) {
      setWord(word, true);
      field.value = '';
    }
  }

  render() {
    if (!this.languages) return nothing;
    const { words } = this.languages;
    return html`<div class="chips">${words.length ? words.map((word) => html`<span class="chip">${word}<button aria-label=${t('Remove {0}', word)} @click=${() => setWord(word, false)}><kite-icon name="close" size="14"></kite-icon></button></span>`) : html`<span class="muted">None yet</span>`}</div>
      <form @submit=${this.add}><input type="text" maxlength=${LONGEST_WORD} placeholder="Add a word" aria-label="Add a word" /><kite-button @click=${this.add}>Add</kite-button></form>`;
  }
}

customElements.define('kite-spelling-words', SpellingWords);
customElements.define('kite-ui-language', KiteLanguage);
customElements.define('kite-language-list', LanguageList);
customElements.define('kite-spellcheck-langs', SpellcheckLangs);
