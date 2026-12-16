// Master Owner Admin Console View Module
const AdminView = {
  activeTab: 'keys',

  async render() {
    const container = document.getElementById('view-content');

    if (!API.isAdmin) {
      container.innerHTML = `
        <div class="sc-card" style="border-color:var(--border-color);max-width:480px;margin:40px auto;padding:32px;text-align:center;">
          <div class="sc-icon-tile" data-icon-state="active" style="margin:0 auto 14px;" aria-hidden="true">
            <svg class="sc-ic" width="22" height="22" aria-hidden="true"><use href="/assets/icons/sprite.svg#lock"/></svg>
          </div>
          <h2 class="sc-page-title" style="font-size:1.35rem;">Admin Panel Locked</h2>
          <p class="sc-page-subtitle" style="margin:8px 0 18px;">
            Enter the master password from <code>config.json</code> (<code>adminMasterPassword</code>) or link an owner Discord account in Settings.
          </p>
          <form onsubmit="AdminView.unlockWithMasterPassword(); return false;" style="display:flex;flex-direction:column;gap:10px;text-align:left;">
            <input type="password" id="admin-master-pass-input" class="form-input" placeholder="Enter master password..." required autocomplete="current-password" />
            <button type="submit" id="btn-admin-unlock" class="btn btn-primary" style="width:100%;">
              <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#key"/></svg>
              Unlock Admin Panel
            </button>
          </form>
          <div style="margin-top:14px;">
            <button type="button" class="btn btn-secondary btn-sm" onclick="App.navigate('settings')">Go to Settings</button>
          </div>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <span class="card-title"><svg class="sc-ic" width="18" height="18" aria-hidden="true"><use href="/assets/icons/sprite.svg#shield-check"/></svg> secured.cat Admin Control Center</span>
          <span class="badge-tag danger"><svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#crown"/></svg> Superadmin</span>
        </div>

        <div class="tabs-header" style="margin-top:14px;flex-wrap:wrap;">
          <button class="tab-btn active" id="admin-tab-btn-keys" onclick="AdminView.switchTab('keys')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#key"/></svg> Keys
          </button>
          <button class="tab-btn" id="admin-tab-btn-users" onclick="AdminView.switchTab('users')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#accounts"/></svg> Bot Users
          </button>
          <button class="tab-btn" id="admin-tab-btn-webusers" onclick="AdminView.switchTab('webusers')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#user"/></svg> Web Users
          </button>
          <button class="tab-btn" id="admin-tab-btn-orders" onclick="AdminView.switchTab('orders')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#purchase"/></svg> Orders
          </button>
          <button class="tab-btn" id="admin-tab-btn-apikeys" onclick="AdminView.switchTab('apikeys')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#code"/></svg> API Keys
          </button>
          <button class="tab-btn" id="admin-tab-btn-shares" onclick="AdminView.switchTab('shares')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#globe"/></svg> Share Links
          </button>
          <button class="tab-btn" id="admin-tab-btn-blacklist" onclick="AdminView.switchTab('blacklist')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#ban"/></svg> Blacklist
          </button>
          <button class="tab-btn" id="admin-tab-btn-audit" onclick="AdminView.switchTab('audit')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#list"/></svg> Audit Log
          </button>
          <button class="tab-btn" id="admin-tab-btn-logs" onclick="AdminView.switchTab('logs')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#feed"/></svg> Request Logs
          </button>
          <button class="tab-btn" id="admin-tab-btn-system" onclick="AdminView.switchTab('system')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#server"/></svg> System
          </button>
        </div>

        <div class="card-body">
          <!-- TAB 1: KEYS -->
          <div id="admin-tab-content-keys">
            <div style="display:grid;grid-template-columns:360px 1fr;gap:24px;">
              <!-- Left: Key Generator Form -->
              <div style="background:var(--bg-subtle);padding:18px;border-radius:var(--radius-md);border:1px solid var(--border-color);">
                <h4 style="font-size:0.95rem;font-weight:700;margin-bottom:14px;">Generate License Keys</h4>
                <div class="form-group">
                  <label class="form-label">Duration in Days</label>
                  <input type="number" id="gen-key-duration" class="form-input" value="30" min="1" />
                </div>
                <div class="form-group">
                  <label class="form-label">Quantity</label>
                  <input type="number" id="gen-key-amount" class="form-input" value="1" min="1" max="50" />
                </div>
                <div class="form-group">
                  <label class="form-label">Assign Directly to User ID (Optional)</label>
                  <input type="text" id="gen-key-userid" class="form-input" placeholder="Leave empty for voucher key" />
                </div>
                <button class="btn btn-primary" style="width:100%;margin-bottom:12px;" onclick="AdminView.generateKeys()">
                  <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#plus"/></svg> Generate Key(s)
                </button>
                <div style="display:flex;gap:8px;">
                  <button class="btn btn-secondary btn-sm" style="flex:1;" onclick="AdminView.extendAllKeys(7)">+7 Days All</button>
                  <button class="btn btn-secondary btn-sm" style="flex:1;" onclick="AdminView.extendAllKeys(30)">+30 Days All</button>
                  <button class="btn btn-danger btn-sm" onclick="AdminView.deleteAllUnredeemed()">Flush unredeemed</button>
                </div>
              </div>

              <!-- Right: Keys Table -->
              <div id="admin-keys-container">
                ${App.waveDots('Loading license keys...', 'md')}
              </div>
            </div>
          </div>

          <!-- TAB 2: USERS -->
          <div id="admin-tab-content-users" style="display:none;">
            <div id="admin-users-container">
              ${App.waveDots('Loading registered users...', 'md')}
            </div>
          </div>

          <!-- TAB 3: BLACKLIST -->
          <div id="admin-tab-content-blacklist" style="display:none;">
            <div style="display:grid;grid-template-columns:360px 1fr;gap:24px;">
              <div style="background:var(--bg-subtle);padding:18px;border-radius:var(--radius-md);border:1px solid var(--border-color);">
                <h4 style="font-size:0.95rem;font-weight:700;margin-bottom:14px;color:#f87171;">Blacklist User</h4>
                <div class="form-group">
                  <label class="form-label">Discord User ID *</label>
                  <input type="text" id="bl-userid" class="form-input" placeholder="e.g. 1497689626318475426" required />
                </div>
                <div class="form-group">
                  <label class="form-label">Blacklist Reason</label>
                  <input type="text" id="bl-reason" class="form-input" placeholder="e.g. Chargeback, abuse, TOS violation" />
                </div>
                <button class="btn btn-danger" style="width:100%;" onclick="AdminView.submitBlacklist()">
                  <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#ban"/></svg> Blacklist & Revoke Access
                </button>
              </div>

              <div id="admin-blacklist-container">
                ${App.waveDots('Loading blacklist records...', 'md')}
              </div>
            </div>
          </div>

          <!-- TAB 4: SYSTEM & ENGINE -->
          <div id="admin-tab-content-system" style="display:none;">
            <div id="admin-system-container">
              ${App.waveDots('Inspecting system telemetry...', 'md')}
            </div>
          </div>

          <!-- TAB 5: WEB USERS -->
          <div id="admin-tab-content-webusers" style="display:none;">
            <div id="admin-webusers-container">${App.waveDots('Loading web users...', 'md')}</div>
          </div>

          <!-- TAB 6: ORDERS -->
          <div id="admin-tab-content-orders" style="display:none;">
            <div id="admin-orders-container">${App.waveDots('Loading orders...', 'md')}</div>
          </div>

          <!-- TAB 7: API KEYS -->
          <div id="admin-tab-content-apikeys" style="display:none;">
            <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:16px;">
              <input type="text" id="admin-apikey-name" class="form-input" placeholder="Key label" style="max-width:200px;" />
              <input type="text" id="admin-apikey-userid" class="form-input" placeholder="Target User/Discord ID" style="max-width:220px;" />
              <select id="admin-apikey-tier" class="form-input" style="max-width:170px;">
                <option value="starter">Starter (30/min)</option>
                <option value="pro" selected>Pro (120/min)</option>
                <option value="enterprise">Enterprise (600/min)</option>
              </select>
              <button type="button" class="btn btn-primary btn-sm" onclick="AdminView.issueApiKey()">Issue API Key</button>
            </div>
            <div id="admin-apikey-created" style="display:none;margin-bottom:14px;padding:12px;border-radius:10px;border:1px solid var(--primary-border);background:var(--primary-soft);"></div>
            <div id="admin-apikeys-container">${App.waveDots('Loading API keys...', 'md')}</div>
          </div>

          <!-- TAB 8: SHARE LINKS -->
          <div id="admin-tab-content-shares" style="display:none;">
            <div id="admin-shares-container">${App.waveDots('Loading share links...', 'md')}</div>
          </div>

          <!-- TAB 9: AUDIT LOG -->
          <div id="admin-tab-content-audit" style="display:none;">
            <div id="admin-audit-container">${App.waveDots('Loading audit logs...', 'md')}</div>
          </div>

          <!-- TAB 10: REQUEST LOGS -->
          <div id="admin-tab-content-logs" style="display:none;">
            <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px;align-items:center;">
              <select id="admin-logs-channel" class="form-input" style="max-width:150px;" onchange="AdminView.loadRequestLogs()">
                <option value="all">All Channels</option>
                <option value="api-v1">API v1 Only</option>
                <option value="dashboard">Dashboard Only</option>
                <option value="errors">Errors (4xx/5xx)</option>
              </select>
              <select id="admin-logs-status" class="form-input" style="max-width:130px;" onchange="AdminView.loadRequestLogs()">
                <option value="all">All Status</option>
                <option value="2xx">2xx OK</option>
                <option value="4xx">4xx Client</option>
                <option value="5xx">5xx Server</option>
              </select>
              <input id="admin-logs-search" type="search" class="form-input" style="max-width:240px;" placeholder="Filter path, IP, UID, key..." oninput="AdminView.loadRequestLogs()">
              <button type="button" class="btn btn-secondary btn-sm" onclick="AdminView.loadRequestLogs()">Refresh</button>
            </div>
            <div id="admin-logs-container">${App.waveDots('Loading request logs...', 'md')}</div>
          </div>
        </div>
      </div>
    `;

    this.loadKeys();
  },

  switchTab(tabId) {
    this.activeTab = tabId;
    ['keys', 'users', 'webusers', 'orders', 'apikeys', 'shares', 'blacklist', 'audit', 'logs', 'system'].forEach(t => {
      const btn = document.getElementById(`admin-tab-btn-${t}`);
      const content = document.getElementById(`admin-tab-content-${t}`);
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

    if (tabId === 'keys') this.loadKeys();
    if (tabId === 'users') this.loadUsers();
    if (tabId === 'webusers') this.loadWebUsers();
    if (tabId === 'orders') this.loadOrders();
    if (tabId === 'apikeys') this.loadApiKeys();
    if (tabId === 'shares') this.loadShares();
    if (tabId === 'blacklist') this.loadBlacklist();
    if (tabId === 'audit') this.loadAuditLogs();
    if (tabId === 'logs') this.loadRequestLogs();
    if (tabId === 'system') this.loadSystemInfo();
  },

  async loadKeys() {
    const container = document.getElementById('admin-keys-container');
    if (!container) return;

    try {
      const res = await API.get('/api/admin/keys');
      const { unredeemed, redeemed } = res.data;

      container.innerHTML = `
        <div style="margin-bottom:16px;">
          <h4 style="font-size:0.9rem;font-weight:700;margin-bottom:8px;">Unredeemed license keys (${unredeemed.length})</h4>
          <div class="table-wrapper" style="max-height:220px;overflow-y:auto;">
            <table>
              <thead>
                <tr>
                  <th>Voucher key</th>
                  <th class="num-col">Duration</th>
                  <th style="text-align:right;">Action</th>
                </tr>
              </thead>
              <tbody>
                ${unredeemed.length ? unredeemed.map(k => {
                  const safeKey = AccountDetailView.escapeHtml(k.license);
                  return `
                  <tr>
                    <td style="font-family:var(--font-mono);font-size:0.8rem;color:var(--primary);">
                      <a href="javascript:void(0)" data-lic="${safeKey}" onclick="API.copyText(this.getAttribute('data-lic'), 'License key')">${safeKey}</a>
                    </td>
                    <td class="num-col">${Number(k.duration) || 0} days</td>
                    <td style="text-align:right;">
                      <button class="btn btn-danger btn-sm" data-lic="${safeKey}" onclick="AdminView.deleteKey(this.getAttribute('data-lic'))">Delete key</button>
                    </td>
                  </tr>`;
                }).join('') : `<tr><td colspan="3" style="text-align:center;color:var(--text-dim);">No unredeemed keys.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <h4 style="font-size:0.9rem;font-weight:700;margin-bottom:8px;">Redeemed / Active Subscriptions (${redeemed.length})</h4>
          <div class="table-wrapper" style="max-height:260px;overflow-y:auto;">
            <table>
              <thead>
                <tr>
                  <th>User ID</th>
                  <th>Key</th>
                  <th>Status</th>
                  <th>Expires</th>
                  <th style="text-align:right;">Action</th>
                </tr>
              </thead>
              <tbody>
                ${redeemed.length ? redeemed.map(k => {
                  const safeKey = AccountDetailView.escapeHtml(k.license);
                  return `
                  <tr>
                    <td style="font-family:var(--font-mono);font-size:0.8rem;"><b>${AccountDetailView.escapeHtml(k.user_id)}</b></td>
                    <td style="font-family:var(--font-mono);font-size:0.75rem;color:var(--text-muted);">${safeKey}</td>
                    <td>
                      <span class="badge-tag ${k.isExpired ? 'danger' : 'success'}">
                        ${k.isExpired ? 'Expired' : (k.istrial ? 'Trial' : 'Active')}
                      </span>
                    </td>
                    <td style="font-size:0.75rem;color:var(--text-dim);">${new Date(k.expiresAt).toLocaleDateString()} (${AccountDetailView.escapeHtml(k.daysLeft)}d)</td>
                    <td style="text-align:right;">
                      <button class="btn btn-danger btn-sm" data-lic="${safeKey}" onclick="AdminView.deleteKey(this.getAttribute('data-lic'))">Revoke</button>
                    </td>
                  </tr>`;
                }).join('') : `<tr><td colspan="5" style="text-align:center;color:var(--text-dim);">No redeemed licenses.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      `;
    } catch (err) {
      container.innerHTML = `<div style="color:var(--danger);">${err.message}</div>`;
    }
  },

  async generateKeys() {
    const duration = document.getElementById('gen-key-duration').value;
    const amount = document.getElementById('gen-key-amount').value;
    const user_id = document.getElementById('gen-key-userid').value.trim();

    try {
      const res = await API.post('/api/admin/keys/create', { duration, amount, user_id });
      Toasts.success(res.message || 'Key(s) generated!');
      this.loadKeys();
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async extendAllKeys(days) {
    if (!confirm(`Extend ALL active user subscriptions by ${days} days?`)) return;
    try {
      const res = await API.post('/api/admin/keys/extend-all', { days });
      Toasts.success(res.message || 'Keys extended!');
      this.loadKeys();
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async deleteKey(key) {
    if (!confirm(`Delete license key ${key}?`)) return;
    try {
      await API.delete(`/api/admin/keys/${key}`);
      Toasts.success('License deleted');
      this.loadKeys();
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async deleteAllUnredeemed() {
    if (!confirm('Flush and delete ALL unredeemed license keys?')) return;
    try {
      const res = await API.delete('/api/admin/keys');
      Toasts.success(res.message);
      this.loadKeys();
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async loadUsers() {
    const container = document.getElementById('admin-users-container');
    if (!container) return;

    try {
      const res = await API.get('/api/admin/users');
      const users = res.users || [];

      container.innerHTML = `
        <div class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>User Discord ID</th>
                <th>Active License Key</th>
                <th>Bot Slots</th>
                <th>Secured Accounts</th>
                <th>Networth</th>
                <th style="text-align:right;">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${users.map(u => {
                const safeUid = AccountDetailView.escapeHtml(u.user_id);
                return `
                <tr>
                  <td><b>${safeUid}</b></td>
                  <td style="font-family:var(--font-mono);font-size:0.75rem;color:var(--text-muted);">${AccountDetailView.escapeHtml(u.license || 'None')}</td>
                  <td><span class="badge-tag primary">${Number(u.slots) || 1} Slots</span></td>
                  <td style="font-weight:600;">${Number(u.accountsCount) || 0}</td>
                  <td style="font-weight:600;color:#34d399;">${OverviewView.formatCoins(u.networth || 0)}</td>
                  <td style="text-align:right;">
                    <button class="btn btn-secondary btn-sm" data-uid="${safeUid}" onclick="AdminView.openEditSlotsModal(this.getAttribute('data-uid'), ${Number(u.slots) || 1})">
                      <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#slider-horizontal"/></svg> Slots
                    </button>
                    <button class="btn btn-danger btn-sm" data-uid="${safeUid}" onclick="AdminView.revokeUserAccess(this.getAttribute('data-uid'))">
                      <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#user-minus"/></svg> Revoke
                    </button>
                  </td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;
    } catch (err) {
      container.innerHTML = `<div style="color:var(--danger);">${err.message}</div>`;
    }
  },

  openEditSlotsModal(userId, currentSlots) {
    const bodyHtml = `
      <div class="form-group">
        <label class="form-label">User ID</label>
        <input type="text" class="form-input" value="${userId}" readonly />
      </div>
      <div class="form-group">
        <label class="form-label">Allocated Slots</label>
        <input type="number" id="edit-user-slots-input" class="form-input" value="${currentSlots}" min="1" max="100" />
      </div>
    `;

    Modal.open({
      title: `Update Bot Slots for ${userId}`,
      bodyHtml,
      footerHtml: `
        <button class="btn btn-secondary" onclick="Modal.close()">Cancel</button>
        <button class="btn btn-primary" onclick="AdminView.submitSlots('${userId}')">Save Slots</button>
      `
    });
  },

  async submitSlots(userId) {
    const slots = parseInt(document.getElementById('edit-user-slots-input').value, 10) || 1;
    try {
      await API.post('/api/admin/users/slots', { user_id: userId, slots, mode: 'set' });
      Modal.close();
      Toasts.success(`Slots for ${userId} updated to ${slots}!`);
      this.loadUsers();
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async revokeUserAccess(userId) {
    if (!confirm(`Revoke all licenses, slots, and access for user ${userId}?`)) return;
    try {
      await API.delete(`/api/admin/users/${userId}`);
      Toasts.success('Access revoked');
      this.loadUsers();
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async loadBlacklist() {
    const container = document.getElementById('admin-blacklist-container');
    if (!container) return;

    try {
      const res = await API.get('/api/admin/blacklist');
      const list = res.blacklist || [];

      container.innerHTML = `
        <h4 style="font-size:0.95rem;font-weight:700;margin-bottom:12px;">Active Blacklist (${list.length})</h4>
        <div class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Blacklisted User ID</th>
                <th>Reason</th>
                <th style="text-align:right;">Action</th>
              </tr>
            </thead>
            <tbody>
              ${list.length ? list.map(b => {
                const safeUid = AccountDetailView.escapeHtml(b.user_id);
                return `
                <tr>
                  <td><b>${safeUid}</b></td>
                  <td style="color:var(--text-muted);font-size:0.8rem;">${AccountDetailView.escapeHtml(b.reason || 'None')}</td>
                  <td style="text-align:right;">
                    <button class="btn btn-secondary btn-sm" data-uid="${safeUid}" onclick="AdminView.unblacklist(this.getAttribute('data-uid'))">
                      Unblacklist
                    </button>
                  </td>
                </tr>`;
              }).join('') : `<tr><td colspan="3" style="text-align:center;color:var(--text-dim);">No blacklisted users.</td></tr>`}
            </tbody>
          </table>
        </div>
      `;
    } catch (err) {
      container.innerHTML = `<div style="color:var(--danger);">${err.message}</div>`;
    }
  },

  async submitBlacklist() {
    const user_id = document.getElementById('bl-userid').value.trim();
    const reason = document.getElementById('bl-reason').value.trim();

    if (!user_id) return Toasts.warning('User ID required');

    try {
      await API.post('/api/admin/blacklist', { user_id, reason });
      Toasts.success(`User ${user_id} blacklisted`);
      document.getElementById('bl-userid').value = '';
      document.getElementById('bl-reason').value = '';
      this.loadBlacklist();
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async unblacklist(userId) {
    if (!confirm(`Unblacklist user ${userId}?`)) return;
    try {
      await API.delete(`/api/admin/blacklist/${userId}`);
      Toasts.success('User unblacklisted');
      this.loadBlacklist();
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async loadSystemInfo() {
    const container = document.getElementById('admin-system-container');
    if (!container) return;

    try {
      const [res, hkRes, dkRes] = await Promise.all([
        API.get('/api/admin/system/info'),
        API.get('/api/admin/hypixel-key').catch(() => ({ data: { configured: false, maskedKey: '', source: 'none' } })),
        API.get('/api/admin/donut-key').catch(() => ({ data: { configured: false, maskedKey: '', source: 'none' } }))
      ]);
      const { tables, os, process: proc } = res.data;
      const hk = hkRes?.data || { configured: false, maskedKey: '', source: 'none' };
      const dk = dkRes?.data || { configured: false, maskedKey: '', source: 'none' };

      container.innerHTML = `
        <div style="margin-bottom:20px;padding:16px;background:var(--bg-subtle);border:1px solid var(--border-color);border-radius:var(--radius-md);">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
            <div>
              <h4 style="font-size:1.05rem;font-weight:700;">Hypixel API Key</h4>
              <p style="font-size:0.8rem;color:var(--text-muted);margin-top:2px;">
                Used for Hypixel player, SkyBlock, Bedwars, and Rank stats across both the bot and dashboard.
              </p>
            </div>
            <span class="badge-tag ${hk.configured ? 'success' : 'danger'}" id="admin-hypixel-key-badge">
              ${hk.configured ? `Configured (${hk.source}): ${hk.maskedKey}` : 'Not Set'}
            </span>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
            <input type="password" id="admin-hypixel-key-input" class="form-input" placeholder="Enter Hypixel API Key (e.g. xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx)" style="flex:1;min-width:260px;font-family:var(--font-mono);" autocomplete="off" />
            <button class="btn btn-primary" onclick="AdminView.saveHypixelKey()">Save Key</button>
            ${hk.configured ? `<button class="btn btn-danger" onclick="AdminView.removeHypixelKey()">Remove Key</button>` : ''}
          </div>
        </div>

        <div style="margin-bottom:20px;padding:16px;background:var(--bg-subtle);border:1px solid var(--border-color);border-radius:var(--radius-md);">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
            <div>
              <h4 style="font-size:1.05rem;font-weight:700;">DonutAPI Key (donutapi.xyz)</h4>
              <p style="font-size:0.8rem;color:var(--text-muted);margin-top:2px;">
                Bearer token (<code>dn_live_...</code>) used for live DonutSMP stats &amp; valuation across the bot and dashboard.
              </p>
            </div>
            <span class="badge-tag ${dk.configured ? 'success' : 'danger'}" id="admin-donut-key-badge">
              ${dk.configured ? `Configured (${dk.source}): ${dk.maskedKey}` : 'Not Set'}
            </span>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
            <input type="password" id="admin-donut-key-input" class="form-input" placeholder="Enter DonutAPI Key (e.g. dn_live_...)" style="flex:1;min-width:260px;font-family:var(--font-mono);" autocomplete="off" />
            <button class="btn btn-primary" onclick="AdminView.saveDonutKey()">Save Key</button>
            ${dk.configured ? `<button class="btn btn-danger" onclick="AdminView.removeDonutKey()">Remove Key</button>` : ''}
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px;padding:16px;background:var(--bg-subtle);border:1px solid var(--border-color);border-radius:var(--radius-md);">
          <div>
            <h4 style="font-size:1.05rem;font-weight:700;">PM2 Bot Process Engine</h4>
            <p style="font-size:0.8rem;color:var(--text-muted);margin-top:2px;">
              Restart the background PM2 daemon running <code>autosecure.js</code>.
            </p>
          </div>
          <button class="btn btn-danger" onclick="AdminView.restartBot()">
            <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#refresh"/></svg> Restart Autosecure PM2
          </button>
        </div>

        <h4 style="font-size:0.95rem;font-weight:700;margin-bottom:12px;">SQLite Database Table Statistics</h4>
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:12px;margin-bottom:24px;">
          ${Object.entries(tables).map(([tbl, count]) => `
            <div style="padding:12px;background:var(--bg-input);border-radius:var(--radius-sm);border:1px solid var(--border-color);">
              <div style="font-size:0.75rem;color:var(--text-dim);font-family:var(--font-mono);">${tbl}</div>
              <div style="font-size:1.3rem;font-weight:700;color:var(--text-main);margin-top:2px;">${count} <span style="font-size:0.75rem;color:var(--text-dim);font-weight:normal;">rows</span></div>
            </div>
          `).join('')}
        </div>

        <h4 style="font-size:0.95rem;font-weight:700;margin-bottom:12px;">Runtime Environment Details</h4>
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:12px;">
          <div style="padding:12px;background:var(--bg-input);border-radius:var(--radius-sm);border:1px solid var(--border-color);">
            <div style="font-size:0.75rem;color:var(--text-dim);">PID</div>
            <div style="font-weight:600;font-family:var(--font-mono);">${proc.pid}</div>
          </div>
          <div style="padding:12px;background:var(--bg-input);border-radius:var(--radius-sm);border:1px solid var(--border-color);">
            <div style="font-size:0.75rem;color:var(--text-dim);">Heap Used</div>
            <div style="font-weight:600;">${Math.round(proc.memoryUsage.heapUsed / (1024*1024))} MB</div>
          </div>
          <div style="padding:12px;background:var(--bg-input);border-radius:var(--radius-sm);border:1px solid var(--border-color);">
            <div style="font-size:0.75rem;color:var(--text-dim);">System Architecture</div>
            <div style="font-weight:600;">${os.platform} (${os.arch})</div>
          </div>
        </div>
      `;
    } catch (err) {
      container.innerHTML = `<div style="color:var(--danger);">${err.message}</div>`;
    }
  },

  async unlockWithMasterPassword() {
    const input = document.getElementById('admin-master-pass-input');
    const btn = document.getElementById('btn-admin-unlock');
    const password = input ? input.value : '';
    if (!password) return;

    App.buttonLoading(btn, 'Unlocking...');
    try {
      const res = await API.post('/api/auth/admin-unlock', { password });
      if (res.success && res.user) {
        API.isAdmin = res.user.isAdmin;
        App.updateUserBadge(res.user);
        Toasts.success('Admin panel unlocked for 12 hours.');
        this.render();
      }
    } catch (err) {
      Toasts.error(err.message || 'Unlock failed');
    } finally {
      App.buttonReset(btn);
    }
  },

  async restartBot() {
    if (!confirm('Restart PM2 autosecure bot instance?')) return;
    try {
      const res = await API.post('/api/admin/system/restart');
      Toasts.success(res.message || 'Bot restart signal sent!');
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async loadWebUsers() {
    const el = document.getElementById('admin-webusers-container');
    if (!el) return;
    try {
      const res = await API.get('/api/admin/web-users');
      const rows = res.data || [];
      if (!rows.length) { el.innerHTML = '<p class="sc-empty-sub">No web users registered yet.</p>'; return; }
      el.innerHTML = `<div class="sc-info-rows">${rows.map(u => `
        <div class="sc-info-row">
          <div style="display:flex;flex-direction:column;gap:2px;">
            <span class="sc-info-val">${AccountDetailView.escapeHtml(u.username)} ${u.email ? `(${AccountDetailView.escapeHtml(u.email)})` : ''}</span>
            <span class="sc-share-meta">Discord: ${AccountDetailView.escapeHtml(u.discord_id || 'Unlinked')} · Sessions: ${u.active_sessions}</span>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <span class="badge-tag ${u.is_admin ? 'danger' : ''}">${u.is_admin ? 'Admin' : 'User'}</span>
            <button type="button" class="btn btn-secondary btn-sm" onclick="AdminView.toggleWebRole(${u.id}, ${u.is_admin ? 0 : 1})">${u.is_admin ? 'Demote' : 'Promote'}</button>
            <button type="button" class="btn btn-danger btn-sm" onclick="AdminView.deleteWebUser(${u.id})">Delete</button>
          </div>
        </div>
      `).join('')}</div>`;
    } catch (err) { el.innerHTML = `<div style="color:var(--danger);">${err.message}</div>`; }
  },

  async toggleWebRole(id, isAdmin) {
    try {
      const res = await API.post(`/api/admin/web-users/${id}/role`, { isAdmin: Boolean(isAdmin) });
      Toasts.success(res.message);
      this.loadWebUsers();
    } catch (err) { Toasts.error(err.message); }
  },

  async deleteWebUser(id) {
    if (!confirm('Delete this web user and all their sessions?')) return;
    try {
      const res = await API.delete(`/api/admin/web-users/${id}`);
      Toasts.success(res.message);
      this.loadWebUsers();
    } catch (err) { Toasts.error(err.message); }
  },

  async loadOrders() {
    const el = document.getElementById('admin-orders-container');
    if (!el) return;
    try {
      const [ordersRes, walletsRes] = await Promise.all([
        API.get('/api/admin/orders'),
        API.get('/api/admin/wallets')
      ]);
      const rows = ordersRes.data || [];
      const wallets = walletsRes.data || [];
      const esc = (v) => AccountDetailView.escapeHtml(v ?? '');

      const walletsHtml = `
        <div style="margin-bottom:22px;">
          <h4 style="font-size:0.92rem;font-weight:700;margin:0 0 10px;">Crypto payout wallets &amp; chain watcher</h4>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:10px;">
            ${wallets.map(w => `
              <div class="sc-checkout-box" style="padding:12px 14px;display:flex;flex-direction:column;gap:8px;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <span style="font-weight:600;font-size:0.86rem;">${esc(w.coin)} <span style="color:var(--text-dim);font-weight:400;">· ${esc(w.network)}</span></span>
                  <label style="display:flex;align-items:center;gap:6px;font-size:0.76rem;color:var(--text-muted);cursor:pointer;">
                    <input type="checkbox" id="adm-w-en-${esc(w.coin)}" ${w.enabled ? 'checked' : ''} /> Enabled
                  </label>
                </div>
                <input type="text" id="adm-w-addr-${esc(w.coin)}" class="form-input" style="font-family:var(--font-mono);font-size:0.76rem;padding:7px 10px;" value="${esc(w.address)}" placeholder="Payout address" />
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <label style="display:flex;align-items:center;gap:6px;font-size:0.75rem;color:var(--text-dim);">
                    Min conf:
                    <input type="number" id="adm-w-conf-${esc(w.coin)}" class="form-input" style="width:64px;padding:4px 8px;font-size:0.76rem;" min="1" max="20" value="${Number(w.min_confirmations) || 1}" />
                  </label>
                  <button type="button" class="btn btn-secondary btn-sm" onclick="AdminView.saveWallet('${esc(w.coin)}')">Save</button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;

      const ordersHtml = !rows.length
        ? '<p class="sc-empty-sub">No purchase orders yet.</p>'
        : `<div class="sc-info-rows">${rows.map(o => `
          <div class="sc-info-row">
            <div style="display:flex;flex-direction:column;gap:2px;min-width:0;">
              <span class="sc-info-val"><code>${esc(o.order_ref)}</code> · ${esc(o.plan_name)} ($${Number(o.amount_usd).toFixed(2)}${o.expected_crypto && o.coin ? ` · ${esc(o.expected_crypto)} ${esc(o.coin)}` : ''})</span>
              <span class="sc-share-meta">User: ${esc(o.user_id)} · ${AccountDetailView.formatDate(o.created_at)}${o.tx_hash ? ` · Tx: <code>${esc(String(o.tx_hash).slice(0, 14))}…</code>` : ''}</span>
            </div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              <span class="badge-tag ${o.status === 'completed' ? 'success' : (o.status === 'cancelled' || o.status === 'expired' ? 'danger' : (o.status === 'confirming' ? 'info' : 'warning'))}">${esc(o.status)}</span>
              <button type="button" class="btn btn-secondary btn-sm" onclick="App.navigate('invoice', { ref: '${esc(o.order_ref)}' })">View</button>
              ${['pending', 'confirming', 'expired'].includes(o.status) ? `
                <button type="button" class="btn btn-primary btn-sm" onclick="AdminView.approveOrder(${o.id})">Approve</button>
              ` : ''}
              ${o.status === 'pending' ? `
                <button type="button" class="btn btn-danger btn-sm" onclick="AdminView.cancelOrder(${o.id})">Cancel</button>
              ` : ''}
            </div>
          </div>
        `).join('')}</div>`;

      el.innerHTML = `${walletsHtml}<h4 style="font-size:0.92rem;font-weight:700;margin:0 0 10px;">Purchase orders (${rows.length})</h4>${ordersHtml}`;
    } catch (err) { el.innerHTML = `<div style="color:var(--danger);">${AccountDetailView.escapeHtml(err.message)}</div>`; }
  },

  async saveWallet(coin) {
    const address = document.getElementById(`adm-w-addr-${coin}`)?.value?.trim() || '';
    const minConfirmations = Number(document.getElementById(`adm-w-conf-${coin}`)?.value) || 1;
    const enabled = Boolean(document.getElementById(`adm-w-en-${coin}`)?.checked);
    try {
      const res = await API.post('/api/admin/wallets', { coin, address, minConfirmations, enabled });
      Toasts.success(res.message || `${coin} wallet saved`);
    } catch (err) {
      Toasts.error(err.message || 'Failed to save wallet');
    }
  },

  async approveOrder(id) {
    try {
      const res = await API.post(`/api/admin/orders/${id}/approve`, {});
      Toasts.success(res.message);
      this.loadOrders();
    } catch (err) { Toasts.error(err.message); }
  },

  async cancelOrder(id) {
    try {
      const res = await API.post(`/api/admin/orders/${id}/cancel`, {});
      Toasts.info(res.message);
      this.loadOrders();
    } catch (err) { Toasts.error(err.message); }
  },

  async loadApiKeys() {
    const el = document.getElementById('admin-apikeys-container');
    if (!el) return;
    try {
      const res = await API.get('/api/admin/apikeys');
      const rows = res.data || [];
      if (!rows.length) { el.innerHTML = '<p class="sc-empty-sub">No API keys issued yet.</p>'; return; }
      el.innerHTML = `<div class="sc-info-rows">${rows.map(k => `
        <div class="sc-info-row">
          <div style="display:flex;flex-direction:column;gap:2px;">
            <span class="sc-info-val">${AccountDetailView.escapeHtml(k.name)} <code>${AccountDetailView.escapeHtml(k.key_prefix)}...</code></span>
            <span class="sc-share-meta">User: ${AccountDetailView.escapeHtml(k.user_id)} · Tier: ${k.tier} · Today: ${k.requests_today}/${k.daily_quota}</span>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <span class="badge-tag ${k.is_active ? 'success' : 'danger'}">${k.is_active ? 'Active' : 'Revoked'}</span>
            ${k.is_active ? `<button type="button" class="btn btn-danger btn-sm" onclick="AdminView.revokeApiKey(${k.id})">Revoke</button>` : ''}
          </div>
        </div>
      `).join('')}</div>`;
    } catch (err) { el.innerHTML = `<div style="color:var(--danger);">${err.message}</div>`; }
  },

  async issueApiKey() {
    const name = document.getElementById('admin-apikey-name')?.value.trim() || 'Admin Issued Key';
    const userId = document.getElementById('admin-apikey-userid')?.value.trim() || '';
    const tier = document.getElementById('admin-apikey-tier')?.value || 'pro';
    try {
      const res = await API.post('/api/admin/apikeys', { name, userId, tier });
      const box = document.getElementById('admin-apikey-created');
      if (box && res.data?.apiKey) {
        box.style.display = 'block';
        box.innerHTML = `Issued Key: <code class="sc-cred-val is-accent">${AccountDetailView.escapeHtml(res.data.apiKey)}</code> <button type="button" class="btn btn-secondary btn-sm" onclick="API.copyText('${AccountDetailView.escapeHtml(res.data.apiKey)}', 'API Key')">Copy</button>`;
      }
      Toasts.success('API key issued!');
      this.loadApiKeys();
    } catch (err) { Toasts.error(err.message); }
  },

  async revokeApiKey(id) {
    try {
      await API.delete(`/api/admin/apikeys/${id}`);
      Toasts.success('API key revoked');
      this.loadApiKeys();
    } catch (err) { Toasts.error(err.message); }
  },

  async loadShares() {
    const el = document.getElementById('admin-shares-container');
    if (!el) return;
    try {
      const res = await API.get('/api/admin/shares');
      const rows = res.data || [];
      if (!rows.length) { el.innerHTML = '<p class="sc-empty-sub">No active share links.</p>'; return; }
      el.innerHTML = `<div class="sc-info-rows">${rows.map(s => `
        <div class="sc-info-row">
          <div style="display:flex;flex-direction:column;gap:2px;">
            <span class="sc-info-val"><code>/share/${AccountDetailView.escapeHtml(s.share_token)}</code> (UID: ${AccountDetailView.escapeHtml(s.uid)})</span>
            <span class="sc-share-meta">Owner: ${AccountDetailView.escapeHtml(s.owner_user_id)} · Views: ${s.views || 0}</span>
          </div>
          <button type="button" class="btn btn-danger btn-sm" onclick="AdminView.revokeShare(${s.id})">Revoke</button>
        </div>
      `).join('')}</div>`;
    } catch (err) { el.innerHTML = `<div style="color:var(--danger);">${err.message}</div>`; }
  },

  async revokeShare(id) {
    try {
      await API.delete(`/api/admin/shares/${id}`);
      Toasts.success('Share link revoked');
      this.loadShares();
    } catch (err) { Toasts.error(err.message); }
  },

  async loadAuditLogs() {
    const el = document.getElementById('admin-audit-container');
    if (!el) return;
    try {
      const res = await API.get('/api/admin/audit');
      const rows = res.data || [];
      if (!rows.length) { el.innerHTML = '<p class="sc-empty-sub">No audit logs recorded yet.</p>'; return; }
      el.innerHTML = `<div class="sc-info-rows">${rows.map(l => `
        <div class="sc-info-row">
          <div style="display:flex;flex-direction:column;gap:2px;">
            <span class="sc-info-val"><code>${AccountDetailView.escapeHtml(l.action)}</code> ${l.target ? `→ ${AccountDetailView.escapeHtml(l.target)}` : ''}</span>
            <span class="sc-share-meta">By ${AccountDetailView.escapeHtml(l.admin_username || l.admin_id)} · ${AccountDetailView.formatDate(l.created_at)}</span>
          </div>
        </div>
      `).join('')}</div>`;
    } catch (err) { el.innerHTML = `<div style="color:var(--danger);">${err.message}</div>`; }
  },

  async loadRequestLogs() {
    const el = document.getElementById('admin-logs-container');
    if (!el) return;
    const channel = document.getElementById('admin-logs-channel')?.value || 'all';
    const status = document.getElementById('admin-logs-status')?.value || 'all';
    const search = document.getElementById('admin-logs-search')?.value || '';
    try {
      const qs = new URLSearchParams({ channel, status, search, limit: '100' });
      const res = await API.get(`/api/admin/logs?${qs.toString()}`);
      const rows = res.data?.rows || [];
      const stats = res.data?.stats || {};
      const summaryHtml = `
        <div class="sc-stats-grid" style="margin-bottom:14px;">
          <div class="sc-stat-box"><span class="sc-micro-label">TOTAL LOGGED</span><div class="sc-stat-num" style="font-variant-numeric:tabular-nums;">${stats.total || 0}</div></div>
          <div class="sc-stat-box"><span class="sc-micro-label">API V1</span><div class="sc-stat-num is-accent" style="font-variant-numeric:tabular-nums;">${stats.api_v1_count || 0}</div></div>
          <div class="sc-stat-box"><span class="sc-micro-label">DASHBOARD</span><div class="sc-stat-num" style="font-variant-numeric:tabular-nums;">${stats.dashboard_count || 0}</div></div>
          <div class="sc-stat-box"><span class="sc-micro-label">AVG LATENCY</span><div class="sc-stat-num" style="font-variant-numeric:tabular-nums;">${stats.avg_ms || 0} ms</div></div>
        </div>`;
      if (!rows.length) {
        el.innerHTML = summaryHtml + '<p class="sc-empty-sub">No matching request logs yet.</p>';
        return;
      }
      el.innerHTML = summaryHtml + `<div class="sc-info-rows">${rows.map(r => {
        const badgeClass = r.status_code >= 500 ? 'danger' : (r.status_code >= 400 ? 'warning' : 'success');
        const actor = r.api_key_prefix
          ? `Key ${r.api_key_prefix} (${r.api_key_tier || ''})`
          : (r.user_id ? `UID ${r.user_id}` : 'anon');
        return `
          <div class="sc-info-row">
            <div style="display:flex;flex-direction:column;gap:3px;min-width:0;">
              <span class="sc-info-val" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <span class="badge-tag ${r.channel === 'api-v1' ? 'info' : 'secondary'}">${AccountDetailView.escapeHtml(r.channel)}</span>
                <code>${AccountDetailView.escapeHtml(r.method)} ${AccountDetailView.escapeHtml(r.path)}</code>
              </span>
              <span class="sc-share-meta">${AccountDetailView.escapeHtml(actor)} · ${AccountDetailView.escapeHtml(r.ip || '')} · ${r.duration_ms}ms · ${AccountDetailView.formatDate(r.created_at)}${r.error_message ? ` · <span style="color:#fda4af;">${AccountDetailView.escapeHtml(r.error_message)}</span>` : ''}</span>
            </div>
            <span class="badge-tag ${badgeClass}" style="font-variant-numeric:tabular-nums;">${r.status_code}</span>
          </div>`;
      }).join('')}</div>`;
    } catch (err) { el.innerHTML = `<div style="color:var(--danger);">${err.message}</div>`; }
  },

  async saveHypixelKey() {
    const input = document.getElementById('admin-hypixel-key-input');
    const apiKey = input?.value.trim() || '';
    if (!apiKey) return Toasts.warning('Please enter a Hypixel API key');
    try {
      await API.post('/api/admin/hypixel-key', { apiKey });
      Toasts.success('Hypixel API key saved');
      this.loadSystemInfo();
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async removeHypixelKey() {
    if (!confirm('Remove the stored Hypixel API key?')) return;
    try {
      await API.delete('/api/admin/hypixel-key');
      Toasts.success('Hypixel API key removed');
      this.loadSystemInfo();
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async saveDonutKey() {
    const input = document.getElementById('admin-donut-key-input');
    const apiKey = input?.value.trim() || '';
    if (!apiKey) return Toasts.warning('Please enter a DonutAPI key');
    try {
      await API.post('/api/admin/donut-key', { apiKey });
      Toasts.success('DonutAPI key saved');
      this.loadSystemInfo();
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async removeDonutKey() {
    if (!confirm('Remove the stored DonutAPI key?')) return;
    try {
      await API.delete('/api/admin/donut-key');
      Toasts.success('DonutAPI key removed');
      this.loadSystemInfo();
    } catch (err) {
      Toasts.error(err.message);
    }
  }
};

window.AdminView = AdminView;
