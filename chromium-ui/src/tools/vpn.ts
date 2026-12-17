import { css, nothing } from 'lit';
import { html, phrase, t } from '../lib/i18n';
import { VPN_SKY, vpnScene, vpnSkyStyles, type VpnStatus } from '../components/vpn-sky';
import { addNativeListener, sendWithPromise } from '../lib/native-prefs';
import { VPN_FILTERS, cleanAccount, fullRoute, pagesArePaused, placeOf, problemText, statusText, timeLeft, type VpnCountry, type VpnRoute, type VpnSnapshot } from '../lib/vpn';
import { KitePage, pageStyles } from './page';

const TRANSPORTS = [
  { value: 'auto', label: 'Automatic' },
  { value: 'udp', label: 'UDP only (fastest)' },
  { value: 'tcp', label: 'Over TCP (strict networks)' },
];

class VpnPage extends KitePage {
  static properties = { vpn: { state: true }, countries: { state: true }, problem: { state: true }, busy: { state: true } };
  static styles = [pageStyles, vpnSkyStyles, css`
    .sky { height: 280px; margin-top: 24px; border-radius: 28px; }
    .choice { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 14px; padding: 12px 0; border-top: 1px solid var(--kite-theme-border-subtle); font-size: 14.5px; }
    .choice:first-of-type { margin-top: 12px; }
    .fine { margin-top: 18px; font-size: 13px; }
    a { color: var(--kite-theme-text-link); }
  `];
  vpn: VpnSnapshot | null = null;
  countries: VpnCountry[] = [];
  problem = '';
  busy = false;
  private stopListening?: () => void;

  connectedCallback() {
    this.stopListening = addNativeListener('kite-vpn-changed', (vpn) => this.show(vpn as VpnSnapshot));
    this.load();
    return super.connectedCallback();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.stopListening?.();
  }

  private async load() {
    try { this.show(await sendWithPromise<VpnSnapshot>('kiteVpnGet')); }
    catch { this.problem = 'This page works inside Kite.'; }
  }

  private show(vpn: VpnSnapshot) {
    const firstSignIn = vpn.signedIn && !this.vpn?.signedIn;
    this.vpn = vpn;
    if (firstSignIn) this.loadCountries();
  }

  private async loadCountries() {
    try { this.countries = await sendWithPromise<VpnCountry[]>('kiteVpnLocations'); }
    catch { this.countries = []; }
  }

  private async send(message: string, ...args: unknown[]) {
    this.busy = true;
    this.problem = '';
    try { await sendWithPromise(message, ...args); return true; }
    catch (problem) { this.problem = problemText(String(problem)); return false; }
    finally { this.busy = false; }
  }

  private async signIn(event: Event) {
    event.preventDefault();
    const field = (event.currentTarget as HTMLFormElement).elements.namedItem('account') as HTMLInputElement;
    const account = cleanAccount(field.value);
    if (!account) { this.problem = t('A Mullvad account number has 16 digits.'); return; }
    if (await this.send('kiteVpnSignIn', account)) field.value = '';
  }

  private async signOut() {
    if (!(await this.send('kiteVpnSignOut'))) this.problem = t('You’re signed out here, but Kite couldn’t tell Mullvad. This device may still be listed on mullvad.net.');
  }

  private toggle() {
    if (this.vpn?.on) this.send('kiteVpnDisconnect');
    else this.send('kiteVpnConnect', fullRoute(this.vpn?.route ?? {}));
  }

  private change(part: Partial<VpnRoute>) {
    if (!this.vpn) return;
    const route = { ...fullRoute(this.vpn.route), ...part };
    if (this.vpn.on) this.send('kiteVpnConnect', route);
    else this.vpn = { ...this.vpn, route };
  }

  private renderSignIn() {
    return html`
      <section class="card">
        <h2>Sign in with your Mullvad account</h2>
        <p>${phrase('Kite has no VPN plan of its own. You bring an account from {0} and pay Mullvad directly.', html`<a href="https://mullvad.net" target="_blank" rel="noopener noreferrer">mullvad.net</a>`)}</p>
        <form @submit=${this.signIn}>
          <input name="account" type="password" inputmode="numeric" autocomplete="off" spellcheck="false" maxlength="24" aria-label="Mullvad account number" placeholder="16-digit account number" ?disabled=${this.busy} />
          <kite-button tone="primary" ?disabled=${this.busy} @click=${(event: Event) => (event.currentTarget as HTMLElement).closest('form')?.requestSubmit()}>${this.busy ? 'Signing in…' : 'Sign in'}</kite-button>
        </form>
        <p class="fine">Your number is encrypted on this device and only ever sent to Mullvad.</p>
      </section>`;
  }

  private renderLocation(route: VpnRoute) {
    const place = placeOf(route.location, this.countries);
    const cities = this.countries.find((item) => item.code === place.country)?.cities ?? [];
    const countries = [{ value: 'fastest', label: 'Nearest server' }, ...this.countries.map((item) => ({ value: item.code, label: item.name }))];
    return html`<div class="choice"><span class="grow">Location</span>
      <kite-select label="Country" .value=${place.country} .options=${countries} @change=${(event: CustomEvent) => this.change({ location: String(event.detail) })}></kite-select>
      ${cities.length > 1 ? html`<kite-select label="City" .value=${place.city || place.country} .options=${[{ value: place.country, label: 'Any city' }, ...cities.map((item) => ({ value: item.code, label: item.name }))]} @change=${(event: CustomEvent) => this.change({ location: String(event.detail) })}></kite-select>` : nothing}
    </div>`;
  }

  private renderVpn(vpn: VpnSnapshot) {
    const look: VpnStatus = vpn.state === 'connected' ? 'on' : vpn.on && vpn.state !== 'failed' ? 'connecting' : 'off';
    const route = fullRoute(vpn.route);
    const problem = problemText(vpn.problem);
    return html`
      <div class="sky ${look}" style="background:${VPN_SKY[look]}">
        ${vpnScene}
        <button class="power" aria-label=${vpn.on ? 'Turn the VPN off' : 'Turn the VPN on'} aria-pressed=${String(vpn.on)} ?disabled=${this.busy} @click=${this.toggle}><kite-icon name="power" size="30"></kite-icon></button>
        <span class="status" role="status">${statusText(vpn)}${vpn.state === 'connected' ? ` · ${vpn.city}, ${vpn.country}` : ''}</span>
      </div>
      ${pagesArePaused(vpn) ? html`<p class="warn" role="status">Pages are paused until the VPN connects, so nothing goes out unprotected. Turn the VPN off to browse without it.</p>${problem ? html`<p class="warn" role="status">${problem}</p>` : nothing}` : nothing}
      <section class="card">
        <h2>Connection</h2>
        ${this.renderLocation(route)}
        <div class="choice"><span class="grow">How to connect</span>
          <kite-select label="How to connect" .value=${route.transport} .options=${TRANSPORTS} @change=${(event: CustomEvent) => this.change({ transport: String(event.detail) })}></kite-select></div>
        ${VPN_FILTERS.map(({ bit, text }) => html`<div class="choice"><span class="grow">${text}</span>
          <kite-switch label=${text} ?checked=${Boolean(route.blocking & bit)} @change=${(event: CustomEvent) => this.change({ blocking: event.detail ? route.blocking | bit : route.blocking & ~bit })}></kite-switch></div>`)}
      </section>
      <section class="card">
        <div class="row"><div class="grow"><h2>Mullvad account</h2>
          <p>${[vpn.device && t('This device is “{0}”', vpn.device), timeLeft(vpn.expiry)].filter(Boolean).join(' · ') || 'Signed in'}</p></div>
          <kite-button tone="ghost" ?disabled=${this.busy} @click=${this.signOut}>Sign out</kite-button></div>
        ${vpn.sealed ? nothing : html`<p class="warn">This computer has no password keyring, so the saved account isn’t strongly protected. Set up a keyring such as GNOME Keyring or KWallet, then sign in again.</p>`}
      </section>`;
  }

  render() {
    const { vpn } = this;
    return html`
      <h1>VPN</h1>
      <p>Sends Kite’s traffic through your own Mullvad account. Other apps on this computer aren’t covered.</p>
      ${this.problem ? html`<p class="warn" role="alert">${this.problem}</p>` : nothing}
      ${!vpn?.ready ? nothing : vpn.signedIn ? this.renderVpn(vpn) : html`
        ${vpn.on ? html`<p class="warn" role="alert"><span>${problemText('signed_out')}</span> <span>Pages are paused until then.</span> <kite-button tone="ghost" @click=${this.toggle}>Turn the VPN off</kite-button></p>` : nothing}
        ${this.renderSignIn()}`}
      <p class="fine">Works with Mullvad VPN. Kite is not affiliated with or endorsed by Mullvad VPN AB.</p>`;
  }
}

customElements.define('kite-vpn-page', VpnPage);
