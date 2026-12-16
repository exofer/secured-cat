// Securing Studio View Module — 3-Step Guided Wizard + Bulk + Rules
const SecureView = {
  activeTab: 'wizard',
  wizardStep: 1,
  method: 'otp',
  bulkMode: false,
  _config: null,
  _pollTimer: null,
  _activeUid: null,
  _jobState: null,
  _otpProofs: [],

  _esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  async render() {
    this._stopPolling();
    const container = document.getElementById('view-content');
    if (!container) return;

    try {
      const res = await API.get('/api/secure/config');
      if (res.success && res.config) this._config = res.config;
    } catch (_) {}

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <span class="card-title"><svg class="sc-ic" width="18" height="18" aria-hidden="true"><use href="/assets/icons/sprite.svg#lock"/></svg> Account Securing Studio</span>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-secondary btn-sm" onclick="App.navigate('guide')">
              <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#book"/></svg> Setup guide
            </button>
            <span class="badge-tag info">Live Pipeline</span>
          </div>
        </div>

        <!-- Top-Level Mode Tabs -->
        <div class="tabs-header" style="margin-top:14px;">
          <button class="tab-btn ${this.activeTab === 'wizard' ? 'active' : ''}" id="sec-tab-btn-wizard" onclick="SecureView.switchTab('wizard')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#shield-check"/></svg> Securing Wizard
          </button>
          <button class="tab-btn ${this.activeTab === 'rules' ? 'active' : ''}" id="sec-tab-btn-rules" onclick="SecureView.switchTab('rules')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#slider-horizontal"/></svg> Securing Rules &amp; Profile
          </button>
          <button class="tab-btn ${this.activeTab === 'operations' ? 'active' : ''}" id="sec-tab-btn-operations" onclick="SecureView.switchTab('operations')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#feed"/></svg> Operations (Live Queue)
          </button>
        </div>

        <div class="card-body">
          <!-- MODE 1: 3-STEP SECURING WIZARD -->
          <div id="sec-tab-content-wizard" style="display:${this.activeTab === 'wizard' ? 'block' : 'none'};">
            ${this._renderWizard()}
          </div>

          <!-- MODE 4: RULES & PROFILE SETTINGS -->
          <div id="sec-tab-content-rules" style="display:${this.activeTab === 'rules' ? 'block' : 'none'};">
            <div id="rules-settings-container">${App.waveDots('Loading rules & profiles...', 'lg')}</div>
          </div>

          <!-- MODE 5: OPERATIONS (LIVE QUEUE) -->
          <div id="sec-tab-content-operations" style="display:${this.activeTab === 'operations' ? 'block' : 'none'};">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;">
              <span style="font-size:0.85rem;color:var(--text-muted);">Active and recent securing pipeline jobs.</span>
              <button type="button" class="btn btn-secondary btn-sm" onclick="SecureView.loadOperationsQueue()">Refresh Queue</button>
            </div>
            <div id="operations-queue-container">${App.waveDots('Loading live queue...', 'md')}</div>
          </div>
        </div>
      </div>
    `;

    if (this.activeTab === 'rules') this.loadRulesSettings();
    if (this.activeTab === 'operations') this.loadOperationsQueue();
  },

  _renderWizard() {
    const steps = [
      { n: 1, label: 'Method & Credentials' },
      { n: 2, label: 'Live Securing' },
      { n: 3, label: 'Secured Summary' }
    ];

    const stepperHtml = `
      <div class="sc-wizard-stepper" aria-label="Securing steps">
        ${steps.map(s => {
          const stateClass = this.wizardStep === s.n ? 'is-active' : (this.wizardStep > s.n ? 'is-done' : '');
          return `
            <div class="sc-wizard-step ${stateClass}">
              <span class="sc-wizard-num">${this.wizardStep > s.n ? '✓' : s.n}</span>
              <span class="sc-wizard-label">${s.label}</span>
            </div>
          `;
        }).join('')}
      </div>
    `;

    if (this.wizardStep === 1) return stepperHtml + this._renderStep1();
    if (this.wizardStep === 2) return stepperHtml + this._renderStep2();
    return stepperHtml + this._renderStep3();
  },

  _renderStep1() {
    const methods = [
      { id: 'otp', title: 'OTP Code', sub: 'Single or bulk OTP securing', icon: 'sms' },
      { id: 'rec', title: 'Recovery Code', sub: 'Single or bulk 25-char recovery', icon: 'key' },
      { id: 'zyger', title: 'Zyger (TOTP)', sub: 'Password + Base32 2FA secret', icon: 'lock' }
    ];

    const canBulk = this.method === 'otp' || this.method === 'rec';
    const isBulk = canBulk && this.bulkMode;

    return `
      <div class="sc-wizard-panel">
        <div class="sc-method-grid" role="radiogroup" aria-label="Securing method">
          ${methods.map(m => `
            <button type="button" class="sc-method-card ${this.method === m.id ? 'is-selected' : ''}" onclick="SecureView.setMethod('${m.id}')">
              <span class="sc-method-ic"><svg class="sc-ic" width="18" height="18" aria-hidden="true"><use href="/assets/icons/sprite.svg#${m.icon}"/></svg></span>
              <span class="sc-method-copy">
                <span class="sc-method-title">${m.title}</span>
                <span class="sc-method-sub">${m.sub}</span>
              </span>
            </button>
          `).join('')}
        </div>

        ${canBulk ? `
          <div class="sc-pill-group" style="margin-top:14px;">
            <button type="button" class="sc-pill-opt ${!this.bulkMode ? 'is-selected' : ''}" onclick="SecureView.bulkMode=false;document.getElementById('sec-tab-content-wizard').innerHTML=SecureView._renderWizard();">Single account</button>
            <button type="button" class="sc-pill-opt ${this.bulkMode ? 'is-selected' : ''}" onclick="SecureView.bulkMode=true;document.getElementById('sec-tab-content-wizard').innerHTML=SecureView._renderWizard();">Bulk (${this.method === 'otp' ? 'OTP' : 'Recovery'})</button>
          </div>
        ` : ''}

        ${isBulk ? (this.method === 'rec' ? `
          <div style="max-width:750px;margin-top:16px;">
            <p style="font-size:0.85rem;color:var(--text-muted);margin-bottom:12px;">
              Paste multiple accounts in format: <code>email:recoverycode</code> or <code>email:recoverycode:new_ign</code> (one per line).
            </p>
            <div class="form-group">
              <textarea id="bulk-rec-input" class="form-textarea" style="height:150px;" placeholder="acc1@outlook.com:XXXXX-XXXXX-XXXXX-XXXXX-XXXXX&#10;acc2@outlook.com:YYYYY-YYYYY-YYYYY-YYYYY-YYYYY:CustomName"></textarea>
            </div>
            <button type="button" class="btn btn-primary" onclick="SecureView.submitBulkRec()">
              <svg class="sc-ic" width="16" height="16" aria-hidden="true"><use href="/assets/icons/sprite.svg#play"/></svg> Run bulk recovery
            </button>
            <div id="bulk-rec-results" style="margin-top:20px;display:none;">
              <h4 style="font-size:0.95rem;margin-bottom:10px;">Execution progress</h4>
              <div class="table-wrapper">
                <table>
                  <thead><tr><th>Email</th><th>Status</th><th>UID</th><th>Details</th></tr></thead>
                  <tbody id="bulk-rec-table-body"></tbody>
                </table>
              </div>
            </div>
          </div>
        ` : `
          <div style="max-width:750px;margin-top:16px;">
            <p style="font-size:0.85rem;color:var(--text-muted);margin-bottom:12px;">
              Paste multiple accounts in format: <code>email:otp</code> or <code>email:otp:new_ign</code> (one per line).
            </p>
            <div class="form-group">
              <textarea id="bulk-otp-input" class="form-textarea" style="height:150px;" placeholder="acc1@outlook.com:524183&#10;acc2@outlook.com:918472:NewIGN"></textarea>
            </div>
            <button type="button" class="btn btn-primary" onclick="SecureView.submitBulkOtp()">
              <svg class="sc-ic" width="16" height="16" aria-hidden="true"><use href="/assets/icons/sprite.svg#play"/></svg> Run bulk OTP
            </button>
            <div id="bulk-otp-results" style="margin-top:20px;display:none;">
              <h4 style="font-size:0.95rem;margin-bottom:10px;">Execution progress</h4>
              <div class="table-wrapper">
                <table>
                  <thead><tr><th>Email</th><th>Status</th><th>UID</th><th>Details</th></tr></thead>
                  <tbody id="bulk-otp-table-body"></tbody>
                </table>
              </div>
            </div>
          </div>
        `) : `

        <form onsubmit="SecureView.startWizardJob(event)" style="max-width:600px;margin-top:18px;display:flex;flex-direction:column;gap:14px;">
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label">Microsoft Account Email *</label>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <input type="email" id="wiz-email" class="form-input" style="flex:1;min-width:220px;" placeholder="e.g. player@outlook.com" required />
              ${this.method === 'otp' ? `
                <button type="button" id="wiz-send-otp-btn" class="btn btn-secondary" onclick="SecureView.requestOtpForEmail()">
                  <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#paper-plane"/></svg> Send OTP
                </button>
              ` : ''}
            </div>
          </div>

          ${this.method === 'otp' && this._otpProofs.length ? `
            <div class="sc-proofs-box">
              <span class="sc-micro-label">CLICK A PROOF TO SEND OTP</span>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
                ${this._otpProofs.map(p => `<button type="button" class="badge-tag info" style="cursor:pointer;border:1px solid rgba(56,189,248,0.35);" onclick="SecureView.requestOtpForEmail('${this._esc(p.id || p.data || '')}')">Send to ${this._esc(p.display || p.data || p)}</button>`).join('')}
              </div>
            </div>
          ` : ''}

          ${this.method === 'otp' ? `
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">One-Time Verification Code (OTP) *</label>
              <input type="text" id="wiz-otp" class="form-input" style="font-family:var(--font-mono);" placeholder="e.g. 524183 (6-7 digits)" maxlength="8" required />
            </div>
          ` : (this.method === 'rec' ? `
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">25-Character Recovery Code *</label>
              <input type="text" id="wiz-rec" class="form-input" style="font-family:var(--font-mono);" placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX" required />
            </div>
          ` : `
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:12px;">
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label">Current Password *</label>
                <input type="password" id="wiz-pass" class="form-input" placeholder="Microsoft password" required />
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label">2FA Secret Key (Base32) *</label>
                <input type="text" id="wiz-secret" class="form-input" style="font-family:var(--font-mono);" placeholder="JBSWY3DPEHPK3PXP" required />
              </div>
            </div>
          `)}

          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label">New Minecraft Username (Optional)</label>
            <input type="text" id="wiz-ign" class="form-input" placeholder="Leave blank to keep existing IGN" maxlength="16" />
          </div>

          <button type="submit" id="wiz-start-btn" class="btn btn-primary" style="width:100%;">
            <svg class="sc-ic" width="16" height="16" aria-hidden="true"><use href="/assets/icons/sprite.svg#shield-check"/></svg> Start Live Securing
          </button>
        </form>
        `}
      </div>
    `;
  },

  _renderStep2() {
    const j = this._jobState || { status: 'running', stage: 'Initializing…', elapsedMs: 0, liveFields: {} };
    const f = j.liveFields || {};
    const stages = [
      { key: 'auth', label: 'Microsoft Session Authentication', done: Boolean(f.email || f.username || f.cookie || j.elapsedMs > 2500) },
      { key: 'mc', label: 'XBL & Minecraft Profile Detection', done: Boolean(f.username && f.username !== 'No Minecraft Profile') },
      { key: 'sec', label: 'Security Email & Password Rotation', done: Boolean(f.secemail || f.password) },
      { key: 'rec', label: 'Recovery Code & Primary Alias', done: Boolean(f.recoverycode || f.email) },
      { key: 'done', label: 'Vault & Hypixel Stats Sync', done: j.status === 'completed' }
    ];

    const secs = ((j.elapsedMs || 0) / 1000).toFixed(1);
    const isFailed = j.status === 'failed';

    return `
      <div class="sc-wizard-panel">
        <div class="sc-live-header">
          <div>
            <div class="sc-micro-label">${isFailed ? 'SECURING FAILED' : 'SECURING IN PROGRESS'} · UID ${this._esc(this._activeUid || '')}</div>
            <h3 style="margin:4px 0 0;font-size:1.1rem;color:var(--text-main);">${this._esc(isFailed ? (j.error || 'Securing error') : j.stage)}</h3>
          </div>
          <span class="badge-tag ${isFailed ? 'danger' : 'info'}" style="font-family:var(--font-mono);font-variant-numeric:tabular-nums;">${secs}s</span>
        </div>

        <div class="sc-stage-list">
          ${stages.map(st => `
            <div class="sc-stage-row ${st.done ? 'is-done' : ''}">
              <span class="sc-stage-dot">${st.done ? '✓' : '•'}</span>
              <span>${st.label}</span>
            </div>
          `).join('')}
        </div>

        ${Object.keys(f).length ? `
          <div class="sc-live-fields">
            <div class="sc-micro-label" style="margin-bottom:8px;">LIVE DISCOVERED DETAILS</div>
            <div class="sc-info-rows">
              ${f.username ? `<div class="sc-info-row"><span class="sc-info-key">Username</span><code class="sc-cred-val">${this._esc(f.username)}</code></div>` : ''}
              ${f.email ? `<div class="sc-info-row"><span class="sc-info-key">Email</span><code class="sc-cred-val">${this._esc(f.email)}</code></div>` : ''}
              ${f.secemail ? `<div class="sc-info-row"><span class="sc-info-key">Security Email</span><code class="sc-cred-val">${this._esc(f.secemail)}</code></div>` : ''}
              ${f.recoverycode ? `<div class="sc-info-row"><span class="sc-info-key">Recovery Code</span><code class="sc-cred-val is-accent">${this._esc(f.recoverycode)}</code></div>` : ''}
            </div>
          </div>
        ` : ''}

        ${isFailed ? `
          <div style="margin-top:16px;display:flex;gap:10px;">
            <button type="button" class="btn btn-primary" onclick="SecureView.resetWizard()">Back to Step 1</button>
          </div>
        ` : ''}
      </div>
    `;
  },

  _renderStep3() {
    const j = this._jobState || {};
    const acc = j.savedAccount || {};
    const uid = j.uid || this._activeUid || acc.uid;
    const rows = [
      { label: 'Minecraft Username', val: acc.username || 'N/A' },
      { label: 'Minecraft Status', val: acc.ownsmc || 'N/A' },
      { label: 'Capes', val: acc.capes || 'None' },
      { label: 'Primary Email', val: acc.email || 'N/A', accent: true },
      { label: 'Security Email', val: acc.secemail || 'N/A' },
      { label: 'Password', val: acc.password || 'N/A', accent: true },
      { label: 'Recovery Code', val: acc.recoverycode || 'N/A', accent: true },
      { label: '2FA Secret Key', val: acc.secretkey || 'Disabled' }
    ];

    return `
      <div class="sc-wizard-panel">
        <div class="sc-live-header" style="border-color:rgba(52,211,153,0.35);">
          <div>
            <span class="badge-tag success" style="margin-bottom:6px;">${j.partial ? 'PARTIAL RECOVERY' : 'SECURED SUCCESSFULLY'}</span>
            <h3 style="margin:0;font-size:1.15rem;color:var(--text-main);">${this._esc(acc.username || acc.email || uid)}</h3>
            ${j.warning ? `<p style="margin:6px 0 0;font-size:0.82rem;color:#fcd34d;">${this._esc(j.warning)}</p>` : ''}
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-secondary btn-sm" onclick="SecureView.copySummaryCombo()">Copy Combo</button>
            <button type="button" class="btn btn-secondary btn-sm" onclick="SecureView.openShareForUid('${this._esc(uid)}')">Create Share Link</button>
            <button type="button" class="btn btn-primary btn-sm" onclick="App.navigate('account', { uid: '${this._esc(uid)}' })">Open Full Account</button>
          </div>
        </div>

        <div class="sc-info-rows" style="margin-top:14px;">
          ${rows.map(r => `
            <div class="sc-info-row">
              <span class="sc-info-key">${r.label}</span>
              <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                <code class="sc-cred-val ${r.accent ? 'is-accent' : ''}">${this._esc(r.val)}</code>
                ${r.val && r.val !== 'N/A' && r.val !== 'Disabled' && r.val !== 'None' ? `
                  <button type="button" class="sc-docs-copy-btn" data-copy-v="${this._esc(r.val)}" onclick="API.copyText(this.getAttribute('data-copy-v'), '${r.label}')">Copy</button>
                ` : ''}
              </div>
            </div>
          `).join('')}
        </div>

        <div style="margin-top:18px;display:flex;justify-content:flex-end;">
          <button type="button" class="btn btn-secondary" onclick="SecureView.resetWizard()">Secure Another Account</button>
        </div>
      </div>
    `;
  },

  setMethod(m) {
    this.method = m;
    this._otpProofs = [];
    this._refreshWizardDom();
  },

  resetWizard() {
    this._stopPolling();
    this.wizardStep = 1;
    this._activeUid = null;
    this._jobState = null;
    this._otpProofs = [];
    this._refreshWizardDom();
  },

  _refreshWizardDom() {
    const el = document.getElementById('sec-tab-content-wizard');
    if (el) el.innerHTML = this._renderWizard();
  },

  async requestOtpForEmail(securityProof = null) {
    const email = document.getElementById('wiz-email')?.value?.trim();
    if (!email) {
      Toasts.warning('Enter the Microsoft account email first');
      return;
    }
    const btn = document.getElementById('wiz-send-otp-btn');
    if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }
    try {
      const res = await API.post('/api/tools/request-otp', {
        email,
        ...(securityProof ? { securityProof } : {})
      });
      if (res.proofs && res.proofs.length) {
        this._otpProofs = res.proofs;
      }
      if (!res.success) {
        Toasts.error(res.error || res.message || 'Could not send OTP');
        return;
      }
      if (res.requireProofSelection) {
        Toasts.info('Multiple recovery proofs found — click one below to send the OTP');
      } else {
        Toasts.success(res.message || 'OTP code sent! Check the account recovery email.');
      }
      this._refreshWizardDom();
      const emailEl = document.getElementById('wiz-email');
      if (emailEl) emailEl.value = email;
    } catch (err) {
      Toasts.error(err.message || 'Could not send OTP');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Send OTP'; }
    }
  },

  async startWizardJob(e) {
    e.preventDefault();
    const email = document.getElementById('wiz-email')?.value?.trim();
    const mcign = document.getElementById('wiz-ign')?.value?.trim() || null;
    const payload = { method: this.method, email, mcign };

    if (this.method === 'otp') {
      payload.otp = document.getElementById('wiz-otp')?.value?.trim();
    } else if (this.method === 'rec') {
      payload.recoveryCode = document.getElementById('wiz-rec')?.value?.trim();
    } else {
      payload.password = document.getElementById('wiz-pass')?.value?.trim();
      payload.secretKey = document.getElementById('wiz-secret')?.value?.trim();
    }

    const btn = document.getElementById('wiz-start-btn');
    if (btn) { btn.disabled = true; btn.textContent = 'Starting…'; }

    try {
      const res = await API.post('/api/secure/start', payload);
      this._activeUid = res.uid;
      this._jobState = { uid: res.uid, status: 'running', stage: 'Authenticating Microsoft session…', elapsedMs: 0, liveFields: {} };
      this.wizardStep = 2;
      this._refreshWizardDom();
      this._startPolling(res.uid);
    } catch (err) {
      Toasts.error(err.message || 'Failed to start securing');
      if (btn) { btn.disabled = false; btn.textContent = 'Start Live Securing'; }
    }
  },

  _startPolling(uid) {
    this._stopPolling();
    this._pollTimer = setInterval(async () => {
      try {
        const res = await API.get(`/api/secure/status/${encodeURIComponent(uid)}`);
        if (!res.success || !res.data) return;
        this._jobState = res.data;
        if (res.data.status === 'completed') {
          this._stopPolling();
          this.wizardStep = 3;
          Toasts.success(res.data.partial ? 'Account recovered (partial)' : 'Account secured!');
        } else if (res.data.status === 'failed') {
          this._stopPolling();
          Toasts.error(res.data.error || 'Securing failed');
        }
        this._refreshWizardDom();
      } catch (_) {}
    }, 1200);
  },

  _stopPolling() {
    if (this._pollTimer) {
      clearInterval(this._pollTimer);
      this._pollTimer = null;
    }
  },

  copySummaryCombo() {
    const acc = this._jobState?.savedAccount;
    if (!acc) return;
    const combo = `${acc.username || 'Unknown'}:${acc.email || ''}:${acc.password || ''}:${acc.recoverycode || ''}`;
    API.copyText(combo, 'Account Combo');
  },

  openShareForUid(uid) {
    if (typeof AccountDetailView !== 'undefined' && AccountDetailView.openCreateShareModal) {
      AccountDetailView.openCreateShareModal(uid);
    } else {
      App.navigate('account', { uid });
    }
  },

  switchTab(tabId) {
    this.activeTab = tabId;
    ['wizard', 'rules', 'operations'].forEach(t => {
      const btn = document.getElementById(`sec-tab-btn-${t}`);
      const content = document.getElementById(`sec-tab-content-${t}`);
      if (btn && content) {
        if (t === tabId) {
          btn.classList.add('active');
          content.style.display = 'block';
        } else {
          btn.classList.remove('active');
          content.style.display = 'none';
        }
      }
    });

    if (tabId === 'rules') {
      this.loadRulesSettings();
    } else if (tabId === 'operations') {
      this.loadOperationsQueue();
    }
  },

  async loadOperationsQueue() {
    const el = document.getElementById('operations-queue-container');
    if (!el) return;
    try {
      const res = await API.get('/api/secure/jobs');
      const jobs = res.data || [];
      if (!jobs.length) {
        el.innerHTML = `<p class="sc-empty-sub">No active or recent securing jobs in this session.</p>`;
        return;
      }
      el.innerHTML = `<div style="display:flex;flex-direction:column;gap:10px;">${jobs.map(j => {
        const elapsedSec = Math.max(0, Math.floor(((j.finishedAt || Date.now()) - j.startedAt) / 1000));
        const mins = Math.floor(elapsedSec / 60);
        const secs = String(elapsedSec % 60).padStart(2, '0');
        const badge = j.status === 'completed' ? 'success' : (j.status === 'failed' ? 'danger' : 'warning');
        return `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 14px;border-radius:10px;background:rgba(255,255,255,0.025);border:1px solid var(--border-color);">
            <div style="display:flex;flex-direction:column;gap:3px;">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <strong style="font-family:var(--font-mono);font-size:0.86rem;">${this._esc(j.email)}</strong>
                <span class="badge-tag info">Stage: ${this._esc(j.stage)}</span>
              </div>
              <div style="font-size:0.75rem;color:var(--text-dim);font-family:var(--font-mono);">
                Job #${this._esc(j.uid)} · Method: ${this._esc(String(j.method || '').toUpperCase())} · Elapsed: ${mins}m ${secs}s
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="badge-tag ${badge}">${this._esc(j.status)}</span>
              ${j.status === 'completed' ? `<button type="button" class="btn btn-secondary btn-sm" onclick="App.navigate('account',{uid:'${this._esc(j.uid)}'})">Open</button>` : ''}
            </div>
          </div>
        `;
      }).join('')}</div>`;
    } catch (err) {
      el.innerHTML = `<div style="color:var(--danger);">${this._esc(err.message)}</div>`;
    }
  },

  async submitBulkRec() {
    const lines = document.getElementById('bulk-rec-input').value;
    if (!lines.trim()) {
      Toasts.warning('Please enter account entries');
      return;
    }

    const container = document.getElementById('bulk-rec-results');
    const tbody = document.getElementById('bulk-rec-table-body');
    container.style.display = 'block';
    tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;padding:24px;">${App.waveDots('Processing batch with secured.cat...', 'sm')}</td></tr>`;

    try {
      const res = await API.post('/api/secure/bulk-rec', { lines });
      tbody.innerHTML = res.results.map(r => `
        <tr>
          <td style="font-family:var(--font-mono);font-size:0.8rem;">${this._esc(r.email)}</td>
          <td><span class="badge-tag ${r.success ? 'success' : 'danger'}">${r.success ? 'Secured' : 'Failed'}</span></td>
          <td style="font-family:var(--font-mono);font-size:0.75rem;">${this._esc(r.uid || 'N/A')}</td>
          <td style="font-size:0.8rem;color:var(--text-muted);">${this._esc(r.error || 'Saved to accounts')}</td>
        </tr>
      `).join('');
      Toasts.success(`Bulk finished: ${res.successful}/${res.total} accounts secured!`);
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="4" style="color:var(--danger);">${this._esc(err.message)}</td></tr>`;
    }
  },

  async submitBulkOtp() {
    const raw = document.getElementById('bulk-otp-input').value;
    if (!raw.trim()) {
      Toasts.warning('Please enter account entries');
      return;
    }

    const items = raw.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
      const parts = l.split(':');
      return { email: parts[0]?.trim(), otp: parts[1]?.trim(), mcign: parts[2]?.trim() || null };
    });

    const container = document.getElementById('bulk-otp-results');
    const tbody = document.getElementById('bulk-otp-table-body');
    container.style.display = 'block';
    tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;padding:24px;">${App.waveDots('Processing batch with secured.cat...', 'sm')}</td></tr>`;

    try {
      const res = await API.post('/api/secure/bulk-otp', { items });
      tbody.innerHTML = res.results.map(r => `
        <tr>
          <td style="font-family:var(--font-mono);font-size:0.8rem;">${this._esc(r.email)}</td>
          <td><span class="badge-tag ${r.success ? 'success' : 'danger'}">${r.success ? 'Secured' : 'Failed'}</span></td>
          <td style="font-family:var(--font-mono);font-size:0.75rem;">${this._esc(r.uid || 'N/A')}</td>
          <td style="font-size:0.8rem;color:var(--text-muted);">${this._esc(r.error || 'Saved to accounts')}</td>
        </tr>
      `).join('');
      Toasts.success(`Bulk finished: ${res.successful}/${res.total} secured!`);
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="4" style="color:var(--danger);">${this._esc(err.message)}</td></tr>`;
    }
  },

  async loadRulesSettings() {
    const container = document.getElementById('rules-settings-container');
    if (!container) return;

    try {
      const res = await API.get('/api/secure/config');
      const c = res.config;

      container.innerHTML = `
        <form onsubmit="SecureView.saveRules(event)">
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(280px, 1fr));gap:24px;">
            <div>
              <h4 style="font-size:0.95rem;font-weight:600;margin-bottom:14px;color:var(--primary);">
                <svg class="sc-ic" width="16" height="16" aria-hidden="true"><use href="/assets/icons/sprite.svg#settings"/></svg> Security Automations
              </h4>
              <div style="display:flex;flex-direction:column;gap:8px;">
                <label class="form-checkbox-label"><input type="checkbox" id="rule-auto_secure" ${c.auto_secure ? 'checked' : ''} /><span>Auto Secure Account</span></label>
                <label class="form-checkbox-label"><input type="checkbox" id="rule-exploit" ${c.exploit ? 'checked' : ''} /><span>Exploit Fix</span></label>
                <label class="form-checkbox-label"><input type="checkbox" id="rule-signout" ${c.signout ? 'checked' : ''} /><span>Sign Out All Other Sessions</span></label>
                <label class="form-checkbox-label"><input type="checkbox" id="rule-oauthapps" ${c.oauthapps ? 'checked' : ''} /><span>Remove Linked OAuth Apps</span></label>
                <label class="form-checkbox-label"><input type="checkbox" id="rule-removedevices" ${c.removedevices ? 'checked' : ''} /><span>Remove Trusted Devices</span></label>
                <label class="form-checkbox-label"><input type="checkbox" id="rule-changeprimary" ${c.changeprimary ? 'checked' : ''} /><span>Change Primary Email Alias</span></label>
                <label class="form-checkbox-label"><input type="checkbox" id="rule-secureifnomc" ${c.secureifnomc ? 'checked' : ''} /><span>Secure Even If No Minecraft Found</span></label>
                <label class="form-checkbox-label"><input type="checkbox" id="rule-autoquarantine" ${c.autoquarantine ? 'checked' : ''} /><span>Auto Quarantine Account</span></label>
                <label class="form-checkbox-label"><input type="checkbox" id="rule-checkban" ${c.checkban ? 'checked' : ''} /><span>Check Hypixel Ban Status</span></label>
                <label class="form-checkbox-label"><input type="checkbox" id="rule-addzyger" ${c.addzyger ? 'checked' : ''} /><span>Add Zyger TOTP Authenticator</span></label>
                <label class="form-checkbox-label"><input type="checkbox" id="rule-subscribemail" ${c.subscribemail ? 'checked' : ''} /><span>Subscribe Newsletter / Alerts</span></label>
              </div>
            </div>

            <div>
              <h4 style="font-size:0.95rem;font-weight:600;margin-bottom:14px;color:var(--primary);">
                <svg class="sc-ic" width="16" height="16" aria-hidden="true"><use href="/assets/icons/sprite.svg#user-edit"/></svg> Profile Alteration
              </h4>
              <div class="form-group"><label class="form-label">Email Prefix</label><input type="text" id="rule-prefix" class="form-input" value="${this._esc(c.prefix || 'cat')}" placeholder="e.g. cat" /></div>
              <div class="form-group"><label class="form-label">Securing Domain</label><input type="text" id="rule-domain" class="form-input" value="${this._esc(c.domain || '')}" placeholder="Domain from config.json" /></div>
              <div class="form-group"><label class="form-label">Custom Display Name</label><input type="text" id="rule-name" class="form-input" value="${this._esc(c.name || 'Player')}" /></div>
              <div class="form-group"><label class="form-label">Date of Birth (YYYY-MM-DD)</label><input type="text" id="rule-dob" class="form-input" value="${this._esc(c.dob || '2000-01-01')}" /></div>
              <div class="form-group"><label class="form-label">Profile Avatar URL</label><input type="text" id="rule-pfp" class="form-input" value="${this._esc(c.pfp || '')}" /></div>
              <div class="form-group"><label class="form-label">Language Code</label><input type="text" id="rule-language" class="form-input" value="${this._esc(c.language || 'en-US')}" /></div>
            </div>
          </div>

          <div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border-color);display:flex;justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">
              <svg class="sc-ic" width="16" height="16" aria-hidden="true"><use href="/assets/icons/sprite.svg#floppy"/></svg> Save Rules &amp; Profile
            </button>
          </div>
        </form>
      `;
    } catch (err) {
      container.innerHTML = `<div style="color:var(--danger);">${this._esc(err.message)}</div>`;
    }
  },

  async saveRules(e) {
    e.preventDefault();
    const payload = {
      auto_secure: document.getElementById('rule-auto_secure').checked ? 1 : 0,
      exploit: document.getElementById('rule-exploit').checked ? 1 : 0,
      signout: document.getElementById('rule-signout').checked ? 1 : 0,
      oauthapps: document.getElementById('rule-oauthapps').checked ? 1 : 0,
      removedevices: document.getElementById('rule-removedevices').checked ? 1 : 0,
      changeprimary: document.getElementById('rule-changeprimary').checked ? 1 : 0,
      secureifnomc: document.getElementById('rule-secureifnomc').checked ? 1 : 0,
      autoquarantine: document.getElementById('rule-autoquarantine').checked ? 1 : 0,
      checkban: document.getElementById('rule-checkban').checked ? 1 : 0,
      addzyger: document.getElementById('rule-addzyger').checked ? 1 : 0,
      subscribemail: document.getElementById('rule-subscribemail').checked ? 1 : 0,
      prefix: document.getElementById('rule-prefix').value,
      domain: document.getElementById('rule-domain').value,
      name: document.getElementById('rule-name').value,
      dob: document.getElementById('rule-dob').value,
      pfp: document.getElementById('rule-pfp').value,
      language: document.getElementById('rule-language').value
    };

    try {
      const res = await API.post('/api/secure/config', payload);
      if (res.config) this._config = res.config;
      Toasts.success('Securing rules and profile updated!');
    } catch (err) {
      Toasts.error(err.message);
    }
  }
};

window.SecureView = SecureView;
