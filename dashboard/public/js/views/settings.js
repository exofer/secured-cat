// Settings View Module — secured.cat
const SettingsView = {
  activeTab: 'appearance',

  accents: [
    { id: 'rose', name: 'Rose', swatch: '#F06BCB', desc: 'secured.cat Rose Pink' },
    { id: 'mauve', name: 'Mauve', swatch: '#a855f7', desc: 'Soft violet-mauve' },
    { id: 'ember', name: 'Ember', swatch: '#f97316', desc: 'Warm ember' },
    { id: 'green', name: 'Green', swatch: '#10b981', desc: 'Emerald green' },
    { id: 'lime', name: 'Lime', swatch: '#84cc16', desc: 'Electric lime' }
  ],

  backgrounds: [
    { id: 'snowfall-void', name: 'Snowfall Void', icon: 'moon-calm', animated: true },
    { id: 'neural-void', name: 'Neural Void', icon: 'sparkles', animated: true },
    { id: 'cyber-grid', name: 'Cyber Grid', icon: 'overview', animated: true },
    { id: 'calm', name: 'Calm', icon: 'horizon-sun', animated: false }
  ],

  getAccent() {
    return localStorage.getItem('sc_accent') || 'rose';
  },

  getBackground() {
    const saved = localStorage.getItem('sc_background');
    if (saved && this.backgrounds.some((b) => b.id === saved)) return saved;
    return 'snowfall-void';
  },

  getReducedMotion() {
    return localStorage.getItem('sc_reduced_motion') === '1';
  },

  applyTheme(accent = this.getAccent(), background = this.getBackground(), reducedMotion = this.getReducedMotion()) {
    document.body.setAttribute('data-accent', accent);
    document.body.setAttribute('data-bg', background);
    if (reducedMotion) {
      document.documentElement.setAttribute('data-reduced-motion', 'true');
    } else {
      document.documentElement.removeAttribute('data-reduced-motion');
    }
    if (typeof VoidBg !== 'undefined') {
      VoidBg.sync(background, accent);
    }
  },

  setAccent(id) {
    localStorage.setItem('sc_accent', id);
    this.applyTheme(id, this.getBackground(), this.getReducedMotion());
    this.render();
  },

  setBackground(id) {
    localStorage.setItem('sc_background', id);
    this.applyTheme(this.getAccent(), id, this.getReducedMotion());
    this.render();
  },

  setReducedMotion(enabled) {
    localStorage.setItem('sc_reduced_motion', enabled ? '1' : '0');
    this.applyTheme(this.getAccent(), this.getBackground(), Boolean(enabled));
    this.render();
    if (typeof Toasts !== 'undefined') {
      Toasts.success(enabled ? 'Reduced motion enabled.' : 'Reduced motion disabled.');
    }
  },

  resetDefaults() {
    localStorage.setItem('sc_accent', 'rose');
    localStorage.setItem('sc_background', 'snowfall-void');
    localStorage.setItem('sc_reduced_motion', '0');
    this.applyTheme('rose', 'snowfall-void', false);
    this.render();
    if (typeof Toasts !== 'undefined') {
      Toasts.success('Appearance reset to Rose and Snowfall Void.');
    }
  },

  setTab(tab) {
    this.activeTab = tab;
    this.render();
    if (tab === 'sessions') {
      this.loadSessions();
    }
  },

  render() {
    const container = document.getElementById('view-content');
    if (!container) return;

    const currentAccent = this.getAccent();
    const currentBg = this.getBackground();

    container.innerHTML = `
      <div class="sc-page">
        <header class="sc-settings-header">
          <h1 class="sc-page-title">Settings</h1>
          <p class="sc-page-subtitle">Manage your account preferences.</p>

          <div class="sc-tabs" role="tablist" aria-label="Settings sections">
            <button type="button" class="sc-tab-btn ${this.activeTab === 'account' ? 'active' : ''}" role="tab" aria-selected="${this.activeTab === 'account'}" onclick="SettingsView.setTab('account')">Account</button>
            <button type="button" class="sc-tab-btn ${this.activeTab === 'sessions' ? 'active' : ''}" role="tab" aria-selected="${this.activeTab === 'sessions'}" onclick="SettingsView.setTab('sessions')">Sessions</button>
            <button type="button" class="sc-tab-btn ${this.activeTab === 'appearance' ? 'active' : ''}" role="tab" aria-selected="${this.activeTab === 'appearance'}" onclick="SettingsView.setTab('appearance')">Appearance</button>
          </div>
        </header>

        ${this.activeTab === 'appearance' ? this.renderAppearance(currentAccent, currentBg) : ''}
        ${this.activeTab === 'account' ? this.renderAccountPlaceholder() : ''}
        ${this.activeTab === 'sessions' ? this.renderSessionsPlaceholder() : ''}
      </div>
    `;
  },

  renderAppearance(currentAccent, currentBg) {
    return `
      <div class="sc-settings-stack">
        <!-- Accent Color Card -->
        <section class="sc-card sc-settings-card" aria-labelledby="sc-appearance-heading">
          <div class="sc-settings-card-head">
            <h2 id="sc-appearance-heading" class="sc-micro-label">APPEARANCE</h2>
            <p class="sc-settings-desc">Choose an accent color for the interface. Your selection applies across the dashboard and is remembered on this device.</p>
          </div>

          <div class="sc-preset-grid sc-accent-grid" role="radiogroup" aria-label="Accent color presets">
            ${this.accents.map((a) => {
              const selected = a.id === currentAccent;
              return `
                <button
                  type="button"
                  class="sc-preset-btn ${selected ? 'is-selected' : ''}"
                  role="radio"
                  aria-checked="${selected}"
                  onclick="SettingsView.setAccent('${a.id}')"
                >
                  <span class="sc-swatch" style="background:${a.swatch};" aria-hidden="true"></span>
                  <span class="sc-preset-label">${a.name}</span>
                </button>
              `;
            }).join('')}
          </div>
        </section>

        <!-- Background Card -->
        <section class="sc-card sc-settings-card" aria-labelledby="sc-background-heading">
          <div class="sc-settings-card-head">
            <h2 id="sc-background-heading" class="sc-micro-label">BACKGROUND</h2>
            <p class="sc-settings-desc">Calm is static; the other background choices are animated and follow your selected accent theme.</p>
          </div>

          <div class="sc-preset-grid sc-bg-grid" role="radiogroup" aria-label="Background presets">
            ${this.backgrounds.map((bg) => {
              const selected = bg.id === currentBg;
              return `
                <button
                  type="button"
                  class="sc-preset-btn sc-bg-preset-btn ${selected ? 'is-selected' : ''}"
                  role="radio"
                  aria-checked="${selected}"
                  onclick="SettingsView.setBackground('${bg.id}')"
                >
                  <span class="sc-bg-preview sc-bg-preview--${bg.id}" aria-hidden="true"></span>
                  <svg class="sc-ic" width="16" height="16" data-icon-state="${selected ? 'active' : 'default'}" aria-hidden="true"><use href="/assets/icons/sprite.svg#${bg.icon}"/></svg>
                  <span class="sc-preset-label">${bg.name}</span>
                </button>
              `;
            }).join('')}
          </div>

          <div class="sc-settings-footer">
            <p class="sc-helper-note">Snowfall Void renders particles behind and across the foreground HUD.</p>
            <button type="button" class="sc-reset-btn" onclick="SettingsView.resetDefaults()">Reset to default</button>
          </div>
        </section>

        <!-- Motion Preferences Card -->
        <section class="sc-card sc-settings-card" aria-labelledby="sc-motion-heading">
          <div class="sc-panel-head">
            <div class="sc-settings-card-head">
              <h2 id="sc-motion-heading" class="sc-micro-label">MOTION</h2>
              <p class="sc-settings-desc">Pause canvas animations, 3D card tilt, scramble text, and route transitions.</p>
            </div>
            <label class="sc-switch" aria-label="Reduced motion">
              <input
                type="checkbox"
                ${this.getReducedMotion() ? 'checked' : ''}
                onchange="SettingsView.setReducedMotion(this.checked)"
              />
              <span class="sc-switch-track"></span>
            </label>
          </div>
        </section>

        <!-- Notification Sounds Card -->
        <section class="sc-card sc-settings-card" aria-labelledby="sc-sound-heading">
          <div class="sc-panel-head">
            <div class="sc-settings-card-head">
              <h2 id="sc-sound-heading" class="sc-micro-label">NOTIFICATIONS</h2>
              <p class="sc-settings-desc">Play subtle audio chimes when accounts are secured or OTPs arrive.</p>
            </div>
            <label class="sc-switch" aria-label="Notification sounds">
              <input
                id="sc-setting-toast-sound"
                type="checkbox"
                ${typeof Toasts !== 'undefined' && Toasts.isSoundEnabled() ? 'checked' : ''}
                onchange="if (typeof Toasts !== 'undefined') Toasts.setSoundEnabled(this.checked)"
              />
              <span class="sc-switch-track"></span>
            </label>
          </div>
        </section>
      </div>
    `;
  },

  renderAccountPlaceholder() {
    const u = (typeof App !== 'undefined' && App.currentUser) ? App.currentUser : {};
    const esc = (v) => AccountDetailView.escapeHtml(v);
    const hasDiscord = Boolean(u.discordId);

    return `
      <div class="sc-settings-stack">
        <section class="sc-card sc-settings-card" aria-label="Account summary">
          <div class="sc-panel-head">
            <div class="sc-settings-card-head">
              <h2 class="sc-micro-label">ACCOUNT</h2>
              <p class="sc-settings-desc">Your registered secured.cat dashboard profile.</p>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" onclick="App.logout()">
              Sign out
            </button>
          </div>
          <div class="sc-info-rows">
            <div class="sc-info-row">
              <span class="sc-info-key">Username</span>
              <span class="sc-info-val">${esc(u.username || 'User')}</span>
            </div>
            <div class="sc-info-row">
              <span class="sc-info-key">Email</span>
              <span class="sc-info-val">${esc(u.email || 'Not set')}</span>
            </div>
            <div class="sc-info-row">
              <span class="sc-info-key">License</span>
              <span class="sc-info-val">${u.license ? (u.license.active ? `Active${u.license.isTrial ? ' (12H Trial)' : ''}` : 'Expired') : 'None'}</span>
            </div>
          </div>
        </section>

        <section class="sc-card sc-settings-card" aria-label="Discord linking">
          <div class="sc-panel-head">
            <div class="sc-settings-card-head">
              <h2 class="sc-micro-label">DISCORD</h2>
              <p class="sc-settings-desc">Link Discord to sync bot accounts with your dashboard.</p>
            </div>
            <span class="badge-tag ${hasDiscord ? 'success' : ''}">${hasDiscord ? 'Linked' : 'Not linked'}</span>
          </div>

          ${hasDiscord ? `
            <div class="sc-info-rows">
              <div class="sc-info-row">
                <span class="sc-info-key">Discord ID</span>
                <code class="sc-cred-val">${esc(u.discordId)}</code>
              </div>
            </div>
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              <button type="button" class="btn btn-secondary btn-sm" onclick="SettingsView.unlinkDiscord()">Unlink Discord</button>
            </div>
          ` : `
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              <button type="button" class="btn btn-primary btn-sm" onclick="AuthView.startDiscordLogin()">
                <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#discord"/></svg>
                Link Discord
              </button>
              <button type="button" class="btn btn-secondary btn-sm" onclick="SettingsView.generateLinkCode()">
                <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#key"/></svg>
                Bot link code
              </button>
            </div>
            <div id="sc-link-code-box" style="display:none;padding:12px 14px;border-radius:10px;border:1px solid var(--primary-border);background:var(--primary-soft);">
              <div class="sc-micro-label" style="margin-bottom:4px;">BOT LINK CODE (15 MINS)</div>
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                <code id="sc-link-code-val" class="sc-cred-val is-accent" style="font-size:1rem;"></code>
                <button type="button" class="btn btn-secondary btn-sm" onclick="API.copyText('/link ' + document.getElementById('sc-link-code-val').textContent, 'Bot Command')">Copy /link</button>
              </div>
              <p class="sc-helper-note" style="margin-top:6px;">Run <code>/link <span id="sc-link-code-cmd"></span></code> in Discord.</p>
            </div>
          `}
        </section>

        <section class="sc-card sc-settings-card" aria-label="Change password">
          <div class="sc-settings-card-head">
            <h2 class="sc-micro-label">PASSWORD</h2>
            <p class="sc-settings-desc">Update your dashboard login password (6–128 characters).</p>
          </div>
          <form onsubmit="SettingsView.changePassword(); return false;" style="display:flex;flex-direction:column;gap:14px;">
            <div>
              <label class="form-label" for="account-current-password">Current password</label>
              <input type="password" id="account-current-password" class="form-input" autocomplete="current-password" placeholder="Enter current password" />
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
              <div>
                <label class="form-label" for="account-new-password">New password</label>
                <input type="password" id="account-new-password" class="form-input" autocomplete="new-password" minlength="6" maxlength="128" placeholder="At least 6 characters" required />
              </div>
              <div>
                <label class="form-label" for="account-confirm-password">Confirm new password</label>
                <input type="password" id="account-confirm-password" class="form-input" autocomplete="new-password" minlength="6" maxlength="128" placeholder="Re-enter new password" required />
              </div>
            </div>
            <div>
              <button type="submit" id="btn-change-password" class="btn btn-primary btn-sm">Update password</button>
            </div>
          </form>
        </section>
      </div>
    `;
  },

  async changePassword() {
    const curEl = document.getElementById('account-current-password');
    const newEl = document.getElementById('account-new-password');
    const confEl = document.getElementById('account-confirm-password');
    const btn = document.getElementById('btn-change-password');

    const currentPassword = curEl ? curEl.value : '';
    const newPassword = newEl ? newEl.value : '';
    const confirmPassword = confEl ? confEl.value : '';

    if (newPassword.length < 6 || newPassword.length > 128) {
      Toasts.error('New password must be 6–128 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      Toasts.error('New passwords do not match.');
      return;
    }

    App.buttonLoading(btn, 'Updating...');
    try {
      await API.post('/api/auth/change-password', { currentPassword, newPassword });
      if (curEl) curEl.value = '';
      if (newEl) newEl.value = '';
      if (confEl) confEl.value = '';
      Toasts.success('Password updated.');
    } catch (err) {
      Toasts.error(err.message || 'Failed to update password');
    } finally {
      App.buttonReset(btn);
    }
  },

  async linkDiscord() {
    const idEl = document.getElementById('link-discord-id');
    const userEl = document.getElementById('link-discord-username');
    const btn = document.getElementById('btn-link-discord');
    const discordId = idEl ? idEl.value.trim() : '';
    const discordUsername = userEl ? userEl.value.trim() : '';

    App.buttonLoading(btn, 'Linking...');
    try {
      const user = await API.linkDiscord(discordId, discordUsername);
      App.updateUserBadge(user);
      Toasts.success('Discord account linked!');
      this.render();
    } catch (err) {
      Toasts.error(err.message || 'Failed to link Discord account');
    } finally {
      App.buttonReset(btn);
    }
  },

  async unlinkDiscord() {
    try {
      const user = await API.unlinkDiscord();
      App.updateUserBadge(user);
      Toasts.info('Discord account unlinked.');
      this.render();
    } catch (err) {
      Toasts.error(err.message || 'Failed to unlink Discord account');
    }
  },

  async generateLinkCode() {
    try {
      const res = await API.post('/api/auth/link-code', {});
      const code = res.data?.code;
      const box = document.getElementById('sc-link-code-box');
      const val = document.getElementById('sc-link-code-val');
      const cmd = document.getElementById('sc-link-code-cmd');
      if (box && val && code) {
        val.textContent = code;
        if (cmd) cmd.textContent = code;
        box.style.display = 'block';
      }
      Toasts.success(`Code ${code} generated. Run /link ${code} in Discord.`);
    } catch (err) {
      Toasts.error(err.message || 'Failed to generate code');
    }
  },

  async refreshUserStatus() {
    const me = await API.checkMe();
    if (me) {
      App.updateUserBadge(me);
      this.render();
      Toasts.success(me.discordId ? `Synced with Discord (${me.discordUsername || me.discordId})` : 'Status refreshed.');
    }
  },

  renderSessionsPlaceholder() {
    return `
      <section class="sc-card sc-settings-card" aria-label="Active sessions">
        <div class="sc-settings-card-head">
          <h2 class="sc-micro-label">SESSIONS</h2>
          <p class="sc-settings-desc">Active browser sessions signed into your account.</p>
        </div>
        <div id="sc-sessions-list" class="sc-info-rows">
          <div class="sc-info-row"><span class="sc-info-key">Loading sessions...</span></div>
        </div>
      </section>
    `;
  },

  async loadSessions() {
    const listEl = document.getElementById('sc-sessions-list');
    if (!listEl) return;
    try {
      const res = await API.get('/api/auth/sessions');
      const rows = res.data || [];
      if (!rows.length) {
        listEl.innerHTML = `<div class="sc-info-row"><span class="sc-info-key">No active sessions.</span></div>`;
        return;
      }
      listEl.innerHTML = rows.map(s => `
        <div class="sc-info-row">
          <div style="display:flex;flex-direction:column;gap:2px;min-width:0;">
            <span class="sc-info-val">${AccountDetailView.escapeHtml((s.user_agent || 'Browser').slice(0, 64))}${s.isCurrent ? ' (Current)' : ''}</span>
            <span class="sc-share-meta">Signed in ${AccountDetailView.formatDate(s.created_at)}</span>
          </div>
          ${s.isCurrent ? `
            <span class="badge-tag success">Active</span>
          ` : `
            <button type="button" class="btn btn-danger btn-sm" onclick="SettingsView.revokeSession(${s.id})">Revoke</button>
          `}
        </div>
      `).join('');
    } catch (err) {
      listEl.innerHTML = `<div class="sc-info-row"><span class="sc-info-key">${AccountDetailView.escapeHtml(err.message)}</span></div>`;
    }
  },

  async revokeSession(sessionId) {
    try {
      await API.delete(`/api/auth/sessions/${sessionId}`);
      Toasts.success('Session revoked.');
      this.loadSessions();
    } catch (err) {
      Toasts.error(err.message || 'Failed to revoke session');
    }
  },

  renderApiKeysTab() {
    const isAdmin = Boolean(typeof App !== 'undefined' && App.currentUser?.isAdmin);
    return `
      <div class="sc-settings-stack">
        <section class="sc-card sc-settings-card" aria-label="API keys">
          <div class="sc-panel-head">
            <div class="sc-settings-card-head">
              <h2 class="sc-micro-label">SECURED.CAT PUBLIC API</h2>
              <p class="sc-settings-desc">Create and manage <code>sc_live_...</code> Bearer API keys for <code>/api/v1/*</code>.</p>
            </div>
            <a href="/api-docs" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">Open API docs</a>
          </div>

          <form class="sc-inline-share-form" onsubmit="SettingsView.createApiKey(); return false;" style="align-items:flex-end;">
            <div style="flex:1;min-width:180px;">
              <label class="form-label" for="apikey-name-input">Key label</label>
              <input type="text" id="apikey-name-input" class="form-input" placeholder="e.g. Verification Bot" maxlength="48" required />
            </div>
            ${isAdmin ? `
              <div>
                <label class="form-label" for="apikey-tier-select">Rate tier</label>
                <select id="apikey-tier-select" class="form-input sc-share-expiry-select">
                  <option value="starter">Starter (60/min)</option>
                  <option value="pro">Pro (120/min)</option>
                  <option value="enterprise">Enterprise (300/min)</option>
                </select>
              </div>
            ` : ''}
            <button type="submit" id="btn-create-apikey" class="btn btn-primary btn-sm">Generate API key</button>
          </form>

          <div id="sc-created-apikey-box" style="display:none;padding:12px 14px;border-radius:10px;border:1px solid var(--primary-border);background:var(--primary-soft);">
            <div class="sc-micro-label" style="margin-bottom:4px;">COPY YOUR API KEY NOW (SHOWN ONCE)</div>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              <code id="sc-created-apikey-val" class="sc-cred-val is-accent"></code>
              <button type="button" class="btn btn-secondary btn-sm" onclick="API.copyText(document.getElementById('sc-created-apikey-val').textContent, 'API Key')">Copy</button>
            </div>
          </div>

          <div id="sc-apikeys-list" class="sc-info-rows">
            <div class="sc-info-row"><span class="sc-info-key">Loading API keys...</span></div>
          </div>
        </section>
      </div>
    `;
  },

  async loadApiKeys() {
    const listEl = document.getElementById('sc-apikeys-list');
    if (!listEl) return;
    try {
      const res = await API.get('/api/apikeys');
      const keys = res.data?.keys || [];
      if (!keys.length) {
        listEl.innerHTML = `<div class="sc-info-row"><span class="sc-info-key">No API keys yet.</span></div>`;
        return;
      }
      listEl.innerHTML = keys.map(k => `
        <div class="sc-info-row">
          <div style="display:flex;flex-direction:column;gap:3px;">
            <span class="sc-info-val">${AccountDetailView.escapeHtml(k.name)} <code class="sc-cred-val">${AccountDetailView.escapeHtml(k.key_prefix)}...</code></span>
            <span class="sc-share-meta">Tier: ${AccountDetailView.escapeHtml(k.tier)} · Today: ${k.requests_today}/${k.daily_quota} · Month: ${k.requests_month}/${k.monthly_quota}</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="badge-tag ${k.is_active ? 'success' : 'danger'}">${k.is_active ? 'Active' : 'Revoked'}</span>
            ${k.is_active ? `<button type="button" class="btn btn-danger btn-sm" onclick="SettingsView.revokeApiKey(${k.id})">Revoke</button>` : ''}
          </div>
        </div>
      `).join('');
    } catch (err) {
      listEl.innerHTML = `<div class="sc-info-row"><span class="sc-info-key">${AccountDetailView.escapeHtml(err.message)}</span></div>`;
    }
  },

  async createApiKey() {
    const name = document.getElementById('apikey-name-input')?.value.trim() || 'API Key';
    const tier = document.getElementById('apikey-tier-select')?.value || 'starter';
    const btn = document.getElementById('btn-create-apikey');
    App.buttonLoading(btn, 'Generating...');
    try {
      const res = await API.post('/api/apikeys', { name, tier });
      const box = document.getElementById('sc-created-apikey-box');
      const val = document.getElementById('sc-created-apikey-val');
      if (box && val && res.data?.apiKey) {
        val.textContent = res.data.apiKey;
        box.style.display = 'block';
      }
      Toasts.success('API key generated!');
      this.loadApiKeys();
    } catch (err) {
      Toasts.error(err.message || 'Failed to generate API key');
    } finally {
      App.buttonReset(btn);
    }
  },

  async revokeApiKey(id) {
    try {
      await API.delete(`/api/apikeys/${id}`);
      Toasts.success('API key revoked.');
      this.loadApiKeys();
    } catch (err) {
      Toasts.error(err.message || 'Failed to revoke key');
    }
  }
};
