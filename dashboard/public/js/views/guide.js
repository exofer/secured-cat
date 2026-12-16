// User Guide & Help Center View Module (synced with Discord bot /guide panels)
const GuideView = {
  _activeCat: 'all',
  _query: '',

  _sections() {
    return [
      {
        id: 'getting-started',
        cat: 'getting-started',
        icon: 'rocket',
        badge: 'Start Here',
        title: 'Quick Start & First-Time Setup',
        summary: 'Get your secured.cat bot and web dashboard running in under 3 minutes.',
        steps: [
          {
            title: '1. Activate your License & Link Discord',
            body: 'Redeem your license key via <code>/redeem</code> in Discord or in the <b>Purchase</b> tab. Use <code>/link</code> in Discord to connect your Discord ID with your dashboard account so your bots, accounts, and config stay synced.'
          },
          {
            title: '2. Create a Bot Slot & Set Prefix',
            body: 'Open <b>Bot Fleet</b> (or run <code>/bots</code> in Discord) and add your Discord bot token. Set your command prefix (default: <code>cat</code>) and activity status, then start your bot.'
          },
          {
            title: '3. Customize Your Securing & Phisher Setup',
            body: 'Configure your default domain, auto-securing toggles, and Discord verification embeds/buttons inside <b>Securing Studio</b> and <b>Discord UI Designer</b>.'
          }
        ],
        action: { label: 'Open Bot Fleet', view: 'bots' }
      },
      {
        id: 'securing-methods',
        cat: 'securing',
        icon: 'shield-check',
        badge: 'Core',
        title: 'How to Secure an Account',
        summary: 'Use Securing Studio or /secure in Discord to secure accounts with 6 supported methods.',
        steps: [
          {
            title: 'OTP / Recovery Code / Zyger (TOTP)',
            body: 'Open <b>Accounts → Securing</b> (or run <code>/secure</code>), pick your method (OTP Code, 25-character Recovery Code, or Zyger password + secret key), and submit. Your configured modules (Primary Email swap, Password, 2FA, Minecraft IGN, OAuth removal, Sign-out) run automatically.'
          },
          {
            title: 'Bulk Securing (Bulk Rec / Bulk OTP)',
            body: 'Paste <code>email:code</code> or <code>email:code:mcign</code> lines (one per line) into Bulk Rec or Bulk OTP to queue multiple accounts cleanly. Use rotating proxies in <b>Tools → Proxies</b> to avoid Microsoft rate limits.'
          },
          {
            title: 'Auto Quarantine & Security Modules',
            body: 'Enable <b>Auto Quarantine</b> in Securing Studio to automatically isolate high-value accounts (rare capes or high Skyblock networth). Keep your 25-character recovery codes backed up safely.'
          }
        ],
        action: { label: 'Open Securing Studio', view: 'secure' }
      },
      {
        id: 'login-msauth',
        cat: 'login',
        icon: 'key',
        badge: 'Login',
        title: 'Login with MSAAUTH Cookie',
        summary: 'Sign in directly to a Microsoft account in your browser using an MSAAUTH session cookie.',
        steps: [
          {
            title: 'Step 1 — Open Microsoft Login',
            body: 'Navigate to <code>https://login.live.com</code> in your browser.'
          },
          {
            title: 'Step 2 — Open Browser DevTools Console',
            body: 'Press <code>Ctrl + Shift + I</code> (or <code>Cmd + Option + I</code> on Mac) and switch to the <b>Console</b> tab.'
          },
          {
            title: 'Step 3 — Inject the Cookie & Refresh',
            body: 'Replace <code>place_the_cookie_here</code> with your MSAAUTH cookie value, run the snippet below, then reload the page:'
          }
        ],
        code: `let cookie = "place_the_cookie_here";\ndocument.cookie = "__Host-MSAAUTH=" + cookie + "; secure=true; path=/;";`,
        action: { label: 'Open Accounts Vault', view: 'accounts' }
      },
      {
        id: 'login-ssid',
        cat: 'login',
        icon: 'globe',
        badge: 'Login',
        title: 'Login with Minecraft SSID (24h Token)',
        summary: 'An SSID (Session ID) is a temporary Minecraft authentication token valid for up to 24 hours.',
        steps: [
          {
            title: 'Generate or Inspect an SSID',
            body: 'Run <code>/getssid</code> in Discord or open an account in <b>Accounts</b> to copy its live SSID. You can decode token expiry, skin, capes, and ban status in <b>Tools → SSID Checker</b>.'
          },
          {
            title: 'Join Servers via 1.8.9 Forge',
            body: 'Place <code>SchubiAuthV2.jar</code> (available via <code>/guide → Login (SSID)</code> in Discord) into your 1.8.9 Forge <code>mods</code> folder and paste your SSID to log in.'
          }
        ],
        action: { label: 'Open SSID Checker', view: 'tools' }
      },
      {
        id: 'login-secret-key',
        cat: 'login',
        icon: 'lock',
        badge: 'Login',
        title: 'Login with Secret Key (2FA TOTP)',
        summary: 'Use an account’s Base32 secret key (e.g. iezp fav6 t6ga gjsu) to generate 6-digit Microsoft 2FA codes.',
        steps: [
          {
            title: 'Generate a 6-Digit OTP',
            body: 'Use <code>/authcode</code> in Discord, click the <b>2FA</b> button on any secured account embed, or use the TOTP tool in <b>Tools</b>.'
          },
          {
            title: 'Complete Microsoft Sign-In',
            body: 'Go to <code>https://login.live.com</code>, enter the primary email and password, and paste the generated 6-digit code when prompted.'
          }
        ],
        action: { label: 'Open Tools', view: 'tools' }
      },
      {
        id: 'emails-domains',
        cat: 'emails',
        icon: 'mails',
        badge: 'Webmail',
        title: 'Email & Domain Handling',
        summary: 'Receive verification codes and manage custom addresses on your configured domain.',
        steps: [
          {
            title: 'Webmail Center & Auto-OTP',
            body: 'Open <b>Mails</b> in the dashboard to watch incoming emails live with automatic OTP detection and 1-click code copy.'
          },
          {
            title: 'Discord Mail Commands',
            body: '<code>/mail inbox</code> shows an inbox, <code>/mail register</code> reserves a unique email address on your domain just for you, and <code>/mail list</code> views all your saved and registered addresses.'
          }
        ],
        action: { label: 'Open Webmail', view: 'emails' }
      },
      {
        id: 'claiming-users',
        cat: 'claiming',
        icon: 'accounts',
        badge: 'Team',
        title: 'Claiming Modes, Permissions & Auto-Split',
        summary: 'Control how team members or hitters claim secured accounts and split hits automatically.',
        steps: [
          {
            title: 'Claiming Modes (/settings or Bot Config)',
            body: '<b>Full:</b> Users receive the full account credentials after claiming.<br><b>SSID:</b> Users only receive the 24-hour Minecraft SSID.<br><b>Disabled:</b> Claiming is turned off.'
          },
          {
            title: 'Auto-Split Example',
            body: 'If Claiming Type is <b>Full</b>, Split is <b>1/3</b>, and Rest Split is <b>SSID</b>: out of every 3 accounts claimed by that user, 1 grants the full account and the other 2 grant the SSID automatically.'
          },
          {
            title: 'User Permissions',
            body: 'Add users via <code>/users</code> (or Discord Designer → Claim Config) and toggle their permissions using the interactive selector.'
          }
        ],
        action: { label: 'Open Discord Designer', view: 'builder' }
      },
      {
        id: 'troubleshooting',
        cat: 'troubleshooting',
        icon: 'alert-triangle',
        badge: 'Fix',
        title: 'Troubleshooting: "Login: Null" & Config Safety',
        summary: 'Common fixes for Minecraft multiplayer errors and keeping your bot configuration safe.',
        steps: [
          {
            title: 'Fixing "Login: Null" When Joining Servers',
            body: 'Multiplayer is disabled in Xbox privacy settings. Sign in to the Microsoft account, open Xbox Online Safety settings (<code>zyger.net/multiplayer</code> or Xbox Privacy &amp; Online Safety → Xbox and Windows 10 Online Safety), and enable <b>"You can join multiplayer games"</b>.'
          },
          {
            title: 'Config Backup & Security (/config show & /config load)',
            body: 'Never share your exported config file with anyone — it contains sensitive bot settings. Use <code>/config show</code> to save a personal backup and <code>/config load</code> to restore a valid config.'
          },
          {
            title: 'Customizing Bot Responses',
            body: 'Edit embeds, buttons, modals, and presets in <b>Discord UI Designer</b> (or via <code>/bots</code> in Discord) — changes sync directly with your running bots.'
          }
        ],
        action: { label: 'Open Settings', view: 'settings' }
      }
    ];
  },

  render() {
    const container = document.getElementById('sc-help-pane') || document.getElementById('view-content');
    if (!container) return;
    this.renderInto(container);
  },

  renderInto(container) {
    if (!container) return;

    const cats = [
      { id: 'all', label: 'All Topics' },
      { id: 'getting-started', label: 'Getting Started' },
      { id: 'securing', label: 'Securing' },
      { id: 'login', label: 'Login Methods' },
      { id: 'emails', label: 'Webmail' },
      { id: 'claiming', label: 'Claiming & Team' },
      { id: 'troubleshooting', label: 'Troubleshooting' }
    ];

    const q = this._query.trim().toLowerCase();
    const sections = this._sections().filter(s => {
      if (this._activeCat !== 'all' && s.cat !== this._activeCat) return false;
      if (!q) return true;
      const hay = `${s.title} ${s.summary} ${s.steps.map(st => st.title + ' ' + st.body).join(' ')} ${s.code || ''}`.toLowerCase();
      return hay.includes(q);
    });

    container.innerHTML = `
      <div class="sc-guide-shell">
        <div class="sc-card sc-guide-hero">
          <div class="sc-guide-hero-top">
            <div>
              <div class="sc-micro-label">USER GUIDE &amp; HELP CENTER</div>
              <h2 class="sc-panel-title" style="margin:4px 0 6px;font-size:1.3rem;">Everything you need to run secured.cat</h2>
              <p class="sc-docs-copy" style="margin:0;">Step-by-step guides for securing, logging in with MSAUTH / SSID / 2FA, claiming splits, webmail, and troubleshooting — synced with <code>/guide</code> in Discord.</p>
            </div>
            <div class="sc-guide-search-wrap">
              <svg class="sc-ic" width="16" height="16" aria-hidden="true"><use href="/assets/icons/sprite.svg#search"/></svg>
              <input id="guide-search-input" type="search" class="form-control sc-guide-search" placeholder="Search guides, /commands, errors…" value="${this._escapeAttr(this._query)}" oninput="GuideView.setQuery(this.value)">
            </div>
          </div>

          <div class="sc-guide-cats" role="tablist" aria-label="Guide categories">
            ${cats.map(c => `
              <button type="button" role="tab" aria-selected="${this._activeCat === c.id}" class="sc-guide-cat-btn ${this._activeCat === c.id ? 'is-active' : ''}" onclick="GuideView.setCat('${c.id}')">${c.label}</button>
            `).join('')}
          </div>
        </div>

        ${sections.length ? `
          <div class="sc-guide-grid">
            ${sections.map(s => `
              <article class="sc-card sc-guide-card">
                <div class="sc-guide-card-head">
                  <div class="sc-guide-card-title-row">
                    <span class="sc-guide-icon-box">
                      <svg class="sc-ic" width="18" height="18" data-icon-state="active" aria-hidden="true"><use href="/assets/icons/sprite.svg#${s.icon}"/></svg>
                    </span>
                    <div>
                      <h3 style="margin:0;font-size:1.02rem;font-weight:700;color:var(--text-main);">${s.title}</h3>
                      <p class="sc-docs-copy" style="margin:3px 0 0;">${s.summary}</p>
                    </div>
                  </div>
                  <span class="badge-tag info">${s.badge}</span>
                </div>

                <div class="sc-guide-steps">
                  ${s.steps.map(st => `
                    <div class="sc-guide-step">
                      <div class="sc-guide-step-title">${st.title}</div>
                      <div class="sc-guide-step-body">${st.body}</div>
                    </div>
                  `).join('')}
                </div>

                ${s.code ? `
                  <div class="sc-docs-code-block" style="margin-top:4px;">
                    <div class="sc-docs-code-bar">
                      <span class="sc-micro-label">CONSOLE SNIPPET</span>
                      <button type="button" class="sc-docs-copy-btn" onclick="GuideView.copySnippet('${s.id}', this)">Copy</button>
                    </div>
                    <pre id="guide-code-${s.id}" class="sc-docs-code">${this._escapeHtml(s.code)}</pre>
                  </div>
                ` : ''}

                ${s.action ? `
                  <div class="sc-guide-card-foot">
                    <button type="button" class="btn btn-secondary btn-sm" onclick="App.navigate('${s.action.view}')">${s.action.label} →</button>
                  </div>
                ` : ''}
              </article>
            `).join('')}
          </div>
        ` : `
          <div class="sc-card" style="padding:40px 24px;text-align:center;">
            <p class="sc-docs-copy" style="margin:0 0 12px;">No guide topics matched "<b>${this._escapeHtml(this._query)}</b>".</p>
            <button type="button" class="btn btn-secondary btn-sm" onclick="GuideView.resetFilters()">Reset Search</button>
          </div>
        `}
      </div>
    `;
  },

  setCat(cat) {
    this._activeCat = cat;
    this.render();
  },

  setQuery(q) {
    this._query = q || '';
    const cursorPos = document.getElementById('guide-search-input')?.selectionStart;
    this.render();
    const input = document.getElementById('guide-search-input');
    if (input) {
      input.focus();
      if (typeof cursorPos === 'number') input.setSelectionRange(cursorPos, cursorPos);
    }
  },

  resetFilters() {
    this._activeCat = 'all';
    this._query = '';
    this.render();
  },

  copySnippet(id, btn) {
    const el = document.getElementById(`guide-code-${id}`);
    if (!el) return;
    navigator.clipboard.writeText(el.textContent).then(() => {
      if (btn) {
        const orig = btn.textContent;
        btn.textContent = 'Copied';
        setTimeout(() => { btn.textContent = orig; }, 1500);
      }
      if (typeof App !== 'undefined' && App.toast) App.toast('Snippet copied to clipboard', 'success');
    });
  },

  _escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  },

  _escapeAttr(s) {
    return this._escapeHtml(s).replace(/"/g, '&quot;');
  }
};

window.GuideView = GuideView;
