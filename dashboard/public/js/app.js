// Main Application Router & Controller
const App = {
  currentView: 'overview',
  currentUser: null,
  views: {
    overview: { name: 'Dashboard', icon: 'grid', title: 'Dashboard' },
    accounts: { name: 'Accounts', icon: 'users', title: 'Account Management' },
    secure: { name: 'Secure', icon: 'lock', title: 'Securing Studio' },
    emails: { name: 'Mails', icon: 'inbox', title: 'Webmail Center' },
    tools: { name: 'Tools', icon: 'designtools', title: 'Minecraft & Security Tools' },
    bots: { name: 'Bots', icon: 'gamepad', title: 'Bot Fleet Manager' },
    builder: { name: 'Designer', icon: 'magic-star', title: 'Discord UI Designer' },
    proxies: { name: 'Proxies', icon: 'server', title: 'Proxy Manager' },
    license: { name: 'Purchase', icon: 'ticket-alt', title: 'Purchase & Licence' },
    help: { name: 'Help Center', icon: 'book', title: 'Help Center' },
    'api-docs': { name: 'API Docs', icon: 'code-file', title: 'Public API v1 Documentation' },
    admin: { name: 'Admin', icon: 'shield-lock', title: 'Owner Control Center' },
    guide: { name: 'Guide', icon: 'book', title: 'Documentation & Setup' },
    leaderboard: { name: 'Leaderboard', icon: 'trophy', title: 'Leaderboard' },
    settings: { name: 'Settings', icon: 'settings', title: 'Settings' },
    account: { name: 'Account', icon: 'accounts', title: 'Account Profile' },
    share: { name: 'Shared Account', icon: 'lock', title: 'Shared Account' }
  },

  async init() {
    if (typeof SettingsView !== 'undefined') {
      SettingsView.applyTheme();
    }
    Toasts.init();
    Modal.init();

    // Check if visiting a public /share/<token> URL directly
    const pathMatch = window.location.pathname.match(/^\/share\/([^/]+)\/?$/);
    if (pathMatch) {
      document.body.classList.add('share-standalone');
      try {
        const me = await API.checkMe();
        if (me) this.currentUser = me;
      } catch (_) {}
      await this.navigate('share', { token: decodeURIComponent(pathMatch[1]) }, false);
      this.hideBootLoader();
      return;
    }

    // Verify authentication session
    const me = await API.checkMe();
    if (!me) {
      this.hideBootLoader();
      this.handleUnauthorized();
      return;
    }

    document.body.classList.remove('auth-locked');
    this.currentUser = me;
    this.updateUserBadge(me);
    this._checkLicenseNotifications(me);

    // Initial navigation
    await this.navigateFromHash();
    this.hideBootLoader();

    // Restore desktop sidebar collapsed preference
    if (localStorage.getItem('sidebar_collapsed') === 'true') {
      document.getElementById('main-sidebar')?.classList.add('collapsed');
      document.body.classList.add('sidebar-collapsed');
    }

    // Global Keyboard Shortcuts
    document.addEventListener('keydown', (e) => {
      // '/' focuses quick view search if not inside an input/textarea
      if (e.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        const searchInput = document.getElementById('sidebar-filter-input');
        if (searchInput) {
          // If sidebar is collapsed, expand it first
          document.getElementById('main-sidebar')?.classList.remove('collapsed');
          searchInput.focus();
        }
      }
      // ESC closes mobile more sheet
      if (e.key === 'Escape') {
        this.closeMobileMore();
      }
    });

    // Listen to hash changes
    window.addEventListener('hashchange', () => {
      if (this._suppressHashChange) {
        this._suppressHashChange = false;
        return;
      }
      this.navigateFromHash();
    });

    if (typeof CommandPalette !== 'undefined') {
      CommandPalette.init();
    }
    this.initLiveEvents();
    this.refreshMailBadge();
  },

  async refreshMailBadge() {
    try {
      const res = await API.get('/api/emails?limit=15');
      const rows = res?.data || res?.emails || [];
      const otpCount = Array.isArray(rows) ? rows.filter((m) => m.extracted_code || m.code || /\b\d{6}\b/.test(String(m.subject || '') + String(m.body || ''))).length : 0;
      const badge = document.getElementById('nav-mails-badge');
      if (badge) {
        if (otpCount > 0) {
          badge.textContent = otpCount > 99 ? '99+' : String(otpCount);
          badge.style.display = 'inline-flex';
        } else {
          badge.style.display = 'none';
        }
      }
    } catch (_) {}
  },

  _checkLicenseNotifications(user) {
    if (this._licNotified || !user || user.isAdmin) return;
    const lic = user.license;
    if (!lic || !lic.expiry) return;
    const msLeft = Number(lic.expiry) - Date.now();
    if (lic.active && msLeft > 0 && msLeft < 24 * 60 * 60 * 1000) {
      this._licNotified = true;
      const hours = Math.max(1, Math.ceil(msLeft / (60 * 60 * 1000)));
      Toasts.warning({
        title: 'License expiring soon',
        message: `${hours} hour${hours === 1 ? '' : 's'} remaining on your license.`,
        category: 'alerts',
        duration: 6000,
        actionRoute: { view: 'license' },
        action: { label: 'Renew', onClick: () => App.navigate('license') }
      });
    } else if (!lic.active) {
      this._licNotified = true;
      Toasts.warning({
        title: 'License expired',
        message: 'Renew your license to keep bots and securing active.',
        category: 'alerts',
        duration: 6000,
        actionRoute: { view: 'license' },
        action: { label: 'Purchase', onClick: () => App.navigate('license') }
      });
    }
  },

  initLiveEvents() {
    if (this._sseSource || !this.currentUser || typeof EventSource === 'undefined') return;
    try {
      const es = new EventSource('/api/events/stream');
      this._sseSource = es;
      let wasConnected = false;
      let droppedNotified = false;

      es.addEventListener('connected', () => {
        if (wasConnected && droppedNotified) {
          Toasts.success({
            title: 'Reconnected',
            message: 'Live telemetry stream restored.',
            category: 'alerts',
            silentHistory: true,
            duration: 2800
          });
        }
        wasConnected = true;
        droppedNotified = false;
        const pill = document.getElementById('sc-sse-pill');
        const lbl = document.getElementById('sc-sse-label');
        if (pill) pill.classList.add('is-live');
        if (lbl) lbl.textContent = 'Connected';
      });

      es.onerror = () => {
        const pill = document.getElementById('sc-sse-pill');
        const lbl = document.getElementById('sc-sse-label');
        if (pill) pill.classList.remove('is-live');
        if (lbl) lbl.textContent = 'Reconnecting';
        if (wasConnected && !droppedNotified) {
          droppedNotified = true;
          Toasts.warning({
            title: 'Connection interrupted',
            message: 'Reconnecting to live telemetry…',
            category: 'alerts'
          });
        }
      };

      es.addEventListener('account_secured', (e) => {
        try {
          const data = JSON.parse(e.data);
          const isFailed = String(data.ownsmc || '').toLowerCase().includes('fail');
          const uname = data.username || 'Account';
          const hasMc = uname && uname !== 'none' && uname !== 'Account Secured';
          if (isFailed) {
            Toasts.error({
              title: 'Securing failed',
              message: `${uname} (${data.ownsmc})`,
              category: 'alerts',
              actionRoute: { view: 'account', params: { uid: data.uid } },
              action: { label: 'Inspect', onClick: () => App.navigate('account', { uid: data.uid }) }
            });
          } else {
            Toasts.success({
              title: 'Account secured',
              message: `${uname}${data.ownsmc ? ` · ${data.ownsmc}` : ''}`,
              avatarUrl: hasMc ? `https://mc-heads.net/avatar/${encodeURIComponent(uname)}/32` : null,
              category: 'secured',
              duration: 5200,
              actionRoute: { view: 'account', params: { uid: data.uid } },
              action: { label: 'View', onClick: () => App.navigate('account', { uid: data.uid }) }
            });
          }
          window.dispatchEvent(new CustomEvent('sc:live-event', { detail: { type: 'account_secured', data } }));
        } catch (_) {}
      });

      es.addEventListener('email_received', (e) => {
        try {
          const data = JSON.parse(e.data);
          if (data.code) {
            Toasts.info({
              title: `OTP ${data.code} received`,
              message: `For ${data.receiver}`,
              category: 'otp',
              duration: 6500,
              copyValue: data.code,
              action: { label: `Copy ${data.code}`, onClick: () => API.copyText(data.code, 'OTP code') }
            });
          } else {
            Toasts.info({
              title: 'New email',
              message: `${data.subject || 'Incoming mail'} · ${data.receiver}`,
              category: 'otp',
              actionRoute: { view: 'emails' },
              action: { label: 'Open mails', onClick: () => App.navigate('emails') }
            });
          }
          this.refreshMailBadge();
          window.dispatchEvent(new CustomEvent('sc:live-event', { detail: { type: 'email_received', data } }));
        } catch (_) {}
      });
    } catch (_) {}
  },

  navigateFromHash() {
    const raw = (window.location.hash || '').replace(/^#/, '');
    if (raw.startsWith('account/')) {
      const uid = decodeURIComponent(raw.slice('account/'.length));
      this.navigate('account', { uid }, false);
      return;
    }
    if (raw.startsWith('share/')) {
      const token = decodeURIComponent(raw.slice('share/'.length));
      window.location.replace(`/share/${encodeURIComponent(token)}`);
      return;
    }
    if (raw.startsWith('builder/')) {
      const tab = decodeURIComponent(raw.slice('builder/'.length));
      this.navigate('builder', { tab }, false);
      return;
    }
    if (raw.startsWith('settings/')) {
      const tab = decodeURIComponent(raw.slice('settings/'.length));
      this.navigate('settings', { tab }, false);
      return;
    }
    if (raw.startsWith('help/')) {
      const tab = decodeURIComponent(raw.slice('help/'.length));
      this.navigate('help', { tab }, false);
      return;
    }
    const viewKey = raw || 'overview';
    this.navigate(viewKey, {}, false);
  },

  async navigate(viewKey, params = {}, updateHash = true) {
    this.closeMobileSidebar();
    if (!this.views[viewKey]) viewKey = 'overview';
    this.currentView = viewKey;
    document.body.classList.toggle('share-standalone', viewKey === 'share');

    if (updateHash) {
      let nextHash = viewKey;
      if (viewKey === 'account' && params.uid) {
        nextHash = `account/${encodeURIComponent(params.uid)}`;
      } else if (viewKey === 'share' && params.token) {
        nextHash = `share/${encodeURIComponent(params.token)}`;
      } else if (viewKey === 'builder' && params.tab) {
        nextHash = `builder/${encodeURIComponent(params.tab)}`;
      } else if (viewKey === 'settings' && params.tab) {
        nextHash = `settings/${encodeURIComponent(params.tab)}`;
      } else if (viewKey === 'help' && params.tab === 'api-docs') {
        nextHash = 'help/api-docs';
      }
      if (window.location.hash !== `#${nextHash}`) {
        this._suppressHashChange = true;
        window.location.hash = nextHash;
      }
    }

    const parentMap = {
      account: 'accounts',
      guide: 'help',
      'api-docs': 'help',
      builder: 'bots'
    };
    const navActiveKey = parentMap[viewKey] || viewKey;

    // Update active state in desktop sidebar & submenu items
    document.querySelectorAll('.nav-item').forEach(el => {
      const target = el.getAttribute('data-view');
      const isActive = target === navActiveKey || target === viewKey;
      el.classList.toggle('active', isActive);
      if (isActive) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    });
    const subKey = viewKey === 'builder' ? `builder-${params?.tab || 'embeds'}` : viewKey;
    document.querySelectorAll('.sc-nav-sublink[data-subview], .sc-mobile-nav-item[data-subview]').forEach(el => {
      el.classList.toggle('active', el.getAttribute('data-subview') === subKey);
    });

    // Update active state in mobile bottom app dock
    document.querySelectorAll('.dock-item, .dock-center-action').forEach(el => {
      const icon = el.querySelector('re-icon');
      if (el.getAttribute('data-dock-view') === viewKey) {
        el.classList.add('active');
        if (icon) icon.setAttribute('weight', 'filled');
      } else {
        el.classList.remove('active');
        if (icon) icon.setAttribute('weight', 'outline');
      }
    });

    // Close mobile more sheet if open
    this.closeMobileMore();

    // Update document title
    document.title = `secured.cat | ${this.views[viewKey].name}`;

    // Update topbar dynamic breadcrumb
    const titleEl = document.getElementById('page-title-text');
    if (titleEl) {
      const parentTitles = {
        accounts: 'Accounts / All Accounts',
        secure: 'Accounts / Secure Studio',
        account: `Accounts / ${params?.uid || 'Inspector'}`,
        tools: 'Tools / MC & Hypixel',
        proxies: 'Tools / Proxies',
        guide: 'Tools / Setup Guide',
        license: 'Purchase / Plans & Licences',
        'api-docs': 'Purchase / Public API Docs',
        bots: 'Bots',
        builder: 'Bots',
        settings: `Settings / ${params?.tab ? params.tab.charAt(0).toUpperCase() + params.tab.slice(1) : 'Preferences'}`,
        admin: 'Settings / Admin Panel'
      };
      titleEl.textContent = parentTitles[viewKey] || this.views[viewKey].title;
    }

    const content = document.getElementById('view-content');
    const isMobile = window.innerWidth <= 767;
    window.scrollTo({ top: 0, behavior: isMobile ? 'auto' : 'smooth' });

    const renderView = async () => {
      this.startNavProgress();
      try {
      switch (viewKey) {
        case 'overview':
          await OverviewView.render();
          break;
        case 'accounts':
          await AccountsView.render();
          break;
        case 'secure':
          await SecureView.render();
          break;
        case 'emails':
          await EmailsView.render();
          break;
        case 'tools':
          await ToolsView.render(params);
          break;
        case 'bots':
          await BotsView.render();
          break;
        case 'builder':
          await BotsView.render();
          break;
        case 'proxies':
          await ProxiesView.render();
          break;
        case 'license':
          await LicenseView.render();
          break;
        case 'admin':
          await AdminView.render();
          break;
        case 'help':
          HelpCenterView.render(params?.tab || 'guide');
          break;
        case 'guide':
          HelpCenterView.render('guide');
          break;
        case 'api-docs':
          HelpCenterView.render('api-docs');
          break;
        case 'leaderboard':
          await this.renderLeaderboardPlaceholder();
          break;
        case 'settings':
          if (params && params.tab) {
            SettingsView.setTab(params.tab);
          } else {
            SettingsView.render();
          }
          break;
        case 'account':
          await AccountDetailView.render(params.uid);
          break;
        case 'share':
          await AccountDetailView.renderSharedPage(params.token);
          break;
        default:
          await OverviewView.render();
      }
      if (typeof HudFx !== 'undefined') {
        HudFx.hydrate(content || document);
      }
      } finally {
        this.finishNavProgress();
      }
    };

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.getAttribute('data-reduced-motion') === 'true';
    if (document.startViewTransition && !reduceMotion && !isMobile && content) {
      try {
        const vt = document.startViewTransition(renderView);
        await vt.updateCallbackDone;
      } catch (_err) {
        await renderView();
      }
    } else {
      if (content) {
        content.classList.remove('view-enter');
        void content.offsetWidth;
        content.classList.add('view-enter');
      }
      await renderView();
    }
  },

  async renderLeaderboardPlaceholder() {
    await LeaderboardView.render();
  },

  async onAuthenticated(user) {
    this.currentUser = user;
    document.body.classList.remove('auth-locked');
    this.updateUserBadge(user);
    this.navigateFromHash();
    this.maybePromptFreeTrial(user);
  },

  maybePromptFreeTrial(user) {
    if (!user || user.isAdmin || (user.license && user.license.active)) return;
    if (sessionStorage.getItem('sc_trial_dismissed') === '1') return;
    if (sessionStorage.getItem('sc_trial_toasted') === '1') {
      this.showTrialSideToast();
      return;
    }

    setTimeout(() => {
      if (this.currentUser?.license?.active) return;
      Modal.open({
        title: 'Claim 12H Free Trial',
        bodyHtml: `
          <p style="font-size:0.88rem;color:var(--text-muted);line-height:1.55;">
            Your account does not have an active license yet. Activate your <b>12-hour free trial</b> with 1 bot slot to test securing, webmail, and Discord bot automation.
          </p>
        `,
        footerHtml: `
          <button type="button" class="btn btn-secondary" onclick="App.dismissTrialPopupToToast()">Maybe later</button>
          <button type="button" class="btn btn-primary" onclick="LicenseView.claimTrial()">Claim 12H free trial</button>
        `
      });
      const closeBtn = document.querySelector('#global-modal-container .modal-close');
      if (closeBtn) {
        closeBtn.onclick = () => App.dismissTrialPopupToToast();
      }
      const backdrop = document.getElementById('global-modal-backdrop');
      if (backdrop) {
        backdrop.onclick = (e) => {
          if (e.target === backdrop) App.dismissTrialPopupToToast();
        };
      }
    }, 350);
  },

  dismissTrialPopupToToast() {
    Modal.close();
    sessionStorage.setItem('sc_trial_toasted', '1');
    this.showTrialSideToast();
  },

  showTrialSideToast() {
    if (document.getElementById('sc-trial-toast')) return;
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.id = 'sc-trial-toast';
    toast.className = 'toast info open';
    toast.innerHTML = `
      <div style="flex:1;min-width:0;">
        <div style="font-weight:600;font-size:0.86rem;color:var(--text-main);">12H free trial available</div>
        <div style="font-size:0.76rem;color:var(--text-muted);margin-top:2px;">Activate 1 free bot slot for 12 hours.</div>
        <div style="margin-top:8px;">
          <button type="button" class="btn btn-primary btn-sm" onclick="LicenseView.claimTrial()">Claim trial</button>
        </div>
      </div>
      <button type="button" aria-label="Close notification" style="background:none;border:none;color:var(--text-muted);cursor:pointer;font-size:1.1rem;line-height:1;padding:2px 4px;" onclick="App.closeTrialSideToast()">&times;</button>
    `;
    container.appendChild(toast);
  },

  closeTrialSideToast() {
    sessionStorage.setItem('sc_trial_dismissed', '1');
    document.getElementById('sc-trial-toast')?.remove();
  },

  handleUnauthorized() {
    this.currentUser = null;
    if (window.location.pathname.startsWith('/dashboard')) {
      window.location.replace('/landing?login=1');
      return;
    }
    document.body.classList.add('auth-locked');
    document.title = 'secured.cat | Sign in';
    if (typeof AuthView !== 'undefined') {
      AuthView.render();
    }
  },

  async logout() {
    try {
      await API.logout();
    } catch (_) {}
    this.handleUnauthorized();
    Toasts.info('Signed out.');
  },

  _formatLicenseDuration(user) {
    const lic = user?.license;
    if (!lic || !lic.active) return 'No license';
    if (!lic.expiry) return 'Active license';
    const msLeft = Number(lic.expiry) - Date.now();
    if (!Number.isFinite(msLeft) || msLeft <= 0) return 'No license';
    const dayMs = 24 * 60 * 60 * 1000;
    if (msLeft >= dayMs) {
      const days = Math.ceil(msLeft / dayMs);
      return `${days} Day${days === 1 ? '' : 's'} left`;
    }
    const hours = Math.max(1, Math.ceil(msLeft / (60 * 60 * 1000)));
    return `${hours} Hour${hours === 1 ? '' : 's'} left`;
  },

  updateUserBadge(user) {
    this.currentUser = user;
    const avatarEl = document.getElementById('rail-avatar-initials');
    if (avatarEl) {
      if (user?.discordId && user?.discordAvatar) {
        const avUrl = `https://cdn.discordapp.com/avatars/${encodeURIComponent(user.discordId)}/${encodeURIComponent(user.discordAvatar)}.png?size=64`;
        avatarEl.innerHTML = `<img src="${avUrl}" alt="" width="34" height="34" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;display:block;">`;
      } else {
        const letter = (user?.username || user?.discordUsername || 'U')[0].toUpperCase();
        avatarEl.textContent = letter;
      }
    }

    const idEl = document.getElementById('sidebar-user-id');
    const licEl = document.getElementById('sidebar-user-license');

    if (idEl) {
      idEl.textContent = user ? (user.username || user.discordUsername || user.id || 'User') : 'User';
    }
    if (licEl) {
      licEl.textContent = this._formatLicenseDuration(user);
      licEl.classList.toggle('is-active', Boolean(user?.license?.active));
    }
  },

  openUserSwitchModal() {
    const bodyHtml = `
      <div class="form-group">
        <label class="form-label">Discord User ID</label>
        <input type="text" id="switch-user-id" class="form-input" value="${API.currentUserId}" placeholder="Enter Discord ID" />
      </div>
      <div style="text-align:center;color:var(--text-dim);font-size:0.8rem;margin:10px 0;">— OR —</div>
      <div class="form-group">
        <label class="form-label">License Key</label>
        <input type="text" id="switch-license-key" class="form-input" placeholder="Exo-xxxx-xxxx-xxxx" />
      </div>
      <p style="font-size:0.75rem;color:var(--text-dim);margin-top:6px;">
        Owner ID: <code>1456875723494002908</code> (grants instant full admin privileges).
      </p>
    `;

    Modal.open({
      title: 'Switch User Session / Login',
      bodyHtml,
      footerHtml: `
        <button class="btn btn-secondary" onclick="Modal.close()">Cancel</button>
        <button class="btn btn-primary" onclick="App.submitUserSwitch()">Switch Session</button>
      `
    });
  },

  async submitUserSwitch() {
    const userId = document.getElementById('switch-user-id').value.trim();
    const licenseKey = document.getElementById('switch-license-key').value.trim();

    try {
      const user = await API.switchSession(userId, licenseKey);
      this.updateUserBadge(user);
      Modal.close();
      this.navigate(this.currentView);
    } catch (err) {
      // error handled by switchSession toast
    }
  },

  hideBootLoader() {
    const el = document.getElementById('sc-boot-loader');
    if (el) el.classList.add('is-done');
  },

  startNavProgress() {
    const bar = document.getElementById('sc-nav-progress');
    if (!bar) return;
    bar.classList.remove('is-finishing');
    bar.classList.add('is-loading');
  },

  finishNavProgress() {
    const bar = document.getElementById('sc-nav-progress');
    if (!bar) return;
    bar.classList.remove('is-loading');
    bar.classList.add('is-finishing');
    setTimeout(() => {
      bar.classList.remove('is-finishing');
    }, 240);
  },

  // Orbital Inline Loader (preserves waveDots API)
  waveDots(label = '', size = '') {
    const sizeClass = size === 'lg' ? 'is-lg' : '';
    return `
      <div class="sc-orbital-inline ${sizeClass}" role="status" aria-label="Loading">
        <span class="sc-orbital-spin" aria-hidden="true"></span>
        ${label ? `<span>${label}</span>` : ''}
      </div>
    `;
  },

  // Shape-matched structural skeletons
  skeleton(variant = 'cards', count = 3) {
    if (variant === 'overview') {
      return `
        <div class="sc-page sc-skel-stack" aria-busy="true" aria-label="Loading overview">
          <div class="sc-skel sc-skel-hero"></div>
          <div class="sc-skel-kpi-row">
            ${Array.from({ length: 5 }, () => '<div class="sc-skel sc-skel-kpi"></div>').join('')}
          </div>
          <div class="sc-skel-split">
            <div class="sc-skel sc-skel-panel"></div>
            <div class="sc-skel sc-skel-panel"></div>
          </div>
          <div class="sc-skel-fleet-grid">
            ${Array.from({ length: 3 }, () => '<div class="sc-skel sc-skel-card"></div>').join('')}
          </div>
        </div>
      `;
    }
    if (variant === 'fleet') {
      return `
        <div class="sc-skel-stack" aria-busy="true" aria-label="Loading bots">
          <div class="sc-skel sc-skel-row" style="height:56px;"></div>
          <div class="sc-skel-fleet-grid">
            ${Array.from({ length: count || 3 }, () => '<div class="sc-skel sc-skel-card"></div>').join('')}
          </div>
        </div>
      `;
    }
    if (variant === 'workspace') {
      return `
        <div class="sc-skel-stack" aria-busy="true" aria-label="Loading bot workspace">
          <div class="sc-skel sc-skel-hero" style="height:152px;"></div>
          <div class="sc-skel-fleet-grid">
            ${Array.from({ length: 6 }, () => '<div class="sc-skel sc-skel-kpi" style="height:64px;"></div>').join('')}
          </div>
        </div>
      `;
    }
    if (variant === 'table') {
      return `
        <div class="sc-skel-stack" aria-busy="true" aria-label="Loading table">
          ${Array.from({ length: count || 4 }, () => '<div class="sc-skel sc-skel-row"></div>').join('')}
        </div>
      `;
    }
    return `
      <div class="sc-skel-fleet-grid" aria-busy="true" aria-label="Loading">
        ${Array.from({ length: count || 3 }, () => '<div class="sc-skel sc-skel-card"></div>').join('')}
      </div>
    `;
  },

  // Charles UX Async Button helper
  buttonLoading(btn, text = 'Processing...') {
    if (!btn) return;
    btn.disabled = true;
    btn.dataset.origHtml = btn.innerHTML;
    btn.innerHTML = `
      <span class="btn-loading-content">
        <span class="wave-dots wave-dots-sm">
          <span></span><span></span><span></span>
        </span>
        <span>${text}</span>
      </span>
    `;
  },

  buttonReset(btn) {
    if (!btn) return;
    btn.disabled = false;
    if (btn.dataset.origHtml) {
      btn.innerHTML = btn.dataset.origHtml;
      delete btn.dataset.origHtml;
    }
  },

  // Desktop Collapsible Sidebar
  toggleSidebarCollapse() {
    if (window.innerWidth <= 767) {
      document.body.classList.toggle('mobile-sidebar-open');
      return;
    }
    const sidebar = document.getElementById('main-sidebar');
    if (!sidebar) return;
    const isCollapsed = sidebar.classList.toggle('collapsed');
    document.body.classList.toggle('sidebar-collapsed', isCollapsed);
    localStorage.setItem('sidebar_collapsed', isCollapsed ? 'true' : 'false');
  },

  closeMobileSidebar() {
    document.body.classList.remove('mobile-sidebar-open');
  },

  // Dynamic Sidebar Nav Filter
  filterNav(rawQuery) {
    const q = (rawQuery || '').toLowerCase().trim();
    const navItems = document.querySelectorAll('.nav-item');
    const sections = document.querySelectorAll('.nav-section');

    if (!q) {
      navItems.forEach(el => el.style.display = 'flex');
      sections.forEach(sec => sec.style.display = 'block');
      return;
    }

    navItems.forEach(el => {
      const text = el.textContent.toLowerCase();
      const match = text.includes(q);
      el.style.display = match ? 'flex' : 'none';
    });

    // Hide section titles if all items in section are hidden
    sections.forEach(sec => {
      const visibleChildren = sec.querySelectorAll('.nav-item[style*="display: flex"]');
      sec.style.display = visibleChildren.length > 0 ? 'block' : 'none';
    });
  },

  toggleMobileMenu() {
    const drawer = document.getElementById('mobile-nav-drawer');
    const btn = document.getElementById('mobile-menu-toggle');
    if (!drawer) return;
    const isHidden = drawer.hasAttribute('hidden');
    if (isHidden) {
      drawer.removeAttribute('hidden');
      if (btn) btn.setAttribute('aria-expanded', 'true');
    } else {
      drawer.setAttribute('hidden', '');
      if (btn) btn.setAttribute('aria-expanded', 'false');
    }
  },

  // Mobile "More Tools" Bottom Drawer
  toggleMobileMore() {
    this.toggleMobileMenu();
  },

  openMobileMore() {
    const drawer = document.getElementById('mobile-nav-drawer');
    const btn = document.getElementById('mobile-menu-toggle');
    if (drawer) drawer.removeAttribute('hidden');
    if (btn) btn.setAttribute('aria-expanded', 'true');
  },

  closeMobileMore() {
    const drawer = document.getElementById('mobile-nav-drawer');
    const btn = document.getElementById('mobile-menu-toggle');
    if (drawer) drawer.setAttribute('hidden', '');
    if (btn) btn.setAttribute('aria-expanded', 'false');
    const backdrop = document.getElementById('mobile-more-backdrop');
    if (backdrop && backdrop.classList.contains('open')) {
      backdrop.classList.remove('open');
      document.body.style.overflow = '';
    }
  }
};

window.App = App;
window.addEventListener('DOMContentLoaded', () => App.init());
