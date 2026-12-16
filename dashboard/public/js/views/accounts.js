// Accounts Manager View Module - 3D Cards & Tactical Intelligence
const AccountsView = {
  state: {
    page: 1,
    limit: 12,
    search: '',
    filter: 'all',
    sort: 'time_desc',
    scope: 'user',
    viewMode: localStorage.getItem('accounts_view_mode') || 'grid',
    selectedUids: new Set(),
    metrics: { totalCount: 0, mcCount: 0, quarantineCount: 0, rankedCount: 0 }
  },
  _lastAccounts: [],

  async render() {
    const container = document.getElementById('view-content');
    container.innerHTML = `
      <!-- Intelligence Metrics Ribbon -->
      <div class="accounts-metrics-ribbon" id="accounts-metrics-container">
        <div class="metric-stat-card">
          <div class="metric-stat-icon amber">
            <svg class="sc-ic" width="20" height="20" aria-hidden="true"><use href="/assets/icons/sprite.svg#accounts"/></svg>
          </div>
          <div class="metric-stat-info">
            <span class="metric-stat-label">Secured Accounts</span>
            <span class="metric-stat-val" id="metric-total-val">—</span>
          </div>
        </div>

        <div class="metric-stat-card">
          <div class="metric-stat-icon green">
            <svg class="sc-ic" width="20" height="20" aria-hidden="true"><use href="/assets/icons/sprite.svg#cube"/></svg>
          </div>
          <div class="metric-stat-info">
            <span class="metric-stat-label">Minecraft Owners</span>
            <span class="metric-stat-val" id="metric-mc-val">—</span>
          </div>
        </div>

        <div class="metric-stat-card">
          <div class="metric-stat-icon blue">
            <svg class="sc-ic" width="20" height="20" aria-hidden="true"><use href="/assets/icons/sprite.svg#crown"/></svg>
          </div>
          <div class="metric-stat-info">
            <span class="metric-stat-label">Hypixel Ranked</span>
            <span class="metric-stat-val" id="metric-ranked-val">—</span>
          </div>
        </div>

        <div class="metric-stat-card">
          <div class="metric-stat-icon orange">
            <svg class="sc-ic" width="20" height="20" aria-hidden="true"><use href="/assets/icons/sprite.svg#shield-alert"/></svg>
          </div>
          <div class="metric-stat-info">
            <span class="metric-stat-label">Quarantine Vault</span>
            <span class="metric-stat-val" id="metric-quarantine-val">—</span>
          </div>
        </div>
      </div>

      <!-- Command Toolbar & View Controls -->
      <div class="accounts-toolbar">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;">
          <!-- Search Bar -->
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;flex:1;max-width:540px;">
            <div style="position:relative;flex:1;min-width:240px;">
              <input type="text" id="acc-search-input" class="form-input" 
                     placeholder="Search username, email, UID, recovery code... (/)" 
                     value="${this.state.search}"
                     onkeydown="if(event.key==='Enter') AccountsView.onSearch()" />
            </div>
            <button class="btn btn-secondary" onclick="AccountsView.onSearch()" title="Search Accounts" aria-label="Search Accounts">
              <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#search"/></svg>
            </button>
            ${this.state.search ? `
              <button class="btn btn-secondary btn-sm" onclick="AccountsView.clearSearch()" title="Clear Search" aria-label="Clear Search">
                <svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#x"/></svg>
              </button>
            ` : ''}
          </div>

          <!-- Quick Action Buttons -->
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
            <!-- View Mode Switcher -->
            <div class="btn-group" style="background:var(--bg-subtle);padding:3px;border-radius:var(--radius-sm);border:1px solid var(--border-color);">
              <button class="btn btn-sm ${this.state.viewMode === 'grid' ? 'btn-primary' : 'btn-secondary'}" 
                      style="padding:6px 12px;font-size:0.75rem;"
                      onclick="AccountsView.setViewMode('grid')" title="3D Cards Grid View">
                <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#overview"/></svg> Cards
              </button>
              <button class="btn btn-sm ${this.state.viewMode === 'table' ? 'btn-primary' : 'btn-secondary'}" 
                      style="padding:6px 12px;font-size:0.75rem;"
                      onclick="AccountsView.setViewMode('table')" title="Compact Table View">
                <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#list"/></svg> Table
              </button>
            </div>

            <button class="btn btn-primary btn-sm" onclick="AccountsView.openSecureAccountModal()">
              <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#shield-check"/></svg> Secure an Account
            </button>

            <button class="btn btn-secondary btn-sm" onclick="AccountsView.openAddAccountModal()">
              <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#plus"/></svg> Add Manual
            </button>

            <!-- Export Dropdown -->
            <div class="dropdown" style="position:relative;display:inline-block;">
              <button class="btn btn-secondary btn-sm" onclick="AccountsView.toggleExportDropdown()">
                <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#code-file"/></svg> Export <svg class="sc-ic" width="11" height="11" aria-hidden="true"><use href="/assets/icons/sprite.svg#chevron-down"/></svg>
              </button>
              <div id="export-dropdown-menu" style="display:none;position:absolute;right:0;top:100%;margin-top:6px;background:var(--bg-card);border:1px solid var(--border-card);border-radius:var(--radius-md);box-shadow:var(--shadow-lg);z-index:40;min-width:190px;overflow:hidden;">
                <a href="/api/accounts/export/download?format=txt&scope=${this.state.scope}" target="_blank" class="nav-item" style="margin:0;border-radius:0;padding:10px 14px;font-size:0.8rem;">
                  <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#feed"/></svg> Download TXT
                </a>
                <a href="/api/accounts/export/download?format=csv&scope=${this.state.scope}" target="_blank" class="nav-item" style="margin:0;border-radius:0;padding:10px 14px;font-size:0.8rem;">
                  <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#feed"/></svg> Download CSV
                </a>
                <a href="/api/accounts/export/download?format=json&scope=${this.state.scope}" target="_blank" class="nav-item" style="margin:0;border-radius:0;padding:10px 14px;font-size:0.8rem;">
                  <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#code-file"/></svg> Download JSON
                </a>
                <a href="/api/accounts/export/recovery-codes?scope=${this.state.scope}" target="_blank" class="nav-item" style="margin:0;border-radius:0;padding:10px 14px;font-size:0.8rem;border-top:1px solid var(--border-color);">
                  <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#key"/></svg> Recovery Codes Only
                </a>
              </div>
            </div>

            <button class="btn btn-danger btn-sm" onclick="AccountsView.confirmDeleteAll()" title="Delete all user accounts" aria-label="Delete all user accounts">
              <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#trash"/></svg>
            </button>
          </div>
        </div>

        <!-- Filter Chips & Sorting Row -->
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-top:14px;padding-top:14px;border-top:1px solid var(--border-color);">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-sm ${this.state.filter === 'all' ? 'btn-primary' : 'btn-secondary'}" onclick="AccountsView.setFilter('all')">All</button>
            <button class="btn btn-sm ${this.state.filter === 'mc' ? 'btn-primary' : 'btn-secondary'}" onclick="AccountsView.setFilter('mc')">
              <svg class="sc-ic" width="20" height="20" aria-hidden="true"><use href="/assets/icons/sprite.svg#cube"/></svg> Owns MC
            </button>
            <button class="btn btn-sm ${this.state.filter === 'capes' ? 'btn-primary' : 'btn-secondary'}" onclick="AccountsView.setFilter('capes')">
              <svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#shield-check"/></svg> Has Capes
            </button>
            <button class="btn btn-sm ${this.state.filter === 'nomc' ? 'btn-primary' : 'btn-secondary'}" onclick="AccountsView.setFilter('nomc')">No MC</button>
            <button class="btn btn-sm ${this.state.sort === 'value' ? 'btn-primary' : 'btn-secondary'}" onclick="AccountsView.setSort('value')">Top Value</button>
            <button class="btn btn-sm ${this.state.sort === 'networth' ? 'btn-primary' : 'btn-secondary'}" onclick="AccountsView.setSort('networth')">Top Networth</button>
          </div>

          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
            ${API.isAdmin ? `
              <label class="form-checkbox-label" style="font-size:0.8rem;padding:0;">
                <input type="checkbox" id="acc-scope-all" ${this.state.scope === 'all' ? 'checked' : ''} onchange="AccountsView.toggleScope(this.checked)" />
                <span>All Users' Accounts</span>
              </label>
            ` : ''}

            <div style="display:flex;align-items:center;gap:6px;">
              <span style="font-size:0.75rem;color:var(--text-dim);font-weight:600;text-transform:uppercase;">Sort:</span>
              <select class="form-select" style="width:auto;" onchange="AccountsView.setSort(this.value)">
                <option value="time_desc" ${this.state.sort === 'time_desc' ? 'selected' : ''}>Newest first</option>
                <option value="value" ${this.state.sort === 'value' ? 'selected' : ''}>Highest value ($USD)</option>
                <option value="networth" ${this.state.sort === 'networth' ? 'selected' : ''}>Highest networth</option>
                <option value="rank" ${this.state.sort === 'rank' ? 'selected' : ''}>Hypixel rank</option>
                <option value="bedwars_level" ${this.state.sort === 'bedwars_level' ? 'selected' : ''}>Bedwars stars</option>
                <option value="skyblocklvl" ${this.state.sort === 'skyblocklvl' ? 'selected' : ''}>Skyblock level</option>
                <option value="capes" ${this.state.sort === 'capes' ? 'selected' : ''}>Most capes</option>
                <option value="time_asc" ${this.state.sort === 'time_asc' ? 'selected' : ''}>Oldest first</option>
                <option value="username_asc" ${this.state.sort === 'username_asc' ? 'selected' : ''}>Username A-Z</option>
                <option value="username_desc" ${this.state.sort === 'username_desc' ? 'selected' : ''}>Username Z-A</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <!-- Bulk Selection Bar -->
      <div id="accounts-bulk-bar" class="sc-card sc-bulk-bar" style="display:none;">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <span class="badge-tag primary" id="accounts-bulk-count">0 selected</span>
          <button type="button" class="btn btn-secondary btn-sm" onclick="AccountsView.selectAllPage()">Select page</button>
          <button type="button" class="btn btn-secondary btn-sm" onclick="AccountsView.clearSelection()">Clear</button>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary btn-sm" onclick="AccountsView.bulkExportSelected()">
            <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#download"/></svg> Export selected
          </button>
          <button type="button" class="btn btn-danger btn-sm" onclick="AccountsView.bulkDeleteSelected()">
            <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#trash"/></svg> Delete selected
          </button>
        </div>
      </div>

      <!-- Accounts Dynamic Viewport Container -->
      <div id="accounts-container">
        ${App.waveDots('Loading secured accounts...', 'lg')}
      </div>
    `;

    await this.loadAccounts();
  },

  async loadAccounts() {
    const container = document.getElementById('accounts-container');
    if (!container) return;

    try {
      const res = await API.get('/api/accounts', {
        page: this.state.page,
        limit: this.state.limit,
        search: this.state.search,
        filter: this.state.filter,
        sort: this.state.sort,
        scope: this.state.scope
      });

      const { accounts, pagination, metrics } = res.data;
      this._lastAccounts = accounts || [];
      this.updateBulkBar();

      // Update metrics ribbon
      if (metrics) {
        const totalEl = document.getElementById('metric-total-val');
        const mcEl = document.getElementById('metric-mc-val');
        const quEl = document.getElementById('metric-quarantine-val');
        const rkEl = document.getElementById('metric-ranked-val');

        if (totalEl) totalEl.textContent = metrics.totalCount || 0;
        if (mcEl) {
          const pct = metrics.totalCount > 0 ? Math.round((metrics.mcCount / metrics.totalCount) * 100) : 0;
          mcEl.innerHTML = `${metrics.mcCount || 0} <span style="font-size:0.75rem;color:var(--text-dim);font-weight:400;">(${pct}%)</span>`;
        }
        if (quEl) quEl.textContent = metrics.quarantineCount || 0;
        
        // Count ranked accounts in current view
        const rankedInBatch = accounts.filter(a => a.rank && a.rank !== 'None').length;
        if (rkEl) rkEl.textContent = rankedInBatch;
      }

      if (!accounts.length) {
        container.innerHTML = `
          <div class="card" style="text-align:center;padding:60px 20px;">
            <svg class="sc-ic" width="36" height="36" aria-hidden="true"><use href="/assets/icons/sprite.svg#user"/></svg>
            <h3 style="color:var(--text-main);font-size:1.15rem;font-weight:600;">No accounts found</h3>
            <p style="font-size:0.85rem;color:var(--text-dim);margin-top:6px;max-width:400px;margin-left:auto;margin-right:auto;">
              ${this.state.search ? `No accounts matched "${this.state.search}". Try clearing your search query.` : 'There are no secured accounts in this category yet.'}
            </p>
            <div style="margin-top:16px;">
              ${this.state.search
                ? `<button class="btn btn-secondary btn-sm" onclick="AccountsView.clearSearch()">Clear search</button>`
                : `<button class="btn btn-primary btn-sm" onclick="AccountsView.openAddAccountModal()">Add account</button>`}
            </div>
          </div>
        `;
        return;
      }

      // Render either 3D Grid or Table based on current viewMode
      if (this.state.viewMode === 'grid') {
        this.renderGrid(container, accounts, pagination);
      } else {
        this.renderTable(container, accounts, pagination);
      }

    } catch (err) {
      container.innerHTML = `
        <div class="card" style="text-align:center;padding:40px;color:var(--danger);">
          <svg class="sc-ic" width="24" height="24" aria-hidden="true"><use href="/assets/icons/sprite.svg#alert-triangle"/></svg>
          <div>Error loading accounts: ${err.message}</div>
        </div>
      `;
    }
  },

  formatCoins(num) {
    if (!num || isNaN(num) || Number(num) === 0) return '0 Coins';
    const n = Number(num);
    if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B Coins';
    if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M Coins';
    if (n >= 1e3) return (n / 1e3).toFixed(1) + 'k Coins';
    return n.toLocaleString() + ' Coins';
  },

  // 3D Card Grid Renderer
  renderGrid(container, accounts, pagination) {
    const cardsHtml = accounts.map(acc => {
      const username = (acc.username && acc.username !== "Couldn't find!" && acc.username !== 'Unknown') ? acc.username : '';
      const skinUrl = username 
        ? `https://mc-heads.net/body/${encodeURIComponent(username)}/right` 
        : 'https://mc-heads.net/body/MHF_Steve/right';

      // Minecraft Status
      const ownsMc = acc.ownsmc && !acc.ownsmc.includes('Failed') && acc.ownsmc !== 'No MC';
      const mcBadge = ownsMc 
        ? `<span class="badge-tag success"><svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#check-circle"/></svg> ${acc.ownsmc}</span>`
        : `<span class="badge-tag danger"><svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#alert-circle"/></svg> ${acc.ownsmc || 'No MC'}</span>`;

      // Quarantine
      const quarantineBadge = acc.is_quarantined
        ? `<span class="badge-tag danger"><svg class="sc-ic" width="20" height="20" aria-hidden="true"><use href="/assets/icons/sprite.svg#shield-alert"/></svg> Quarantined</span>`
        : '';

      // Estimated USD value & Networth display
      const usdStr = typeof acc.estimatedValue === 'number'
        ? `$${acc.estimatedValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : null;
      let worthDisplay = usdStr || '—';
      if (acc.networth > 0) {
        worthDisplay = usdStr ? `${usdStr} · ${this.formatCoins(acc.networth)}` : this.formatCoins(acc.networth);
      } else if (!usdStr && !ownsMc) {
        worthDisplay = 'Unranked';
      }

      // Hypixel Rank formatting
      const r = (acc.rank || 'None').toUpperCase();
      let rankHtml = '';
      if (r === 'MVP++') {
        rankHtml = `<span class="hypixel-rank-badge rank-mvp-plus-plus">[MVP<span class="plus">++</span>]</span>`;
      } else if (r === 'MVP+') {
        rankHtml = `<span class="hypixel-rank-badge rank-mvp-plus">[MVP<span class="plus">+</span>]</span>`;
      } else if (r === 'MVP') {
        rankHtml = `<span class="hypixel-rank-badge rank-mvp">[MVP]</span>`;
      } else if (r === 'VIP+') {
        rankHtml = `<span class="hypixel-rank-badge rank-vip-plus">[VIP<span class="plus">+</span>]</span>`;
      } else if (r === 'VIP') {
        rankHtml = `<span class="hypixel-rank-badge rank-vip">[VIP]</span>`;
      } else {
        rankHtml = `<span class="hypixel-rank-badge rank-none">[NON]</span>`;
      }

      // Capes Pill list
      const capesList = acc.capesList || [];
      const capeIcons = {
        'migrator': '<svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#shield-check"/></svg> Migrator',
        'vanilla': '<svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#cube"/></svg> Vanilla',
        'cherry': '<svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#heart"/></svg> Cherry',
        '15th': '<svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#star"/></svg> 15th Anniv',
        'tiktok': '<svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#video"/></svg> TikTok',
        'twitch': '<svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#play"/></svg> Twitch',
        'minecon': '<svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#leaderboard"/></svg> Minecon',
        'pan': '<svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#horizon-sun"/></svg> Pan',
        'common': '<svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#tag"/></svg> Common',
        'founder': '<svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#leaderboard"/></svg> Founder'
      };

      let capesHtml = '';
      if (capesList.length > 0) {
        capesHtml = capesList.map(cape => {
          const cLower = String(cape).toLowerCase();
          const matched = Object.keys(capeIcons).find(k => cLower.includes(k));
          const label = matched ? capeIcons[matched] : `<svg class="sc-ic" width="11" height="11" aria-hidden="true"><use href="/assets/icons/sprite.svg#tag"/></svg> ${cape}`;
          return `<span class="cape-pill">${label}</span>`;
        }).join('');
      } else {
        capesHtml = `<span class="cape-pill empty"><svg class="sc-ic" width="12" height="12" aria-hidden="true"><use href="/assets/icons/sprite.svg#ban"/></svg> No Capes</span>`;
      }

      const maskedRec = acc.recoverycode 
        ? `${acc.recoverycode.substring(0, 11)}•••••` 
        : 'Not recorded';

      return `
        <div class="account-card">
          <!-- Top Badges Overlay -->
          <div class="account-card-header">
            <div style="display:flex;align-items:center;gap:7px;">
              <input type="checkbox" class="sc-acc-check" ${this.state.selectedUids.has(acc.uid) ? 'checked' : ''} onclick="event.stopPropagation()" onchange="AccountsView.toggleSelect('${acc.uid}', this.checked)" aria-label="Select account ${acc.username || acc.uid}">
              ${mcBadge}
            </div>
            <div style="display:flex;gap:4px;align-items:center;">
              ${quarantineBadge}
              <button class="btn btn-secondary btn-sm" style="font-size:0.7rem;padding:2px 7px;" 
                      title="Copy combo (ign:email:pass:rec)" 
                      onclick="AccountsView.copyFormatted('${acc.uid}', '${acc.username}', '${acc.ownsmc}', '${(acc.capesList || []).join(', ')}', '${acc.recoverycode}', '${acc.email}', '${acc.secemail}', '${acc.secretkey}', '${acc.password}')">
                <svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#copy"/></svg> Combo
              </button>
            </div>
          </div>

          <!-- 3D Skin Stage Viewport -->
          <div class="account-stage-3d" onclick="AccountsView.inspectAccount('${acc.uid}')" title="Click to inspect account details">
            <img class="account-skin-3d" 
                 src="${skinUrl}" 
                 width="100" height="200"
                 alt="${acc.username || 'Minecraft Skin'}"
                 loading="lazy"
                 onerror="this.src='https://mc-heads.net/body/MHF_Steve/right'" />
            <div class="account-stage-pedestal"></div>
          </div>

          <!-- Content Details Directly Under 3D Skin -->
          <div class="account-card-body">
            <!-- Username & UID -->
            <div class="account-user-meta">
              <div class="account-username-title" title="${acc.username || 'Unknown'}">
                <span>${acc.username || 'Unclaimed'}</span>
                <button class="account-username-btn" title="Copy Username" aria-label="Copy Username" onclick="event.stopPropagation();API.copyText('${acc.username}', 'Username')">
                  <svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#copy"/></svg>
                </button>
              </div>
              <span class="account-uid-tag">#${acc.uid}</span>
            </div>

            <!-- Worth & Ranks Row -->
            <div class="account-spec-strip">
              <div class="account-spec-chip" title="Account Networth">
                <span class="account-spec-label">Worth</span>
                <div class="account-spec-value worth-value">
                  <svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#coins"/></svg>
                  ${worthDisplay}
                </div>
              </div>

              <div class="account-spec-chip" title="Hypixel Network Rank">
                <span class="account-spec-label">Hypixel Rank</span>
                <div class="account-spec-value">
                  ${rankHtml}
                </div>
              </div>
            </div>

            <!-- Server Value Split Strip -->
            <div class="sc-value-split" title="Account Valuation Split">
              <div class="sc-value-split-cell">
                <span class="sc-value-split-label">Donut</span>
                <span class="sc-value-split-num">$${Number(acc.valueBreakdown?.donutTotalValue || 0).toFixed(2)}</span>
              </div>
              <div class="sc-value-split-cell">
                <span class="sc-value-split-label">Hypixel</span>
                <span class="sc-value-split-num">$${Number((acc.valueBreakdown?.rankValue || 0) + (acc.valueBreakdown?.giftedValue || 0) + (acc.valueBreakdown?.skyblockNetworthValue || 0)).toFixed(2)}</span>
              </div>
              <div class="sc-value-split-cell">
                <span class="sc-value-split-label">Total</span>
                <span class="sc-value-split-num is-total">$${Number(acc.estimatedValue ?? 4.75).toFixed(2)}</span>
              </div>
            </div>

            <!-- Capes Showcase Row -->
            <div>
              <div style="font-size:0.68rem;color:var(--text-dim);text-transform:uppercase;font-weight:600;letter-spacing:0.04em;margin-bottom:5px;">
                Capes & Badges
              </div>
              <div class="account-capes-row">
                ${capesHtml}
              </div>
            </div>

            <!-- Quick Recovery Code Access -->
            <div class="account-cred-box">
              <div style="overflow:hidden;">
                <div style="font-size:0.65rem;color:var(--text-dim);text-transform:uppercase;">Recovery Code</div>
                <div class="cred-text" title="${acc.recoverycode || ''}">${maskedRec}</div>
              </div>
              <button class="cred-copy-btn" title="Copy 25-digit Recovery Code" onclick="event.stopPropagation();API.copyText('${acc.recoverycode}', 'Recovery Code')">
                <svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#copy"/></svg> Copy
              </button>
            </div>
          </div>

          <!-- Card Footer Actions -->
          <div class="account-card-footer">
            <button class="btn btn-secondary btn-sm" style="flex:1;" onclick="AccountsView.inspectAccount('${acc.uid}')">
              <svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#maximize"/></svg> Open
            </button>
            <button class="btn btn-secondary btn-sm" title="Refresh DonutSMP Stats" aria-label="Refresh DonutSMP Stats" onclick="event.stopPropagation(); AccountsView.refreshDonut('${acc.uid}', this)">
              <svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#refresh"/></svg>
            </button>
            <button class="btn btn-secondary btn-sm" title="Share Account" aria-label="Share Account" onclick="event.stopPropagation(); App.navigate('account', { uid: '${acc.uid}' }).then(() => AccountDetailView.openShareModal())">
              <svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#key"/></svg>
            </button>
            <button class="btn btn-secondary btn-sm" title="Transfer Account" aria-label="Transfer Account" onclick="AccountsView.openMoveModal('${acc.uid}')">
              <svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#arrow-right"/></svg>
            </button>
            <button class="btn btn-danger btn-sm" title="Delete Account" aria-label="Delete Account" onclick="AccountsView.deleteAccount('${acc.uid}')">
              <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#trash"/></svg>
            </button>
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <div class="accounts-grid">
        ${cardsHtml}
      </div>
      ${this.renderPaginationHtml(pagination)}
    `;
  },

  // Compact Table Renderer (Alternative view mode)
  renderTable(container, accounts, pagination) {
    container.innerHTML = `
      <div class="card" style="margin-bottom:20px;">
        <div class="card-body" style="padding:0;">
          <div class="table-wrapper" style="border:none;border-radius:0;">
            <table>
              <thead>
                <tr>
                  <th>Player (3D)</th>
                  <th class="num-col">Worth</th>
                  <th>Rank</th>
                  <th>Capes</th>
                  <th>Recovery code</th>
                  <th>Email</th>
                  <th style="text-align:right;">Actions</th>
                </tr>
              </thead>
              <tbody>
                ${accounts.map(acc => {
                  const r = (acc.rank || 'None').toUpperCase();
                  const usdVal = typeof acc.estimatedValue === 'number'
                    ? `$${acc.estimatedValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                    : (acc.ownsmc === 'Purchased' ? '$4.75' : '—');
                  const worth = acc.networth > 0 ? `${usdVal} (${OverviewView.formatCoins(acc.networth)})` : usdVal;
                  return `
                    <tr>
                      <td>
                        <div style="display:flex;align-items:center;gap:10px;">
                          <img src="https://mc-heads.net/avatar/${encodeURIComponent(acc.username || 'Steve')}/48" 
                               width="32" height="32"
                               alt="${acc.username || 'Player'} avatar"
                               onerror="this.src='https://mc-heads.net/avatar/MHF_Steve/48'"
                               style="width:32px;height:32px;border-radius:6px;flex-shrink:0;border:1px solid var(--border-color);" />
                          <div>
                            <div style="font-weight:600;display:flex;align-items:center;gap:6px;">
                              ${acc.username || 'Unknown'}
                              ${acc.is_quarantined ? '<span class="badge-tag danger"><svg class="sc-ic" width="12" height="12" aria-hidden="true"><use href="/assets/icons/sprite.svg#lock"/></svg></span>' : ''}
                            </div>
                            <div style="font-size:0.72rem;color:var(--text-dim);font-family:var(--font-mono);">#${acc.uid}</div>
                          </div>
                        </div>
                      </td>
                      <td class="num-col" style="font-family:var(--font-mono);color:#fbbf24;font-weight:600;">
                        ${worth}
                      </td>
                      <td>
                        <span class="badge-tag ${r !== 'NONE' ? 'warning' : 'info'}">${r}</span>
                      </td>
                      <td>
                        <span class="badge-tag ${acc.capesList && acc.capesList.length ? 'success' : 'info'}">
                          ${acc.capesList && acc.capesList.length ? acc.capesList.join(', ') : 'None'}
                        </span>
                      </td>
                      <td>
                        <button class="btn btn-secondary btn-sm" style="font-family:var(--font-mono);font-size:0.75rem;" 
                                onclick="API.copyText('${acc.recoverycode}', 'Recovery Code')">
                          <svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#copy"/></svg> ${acc.recoverycode ? acc.recoverycode.substring(0, 11) + '...' : 'N/A'}
                        </button>
                      </td>
                      <td style="font-family:var(--font-mono);font-size:0.8rem;color:var(--text-muted);">
                        ${acc.email}
                      </td>
                      <td style="text-align:right;">
                        <div class="btn-group" style="justify-content:flex-end;">
                          <button class="btn btn-secondary btn-sm" title="Inspect" aria-label="Inspect Account" onclick="AccountsView.inspectAccount('${acc.uid}')">
                            <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#search"/></svg>
                          </button>
                          <button class="btn btn-secondary btn-sm" title="Refresh DonutSMP Stats" aria-label="Refresh DonutSMP Stats" onclick="AccountsView.refreshDonut('${acc.uid}', this)">
                            <svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#refresh"/></svg>
                          </button>
                          <button class="btn btn-secondary btn-sm" title="Copy Combo" aria-label="Copy Combo" onclick="AccountsView.copyFormatted('${acc.uid}', '${acc.username}', '${acc.ownsmc}', '${(acc.capesList || []).join(', ')}', '${acc.recoverycode}', '${acc.email}', '${acc.secemail}', '${acc.secretkey}', '${acc.password}')">
                            <svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#feed"/></svg>
                          </button>
                          <button class="btn btn-secondary btn-sm" title="Transfer" aria-label="Transfer Account" onclick="AccountsView.openMoveModal('${acc.uid}')">
                            <svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#arrow-right"/></svg>
                          </button>
                          <button class="btn btn-danger btn-sm" title="Delete" aria-label="Delete Account" onclick="AccountsView.deleteAccount('${acc.uid}')">
                            <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#trash"/></svg>
                          </button>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
          ${this.renderPaginationHtml(pagination)}
        </div>
      </div>
    `;
  },

  renderPaginationHtml(pagination) {
    if (!pagination) return '';
    return `
      <div style="padding:14px 20px;display:flex;align-items:center;justify-content:space-between;border-top:1px solid var(--border-color);background:rgba(0,0,0,0.18);border-radius:0 0 var(--radius-lg) var(--radius-lg);margin-top:10px;">
        <div style="font-size:0.8rem;color:var(--text-dim);">
          Showing page <b>${pagination.page}</b> of <b>${pagination.totalPages || 1}</b> (${pagination.total} total accounts)
        </div>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-secondary btn-sm" ${pagination.page <= 1 ? 'disabled' : ''} onclick="AccountsView.setPage(${pagination.page - 1})">
            <svg class="sc-ic" width="12" height="12" aria-hidden="true"><use href="/assets/icons/sprite.svg#chevron-left"/></svg> Previous
          </button>
          <button class="btn btn-secondary btn-sm" ${pagination.page >= pagination.totalPages ? 'disabled' : ''} onclick="AccountsView.setPage(${pagination.page + 1})">
            Next <svg class="sc-ic" width="12" height="12" aria-hidden="true"><use href="/assets/icons/sprite.svg#chevron-right"/></svg>
          </button>
        </div>
      </div>
    `;
  },

  setViewMode(mode) {
    this.state.viewMode = mode;
    localStorage.setItem('accounts_view_mode', mode);
    this.render();
  },

  onSearch() {
    const input = document.getElementById('acc-search-input');
    this.state.search = input ? input.value.trim() : '';
    this.state.page = 1;
    this.loadAccounts();
  },

  clearSearch() {
    this.state.search = '';
    const input = document.getElementById('acc-search-input');
    if (input) input.value = '';
    this.state.page = 1;
    this.loadAccounts();
  },

  setFilter(filter) {
    this.state.filter = filter;
    this.state.page = 1;
    this.render();
  },

  setSort(sort) {
    this.state.sort = sort;
    this.state.page = 1;
    this.loadAccounts();
  },

  setPage(page) {
    this.state.page = page;
    this.loadAccounts();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },

  toggleScope(checked) {
    this.state.scope = checked ? 'all' : 'user';
    this.state.page = 1;
    this.loadAccounts();
  },

  toggleExportDropdown() {
    const el = document.getElementById('export-dropdown-menu');
    if (el) el.style.display = el.style.display === 'none' ? 'block' : 'none';
  },

  copyFormatted(uid, ign, mc, capes, rec, email, sec, key, pass) {
    const str = `${ign}:${mc}:${capes}:${rec}:${email}:${sec}:${key}:${pass}`;
    API.copyText(str, 'Credentials');
  },

  async inspectAccount(uid) {
    App.navigate('account', { uid });
  },

  async openInspectModalFallback(uid) {
    try {
      const res = await API.get(`/api/accounts/${uid}`);
      const acc = res.data;

      const bodyHtml = `
        <!-- Account Overview Card -->
        <div style="display:flex;align-items:center;gap:18px;margin-bottom:20px;padding:16px;background:var(--bg-subtle);border-radius:var(--radius-lg);border:1px solid var(--border-color);">
          <img src="https://mc-heads.net/body/${encodeURIComponent(acc.username || 'Steve')}/right" 
               width="55" height="110"
               alt="${acc.username || 'Player'} skin"
               onerror="this.src='https://mc-heads.net/body/MHF_Steve/right'"
               style="height:110px;object-fit:contain;filter:drop-shadow(0 6px 12px rgba(0,0,0,0.6));" />
          <div style="flex:1;">
            <div style="display:flex;align-items:center;justify-content:space-between;">
              <h3 style="font-size:1.3rem;font-weight:700;color:#fff;">${acc.username || 'Unknown'}</h3>
              <span class="account-uid-tag">#${acc.uid}</span>
            </div>
            <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;">
              <span class="badge-tag ${acc.ownsmc && !acc.ownsmc.includes('Failed') ? 'success' : 'danger'}">${acc.ownsmc || 'None'}</span>
              <span class="badge-tag warning">${acc.capes || 'No Capes'}</span>
              ${acc.quarantine ? '<span class="badge-tag danger"><svg class="sc-ic" width="12" height="12" aria-hidden="true"><use href="/assets/icons/sprite.svg#lock"/></svg> Quarantined</span>' : ''}
            </div>
            <div style="font-size:0.78rem;color:var(--text-dim);margin-top:8px;">
              Added: <b>${acc.time ? new Date(parseInt(acc.time, 10) * 1000).toLocaleString() : 'N/A'}</b>
            </div>
          </div>
        </div>

        <!-- Detail Tabs -->
        <div class="tabs-header" style="padding:0;margin-bottom:16px;">
          <button class="tab-btn active" id="modal-tab-btn-creds" onclick="AccountsView.switchModalTab('creds')">Credentials</button>
          <button class="tab-btn" id="modal-tab-btn-extra" onclick="AccountsView.switchModalTab('extra')">Extra Information</button>
          <button class="tab-btn" id="modal-tab-btn-stats" onclick="AccountsView.switchModalTab('stats')">Hypixel Stats</button>
          <button class="tab-btn" id="modal-tab-btn-donut" onclick="AccountsView.switchModalTab('donut')">DonutSMP</button>
        </div>

        <!-- Tab 1: Credentials -->
        <div id="modal-tab-content-creds">
          <div style="display:grid;grid-template-columns:1fr;gap:12px;">
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">Email Address</label>
              <div style="display:flex;gap:8px;">
                <input type="text" class="form-input" style="font-family:var(--font-mono);" readonly value="${acc.email}" />
                <button class="btn btn-secondary btn-sm" onclick="API.copyText('${acc.email}', 'Email')"><svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#copy"/></svg></button>
              </div>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">Password</label>
              <div style="display:flex;gap:8px;">
                <input type="text" class="form-input" style="font-family:var(--font-mono);" readonly value="${acc.password || ''}" />
                <button class="btn btn-secondary btn-sm" onclick="API.copyText('${acc.password}', 'Password')"><svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#copy"/></svg></button>
              </div>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">25-Digit Recovery Code</label>
              <div style="display:flex;gap:8px;">
                <input type="text" class="form-input" style="font-family:var(--font-mono);color:#34d399;font-weight:600;" readonly value="${acc.recoverycode || ''}" />
                <button class="btn btn-secondary btn-sm" onclick="API.copyText('${acc.recoverycode}', 'Recovery Code')"><svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#copy"/></svg></button>
              </div>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">Secondary / Rescue Email</label>
              <div style="display:flex;gap:8px;">
                <input type="text" class="form-input" style="font-family:var(--font-mono);" readonly value="${acc.secemail || 'None'}" />
                <button class="btn btn-secondary btn-sm" onclick="API.copyText('${acc.secemail}', 'Secondary Email')"><svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#copy"/></svg></button>
              </div>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">Secret Key (2FA TOTP)</label>
              <div style="display:flex;gap:8px;">
                <input type="text" class="form-input" style="font-family:var(--font-mono);" readonly value="${acc.secretkey || 'Disabled'}" />
                <button class="btn btn-secondary btn-sm" onclick="API.copyText('${acc.secretkey}', 'Secret Key')"><svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#copy"/></svg></button>
              </div>
            </div>
          </div>
        </div>

        <!-- Tab 2: Extra Information -->
        <div id="modal-tab-content-extra" style="display:none;">
          ${acc.extra ? `
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:12px;font-size:0.85rem;">
              <div style="padding:10px;background:var(--bg-input);border-radius:var(--radius-sm);border:1px solid var(--border-color);">
                <div style="color:var(--text-dim);font-size:0.75rem;">Original Email (OGO)</div>
                <div style="font-weight:600;font-family:var(--font-mono);margin-top:2px;">${acc.extra.ogo || 'N/A'}</div>
              </div>
              <div style="padding:10px;background:var(--bg-input);border-radius:var(--radius-sm);border:1px solid var(--border-color);">
                <div style="color:var(--text-dim);font-size:0.75rem;">Xbox Gamertag</div>
                <div style="font-weight:600;margin-top:2px;">${acc.extra.newgamertag || acc.extra.gtg || 'N/A'}</div>
              </div>
              <div style="padding:10px;background:var(--bg-input);border-radius:var(--radius-sm);border:1px solid var(--border-color);">
                <div style="color:var(--text-dim);font-size:0.75rem;">Linked Cards</div>
                <div style="font-weight:600;margin-top:2px;">${acc.extra.cards || 'None'}</div>
              </div>
              <div style="padding:10px;background:var(--bg-input);border-radius:var(--radius-sm);border:1px solid var(--border-color);">
                <div style="color:var(--text-dim);font-size:0.75rem;">Subscriptions</div>
                <div style="font-weight:600;margin-top:2px;">${acc.extra.subscriptions || 'None'}</div>
              </div>
              <div style="padding:10px;background:var(--bg-input);border-radius:var(--radius-sm);border:1px solid var(--border-color);">
                <div style="color:var(--text-dim);font-size:0.75rem;">Addresses</div>
                <div style="font-weight:600;margin-top:2px;">${acc.extra.addresses || 'None'}</div>
              </div>
              <div style="padding:10px;background:var(--bg-input);border-radius:var(--radius-sm);border:1px solid var(--border-color);">
                <div style="color:var(--text-dim);font-size:0.75rem;">Devices</div>
                <div style="font-weight:600;margin-top:2px;">${acc.extra.devices || 'None'}</div>
              </div>
              <div style="padding:10px;background:var(--bg-input);border-radius:var(--radius-sm);border:1px solid var(--border-color);">
                <div style="color:var(--text-dim);font-size:0.75rem;">Creation Date</div>
                <div style="font-weight:600;margin-top:2px;">${acc.extra.creationdate || 'N/A'}</div>
              </div>
              <div style="padding:10px;background:var(--bg-input);border-radius:var(--radius-sm);border:1px solid var(--border-color);">
                <div style="color:var(--text-dim);font-size:0.75rem;">SSID Token</div>
                <div style="font-weight:600;font-family:var(--font-mono);font-size:0.75rem;word-break:break-all;margin-top:2px;">
                  ${acc.extra.ssid ? acc.extra.ssid.substring(0, 32) + '...' : 'None'}
                </div>
              </div>
            </div>
          ` : `
            <div style="text-align:center;padding:30px;color:var(--text-dim);">
              No extra metadata captured for this account.
            </div>
          `}
        </div>

        <!-- Tab 3: Hypixel Stats -->
        <div id="modal-tab-content-stats" style="display:none;">
          ${acc.stats ? `
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:12px;">
              <div class="stat-card" style="padding:14px;">
                <div class="stat-label">Bedwars Level</div>
                <div class="stat-value" style="font-size:1.3rem;">${acc.stats.bedwars?.level || 0}★</div>
                <div class="stat-sub">FKDR: ${acc.stats.bedwars?.fkdr || 0} | Wins: ${acc.stats.bedwars?.wins || 0}</div>
              </div>
              <div class="stat-card" style="padding:14px;">
                <div class="stat-label">Skywars Level</div>
                <div class="stat-value" style="font-size:1.3rem;">${acc.stats.skywars?.levels || 0}★</div>
                <div class="stat-sub">Kills: ${acc.stats.skywars?.kills || 0} | Wins: ${acc.stats.skywars?.wins || 0}</div>
              </div>
              <div class="stat-card" style="padding:14px;">
                <div class="stat-label">Duels Wins</div>
                <div class="stat-value" style="font-size:1.3rem;">${acc.stats.duels?.wins || 0}</div>
                <div class="stat-sub">WLR: ${acc.stats.duels?.WLRatio || 0}</div>
              </div>
              <div class="stat-card" style="padding:14px;">
                <div class="stat-label">Skyblock Networth</div>
                <div class="stat-value" style="font-size:1.3rem;color:#34d399;">
                  ${OverviewView.formatCoins(acc.stats.skyblock?.[0]?.networth || 0)}
                </div>
                <div class="stat-sub">${acc.stats.skyblock?.[0]?.cute_name || 'No Profile'}</div>
              </div>
            </div>
          ` : `
            <div style="text-align:center;padding:30px;color:var(--text-dim);">
              No Hypixel stats data stored for this account.
            </div>
          `}
        </div>

        <!-- Tab 4: DonutSMP Stats -->
        <div id="modal-tab-content-donut" style="display:none;">
          ${this.renderModalDonutTab(acc)}
        </div>
      `;

      Modal.open({
        title: `Account Inspector: ${acc.username}`,
        bodyHtml,
        footerHtml: `
          <button class="btn btn-secondary" onclick="Modal.close()">Close</button>
        `,
        maxWidth: '720px'
      });
    } catch (err) {
      Toasts.error('Failed to load account details: ' + err.message);
    }
  },

  renderModalDonutTab(acc) {
    const donut = acc?.stats?.donut || null;
    const uid = acc?.uid || '';
    return `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
        <span style="font-size:0.78rem;color:var(--text-muted);">Live data from <code>donutapi.xyz</code></span>
        <button type="button" class="btn btn-secondary btn-sm" id="modal-btn-refresh-donut" onclick="AccountsView.refreshModalDonutStats('${uid}')">
          Fetch / Refresh DonutSMP
        </button>
      </div>
      ${donut ? `
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(150px, 1fr));gap:12px;">
          <div class="stat-card" style="padding:14px;">
            <div class="stat-label">Balance</div>
            <div class="stat-value" style="font-size:1.25rem;color:var(--primary);">${OverviewView.formatCoins(donut.money || 0)}</div>
            <div class="stat-sub">${donut.moneyMillions || 0}M coins</div>
          </div>
          <div class="stat-card" style="padding:14px;">
            <div class="stat-label">Playtime</div>
            <div class="stat-value" style="font-size:1.25rem;">${donut.playtimeDays || 0}d</div>
            <div class="stat-sub">${donut.playtimeHours || 0}h total</div>
          </div>
          <div class="stat-card" style="padding:14px;">
            <div class="stat-label">Shards</div>
            <div class="stat-value" style="font-size:1.25rem;">${Number(donut.shards || 0).toLocaleString()}</div>
            <div class="stat-sub">Mobs: ${Number(donut.mobsKilled || 0).toLocaleString()}</div>
          </div>
          <div class="stat-card" style="padding:14px;">
            <div class="stat-label">Kills / Deaths</div>
            <div class="stat-value" style="font-size:1.25rem;">${donut.kills || 0} / ${donut.deaths || 0}</div>
            <div class="stat-sub">Broken: ${Number(donut.brokenBlocks || 0).toLocaleString()}</div>
          </div>
        </div>
      ` : `
        <div style="text-align:center;padding:30px;color:var(--text-dim);">
          No DonutSMP stats fetched yet. Click <b>Fetch / Refresh DonutSMP</b> above.
        </div>
      `}
    `;
  },

  async refreshDonut(uid, btn) {
    if (!uid) return;
    const origHtml = btn ? btn.innerHTML : '';
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<span style="font-size:0.75rem;">...</span>';
    }
    try {
      await API.post(`/api/accounts/${encodeURIComponent(uid)}/refresh-donut`, {});
      Toasts.success('DonutSMP stats updated');
      this.loadAccounts();
    } catch (err) {
      Toasts.error(err.message || 'Failed to fetch DonutSMP stats');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = origHtml;
      }
    }
  },

  async refreshModalDonutStats(uid) {
    if (!uid) return;
    const btn = document.getElementById('modal-btn-refresh-donut');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Fetching...';
    }
    try {
      const res = await API.post(`/api/accounts/${encodeURIComponent(uid)}/refresh-donut`, {});
      const container = document.getElementById('modal-tab-content-donut');
      if (container && res?.data) {
        container.innerHTML = this.renderModalDonutTab(res.data);
      }
      Toasts.success('DonutSMP stats updated');
      this.loadAccounts();
    } catch (err) {
      Toasts.error(err.message || 'Failed to fetch DonutSMP stats');
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Fetch / Refresh DonutSMP';
      }
    }
  },

  switchModalTab(tabId) {
    ['creds', 'extra', 'stats', 'donut'].forEach(t => {
      const btn = document.getElementById(`modal-tab-btn-${t}`);
      const content = document.getElementById(`modal-tab-content-${t}`);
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
  },

  openAddAccountModal() {
    const bodyHtml = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
        <div class="form-group">
          <label class="form-label" for="add-acc-username">Minecraft username</label>
          <input type="text" id="add-acc-username" class="form-input" placeholder="e.g. Steve" />
        </div>
        <div class="form-group">
          <label class="form-label" for="add-acc-email">Email address *</label>
          <input type="email" id="add-acc-email" class="form-input" placeholder="user@domain.com" required />
        </div>
        <div class="form-group">
          <label class="form-label" for="add-acc-password">Password</label>
          <input type="text" id="add-acc-password" class="form-input" placeholder="Account password" />
        </div>
        <div class="form-group">
          <label class="form-label" for="add-acc-rec">25-digit recovery code</label>
          <input type="text" id="add-acc-rec" class="form-input" placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX" />
        </div>
        <div class="form-group">
          <label class="form-label" for="add-acc-sec">Secondary email</label>
          <input type="text" id="add-acc-sec" class="form-input" placeholder="backup@domain.com" />
        </div>
        <div class="form-group">
          <label class="form-label" for="add-acc-key">Secret key (2FA TOTP)</label>
          <input type="text" id="add-acc-key" class="form-input" placeholder="Secret key" />
        </div>
        <div class="form-group">
          <label class="form-label" for="add-acc-mc">Owns MC</label>
          <select id="add-acc-mc" class="form-select">
            <option value="Purchased">Purchased</option>
            <option value="Xbox Game Pass">Game Pass</option>
            <option value="No MC">No MC</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="add-acc-capes">Capes</label>
          <input type="text" id="add-acc-capes" class="form-input" placeholder="e.g. Migrator, 15th Anniversary" />
        </div>
      </div>
    `;

    Modal.open({
      title: 'Add Manual Account Entry',
      bodyHtml,
      footerHtml: `
        <button class="btn btn-secondary" onclick="Modal.close()">Cancel</button>
        <button class="btn btn-primary" onclick="AccountsView.submitAddAccount()">Save account</button>
      `
    });
  },

  async submitAddAccount() {
    const username = document.getElementById('add-acc-username').value;
    const email = document.getElementById('add-acc-email').value;
    const password = document.getElementById('add-acc-password').value;
    const recoverycode = document.getElementById('add-acc-rec').value;
    const secemail = document.getElementById('add-acc-sec').value;
    const secretkey = document.getElementById('add-acc-key').value;
    const ownsmc = document.getElementById('add-acc-mc').value;
    const capes = document.getElementById('add-acc-capes').value;

    if (!email) {
      Toasts.error('Email address is required');
      return;
    }

    try {
      await API.post('/api/accounts', {
        username, email, password, recoverycode, secemail, secretkey, ownsmc, capes
      });
      Modal.close();
      Toasts.success('Account registered successfully!');
      this.loadAccounts();
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  openMoveModal(uid) {
    const bodyHtml = `
      <div class="form-group">
        <label class="form-label">Target Discord User ID</label>
        <input type="text" id="move-target-user-id" class="form-input" placeholder="Enter recipient Discord ID" />
      </div>
    `;

    Modal.open({
      title: `Transfer Account (${uid})`,
      bodyHtml,
      footerHtml: `
        <button class="btn btn-secondary" onclick="Modal.close()">Cancel</button>
        <button class="btn btn-primary" onclick="AccountsView.submitMoveAccount('${uid}')">Transfer</button>
      `
    });
  },

  async submitMoveAccount(uid) {
    const targetUserId = document.getElementById('move-target-user-id').value;
    if (!targetUserId) {
      Toasts.error('Target User ID required');
      return;
    }

    try {
      await API.post(`/api/accounts/${uid}/move`, { targetUserId });
      Modal.close();
      Toasts.success(`Account transferred to ${targetUserId}`);
      this.loadAccounts();
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async deleteAccount(uid) {
    if (!confirm(`Are you sure you want to delete account ${uid}?`)) return;

    try {
      await API.delete(`/api/accounts/${uid}`);
      Toasts.success('Account deleted');
      this.loadAccounts();
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async confirmDeleteAll() {
    if (!confirm('DANGER: Are you sure you want to delete ALL your accounts? This action cannot be reversed.')) return;

    try {
      await API.delete('/api/accounts');
      Toasts.success('All accounts deleted');
      this.loadAccounts();
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  openSecureAccountModal(defaultType = 'otp') {
    const bodyHtml = `
      <div class="form-group">
        <label class="form-label" for="acc-secure-type">Secure Type</label>
        <select id="acc-secure-type" class="form-input" onchange="AccountsView.onSecureTypeChange(this.value)">
          <option value="otp" ${defaultType === 'otp' ? 'selected' : ''}>OTP Secure (Email + Verification Code)</option>
          <option value="rec" ${defaultType === 'rec' ? 'selected' : ''}>Recovery Code (25-Character Code)</option>
          <option value="zyger" ${defaultType === 'zyger' ? 'selected' : ''}>Zyger (Password + 2FA TOTP Secret)</option>
          <option value="bulk-rec" ${defaultType === 'bulk-rec' ? 'selected' : ''}>Bulk Recovery Codes (Multiple Lines)</option>
          <option value="bulk-otp" ${defaultType === 'bulk-otp' ? 'selected' : ''}>Bulk OTP (Multiple Lines)</option>
        </select>
      </div>
      <div id="acc-secure-fields"></div>
      <div id="acc-secure-result" style="display:none;margin-top:12px;"></div>
    `;

    Modal.open({
      title: 'Secure an Account',
      bodyHtml,
      footerHtml: `
        <button type="button" class="btn btn-secondary btn-sm" onclick="Modal.close(); App.navigate('secure');">Securing Rules</button>
        <div style="flex:1;"></div>
        <button type="button" class="btn btn-secondary" onclick="Modal.close()">Cancel</button>
        <button type="button" id="btn-acc-secure-submit" class="btn btn-primary" onclick="AccountsView.submitSecureAccount()">Run Secure</button>
      `,
      maxWidth: '560px',
      onOpen: () => this.onSecureTypeChange(defaultType)
    });
  },

  onSecureTypeChange(type) {
    const container = document.getElementById('acc-secure-fields');
    const resultBox = document.getElementById('acc-secure-result');
    if (resultBox) {
      resultBox.style.display = 'none';
      resultBox.innerHTML = '';
    }
    if (!container) return;

    if (type === 'otp') {
      container.innerHTML = `
        <div class="form-group">
          <label class="form-label" for="acc-sec-email">Account Email *</label>
          <input type="email" id="acc-sec-email" class="form-input" placeholder="user@outlook.com" required />
        </div>
        <div class="form-group">
          <label class="form-label" for="acc-sec-otp">One-Time Verification Code (OTP) *</label>
          <input type="text" id="acc-sec-otp" class="form-input" placeholder="6–7 digit code" maxlength="7" required />
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="acc-sec-ign">New Minecraft IGN (Optional)</label>
          <input type="text" id="acc-sec-ign" class="form-input" placeholder="3–16 characters" />
        </div>
      `;
    } else if (type === 'rec') {
      container.innerHTML = `
        <div class="form-group">
          <label class="form-label" for="acc-sec-email">Account Email *</label>
          <input type="email" id="acc-sec-email" class="form-input" placeholder="user@outlook.com" required />
        </div>
        <div class="form-group">
          <label class="form-label" for="acc-sec-rec">25-Character Recovery Code *</label>
          <input type="text" id="acc-sec-rec" class="form-input" style="font-family:var(--font-mono);" placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX" required />
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="acc-sec-ign">New Minecraft IGN (Optional)</label>
          <input type="text" id="acc-sec-ign" class="form-input" placeholder="3–16 characters" />
        </div>
      `;
    } else if (type === 'zyger') {
      container.innerHTML = `
        <div class="form-group">
          <label class="form-label" for="acc-sec-email">Account Email *</label>
          <input type="email" id="acc-sec-email" class="form-input" placeholder="user@outlook.com" required />
        </div>
        <div class="form-group">
          <label class="form-label" for="acc-sec-pass">Password *</label>
          <input type="password" id="acc-sec-pass" class="form-input" placeholder="Current Microsoft password" required />
        </div>
        <div class="form-group">
          <label class="form-label" for="acc-sec-secret">2FA TOTP Secret Key *</label>
          <input type="text" id="acc-sec-secret" class="form-input" style="font-family:var(--font-mono);" placeholder="Base32 2FA secret key" required />
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="acc-sec-ign">New Minecraft IGN (Optional)</label>
          <input type="text" id="acc-sec-ign" class="form-input" placeholder="3–16 characters" />
        </div>
      `;
    } else if (type === 'bulk-rec') {
      container.innerHTML = `
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="acc-sec-lines">Lines (email:recoverycode or email:recoverycode:mcign) *</label>
          <textarea id="acc-sec-lines" class="form-input" rows="5" style="font-family:var(--font-mono);" placeholder="user1@outlook.com:XXXXX-XXXXX-XXXXX-XXXXX-XXXXX&#10;user2@outlook.com:YYYYY-YYYYY-YYYYY-YYYYY-YYYYY:NewIGN"></textarea>
        </div>
      `;
    } else if (type === 'bulk-otp') {
      container.innerHTML = `
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="acc-sec-lines">Lines (email:otp or email:otp:mcign) *</label>
          <textarea id="acc-sec-lines" class="form-input" rows="5" style="font-family:var(--font-mono);" placeholder="user1@outlook.com:524183&#10;user2@outlook.com:918273:NewIGN"></textarea>
        </div>
      `;
    }
  },

  async submitSecureAccount() {
    const type = document.getElementById('acc-secure-type')?.value || 'otp';
    const btn = document.getElementById('btn-acc-secure-submit');
    const resultBox = document.getElementById('acc-secure-result');

    let endpoint = '/api/secure/otp';
    let payload = {};

    if (type === 'otp') {
      const email = document.getElementById('acc-sec-email')?.value.trim() || '';
      const otp = document.getElementById('acc-sec-otp')?.value.trim() || '';
      const mcign = document.getElementById('acc-sec-ign')?.value.trim() || '';
      if (!email || !otp) return Toasts.warning('Email and OTP are required');
      endpoint = '/api/secure/otp';
      payload = { email, otp, mcign: mcign || null };
    } else if (type === 'rec') {
      const email = document.getElementById('acc-sec-email')?.value.trim() || '';
      const recoveryCode = document.getElementById('acc-sec-rec')?.value.trim() || '';
      const mcign = document.getElementById('acc-sec-ign')?.value.trim() || '';
      if (!email || !recoveryCode) return Toasts.warning('Email and Recovery Code are required');
      endpoint = '/api/secure/rec';
      payload = { email, recoveryCode, mcign: mcign || null };
    } else if (type === 'zyger') {
      const email = document.getElementById('acc-sec-email')?.value.trim() || '';
      const password = document.getElementById('acc-sec-pass')?.value.trim() || '';
      const secretKey = document.getElementById('acc-sec-secret')?.value.trim() || '';
      const mcign = document.getElementById('acc-sec-ign')?.value.trim() || '';
      if (!email || !password || !secretKey) return Toasts.warning('Email, Password, and Secret Key are required');
      endpoint = '/api/secure/zyger';
      payload = { email, password, secretKey, mcign: mcign || null };
    } else if (type === 'bulk-rec' || type === 'bulk-otp') {
      const lines = document.getElementById('acc-sec-lines')?.value.trim() || '';
      if (!lines) return Toasts.warning('Enter at least one line');
      endpoint = type === 'bulk-rec' ? '/api/secure/bulk-rec' : '/api/secure/bulk-otp';
      payload = { lines };
    }

    App.buttonLoading(btn, 'Securing...');
    try {
      const res = await API.post(endpoint, payload);
      Toasts.success(res.message || 'Securing completed!');
      this.loadAccounts();

      if (type.startsWith('bulk-') && Array.isArray(res.results) && resultBox) {
        resultBox.style.display = 'block';
        resultBox.innerHTML = `
          <div class="sc-info-rows">
            ${res.results.map(r => `
              <div class="sc-info-row">
                <span class="sc-info-key">${AccountDetailView.escapeHtml(r.email)}</span>
                <span class="badge-tag ${r.success ? 'success' : 'danger'}">${r.success ? 'Secured' : AccountDetailView.escapeHtml(r.error || 'Failed')}</span>
              </div>
            `).join('')}
          </div>
        `;
      } else {
        Modal.close();
      }
    } catch (err) {
      if (resultBox) {
        resultBox.style.display = 'block';
        resultBox.innerHTML = `<div class="sc-auth-error">${AccountDetailView.escapeHtml(err.message || 'Securing failed')}</div>`;
      }
      Toasts.error(err.message || 'Securing failed');
    } finally {
      App.buttonReset(btn);
    }
  },

  toggleSelect(uid, checked) {
    if (checked) this.state.selectedUids.add(uid);
    else this.state.selectedUids.delete(uid);
    this.updateBulkBar();
  },

  selectAllPage() {
    for (const acc of this._lastAccounts) {
      if (acc.uid) this.state.selectedUids.add(acc.uid);
    }
    document.querySelectorAll('.sc-acc-check').forEach(cb => { cb.checked = true; });
    this.updateBulkBar();
  },

  clearSelection() {
    this.state.selectedUids.clear();
    document.querySelectorAll('.sc-acc-check').forEach(cb => { cb.checked = false; });
    this.updateBulkBar();
  },

  updateBulkBar() {
    const bar = document.getElementById('accounts-bulk-bar');
    const countEl = document.getElementById('accounts-bulk-count');
    if (!bar || !countEl) return;
    const count = this.state.selectedUids.size;
    bar.style.display = count > 0 ? 'flex' : 'none';
    countEl.textContent = `${count} selected`;
  },

  bulkExportSelected() {
    const picked = this._lastAccounts.filter(a => this.state.selectedUids.has(a.uid));
    if (!picked.length) return;
    const lines = picked.map(a => `${a.username || 'Unknown'} | ${a.email || ''} | ${a.password || ''} | ${a.recoverycode || ''} | ${a.capes || 'None'}`);
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `secured-cat-export-${Date.now()}.txt`;
    link.click();
    URL.revokeObjectURL(url);
    Toasts.success(`Exported ${picked.length} account(s)`);
  },

  async bulkDeleteSelected() {
    const uids = Array.from(this.state.selectedUids);
    if (!uids.length) return;
    if (!confirm(`Delete ${uids.length} selected account(s) permanently?`)) return;
    let deleted = 0;
    for (const uid of uids) {
      try {
        await API.delete(`/api/accounts/${encodeURIComponent(uid)}`);
        this.state.selectedUids.delete(uid);
        deleted++;
      } catch (_) {}
    }
    this.updateBulkBar();
    Toasts.success(`Deleted ${deleted} account(s)`);
    await this.loadAccounts();
  }
};

window.AccountsView = AccountsView;
