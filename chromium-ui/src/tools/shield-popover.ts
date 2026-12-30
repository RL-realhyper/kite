import { css, nothing } from 'lit';
import { ShieldPanel } from '../browser/panels';
import { html, t } from '../lib/i18n';
import { addNativeListener, sendMessage, sendWithPromise } from '../lib/native-prefs';
import { USER_AGENT_PRESETS } from '../lib/user-agent';
import { KitePage } from './page';

interface SiteState { site: string; blocked: number; shield: boolean; protected: boolean }
interface SiteRules { scripts: boolean; fingerprint: boolean; calls: boolean; cookies: 'default' | 'all' | 'none'; thirdParty: boolean; forget: boolean; identity: string; hidden: number; custom: boolean }

class ShieldPopover extends KitePage {
  static properties = { page: { state: true }, rules: { state: true }, open: { state: true }, problem: { state: true } };
  static styles = [ShieldPanel.styles, css`
    p { margin: 12px 0 0; font-size: 13px; line-height: 1.5; }
  `];
  page: SiteState | null = null;
  rules: SiteRules | null = null;
  open = false;
  problem = '';
  private stopListening?: () => void;

  connectedCallback() {
    this.stopListening = addNativeListener('kite-panel-changed', (page) => this.show(page as SiteState));
    sendWithPromise<SiteState>('kitePanelGet').then((page) => this.show(page), () => { this.problem = 'This page works inside Kite.'; });
    return super.connectedCallback();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.stopListening?.();
  }

  private async show(page: SiteState) {
    const moved = page.site !== this.page?.site;
    this.page = page;
    if (!moved) return;
    this.rules = null;
    if (page.site) this.rules = await sendWithPromise<SiteRules>('kiteGetSiteRules', page.site).catch(() => null);
  }

  private async send(message: string, ...args: unknown[]) {
    this.problem = '';
    try {
      const answer = await sendWithPromise<SiteRules>(message, ...args);
      sendMessage('kitePanelReload');
      return answer;
    } catch {
      this.problem = 'Kite couldn’t save that. Try again.';
      return null;
    }
  }

  private async protect(on: boolean) {
    const { page } = this;
    if (!page) return;
    if (on && !page.shield) await this.send('kiteSetShield', true);
    else await this.send('kiteSetSiteShield', page.site, on);
    this.page = await sendWithPromise<SiteState>('kitePanelGet');
  }

  private async protectAll(on: boolean) {
    await this.protect(on);
    if (this.rules && this.rules.thirdParty !== on) await this.rule('thirdParty', on ? 'block' : 'allow');
  }

  private async rule(name: string, value: string) {
    const rules = await this.send('kiteSetSiteRule', this.page?.site, name, value);
    if (rules) this.rules = rules;
  }

  private async showHidden() {
    const rules = await sendWithPromise<SiteRules>('kiteSetSiteRule', this.page?.site, 'hidden', 'show').catch(() => null);
    if (rules) this.rules = rules;
    else this.problem = 'Kite couldn’t save that. Try again.';
  }

  private async identity(preset: string) {
    const value = USER_AGENT_PRESETS.find((item) => item.id === preset)?.value ?? '';
    if (await this.send('kiteSetIdentity', this.page?.site, preset, value)) this.rules = await sendWithPromise<SiteRules>('kiteGetSiteRules', this.page?.site);
  }

  private control(icon: string, label: string, hint: string, field: unknown) {
    return html`<div class="control"><kite-icon name=${icon} size="20"></kite-icon><div><div class="label">${t(label)}</div><div class="hint">${t(hint)}</div></div>${field}</div>`;
  }

  private renderBlocking(page: SiteState, rules: SiteRules) {
    const ads = page.shield && page.protected;
    return html`<div class="controls">
      ${this.control('filter', 'Ads and trackers', ads ? 'Blocked on this site' : 'Allowed on this site',
        html`<kite-switch label="Ads and trackers" ?checked=${ads} @change=${(event: CustomEvent) => this.protect(Boolean(event.detail))}></kite-switch>`)}
      ${this.control('cookie', 'Third-party cookies', rules.thirdParty ? 'Blocked, so other sites can’t follow you here' : 'Allowed on this site',
        html`<kite-switch label="Third-party cookies" ?checked=${rules.thirdParty} @change=${(event: CustomEvent) => this.rule('thirdParty', event.detail ? 'block' : 'allow')}></kite-switch>`)}
      ${this.control('eye-off', 'Block an element', rules.hidden === 1 ? '1 thing hidden on this site' : rules.hidden ? `${rules.hidden} things hidden on this site` : 'Hide a banner, a box or anything else on this page',
        html`<div class="pick">${rules.hidden ? html`<button class="link" @click=${() => this.showHidden()}>Show again</button>` : nothing}<kite-button tone="secondary" @click=${() => sendMessage('kitePanelBlockElement')}>Choose</kite-button></div>`)}
    </div>`;
  }

  private renderControls(rules: SiteRules) {
    const presets = USER_AGENT_PRESETS.map((item) => ({ value: item.id, label: item.label }));
    const identities = rules.identity === 'custom' ? [...presets, { value: 'custom', label: 'Custom' }] : presets;
    return html`<div class="controls" id="controls">
      ${this.control('code', 'Block scripts', 'Stops all JavaScript here. Most sites need it to work.',
        html`<kite-switch label="Block scripts" ?checked=${rules.scripts} @change=${(event: CustomEvent) => this.rule('scripts', event.detail ? 'block' : 'default')}></kite-switch>`)}
      ${this.control('fingerprint', 'Fingerprint protection', 'Gives this site slightly different details each time you start Kite. Reopen the site after a change.',
        html`<kite-switch label="Fingerprint protection" ?checked=${rules.fingerprint} @change=${(event: CustomEvent) => this.rule('fingerprint', event.detail ? 'default' : 'off')}></kite-switch>`)}
      ${this.control('camera', 'WebRTC leak protection', 'Keeps calls from showing this site your real IP address. Turn it off here if a call on this site doesn’t connect.',
        html`<kite-switch label="WebRTC leak protection" ?checked=${rules.calls} @change=${(event: CustomEvent) => this.rule('calls', event.detail ? 'default' : 'allow')}></kite-switch>`)}
      ${this.control('cookie', 'Block every cookie', 'Blocks this site’s own cookies too. You may be signed out.',
        html`<kite-switch label="Block every cookie" ?checked=${rules.cookies === 'all'} @change=${(event: CustomEvent) => this.rule('cookies', event.detail ? 'all' : 'default')}></kite-switch>`)}
      ${this.control('broom', 'Forget this site when Kite closes', 'Deletes its cookies and saved data when you quit Kite.',
        html`<kite-switch label="Forget this site when Kite closes" ?checked=${rules.forget} @change=${(event: CustomEvent) => this.rule('forget', event.detail ? 'on' : 'default')}></kite-switch>`)}
      ${this.control('browser', 'Browser identity', 'What Kite tells this site it is. Change it only if a site refuses Kite: an unusual mix makes you easier to recognise.',
        html`<div class="agent"><kite-select label="Browser identity" .value=${rules.identity} .options=${identities} @change=${(event: CustomEvent) => this.identity(String(event.detail))}></kite-select></div>`)}
    </div>`;
  }

  render() {
    const { page, rules } = this;
    if (!page) return html`<h2>Shield</h2>${this.problem ? html`<p>${this.problem}</p>` : nothing}`;
    const local = !page.site;
    const blocksAds = page.shield && page.protected;
    const on = local ? page.shield : blocksAds || Boolean(rules?.thirdParty);
    const count = blocksAds ? page.blocked : 0;
    return html`<div class=${on ? '' : 'off'}>
      <div class="row"><span class="badge"><kite-icon name=${on ? 'shield-check' : 'shield'} size="22"></kite-icon></span>
        <div class="grow"><h2>${local ? 'Kite page' : on ? 'Kite Shield is on' : page.shield ? 'Shield is off for this site' : 'Shield is off everywhere'}</h2><div class="muted">${page.site || t('No website open')}</div></div>
        ${local && page.shield ? nothing : html`<kite-switch label="Shield for this site" ?checked=${on} @change=${(event: CustomEvent) => this.protectAll(Boolean(event.detail))}></kite-switch>`}</div>
      <div class="counter" role="status">
        <span class="count">${count}</span>
        <span class="grow">${local ? 'Kite’s own pages never load trackers' : count === 1 ? 'tracker or ad blocked on this page' : 'trackers and ads blocked on this page'}</span>
      </div>
      ${this.problem ? html`<p role="alert">${this.problem}</p>` : nothing}
      ${local || !rules ? nothing : html`
        ${this.renderBlocking(page, rules)}
        <button class="toggle-controls" aria-expanded=${String(this.open)} aria-controls="controls" @click=${() => (this.open = !this.open)}>
          <kite-icon name="settings" size="18"></kite-icon><span>Controls for this site</span>${rules.custom ? html`<span class="chip">Custom</span>` : nothing}<kite-icon class="chev" name="chevron-down" size="18"></kite-icon>
        </button>
        ${this.open ? this.renderControls(rules) : nothing}`}
      <div class="actions">
        <button @click=${() => sendMessage('kitePanelOpen', 'chrome://kite/shield')}><kite-icon name="filter" size="18"></kite-icon>Filter lists</button>
        <button @click=${() => sendMessage('kitePanelOpen', 'chrome://kite/settings#shield')}><kite-icon name="settings" size="18"></kite-icon>All settings</button>
      </div>
      ${local || !on ? nothing : html`<div class="foot"><button class="link" @click=${() => this.protectAll(false)}>Site broken? Turn Shield off here</button>
        ${rules?.custom ? html`<button class="link" @click=${() => this.rule('all', 'default')}>Use my defaults</button>` : nothing}</div>`}
    </div>`;
  }
}

customElements.define('kite-shield-popover', ShieldPopover);
