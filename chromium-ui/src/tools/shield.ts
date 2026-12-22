import { css, nothing } from 'lit';
import { html } from '../lib/i18n';
import { sendWithPromise } from '../lib/native-prefs';
import { siteName } from '../lib/sites';
import { USER_AGENT_PRESETS, cleanUserAgent } from '../lib/user-agent';
import { KitePage, pageStyles } from './page';

interface Sites { shield: boolean; allowed: string[]; identities: Record<string, { preset: string; value: string }>; hidden: Record<string, string[]> }

class ShieldPage extends KitePage {
  static properties = { sites: { state: true }, preset: { state: true }, problem: { state: true } };
  static styles = [pageStyles, css`.part { font: 400 12.5px/1.5 var(--kite-font-family-mono); }`];
  sites: Sites | null = null;
  preset = 'firefox-windows';
  problem = '';

  connectedCallback() {
    this.load();
    return super.connectedCallback();
  }

  private async load() { await this.send('kiteGetSites'); }

  private async send(message: string, ...args: unknown[]) {
    try { this.sites = await sendWithPromise<Sites>(message, ...args); this.problem = ''; return true; }
    catch { this.problem = 'Kite couldn’t save that. Check the site name and try again.'; return false; }
  }

  private async submit(event: Event, save: (host: string, form: HTMLFormElement) => Promise<boolean>) {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const host = siteName((form.elements.namedItem('site') as HTMLInputElement).value);
    if (!host) { this.problem = 'Type a site such as example.com.'; return; }
    if (await save(host, form)) form.reset();
  }

  private setIdentity = (host: string, form: HTMLFormElement) => {
    const custom = cleanUserAgent((form.elements.namedItem('custom') as HTMLInputElement | null)?.value ?? '');
    const value = this.preset === 'custom' ? custom : USER_AGENT_PRESETS.find((item) => item.id === this.preset)?.value ?? '';
    if (!value) { this.problem = 'Type the browser name this site should see.'; return Promise.resolve(false); }
    return this.send('kiteSetIdentity', host, this.preset, value);
  };

  private labelOf(preset: string) { return preset === 'custom' ? 'Custom' : USER_AGENT_PRESETS.find((item) => item.id === preset)?.label ?? 'Custom'; }

  render() {
    const { sites } = this;
    if (!sites) return html`<h1>Shield</h1><p>${this.problem ? 'This page works inside Kite.' : 'Loading…'}</p>`;
    const hidden = Object.entries(sites.hidden).sort(([a], [b]) => a.localeCompare(b));
    const identities = Object.entries(sites.identities).sort(([a], [b]) => a.localeCompare(b));
    const options = [...USER_AGENT_PRESETS.filter((item) => item.id !== 'default').map((item) => ({ value: item.id, label: item.label })), { value: 'custom', label: 'Custom' }];
    return html`
      <h1>Shield</h1>
      <p>Stops known ads and trackers before they load. The lists come with Kite and every check happens on this device.</p>
      ${this.problem ? html`<p class="warn" role="alert">${this.problem}</p>` : nothing}
      <section class="card">
        <div class="row"><div class="grow"><h2>Block ads and trackers</h2><p>Changes apply the next time a page loads.</p></div>
          <kite-switch label="Block ads and trackers" ?checked=${sites.shield} @change=${(event: CustomEvent) => this.send('kiteSetShield', Boolean(event.detail))}></kite-switch></div>
      </section>
      <section class="card">
        <h2>Sites Shield leaves alone</h2>
        <p>Add a site here if it doesn’t work properly. Kite then stops blocking, cleaning links and changing fingerprints there, once you open the site in a new tab.</p>
        ${sites.allowed.length ? html`<div class="list">${[...sites.allowed].sort().map((host) => html`<div class="row"><span class="grow">${host}</span><kite-button tone="ghost" @click=${() => this.send('kiteSetSiteShield', host, true)}>Turn Shield back on</kite-button></div>`)}</div>` : nothing}
        <form @submit=${(event: Event) => this.submit(event, (host) => this.send('kiteSetSiteShield', host, false))}>
          <input name="site" aria-label="Site to leave alone" placeholder="example.com" autocomplete="off" />
          <kite-button tone="secondary" icon="plus" @click=${(event: Event) => (event.currentTarget as HTMLElement).closest('form')?.requestSubmit()}>Add site</kite-button>
        </form>
      </section>
      <section class="card">
        <h2>Blocked elements</h2>
        <p>Right-click anything on a page and choose Block this element. Kite keeps it hidden on that site until you show it again here.</p>
        ${hidden.length ? html`<div class="list">${hidden.flatMap(([host, parts]) => parts.map((part) => html`<div class="row"><span class="grow">${host}<p class="part">${part}</p></span><kite-button tone="ghost" @click=${() => this.send('kiteShowPart', host, part)}>Show again</kite-button></div>`))}</div>` : nothing}
      </section>
      <section class="card">
        <h2>Site identity</h2>
        <p>Pick which browser a site thinks you’re using. It can help with sites that turn Kite away, but a rare choice can also make you easier to recognise.</p>
        ${identities.length ? html`<div class="list">${identities.map(([host, choice]) => html`<div class="row"><span class="grow">${host}<p>${this.labelOf(choice.preset)}</p></span><kite-button tone="ghost" @click=${() => this.send('kiteSetIdentity', host, 'default', '')}>Reset</kite-button></div>`)}</div>` : nothing}
        <form @submit=${(event: Event) => this.submit(event, this.setIdentity)}>
          <input name="site" aria-label="Site" placeholder="example.com" autocomplete="off" />
          <kite-select label="Browser to show" .value=${this.preset} .options=${options} @change=${(event: CustomEvent) => (this.preset = String(event.detail))}></kite-select>
          ${this.preset === 'custom' ? html`<input name="custom" aria-label="Browser name to send" placeholder="Mozilla/5.0 …" maxlength="400" autocomplete="off" />` : nothing}
          <kite-button tone="secondary" icon="plus" @click=${(event: Event) => (event.currentTarget as HTMLElement).closest('form')?.requestSubmit()}>Use for this site</kite-button>
        </form>
      </section>
      <p class="card">The lists are EasyList and EasyPrivacy by the EasyList authors (easylist.to), converted for Kite and shared under CC BY-SA 3.0.</p>`;
  }
}

customElements.define('kite-shield-page', ShieldPage);
