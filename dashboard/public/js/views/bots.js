// Bot Fleet & Control Deck View Module (Full Screenshot Feature Parity)
const BotsView = {
  defaultDomain: '',
  selectedBotId: null,
  activeSettingsTab: 'overview',
  botSettingsData: null,
  _fleetBotsCache: [],
  _fleetFilter: 'all',
  _fleetQuery: '',
  _isDirty: false,
  _openAccordions: new Set([
    'presence', 'intents', 'webhook', 'owner',
    'srv_conn', 'srv_channels',
    'security', 'profile', 'minecraft', 'aliases',
    'verify_flow', 'verify_channels',
    'roles_cfg', 'name_mod', 'claim_limits', 'blacklist',
    'modal_user', 'modal_email',
    'embed_panel', 'embed_media', 'embed_fields'
  ]),
  _templateId: 'bare_logs',
  _templateGame: 'bedwars',
  _blacklistTab: 'emails',
  _interactionsTab: 'buttons',
  _selectedEmbedType: 'main',
  _embedsCache: {},
  _buttonsCache: {},
  _modalsCache: {},
  _presetsCache: [],
  _subusersCache: [],
  _searchQuery: '',

  async render() {
    const container = document.getElementById('view-content');
    if (this.selectedBotId) {
      await this.renderBotSettings(this.selectedBotId);
      return;
    }

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <span class="card-title"><svg class="sc-ic" width="18" height="18" aria-hidden="true"><use href="/assets/icons/sprite.svg#bot-slot"/></svg> Bot fleet</span>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.fleetAction('sync_all')">Sync all</button>
            <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.fleetAction('restart_all')">Restart all</button>
            <button type="button" class="btn btn-secondary btn-sm" onclick="App.navigate('guide')">
              <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#book"/></svg> Setup guide
            </button>
            <button class="btn btn-primary btn-sm" onclick="BotsView.openAddBotModal()">
              <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#plus"/></svg> Add bot
            </button>
          </div>
        </div>
        <div class="card-body">
          <div id="bots-stats-row" style="margin-bottom:20px;"></div>
          <div id="bots-table-container">
            ${App.skeleton('fleet', 3)}
          </div>
        </div>
      </div>
    `;

    await this.loadBots();
  },

  async loadBots() {
    const tableContainer = document.getElementById('bots-table-container');
    const statsRow = document.getElementById('bots-stats-row');
    if (!tableContainer) return;

    try {
      const res = await API.get('/api/bots');
      const { bots, usedSlots, maxSlots, defaultDomain } = res.data;
      this.defaultDomain = defaultDomain || '';
      this._fleetBotsCache = bots || [];

      statsRow.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding:14px 18px;background:rgba(14,10,22,0.72);border:1px solid var(--border-color);border-radius:12px;">
          <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;">
            <div>
              <span style="color:var(--text-dim);font-size:0.8rem;">Allocated bot slots:</span>
              <span class="sc-stat-num" style="font-weight:700;font-size:1.05rem;margin-left:8px;color:${usedSlots >= maxSlots ? 'var(--warning)' : '#34d399'};">
                ${usedSlots} / ${maxSlots} used
              </span>
            </div>
            <div class="sc-segmented" role="tablist" aria-label="Filter bots">
              <button type="button" class="sc-seg-btn ${this._fleetFilter === 'all' ? 'active' : ''}" onclick="BotsView.setFleetFilter('all')">All (${bots.length})</button>
              <button type="button" class="sc-seg-btn ${this._fleetFilter === 'running' ? 'active' : ''}" onclick="BotsView.setFleetFilter('running')">Running</button>
              <button type="button" class="sc-seg-btn ${this._fleetFilter === 'stopped' ? 'active' : ''}" onclick="BotsView.setFleetFilter('stopped')">Stopped</button>
              <button type="button" class="sc-seg-btn ${this._fleetFilter === 'warnings' ? 'active' : ''}" onclick="BotsView.setFleetFilter('warnings')">Warnings</button>
            </div>
          </div>
          <input type="search" id="fleet-search-input" class="form-input" style="max-width:230px;padding:7px 12px;font-size:0.82rem;" placeholder="Search bots…" value="${AccountDetailView.escapeHtml(this._fleetQuery)}" oninput="BotsView.setFleetQuery(this.value)" />
        </div>
      `;

      if (!bots.length) {
        tableContainer.innerHTML = `
          <div class="sc-orbital-empty">
            <img src="/assets/orbital-network.svg" alt="" width="112" height="88" style="margin-bottom:10px;opacity:0.88;" />
            <h4 style="color:var(--text-main);margin-top:4px;">No bots registered</h4>
            <p style="font-size:0.85rem;margin-top:6px;color:var(--text-muted);max-width:44ch;">Add a Discord bot token to launch your securing and verification workspace.</p>
            <div style="margin-top:16px;">
              <button type="button" class="btn btn-primary btn-sm" onclick="BotsView.openAddBotModal()">Add your first bot</button>
            </div>
          </div>
        `;
        return;
      }

      const q = (this._fleetQuery || '').trim().toLowerCase();
      const filtered = bots.filter(b => {
        if (this._fleetFilter === 'running' && b.isRunning === false) return false;
        if (this._fleetFilter === 'stopped' && b.isRunning !== false) return false;
        if (this._fleetFilter === 'warnings' && !(b.warnings && b.warnings.length)) return false;
        if (q) {
          const hay = `${b.lastsavedname || ''} ${b.prefix || ''} ${b.domain || ''} ${b.server_id || ''} ${b.botnumber || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      if (!filtered.length) {
        tableContainer.innerHTML = `
          <div class="sc-orbital-empty">
            <p class="sc-empty-title">No bots match this filter</p>
            <p class="sc-empty-sub">Clear your search or switch the status filter above.</p>
            <button type="button" class="btn btn-secondary btn-sm" style="margin-top:10px;" onclick="BotsView._fleetFilter='all';BotsView._fleetQuery='';BotsView.renderFleetGrid();">Reset filters</button>
          </div>
        `;
        return;
      }

      this._paintFleetCards(filtered, tableContainer);
    } catch (err) {
      tableContainer.innerHTML = `<div style="color:var(--danger);padding:20px;">Failed to load bots: ${AccountDetailView.escapeHtml(err.message)}</div>`;
    }
  },

  async openBotSettings(botId, tab = 'bot') {
    this.selectedBotId = botId;
    this.activeSettingsTab = tab;
    await this.renderBotSettings(botId);
  },

  backToFleet() {
    this.selectedBotId = null;
    this.botSettingsData = null;
    this._searchQuery = '';
    this.render();
  },

  _isSaveableTab(tab) {
    return ['bot', 'server', 'autosecure', 'verification', 'roles'].includes(tab);
  },

  switchSettingsTab(tab, force = false) {
    if (!force && this._isDirty && tab !== this.activeSettingsTab && this._isSaveableTab(this.activeSettingsTab)) {
      const bar = document.getElementById('sc-unsaved-bar');
      if (bar) {
        bar.classList.remove('is-shaking');
        void bar.offsetWidth;
        bar.classList.add('is-shaking');
        setTimeout(() => bar.classList.remove('is-shaking'), 900);
      }
      const curTab = this.activeSettingsTab;
      const botId = this.selectedBotId;
      Modal.open({
        title: 'Unsaved changes',
        bodyHtml: `<p style="margin:0;color:var(--text-muted);font-size:0.9rem;">Careful — you have unsaved changes in this tab. Save them before switching?</p>`,
        footerHtml: `
          <button type="button" class="btn btn-danger" style="margin-right:auto;" onclick="Modal.close();BotsView.discardChanges('${tab}')">Discard changes</button>
          <button type="button" class="btn btn-secondary" onclick="Modal.close()">Keep editing</button>
          <button type="button" class="btn btn-primary" onclick="Modal.close();BotsView.saveActiveTabChanges('${tab}', ${botId}, '${curTab}')">Save changes</button>
        `
      });
      return;
    }
    this.activeSettingsTab = tab;
    this._searchQuery = '';
    this.paintBotSettings();
  },

  toggleAccordion(key) {
    if (this._openAccordions.has(key)) this._openAccordions.delete(key);
    else this._openAccordions.add(key);
    const card = document.querySelector(`[data-acc-key="${key}"]`);
    if (card) card.classList.toggle('is-open', this._openAccordions.has(key));
  },

  filterSettings(q) {
    this._searchQuery = (q || '').toLowerCase().trim();
    const stage = document.getElementById('bot-tab-stage');
    if (!stage) return;
    const rows = stage.querySelectorAll('.sc-setting-row');
    rows.forEach(r => {
      const txt = r.textContent.toLowerCase();
      r.style.display = !this._searchQuery || txt.includes(this._searchQuery) ? '' : 'none';
    });
    if (this._searchQuery) {
      stage.querySelectorAll('.sc-acc-card').forEach(c => c.classList.add('is-open'));
    }
  },

  async renderBotSettings(botId) {
    const container = document.getElementById('view-content');
    container.innerHTML = App.skeleton('workspace');

    try {
      const [settingsRes, embedsRes, buttonsRes, modalsRes, presetsRes, subusersRes] = await Promise.all([
        API.get(`/api/bots/${botId}/settings`),
        API.get('/api/builder/embeds').catch(() => ({ embeds: [] })),
        API.get('/api/builder/buttons').catch(() => ({ buttons: [] })),
        API.get('/api/builder/modals').catch(() => ({ modals: [] })),
        API.get('/api/builder/presets').catch(() => ({ presets: [] })),
        API.get('/api/builder/subusers').catch(() => ({ subusers: [] }))
      ]);

      this.botSettingsData = settingsRes.data;

      const embMap = {};
      for (const row of (embedsRes.embeds || [])) {
        if (row?.type) embMap[row.type] = typeof row.embed === 'string' ? JSON.parse(row.embed) : (row.embed || {});
      }
      this._embedsCache = embMap;

      const btnMap = {};
      for (const row of (buttonsRes.buttons || [])) {
        if (row?.type) {
          try { btnMap[row.type] = typeof row.button === 'string' ? JSON.parse(row.button) : (row.button || {}); } catch (_) {}
        }
      }
      this._buttonsCache = btnMap;

      const modMap = {};
      for (const row of (modalsRes.modals || [])) {
        if (row?.type) {
          try { modMap[row.type] = typeof row.modal === 'string' ? JSON.parse(row.modal) : (row.modal || {}); } catch (_) {}
        }
      }
      this._modalsCache = modMap;

      this._presetsCache = Array.isArray(presetsRes.presets) ? presetsRes.presets : [];
      this._subusersCache = Array.isArray(subusersRes.subusers) ? subusersRes.subusers : [];

      this.paintBotSettings();
    } catch (err) {
      container.innerHTML = `<div class="card"><div class="card-body" style="color:var(--danger);">Failed to load bot settings: ${AccountDetailView.escapeHtml(err.message)}</div></div>`;
    }
  },

  _acc(key, title, summary, innerHtml) {
    const isOpen = this._openAccordions.has(key);
    return `
      <div class="sc-acc-card ${isOpen ? 'is-open' : ''}" data-acc-key="${key}">
        <button type="button" class="sc-acc-head" onclick="BotsView.toggleAccordion('${key}')">
          <div>
            <div class="sc-acc-title">${title}</div>
            <div class="sc-acc-sub">${summary}</div>
          </div>
          <span class="sc-acc-chevron" aria-hidden="true">
            <svg class="sc-ic" width="14" height="14"><use href="/assets/icons/sprite.svg#chevron-left"/></svg>
          </span>
        </button>
        <div class="sc-acc-body">${innerHtml}</div>
      </div>
    `;
  },

  _toggleRow(id, label, desc, checked) {
    return `
      <div class="sc-setting-row">
        <div class="sc-setting-info">
          <div class="sc-setting-label">${label}</div>
          <div class="sc-setting-desc">${desc}</div>
        </div>
        <label class="sc-switch" aria-label="${label}">
          <input type="checkbox" id="${id}" ${checked ? 'checked' : ''} />
          <span class="sc-switch-track"></span>
        </label>
      </div>
    `;
  },

  _inputRow(id, label, desc, value, placeholder = '', type = 'text', oninput = '') {
    const esc = (v) => AccountDetailView.escapeHtml(v ?? '');
    return `
      <div class="sc-setting-row sc-setting-row--col">
        <div class="sc-setting-info">
          <div class="sc-setting-label">${label}</div>
          <div class="sc-setting-desc">${desc}</div>
        </div>
        <input type="${type}" id="${id}" class="form-input" value="${esc(value)}" placeholder="${esc(placeholder)}" ${oninput ? `oninput="${oninput}"` : ''} />
      </div>
    `;
  },

  _discordPickRow(id, label, desc, kind, currentVal, placeholder = '') {
    const esc = (v) => AccountDetailView.escapeHtml(v ?? '');
    const meta = this.botSettingsData?.bot?.extra?._guild_meta || {};
    const rawCur = String(currentVal || '').split('|')[0];
    const items = kind === 'role'
      ? (meta.roles || []).map(r => ({ id: r.id, label: `@${r.name}` }))
      : (meta.channels || [])
          .filter(c => kind === 'voice' ? c.type === 2 : c.type !== 2)
          .map(c => ({ id: c.id, label: `${c.type === 2 ? '🔊' : '#'} ${c.name}` }));

    if (!items.length) {
      return this._inputRow(id, label, desc, currentVal, placeholder);
    }

    const hasMatch = items.some(x => String(x.id) === rawCur);
    return `
      <div class="sc-setting-row sc-setting-row--col">
        <div class="sc-setting-info">
          <div class="sc-setting-label">${label}</div>
          <div class="sc-setting-desc">${desc}</div>
        </div>
        <div style="display:grid;grid-template-columns:1fr minmax(120px,0.7fr);gap:8px;width:100%;">
          <select class="form-select" aria-label="${esc(label)} picker" onchange="const inp=document.getElementById('${id}');if(inp&&this.value){inp.value=this.value;BotsView.markDirty();}">
            <option value="">— Select ${kind === 'role' ? 'role' : 'channel'} —</option>
            ${items.map(x => `<option value="${esc(x.id)}" ${String(x.id) === rawCur ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}
            ${!hasMatch && rawCur ? `<option value="${esc(rawCur)}" selected>Custom (${esc(rawCur)})</option>` : ''}
          </select>
          <input type="text" id="${id}" class="form-input" style="font-family:var(--font-mono);font-size:0.8rem;" value="${esc(currentVal)}" placeholder="${esc(placeholder)}" />
        </div>
      </div>
    `;
  },

  async refreshGuildMeta(botId) {
    try {
      const serverId = document.getElementById('bot-cfg-server')?.value?.trim() || this.botSettingsData?.bot?.server_id || '';
      const res = await API.post(`/api/bots/${botId}/refresh-guild`, { serverId });
      Toasts.success(res.message || 'Discord channels & roles refreshed');
      if (this.botSettingsData?.bot) {
        this.botSettingsData.bot.extra = this.botSettingsData.bot.extra || {};
        this.botSettingsData.bot.extra._guild_meta = res.guildMeta;
      }
      this.paintBotSettings();
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  _selectRow(id, label, desc, options, currentVal) {
    const esc = (v) => AccountDetailView.escapeHtml(v ?? '');
    return `
      <div class="sc-setting-row sc-setting-row--col">
        <div class="sc-setting-info">
          <div class="sc-setting-label">${label}</div>
          <div class="sc-setting-desc">${desc}</div>
        </div>
        <select id="${id}" class="form-select">
          ${options.map(o => `<option value="${esc(o.value)}" ${String(currentVal) === String(o.value) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
        </select>
      </div>
    `;
  },

  _pillRow(hiddenId, label, desc, options, currentVal) {
    const esc = (v) => AccountDetailView.escapeHtml(v ?? '');
    return `
      <div class="sc-setting-row">
        <div class="sc-setting-info">
          <div class="sc-setting-label">${label}</div>
          <div class="sc-setting-desc">${desc}</div>
        </div>
        <input type="hidden" id="${hiddenId}" value="${esc(currentVal)}" />
        <div class="sc-pill-group">
          ${options.map(o => `
            <button type="button" class="sc-pill-opt ${String(currentVal) === String(o.value) ? 'is-selected' : ''}" onclick="BotsView._pickPill('${hiddenId}', '${esc(o.value)}', this)">${esc(o.label)}</button>
          `).join('')}
        </div>
      </div>
    `;
  },

  _pickPill(hiddenId, val, btnEl) {
    const input = document.getElementById(hiddenId);
    if (input) input.value = val;
    const group = btnEl?.parentElement;
    if (group) {
      group.querySelectorAll('.sc-pill-opt').forEach(b => b.classList.remove('is-selected'));
      btnEl.classList.add('is-selected');
    }
  },

  paintBotSettings() {
    const container = document.getElementById('view-content');
    if (!container || !this.botSettingsData) return;

    const { bot, blacklistedUsers = [], blacklistedEmails = [], availableDomains = [] } = this.botSettingsData;
    const esc = (v) => AccountDetailView.escapeHtml(v ?? '');
    const botId = bot.id;
    const bName = esc(bot.lastsavedname || `Bot #${bot.botnumber || botId}`);

    const tabs = [
      { id: 'overview', label: 'Overview', icon: 'overview' },
      { id: 'bot', label: 'Bot', icon: 'bot-slot' },
      { id: 'server', label: 'Server', icon: 'server' },
      { id: 'templates', label: 'Templates', icon: 'layers-grid' },
      { id: 'autosecure', label: 'AutoSecure', icon: 'shield-check' },
      { id: 'verification', label: 'Verification', icon: 'check' },
      { id: 'roles', label: 'Roles & Blacklist', icon: 'lock' },
      { id: 'modals', label: 'Modals', icon: 'code' },
      { id: 'users', label: 'Users', icon: 'accounts' },
      { id: 'commands', label: 'Commands', icon: 'code' },
      { id: 'buttons', label: 'Buttons', icon: 'sparkles' },
      { id: 'embeds', label: 'Embeds', icon: 'maximize' },
      { id: 'audit', label: 'Audit log', icon: 'book' }
    ];

    const switcherOpts = (this._fleetBotsCache && this._fleetBotsCache.length)
      ? this._fleetBotsCache
      : [bot];

    container.innerHTML = `
      <div class="sc-bot-header">
        <div class="sc-bot-topbar-row">
          <button type="button" class="sc-bot-back" onclick="BotsView.backToFleet()">
            <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#chevron-left"/></svg>
            Back to My Bots
          </button>

          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <div id="sc-unsaved-bar" class="sc-unsaved-bar ${this._isDirty ? 'is-visible' : ''}">
              <span id="sc-unsaved-pill" class="sc-unsaved-pill is-visible">Careful — you have unsaved changes!</span>
              <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.discardChanges()">Reset</button>
              <button type="button" class="btn btn-primary btn-sm" onclick="BotsView.saveActiveTabChanges()">Save Changes</button>
            </div>
            ${switcherOpts.length > 1 ? `
              <select class="sc-bot-switcher" aria-label="Switch active bot" onchange="if(this.value) BotsView.openBotSettings(Number(this.value))">
                ${switcherOpts.map(sb => `<option value="${sb.id}" ${sb.id === botId ? 'selected' : ''}>${esc(sb.lastsavedname || `Bot #${sb.botnumber || sb.id}`)}</option>`).join('')}
              </select>
            ` : ''}
          </div>
        </div>

        <div class="sc-bot-identity">
          <div class="sc-bot-avatar" style="overflow:hidden;">
            ${bot.avatarUrl
              ? `<img src="${esc(bot.avatarUrl)}" alt="${bName}" width="44" height="44" style="width:100%;height:100%;object-fit:cover;display:block;" />`
              : `<svg class="sc-ic" width="22" height="22" aria-hidden="true"><use href="/assets/icons/sprite.svg#bot-slot"/></svg>`}
          </div>
          <div style="flex:1;min-width:200px;">
            <div class="sc-bot-title">${bName}</div>
            <div class="sc-bot-badges">
              <span class="sc-status-pill-inline" style="${bot.isRunning === false ? 'background:rgba(239,68,68,0.12);border-color:rgba(239,68,68,0.32);color:#fca5a5;' : ''}">Bot #${bot.botnumber || botId} ${bot.isRunning === false ? 'stopped' : 'running'}</span>
              <span class="badge-tag">${esc(bot.domain || this.defaultDomain || 'Default domain')}</span>
              <span class="badge-tag">Prefix: ${esc(bot.prefix || 'cat')}</span>
            </div>
          </div>
          <div style="min-width:210px;">
            <input type="search" id="bot-settings-search" class="form-input" style="padding:7px 14px;font-size:0.8rem;" placeholder="Search settings…" value="${esc(this._searchQuery)}" oninput="BotsView.filterSettings(this.value)" />
          </div>
        </div>

        <!-- Action Toolbar Pill Rail -->
        <div class="sc-pill-rail">
          ${bot.isRunning === false ? `
            <button type="button" class="sc-rail-btn is-primary" onclick="BotsView.startBot(${botId})">
              <svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#play"/></svg> Start
            </button>
          ` : `
            <button type="button" class="sc-rail-btn is-danger" onclick="BotsView.stopBot(${botId})">
              <svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#x"/></svg> Stop
            </button>
          `}
          <button type="button" class="sc-rail-btn" onclick="BotsView.restartBot(${botId})">
            <svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#refresh"/></svg> Restart
          </button>
          <button type="button" class="sc-rail-btn" onclick="BotsView.syncCommands(${botId})">
            <svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#sparkles"/></svg> Sync commands
          </button>
          <button type="button" class="sc-rail-btn is-primary" onclick="BotsView.copyInviteLink()">
            <svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#discord"/></svg> Invite to server
          </button>
          <button type="button" class="sc-rail-btn" onclick="BotsView.openChangeTokenModal(${botId})">
            <svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#key"/></svg> Change token
          </button>
          <button type="button" class="sc-rail-btn" onclick="BotsView.exportConfig(${botId})">
            <svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#download"/></svg> Export config
          </button>
          <button type="button" class="sc-rail-btn" onclick="BotsView.openImportConfigModal(${botId})">
            <svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#plus"/></svg> Import config
          </button>
          <button type="button" class="sc-rail-btn" onclick="App.navigate('guide')">
            <svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#book"/></svg> Setup guide
          </button>
          <button type="button" class="sc-rail-btn is-danger" onclick="BotsView.deleteBot(${botId}, true)">
            <svg class="sc-ic" width="13" height="13" aria-hidden="true"><use href="/assets/icons/sprite.svg#trash"/></svg> Delete bot
          </button>
        </div>

        <!-- 10 Sub-Tab Pill Strip -->
        <div class="sc-subtab-rail" role="tablist" aria-label="Bot control sections">
          ${tabs.map(t => `
            <button type="button" class="sc-subtab-btn ${this.activeSettingsTab === t.id ? 'active' : ''}" role="tab" aria-selected="${this.activeSettingsTab === t.id}" onclick="BotsView.switchSettingsTab('${t.id}')">
              <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#${t.icon}"/></svg>
              <span>${t.label}</span>
            </button>
          `).join('')}
        </div>
      </div>

      <div id="bot-tab-stage" oninput="BotsView.markDirty();BotsView.updateBotPreview()" onchange="BotsView.markDirty();BotsView.updateBotPreview()">
        ${this.renderActiveTab(bot, blacklistedUsers, blacklistedEmails, availableDomains)}
      </div>
    `;
    if (this.activeSettingsTab === 'embeds' && typeof BuilderView !== 'undefined') {
      BuilderView.selectedType = this._selectedEmbedType || 'main';
      BuilderView.loadAllUserEmbeds().then(() => {
        BuilderView.selectType(BuilderView.selectedType);
      });
    }
    if (this.activeSettingsTab === 'audit') {
      this.loadAuditLogs(botId);
    }
    this._connectSSE();
  },

  renderActiveTab(bot, blacklistedUsers, blacklistedEmails, availableDomains) {
    const esc = (v) => AccountDetailView.escapeHtml(v ?? '');
    const botId = bot.id;
    const ex = bot.extra || {};

    switch (this.activeSettingsTab) {
      case 'overview':
        return `
          <div class="sc-acc-stack">
            <div class="sc-health-grid">
              <div class="sc-health-item">
                <span>Bot status</span>
                <span class="badge-tag ${bot.isRunning === false ? 'danger' : 'success'}">${bot.isRunning === false ? 'Stopped' : 'Running'}</span>
              </div>
              <div class="sc-health-item">
                <span>Server link</span>
                <span class="badge-tag ${bot.server_id ? 'success' : 'warning'}">${bot.server_id ? esc(ex._guild_meta?.guildName || bot.server_id) : 'Not linked'}</span>
              </div>
              <div class="sc-health-item">
                <span>Logs &amp; Hits</span>
                <span class="badge-tag ${(bot.logs_channel && bot.hits_channel) ? 'success' : 'warning'}">${(bot.logs_channel && bot.hits_channel) ? 'Configured' : 'Incomplete'}</span>
              </div>
              <div class="sc-health-item">
                <span>Members intent</span>
                <span class="badge-tag ${ex.intent_members ? 'success' : 'warning'}">${ex.intent_members ? 'Enabled' : 'Disabled'}</span>
              </div>
              <div class="sc-health-item">
                <span>AutoSecure</span>
                <span class="badge-tag ${bot.auto_secure !== 0 ? 'success' : 'info'}">${bot.auto_secure !== 0 ? 'Active' : 'Read-only'}</span>
              </div>
              <div class="sc-health-item">
                <span>Verification mode</span>
                <span class="badge-tag primary">${ex.commercial_verify ? 'Multi-Method' : (ex.flow_mode === 'combined' ? 'Username + Email' : 'Username → Email')}</span>
              </div>
            </div>

            <div class="sc-acc-card" style="padding:18px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
                <div>
                  <div class="sc-setting-label">Workspace quick actions</div>
                  <div class="sc-setting-desc">Jump straight to core configuration or trigger live bot operations</div>
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <button type="button" class="btn btn-primary btn-sm" onclick="BotsView.switchSettingsTab('autosecure')">Configure AutoSecure</button>
                  <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.switchSettingsTab('verification')">Verification Flow</button>
                  <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.sendVerifyEmbed(${botId})">Send Verify Embed</button>
                  <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.openSnapshotsModal()">Snapshots</button>
                </div>
              </div>
            </div>
          </div>
        `;

      case 'bot': {
        const botDispName = bot.botUsername || bot.lastsavedname || bot.username || `Bot #${bot.botnumber || 1}`;
        const botHandle = `@${String(botDispName).toLowerCase().replace(/[^a-z0-9_]/g, '') || 'autosecure'}`;
        const isLive = bot.isRunning !== false && ex.is_running !== false;
        const statusColor = isLive ? '#23a55a' : '#80848e';
        const actTypeVal = ex.activity_type || 'Playing';
        const actTextVal = bot.activity || 'Status';
        const avatarHtml = bot.avatarUrl
          ? `<img src="${esc(bot.avatarUrl)}" alt="Bot avatar" style="width:68px;height:68px;border-radius:50%;object-fit:cover;display:block;border:4px solid #111214;background:#1e1f22;" />`
          : `<div style="width:68px;height:68px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:1.35rem;color:#fff;background:linear-gradient(135deg,#5865f2,#f06bcb);border:4px solid #111214;">${esc(botDispName.charAt(0).toUpperCase())}</div>`;

        return `
          <div class="sc-acc-stack">
            <div style="border-radius:12px;overflow:hidden;border:1px solid rgba(255,255,255,0.08);background:#111214;box-shadow:0 8px 24px rgba(0,0,0,0.35);">
              <div style="height:64px;background:linear-gradient(135deg,#5865f2 0%,#f06bcb 100%);opacity:0.85;"></div>
              <div style="padding:0 16px 16px;position:relative;">
                <div style="display:flex;align-items:flex-end;justify-content:space-between;margin-top:-36px;margin-bottom:10px;">
                  <div style="position:relative;display:inline-block;">
                    ${avatarHtml}
                    <span title="${isLive ? 'Online' : 'Offline'}" style="position:absolute;right:2px;bottom:2px;width:18px;height:18px;border-radius:50%;background:${statusColor};border:3px solid #111214;"></span>
                  </div>
                  <span style="font-size:0.72rem;color:#b5bac1;background:#1e1f22;border:1px solid rgba(255,255,255,0.08);padding:4px 9px;border-radius:999px;">
                    Live Discord Preview
                  </span>
                </div>
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  <span style="font-size:1.05rem;font-weight:700;color:#f2f3f5;">${esc(botDispName)}</span>
                  <span style="display:inline-flex;align-items:center;gap:3px;background:#5865f2;color:#fff;font-size:0.65rem;font-weight:700;padding:2px 6px;border-radius:4px;letter-spacing:0.03em;">✓ APP</span>
                </div>
                <div style="font-size:0.78rem;color:#b5bac1;margin-top:2px;">
                  ${esc(botHandle)}${bot.clientId ? ` · ID: <span style="font-family:var(--font-mono);">${esc(bot.clientId)}</span>` : ''}
                </div>
                <div style="margin-top:12px;padding:10px 12px;border-radius:8px;background:#1e1f22;border:1px solid rgba(255,255,255,0.06);display:flex;flex-direction:column;gap:6px;">
                  <div style="font-size:0.68rem;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#949ba4;">Activity</div>
                  <div style="font-size:0.84rem;color:#dbdee1;display:flex;align-items:center;gap:6px;">
                    <span style="width:8px;height:8px;border-radius:50%;background:${statusColor};display:inline-block;"></span>
                    <span><strong id="bot-preview-acttype">${esc(actTypeVal)}</strong> <span id="bot-preview-acttext">${esc(actTextVal)}</span></span>
                  </div>
                  <div style="font-size:0.74rem;color:#949ba4;display:flex;gap:12px;flex-wrap:wrap;margin-top:2px;">
                    <span>Prefix: <code id="bot-preview-prefix" style="color:#f2f3f5;">${esc(bot.prefix || 'cat')}</code></span>
                    <span>Servers: <strong style="color:#f2f3f5;">${Number(bot.guildCount) || 0}</strong></span>
                  </div>
                </div>
              </div>
            </div>

            ${this._acc('presence', 'Bot presence', `${esc(actTypeVal)} ${esc(actTextVal)}`, `
              ${this._selectRow('bot-ex-acttype', 'Activity type', 'Type of status shown on the Discord bot profile', [
                { value: 'Playing', label: 'Playing' },
                { value: 'Listening', label: 'Listening' },
                { value: 'Watching', label: 'Watching' },
                { value: 'Competing', label: 'Competing' }
              ], actTypeVal)}
              ${this._inputRow('bot-cfg-activity', 'Activity text', 'Status text displayed next to the activity type', bot.activity || '', 'Status')}
              ${this._inputRow('bot-cfg-prefix', 'Command prefix', 'Legacy text prefix for commands', bot.prefix || 'cat', 'cat')}
            `)}

            ${this._acc('intents', 'Privileged intents', `${(ex.intent_members || ex.intent_presence || ex.intent_message) ? 'Enabled' : 'All off'}`, `
              ${this._toggleRow('bot-ex-int-members', 'Server Members Intent', 'Required for member list & name moderation. Enable in Discord Developer Portal -> Bot -> Privileged Gateway Intents.', ex.intent_members === true)}
              ${this._toggleRow('bot-ex-int-presence', 'Presence Intent', 'Required for online status tracking.', ex.intent_presence === true)}
              ${this._toggleRow('bot-ex-int-msg', 'Message Content Intent', 'Required for reading text message content.', ex.intent_message === true)}
            `)}

            ${this._acc('webhook', 'Webhook', bot.webhook ? 'Webhook configured' : 'Not sending anywhere', `
              ${this._inputRow('bot-cfg-webhook', 'Webhook URL', 'POST request dispatched after each completed secure', bot.webhook || '', 'https://your-webhook-url.com/endpoint')}
            `)}

            ${this._acc('owner', 'Ownership & token', ex.owner_id ? `Owner ${esc(ex.owner_id)}` : (bot.hasToken ? `Token ${esc(bot.token)}` : 'No token set'), `
              ${this._inputRow('bot-ex-ownerid', 'Owner Discord ID', 'Discord user ID that owns this bot', ex.owner_id || bot.user_id || '', 'Discord User ID')}
              ${this._inputRow('bot-cfg-token', 'Rotate bot token (optional)', 'Leave blank to keep active token. Changing restarts the bot.', '', 'MTAxOTk…', 'password')}
            `)}

            ${this._acc('export_clone', 'Export & clone config', 'Backup JSON or copy settings from another bot', `
              <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
                <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.exportConfig(${botId})">Export JSON</button>
                <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.openCloneModal(${botId})">Clone from bot / JSON</button>
                <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.openSnapshotsModal()">Snapshots</button>
              </div>
            `)}

            <div style="display:flex;justify-content:flex-end;">
              <button type="button" class="btn btn-primary" onclick="BotsView.saveSettings(${botId}, 'bot')">Save bot settings</button>
            </div>
          </div>
        `;
      }

      case 'server': {
        const gMeta = ex._guild_meta || {};
        const hasGuild = Boolean(gMeta.guildId || bot.server_id);
        const gName = gMeta.guildName || (bot.server_id ? `Server ${bot.server_id}` : 'No Server Linked');
        const gId = gMeta.guildId || bot.server_id || '';
        const gChCount = Array.isArray(gMeta.channels) ? gMeta.channels.length : 0;
        const gRoleCount = Array.isArray(gMeta.roles) ? gMeta.roles.length : 0;
        const gMembers = Number(gMeta.memberCount) || 0;
        const gBoosts = Number(gMeta.boostCount) || 0;
        const gBannerStyle = gMeta.guildBanner
          ? `background:url('${esc(gMeta.guildBanner)}') center/cover no-repeat;`
          : `background:linear-gradient(135deg,#2b2d31 0%,#5865f2 55%,#f06bcb 100%);opacity:0.85;`;
        const gIconHtml = gMeta.guildIcon
          ? `<img src="${esc(gMeta.guildIcon)}" alt="Server icon" style="width:62px;height:62px;border-radius:16px;object-fit:cover;display:block;border:4px solid #111214;background:#1e1f22;" />`
          : `<div style="width:62px;height:62px;border-radius:16px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:1.25rem;color:#fff;background:#5865f2;border:4px solid #111214;">${esc(String(gName).slice(0, 2).toUpperCase())}</div>`;

        return `
          <div class="sc-acc-stack">
            <div style="border-radius:12px;overflow:hidden;border:1px solid rgba(255,255,255,0.08);background:#111214;box-shadow:0 8px 24px rgba(0,0,0,0.35);">
              <div style="height:68px;${gBannerStyle}"></div>
              <div style="padding:0 16px 16px;position:relative;">
                <div style="display:flex;align-items:flex-end;justify-content:space-between;margin-top:-32px;margin-bottom:10px;">
                  ${gIconHtml}
                  <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.refreshGuildMeta(${botId})">Sync Live Server</button>
                </div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span style="font-size:1.05rem;font-weight:700;color:#f2f3f5;">${esc(gName)}</span>
                  <span style="display:inline-flex;align-items:center;gap:4px;font-size:0.7rem;padding:2px 8px;border-radius:999px;background:${hasGuild ? 'rgba(35,165,90,0.16)' : 'rgba(255,255,255,0.08)'};color:${hasGuild ? '#23a55a' : '#b5bac1'};">
                    <span style="width:6px;height:6px;border-radius:50%;background:${hasGuild ? '#23a55a' : '#80848e'};"></span>
                    ${hasGuild ? 'Connected' : 'Not Linked'}
                  </span>
                </div>
                <div style="font-size:0.76rem;color:#b5bac1;margin-top:3px;font-family:var(--font-mono);">
                  ${gId ? `ID: ${esc(gId)}` : 'Set a Primary Server ID below and click Sync Live Server'}
                </div>
                <div style="margin-top:12px;padding:10px 12px;border-radius:8px;background:#1e1f22;border:1px solid rgba(255,255,255,0.06);display:flex;gap:14px;flex-wrap:wrap;font-size:0.78rem;color:#dbdee1;">
                  <span><strong style="color:#f2f3f5;">${gMembers.toLocaleString('en-US')}</strong> Members</span>
                  <span><strong style="color:#f2f3f5;">${gChCount}</strong> Channels</span>
                  <span><strong style="color:#f2f3f5;">${gRoleCount}</strong> Roles</span>
                  <span><strong style="color:#f2f3f5;">${gBoosts}</strong> Boosts</span>
                </div>
              </div>
            </div>

            ${this._acc('srv_conn', 'Server connection & invite', esc(gName), `
              ${this._inputRow('bot-cfg-server', 'Primary Server ID', 'Discord Guild ID where slash commands and auto-setup operate', bot.server_id || '', 'Guild ID')}
              ${this._inputRow('bot-cfg-oauth', 'OAuth invite / fallback link', 'Optional custom Discord OAuth2 invite URL', bot.oauth_link || '', 'https://discord.com/oauth2/...')}
              <div class="sc-setting-row">
                <div class="sc-setting-info">
                  <div class="sc-setting-label">Invite bot to server</div>
                  <div class="sc-setting-desc">${bot.clientId ? `Client ID ${esc(bot.clientId)} detected` : 'Uses OAuth link or derived bot Client ID'}</div>
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.refreshGuildMeta(${botId})">Refresh channels &amp; roles</button>
                  <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.copyInviteLink()">Copy invite</button>
                  <button type="button" class="btn btn-primary btn-sm" onclick="BotsView.sendVerifyEmbed(${botId})">Send verification embed</button>
                </div>
              </div>
            `)}

            ${this._acc('srv_channels', 'Welcome & member count', ex.welcome_enabled ? 'Welcome on' : 'Off', `
              ${this._toggleRow('bot-ex-welcome', 'Welcome messages (legacy)', 'Send welcome messages when members join the server', ex.welcome_enabled === true)}
              ${this._discordPickRow('bot-ex-memcount', 'Member count voice channel ID', 'Voice channel updated with total server member count', 'voice', ex.member_count_channel || '', 'Voice Channel ID')}
            `)}

            <div style="display:flex;justify-content:flex-end;">
              <button type="button" class="btn btn-primary" onclick="BotsView.saveSettings(${botId}, 'server')">Save server settings</button>
            </div>
          </div>
        `;
      }

      case 'templates':
        return this.renderTemplatesTab(bot);

      case 'autosecure':
        return `
          <div class="sc-acc-stack">
            ${this._toggleRow('bot-cfg-autosecure', 'AutoSecure', 'Automatically secure accounts after verification. When disabled, account info is fetched without modifications.', bot.auto_secure !== 0)}

            ${this._acc('security', 'Security', `${bot.addzyger ? '2FA on' : '2FA off'} · ${bot.signout ? 'signs out' : 'keeps sessions'}`, `
              ${this._toggleRow('bot-cfg-addzyger', 'Enable 2FA', 'Set up two-factor authentication (TOTP) on secured account', bot.addzyger === 1)}
              ${this._toggleRow('bot-cfg-signout', 'Sign out sessions', 'Sign out all existing Microsoft sessions', bot.signout === 1)}
              ${this._toggleRow('bot-cfg-exploit', 'Remove Windows exploit keys', 'Revoke Windows Hello / exploit keys', bot.exploit === 1)}
              ${this._toggleRow('bot-cfg-oauthapps', 'Remove OAuth apps', 'Revoke connected third-party OAuth applications', bot.oauthapps === 1)}
              ${this._toggleRow('bot-cfg-devices', 'Remove devices', 'Remove registered Microsoft devices', bot.removedevices === 1)}
              ${this._toggleRow('bot-ex-removecards', 'Remove payment cards', 'Remove saved payment cards on the Microsoft account', ex.remove_cards === true)}
              ${this._toggleRow('bot-ex-removeaddr', 'Remove saved addresses', 'Remove saved billing/shipping addresses', ex.remove_addresses === true)}
              ${this._toggleRow('bot-ex-cancelsubs', 'Cancel subscriptions', 'Cancel active Microsoft/Xbox subscriptions', ex.cancel_subs === true)}
              ${this._pillRow('bot-ex-proxypool', 'Secure proxy pool', 'Residential exit pool used during securing', [
                { value: 'main', label: 'Main' },
                { value: 'custom', label: 'Custom' }
              ], ex.proxy_pool === 'custom' ? 'custom' : 'main')}
              ${this._toggleRow('bot-cfg-subscribemail', 'Outlook mail', 'Read inbox and sent subjects during a secure', bot.subscribemail === 1)}
              ${this._toggleRow('bot-cfg-quarantine', 'Auto-quarantine', 'Quarantine accounts automatically after securing', bot.autoquarantine === 1)}
              ${this._toggleRow('bot-ex-autoban', 'Auto-ban on repeated secure failures', 'Ban Discord users after repeated failed secure attempts', ex.auto_ban === true)}
              ${this._pillRow('bot-ex-infoswap', 'Info-swap mode', 'Method used to swap account recovery information', [
                { value: 'recovery', label: 'Recovery code' },
                { value: 'add_remove', label: 'Add & remove' }
              ], ex.info_swap_mode || 'recovery')}
              ${this._toggleRow('bot-ex-autoregemail', 'Auto-register security email', 'Automatically register generated security email aliases', ex.auto_register_email === true)}
            `)}

            ${this._acc('profile', 'Profile', `${bot.changename ? 'Name on' : 'Name off'} · ${bot.changelanguage ? 'language on' : 'language off'}`, `
              ${this._toggleRow('bot-cfg-changename', 'Change name', 'Update account display name', bot.changename === 1)}
              ${this._toggleRow('bot-cfg-changedob', 'Change date of birth', 'Update account date of birth', bot.changedob === 1)}
              ${this._toggleRow('bot-cfg-changepfp', 'Change profile picture', 'Update Microsoft avatar image', bot.changepfp === 1)}
              ${this._toggleRow('bot-cfg-changelanguage', 'Change language', 'Update account language preference', bot.changelanguage === 1)}
              ${this._toggleRow('bot-ex-leavefamily', 'Leave family', 'Leave Microsoft Family group if attached', ex.leave_family === true)}
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;padding-top:4px;">
                ${this._inputRow('bot-ex-fname', 'First name', 'Blank for random', ex.first_name || bot.name || '', 'Random')}
                ${this._inputRow('bot-ex-lname', 'Last name', 'Blank for random', ex.last_name || '', 'Random')}
                ${this._inputRow('bot-cfg-dob', 'DOB (YYYY-MM-DD)', 'Blank for random', bot.dob || '', '1999-05-14')}
                ${this._inputRow('bot-cfg-language', 'Region / Language', 'Blank keeps current', bot.language || '', 'US')}
              </div>
              ${this._inputRow('bot-cfg-pfp', 'Custom avatar URL', 'Direct image URL for profile picture', bot.pfp || '', 'https://example.com/image.png')}
            `)}

            ${this._acc('minecraft', 'Minecraft & Xbox', `${bot.change_ign ? 'IGN on' : 'IGN off'} · ${bot.changegamertag ? 'Gamertag on' : 'Gamertag off'}`, `
              ${this._toggleRow('bot-cfg-changeign', 'Change IGN', 'Change Minecraft username after securing', bot.change_ign === 1)}
              ${this._toggleRow('bot-ex-changeskin', 'Change skin', 'Copy another player Minecraft skin after securing', ex.change_skin === true)}
              ${this._inputRow('bot-ex-skinuser', 'Skin username', 'Minecraft username to copy skin from', ex.skin_username || '', 'Notch')}
              ${this._toggleRow('bot-cfg-secureifnomc', 'Secure without Minecraft', 'Secure accounts even when Minecraft is not owned', bot.secureifnomc === 1)}
              ${this._inputRow('bot-ex-nonmc', 'Non-MC types', 'Comma list (e.g. gamepass, purchased). Blank allows any when enabled.', ex.non_mc_types || '', 'gamepass')}
              ${this._toggleRow('bot-cfg-checkban', 'Hypixel ban check', 'Check Hypixel ban status after securing', bot.checkban === 1)}
              ${this._toggleRow('bot-cfg-gamertag', 'Change Xbox Gamertag', 'Update Xbox Gamertag', bot.changegamertag === 1)}
              ${this._toggleRow('bot-cfg-multiplayer', 'Disable Xbox multiplayer', 'Disable multiplayer permissions on Xbox', bot.multiplayer === 1)}
            `)}

            ${this._acc('aliases', 'Email aliases', `Domain: ${esc(bot.domain || this.defaultDomain || 'default')}`, `
              ${this._toggleRow('bot-cfg-changeprimary', 'Swap primary alias', 'Add and switch primary security email alias', bot.changeprimary !== 0)}
              ${this._pillRow('bot-ex-emailmode', 'Email mode', 'How the security email alias is generated', [
                { value: 'account_name', label: 'Account name' },
                { value: 'mc_username', label: 'MC username' },
                { value: 'custom_prefix', label: 'Custom prefix' }
              ], ex.email_mode || 'mc_username')}
              ${this._pillRow('bot-ex-swapcount', 'Swap count', 'Number of email aliases to create', [
                { value: '0', label: '0' },
                { value: '1', label: '1' },
                { value: '2', label: '2' }
              ], String(ex.swap_count ?? '1'))}
              ${this._inputRow('bot-ex-eprefix', 'Custom prefix', 'Prefix used when Email mode is Custom prefix', ex.email_prefix || '', 'cat')}
              ${this._selectRow('bot-cfg-domain', 'Security email domain', 'Domain used for generated security email aliases', (availableDomains.length ? availableDomains : [this.defaultDomain || '']).filter(Boolean).map(d => ({ value: d, label: d })), bot.domain || this.defaultDomain)}
              ${this._toggleRow('bot-ex-keepoutlook', 'Keep Outlook/Hotmail', 'Keep Outlook.com/Hotmail aliases instead of removing them', ex.keep_outlook === true)}
            `)}

            <div style="display:flex;justify-content:flex-end;">
              <button type="button" class="btn btn-primary" onclick="BotsView.saveSettings(${botId}, 'autosecure')">Save AutoSecure settings</button>
            </div>
          </div>
        `;

      case 'verification':
        return `
          <div class="sc-acc-stack">
            ${this._acc('verify_flow', 'Verification mode & flow', ex.flow_mode === 'combined' ? 'Username + Email' : 'Username → Email', `
              ${this._toggleRow('bot-cfg-claiming', 'Claims enabled', 'Allow authorized users to claim verified accounts', bot.claiming !== 0)}
              ${this._toggleRow('bot-ex-commverify', 'Multi-method mode', 'Show a verification mode dropdown on the embed (Email + OTP, MS Auth, Recovery Code, Bulk JSON)', ex.commercial_verify === true)}
              ${this._pillRow('bot-ex-flowmode', 'Verification mode', 'Step format inside Discord verification modals', [
                { value: 'sequential', label: 'Username → Email' },
                { value: 'combined', label: 'Username + Email' }
              ], ex.flow_mode || 'sequential')}
              ${this._pillRow('bot-ex-userfilter', 'Allow usernames', 'Which usernames are accepted during verification', [
                { value: 'java', label: 'Java' },
                { value: 'all', label: 'All' }
              ], ex.username_filter || 'java')}
              ${this._pillRow('bot-ex-claimmode', 'Claim mode', 'What data claimers receive when claiming accounts', [
                { value: 'full', label: 'Full account' },
                { value: 'ssid', label: 'SSID only' }
              ], ex.claim_mode || 'full')}
              ${this._toggleRow('bot-cfg-validateuser', 'Validate username', 'Require valid Minecraft username during verification', bot.validateusername !== 0)}
              ${this._discordPickRow('bot-ex-unclaimedch', 'Unclaimed channel ID', 'Posts still-unclaimed usernames here. Blank is off.', 'text', ex.unclaimed_channel || '', 'Channel ID')}
              ${this._inputRow('bot-ex-unclaimedhrs', 'Unclaimed interval (hours)', 'Hours before reposting unclaimed usernames', ex.unclaimed_interval || '24', '24', 'number')}
              ${this._inputRow('bot-ex-claimlbch', 'Claim leaderboard channels', 'Comma-separated channel IDs for top-10 updates after each claim', ex.claim_leaderboard_channels || '', '123,456')}
              <div style="display:flex;gap:8px;justify-content:flex-end;margin:-4px 0 8px;">
                <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.viewClaimLeaderboard(${botId})">Preview Leaderboard</button>
                <button type="button" class="btn btn-primary btn-sm" onclick="BotsView.postClaimLeaderboard(${botId})">Post Leaderboard</button>
              </div>
              ${this._toggleRow('bot-ex-autoping', 'Auto ping on verify', 'Ping the member in the channel below after successful verify', ex.auto_ping === true)}
              ${this._discordPickRow('bot-ex-autopingch', 'Auto ping channel ID', 'Target channel for auto-ping', 'text', ex.auto_ping_channel || '', 'Channel ID')}
              ${this._inputRow('bot-cfg-verifymsg', 'Verification embed message', 'Optional override body for the verification message', bot.verifymsg || '', 'Click Verify below to link your Minecraft account')}
            `)}

            ${this._acc('verify_channels', 'Channels (Verification, Logging & Claims)', 'Channel IDs for live bot routing', `
              <div style="display:flex;justify-content:flex-end;margin-bottom:6px;">
                <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.refreshGuildMeta(${botId})">Refresh Discord channels</button>
              </div>
              ${this._discordPickRow('bot-cfg-notifch', 'Verify / Notification channel ID', 'Where the verification embed is sent', 'text', bot.notification_channel || '', 'Channel ID')}
              ${this._discordPickRow('bot-cfg-logsch', 'Logs - Full channel ID', 'Full verification logs with emails visible', 'text', bot.logs_channel || '', 'Channel ID')}
              ${this._discordPickRow('bot-cfg-hitsch', 'Hits channel ID', 'Successful verification results', 'text', bot.hits_channel || '', 'Channel ID')}
              ${this._discordPickRow('bot-cfg-usersch', 'Claims / Users channel ID', 'Where pending claims are posted', 'text', bot.users_channel || '', 'Channel ID')}
              ${this._discordPickRow('bot-ex-claimattch', 'Claim attempts channel ID', 'Failed or attempted claims log', 'text', ex.claim_attempts_channel || '', 'Channel ID')}
              ${this._discordPickRow('bot-ex-claimalertch', 'Claim alerts channel ID', 'Claim notification alerts', 'text', ex.claim_alerts_channel || '', 'Channel ID')}
              ${this._discordPickRow('bot-cfg-hvch', 'High-value channel ID', 'Accounts above threshold are posted here', 'text', bot.high_value_channel || '', 'Channel ID')}
              <div class="sc-setting-row">
                <div class="sc-setting-info">
                  <div class="sc-setting-label">Send verification embed</div>
                  <div class="sc-setting-desc">Dispatch the verification embed to the configured Verify channel.</div>
                </div>
                <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.sendVerifyEmbed(${botId})">Send</button>
              </div>
            `)}

            <div style="display:flex;justify-content:flex-end;">
              <button type="button" class="btn btn-primary" onclick="BotsView.saveSettings(${botId}, 'verification')">Save verification settings</button>
            </div>
          </div>
        `;

      case 'roles':
        return `
          <div class="sc-acc-stack">
            ${this._acc('roles_cfg', 'Verification & claim roles', bot.claim_role ? `Claim role ${esc(bot.claim_role)}` : 'Default role slots', `
              <div style="display:flex;justify-content:flex-end;margin-bottom:6px;">
                <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.refreshGuildMeta(${botId})">Refresh Discord roles</button>
              </div>
              ${this._discordPickRow('bot-ex-adminrole', 'Admin role ID', 'Role with admin verification permissions', 'role', ex.admin_role || '', 'Role ID')}
              ${this._discordPickRow('bot-ex-verrole', 'Verified user role ID', 'Role granted after successful verification', 'role', ex.verified_role || '', 'Role ID')}
              ${this._discordPickRow('bot-cfg-claimrole', 'Claim role ID', 'Role required to claim secured accounts', 'role', bot.claim_role || '', 'Role ID')}
              ${this._selectRow('bot-ex-failact', 'Action on verification failure', 'Action taken when verification fails', [
                { value: 'none', label: 'None' },
                { value: 'dm', label: 'Send DM notice' },
                { value: 'kick', label: 'Kick member' }
              ], ex.fail_action || 'none')}
              ${this._selectRow('bot-ex-afterjoin', 'After they join', 'Wait, then kick, ban, or timeout members who have not verified', [
                { value: 'none', label: 'None' },
                { value: 'kick', label: 'Kick unverified' },
                { value: 'timeout', label: 'Timeout 1 day' },
                { value: 'ban', label: 'Ban unverified' }
              ], ex.after_join_action || 'none')}
            `)}

            ${this._acc('name_mod', 'Name moderation', ex.name_mod_action && ex.name_mod_action !== 'none' ? 'Active' : 'Off', `
              ${this._selectRow('bot-ex-namemod', 'Forbidden name action', 'Action when username contains forbidden keywords', [
                { value: 'none', label: 'None' },
                { value: 'block', label: 'Block verification' },
                { value: 'kick', label: 'Kick user' },
                { value: 'ban', label: 'Ban user' }
              ], ex.name_mod_action || 'none')}
              ${this._inputRow('bot-ex-namekw', 'Forbidden keywords', 'Comma-separated keywords forbidden in usernames', ex.name_mod_keywords || '', 'word1, word2')}
            `)}

            ${this._acc('claim_limits', 'Claim restrictions & auto-claim', ex.auto_claim ? 'Auto-claim on' : 'Manual claims', `
              ${this._inputRow('bot-ex-claimlimit', 'Claim limit', 'Max accounts a user can claim (0 = unlimited)', ex.claim_limit ?? '0', '0', 'number')}
              ${this._toggleRow('bot-ex-blockminecon', 'Block Minecon capes', 'Exclude accounts with Minecon capes from claiming', ex.block_minecon_capes === true)}
              ${this._toggleRow('bot-ex-blockhv', 'Block high value', 'Exclude accounts above threshold from normal claiming', ex.block_high_value === true)}
              ${this._inputRow('bot-cfg-hvthresh', 'High-value threshold ($USD)', 'Threshold for high-value routing / blocking', bot.high_value_threshold ?? 0, '50', 'number')}
              ${this._inputRow('bot-cfg-ping', 'Claim ping', 'Mention string sent when a new account is claimable', bot.ping || '', '@everyone')}
              ${this._toggleRow('bot-ex-autoclaim', 'Enable Auto-Claim', 'Automatically claim accounts for the bot owner after a delay', ex.auto_claim === true)}
              ${this._inputRow('bot-ex-autoclaimdelay', 'Auto-claim delay (seconds)', 'Delay in seconds before auto-claiming for the owner (default 5s)', ex.auto_claim_delay ?? '5', '5', 'number')}
              ${this._discordPickRow('bot-ex-claimlbch-claim', 'Leaderboard post channel', 'Channel ID to post the Claim Leaderboard embed to', 'text', (ex.claim_leaderboard_channels || '').split(',')[0] || bot.users_channel || '', 'Channel ID')}
              <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:4px;">
                <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.viewClaimLeaderboard(${botId})">Preview Leaderboard</button>
                <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.postClaimLeaderboard(${botId})">Post Leaderboard</button>
                <button type="button" class="btn btn-primary btn-sm" onclick="BotsView.saveSettings(${botId}, 'roles')">Save roles &amp; restrictions</button>
              </div>
            `)}

            ${this._acc('blacklist', 'Blacklist', `${blacklistedEmails.length} emails · ${blacklistedUsers.length} users`, `
              <div class="sc-pill-group" style="margin-bottom:8px;">
                <button type="button" class="sc-pill-opt ${this._blacklistTab === 'emails' ? 'is-selected' : ''}" onclick="BotsView._blacklistTab='emails';BotsView.paintBotSettings()">Emails (${blacklistedEmails.length})</button>
                <button type="button" class="sc-pill-opt ${this._blacklistTab === 'users' ? 'is-selected' : ''}" onclick="BotsView._blacklistTab='users';BotsView.paintBotSettings()">Users (${blacklistedUsers.length})</button>
              </div>
              ${this._blacklistTab === 'emails' ? `
                ${this._toggleRow('bot-cfg-bl-emails', 'Enable email blacklisting', 'Block verification attempts from blacklisted email addresses', bot.blacklistemails === 1)}
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <input type="email" id="bot-bl-email-input" class="form-input" style="flex:1;min-width:200px;" placeholder="email@example.com" />
                  <button type="button" class="btn btn-primary btn-sm" onclick="BotsView.addBlacklistEmail(${botId})">Add</button>
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:6px;">
                  ${blacklistedEmails.length ? blacklistedEmails.map(e => `
                    <span class="badge-tag danger" style="display:inline-flex;align-items:center;gap:6px;">
                      ${esc(e.email)}
                      <button type="button" style="background:none;border:none;color:inherit;cursor:pointer;" onclick="BotsView.removeBlacklistEmail(${botId}, '${esc(e.email)}')">&times;</button>
                    </span>
                  `).join('') : '<span style="font-size:0.78rem;color:var(--text-dim);">No blacklisted emails</span>'}
                </div>
              ` : `
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <input type="text" id="bot-bl-user-input" class="form-input" style="flex:1;min-width:200px;" placeholder="Discord User ID" />
                  <button type="button" class="btn btn-primary btn-sm" onclick="BotsView.addBlacklistUser(${botId})">Add</button>
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:6px;">
                  ${blacklistedUsers.length ? blacklistedUsers.map(u => `
                    <span class="badge-tag danger" style="display:inline-flex;align-items:center;gap:6px;padding:4px 8px;" title="ID: ${esc(u.user_id)}">
                      ${u.avatarUrl ? `<img src="${esc(u.avatarUrl)}" alt="" style="width:16px;height:16px;border-radius:50%;object-fit:cover;" />` : ''}
                      <span>${u.username ? `@${esc(u.username)}` : esc(u.user_id)}</span>
                      <button type="button" style="background:none;border:none;color:inherit;cursor:pointer;" onclick="BotsView.removeBlacklistUser(${botId}, '${esc(u.user_id)}')">&times;</button>
                    </span>
                  `).join('') : '<span style="font-size:0.78rem;color:var(--text-dim);">No blacklisted users</span>'}
                </div>
              `}
            `)}
          </div>
        `;

      case 'modals':
        return this.renderModalsTab();

      case 'users':
        return this.renderUsersTab();

      case 'commands':
        return this.renderCommandsTab(bot);

      case 'buttons':
        return this.renderButtonsTab();

      case 'embeds':
        return this.renderEmbedsTab(bot);

      case 'audit':
        return `
          <div class="sc-acc-stack">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div>
                <div class="sc-setting-label">Bot audit log & recent claims</div>
                <div class="sc-setting-desc">Tracks settings updates, config clones, and persistent claim activity</div>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.loadAuditLogs(${botId})">Refresh</button>
            </div>
            <div id="bot-audit-container" style="min-height:120px;">
              ${App.skeleton('table', 4)}
            </div>
          </div>
        `;

      default:
        return '';
    }
  },

  renderTemplatesTab(bot) {
    const gameChannelMap = {
      bedwars: '⚔️・bedwars-lfg',
      skyblock: '🌌・skyblock-hub',
      donutsmp: '🍩・donutsmp-trade'
    };
    const gameCh = gameChannelMap[this._templateGame] || '⚔️・bedwars-lfg';

    const templates = [
      {
        id: 'bare_logs',
        name: 'Vault Operations',
        desc: 'Private hit intake, censored logs, and claim routing only. Built for setups where your public community lives on a separate server.',
        roles: ['Commander', 'Moderator', 'Claimer · private'],
        channels: ['🛰️・hit-feed', '📑・secure-logs', '🕶️・censored-feed', '🎫・claim-desk', '🛡️・claim-attempts', '🚨・claim-alerts']
      },
      {
        id: 'bare_server',
        name: 'Community Hub',
        desc: 'Public community layout with onboarding verification, rules, announcements, game lounge, and drops. Zero private log channels.',
        roles: ['Commander', 'Moderator', 'Verified'],
        channels: ['✨・verify-here', '📖・server-rules', '📡・announcements', '💭・general-chat', gameCh, '🤝・squad-finder', '🎁・drops']
      },
      {
        id: 'logs_server',
        name: 'Command Center (Full)',
        desc: 'Complete secured.cat deployment combining the public verification hub with private Vault Ops channels gated to Claimer.',
        roles: ['Commander', 'Moderator', 'Verified', 'Claimer · private'],
        channels: ['✨・verify-here', '📖・server-rules', '📡・announcements', '💭・general-chat', gameCh, '🛰️・hit-feed', '📑・secure-logs', '🕶️・censored-feed', '🎫・claim-desk', '🛡️・claim-attempts', '🚨・claim-alerts']
      },
      {
        id: 'verify_desk',
        name: 'Verify Gateway',
        desc: 'Streamlined verification gate paired with private Vault Ops channels. No public chat or social clutter.',
        roles: ['Commander', 'Moderator', 'Verified', 'Claimer · private'],
        channels: ['✨・verify-here', '🛰️・hit-feed', '📑・secure-logs', '🕶️・censored-feed', '🎫・claim-desk', '🛡️・claim-attempts', '🚨・claim-alerts']
      }
    ];
    const activeTpl = templates.find(t => t.id === this._templateId) || templates[0];
    const games = [
      { id: 'bedwars', label: 'Bedwars' },
      { id: 'skyblock', label: 'Skyblock' },
      { id: 'donutsmp', label: 'DonutSMP' }
    ];
    const esc = (v) => AccountDetailView.escapeHtml(v ?? '');

    return `
      <div class="sc-acc-stack">
        <div class="sc-choice-grid" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr));">
          ${templates.map(t => `
            <button type="button" class="sc-choice-btn ${this._templateId === t.id ? 'is-selected' : ''}" onclick="BotsView._templateId='${t.id}';BotsView.paintBotSettings()">
              <div class="sc-choice-name">${t.name}</div>
              <div style="font-size:0.74rem;color:var(--text-muted);line-height:1.45;">${t.desc}</div>
            </button>
          `).join('')}
        </div>

        ${this._templateId === 'bare_server' || this._templateId === 'logs_server' ? `
          <div class="sc-pill-group">
            ${games.map(g => `
              <button type="button" class="sc-pill-opt ${this._templateGame === g.id ? 'is-selected' : ''}" onclick="BotsView._templateGame='${g.id}';BotsView.paintBotSettings()">${g.label}</button>
            `).join('')}
          </div>
        ` : ''}

        <div class="sc-card sc-detail-section">
          <span class="sc-micro-label">${activeTpl.name.toUpperCase()} · ${this._templateGame.toUpperCase()}</span>
          <p class="sc-helper-note" style="margin-top:6px;">Claimer is not shown as a separate role in the member list. It is what opens the claims channel.</p>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;margin-top:12px;">
            <div>
              <div style="font-size:0.78rem;font-weight:600;color:var(--text-muted);margin-bottom:6px;">Roles</div>
              <ul style="list-style:none;display:flex;flex-direction:column;gap:4px;font-size:0.82rem;">
                ${activeTpl.roles.map(r => `<li>&bull; ${r}</li>`).join('')}
              </ul>
            </div>
            <div>
              <div style="font-size:0.78rem;font-weight:600;color:var(--text-muted);margin-bottom:6px;">Channels</div>
              <ul style="list-style:none;display:flex;flex-direction:column;gap:4px;font-size:0.82rem;font-family:var(--font-mono);">
                ${activeTpl.channels.map(c => `<li>${c}</li>`).join('')}
              </ul>
            </div>
          </div>
        </div>

        <div class="sc-card sc-detail-section">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">
            <div>
              <label class="form-label" for="tpl-server-id">Target Server ID</label>
              <input type="text" id="tpl-server-id" class="form-input" value="${esc(bot.server_id || '')}" placeholder="Guild ID" />
            </div>
            <div>
              <label class="form-label" for="tpl-keep-channels">Keep channels (comma-separated, optional)</label>
              <input type="text" id="tpl-keep-channels" class="form-input" placeholder="e.g. 2fa, general" />
            </div>
            <div>
              <label class="form-label" for="tpl-keep-roles">Keep roles (comma-separated, optional)</label>
              <input type="text" id="tpl-keep-roles" class="form-input" placeholder="e.g. Booster, VIP" />
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;margin-top:14px;">
            <button type="button" class="btn btn-primary" onclick="BotsView.applyTemplate(${bot.id})">Apply template to server</button>
          </div>
        </div>

        ${this._acc('dm_presets', 'DM & Embed Presets', `${this._presetsCache.length} saved`, `
          <form onsubmit="BotsView.createPreset(); return false;" style="display:flex;flex-direction:column;gap:10px;">
            <div style="display:grid;grid-template-columns:1fr 90px;gap:10px;">
              <input type="text" id="bot-preset-name" class="form-input" placeholder="Preset name (e.g. Warning)" required />
              <input type="color" id="bot-preset-color" value="#df6fc0" style="width:100%;height:42px;border:1px solid var(--border-color);border-radius:6px;background:var(--bg-input);cursor:pointer;" />
            </div>
            <input type="text" id="bot-preset-title" class="form-input" placeholder="Embed title" required />
            <textarea id="bot-preset-desc" class="form-textarea" rows="3" placeholder="Embed description"></textarea>
            <div style="display:flex;justify-content:flex-end;">
              <button type="submit" class="btn btn-primary btn-sm">Create preset</button>
            </div>
          </form>
          ${this._presetsCache.length ? `
            <div class="sc-info-rows" style="margin-top:10px;">
              ${this._presetsCache.map(pr => `
                <div class="sc-info-row">
                  <div>
                    <div class="sc-info-val">${esc(pr.name || pr.id)}</div>
                    <div style="font-size:0.74rem;color:var(--text-dim);">${esc(pr.embed?.title || '')}</div>
                  </div>
                  <button type="button" class="btn btn-danger btn-sm" onclick="BotsView.deletePreset('${esc(pr.id || pr.name)}')">Delete preset</button>
                </div>
              `).join('')}
            </div>
          ` : '<p class="sc-helper-note">No presets saved yet.</p>'}
        `)}
      </div>
    `;
  },

  async applyTemplate(botId) {
    const serverId = document.getElementById('tpl-server-id')?.value.trim() || '';
    const keepChannels = document.getElementById('tpl-keep-channels')?.value.trim() || '';
    const keepRoles = document.getElementById('tpl-keep-roles')?.value.trim() || '';
    if (!serverId) return Toasts.warning('Enter a Target Server ID first');
    try {
      const res = await API.post(`/api/bots/${botId}/apply-template`, {
        templateId: this._templateId,
        gamePreset: this._templateGame,
        serverId,
        keepChannels,
        keepRoles
      });
      Toasts.success(res.message || 'Template queued for server!');
    } catch (err) {
      Toasts.error(err.message || 'Failed to apply template');
    }
  },

  async createPreset() {
    const name = document.getElementById('bot-preset-name')?.value.trim() || '';
    const color = (document.getElementById('bot-preset-color')?.value || '#df6fc0').replace(/^#/, '');
    const title = document.getElementById('bot-preset-title')?.value.trim() || '';
    const description = document.getElementById('bot-preset-desc')?.value.trim() || '';
    if (!name || !title) return Toasts.warning('Preset name and title are required');
    try {
      await API.post('/api/builder/presets', { name, embed: { color, title, description } });
      Toasts.success(`Preset "${name}" saved`);
      const res = await API.get('/api/builder/presets').catch(() => ({ presets: [] }));
      this._presetsCache = Array.isArray(res.presets) ? res.presets : [];
      this.paintBotSettings();
    } catch (err) {
      Toasts.error(err.message || 'Failed to save preset');
    }
  },

  async deletePreset(id) {
    try {
      await API.delete(`/api/builder/presets/${encodeURIComponent(id)}`);
      Toasts.success('Preset deleted');
      this._presetsCache = this._presetsCache.filter(p => (p.id || p.name) !== id);
      this.paintBotSettings();
    } catch (err) {
      Toasts.error(err.message || 'Failed to delete preset');
    }
  },

  renderModalsTab() {
    const modalDefs = [
      { key: 'modal_user', type: 'main', title: 'Main verification modal', defTitle: 'Minecraft Verification', defLabel: 'Minecraft Username', defPlaceholder: 'Enter your IGN...' },
      { key: 'modal_email', type: 'sec', title: 'Security email modal', defTitle: 'Enter Microsoft Email', defLabel: 'Email', defPlaceholder: 'Enter your email...' },
      { key: 'modal_code', type: 'otp', title: 'OTP code modal', defTitle: 'Enter Verification Code', defLabel: 'Verification Code', defPlaceholder: 'Enter the 6-7 digit code...' },
      { key: 'modal_phone', type: 'authenticator', title: 'Authenticator modal', defTitle: '2FA Verification', defLabel: 'Authenticator Code', defPlaceholder: 'Enter code...' }
    ];

    return `
      <div class="sc-acc-stack">
        ${modalDefs.map(m => {
          const cur = this._modalsCache[m.type] || {};
          return this._acc(m.key, m.title, cur.title || m.defTitle, `
            ${this._inputRow(`modal-title-${m.type}`, 'Modal title', 'Discord popup header', cur.title || m.defTitle, m.defTitle)}
            ${this._inputRow(`modal-label-${m.type}`, 'Field label', 'Input label inside modal', cur.label || m.defLabel, m.defLabel)}
            ${this._inputRow(`modal-ph-${m.type}`, 'Field placeholder', 'Placeholder text shown before typing', cur.placeholder || m.defPlaceholder, m.defPlaceholder)}
            <div style="display:flex;justify-content:flex-end;gap:8px;">
              <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.resetModal('${m.type}')">Reset default</button>
              <button type="button" class="btn btn-primary btn-sm" onclick="BotsView.saveModal('${m.type}')">Save ${m.title.toLowerCase()}</button>
            </div>
          `);
        }).join('')}
      </div>
    `;
  },

  async saveModal(type) {
    const title = document.getElementById(`modal-title-${type}`)?.value || '';
    const label = document.getElementById(`modal-label-${type}`)?.value || '';
    const placeholder = document.getElementById(`modal-ph-${type}`)?.value || '';
    try {
      await API.post('/api/builder/modals', { type, modal: { title, label, placeholder } });
      this._modalsCache[type] = { title, label, placeholder };
      Toasts.success(`Saved ${type} modal`);
    } catch (err) {
      Toasts.error(err.message || 'Failed to save modal');
    }
  },

  async resetModal(type) {
    try {
      await API.delete(`/api/builder/modals?type=${encodeURIComponent(type)}`);
      delete this._modalsCache[type];
      Toasts.success(`Reset ${type} modal to default`);
      this.paintBotSettings();
    } catch (err) {
      Toasts.error(err.message || 'Failed to reset modal');
    }
  },

  renderUsersTab() {
    const esc = (v) => AccountDetailView.escapeHtml(v ?? '');
    return `
      <div class="sc-acc-stack">
        ${this._acc('presence', 'Bot sub-users & claimers', `${this._subusersCache.length} added`, `
          <form onsubmit="BotsView.addSubuser(); return false;" style="display:flex;gap:8px;flex-wrap:wrap;">
            <input type="text" id="bot-subuser-id" class="form-input" style="flex:1;min-width:200px;" placeholder="Discord User ID to grant access" required />
            <button type="submit" class="btn btn-primary btn-sm">Add user</button>
          </form>
          ${this._subusersCache.length ? `
            <div class="sc-info-rows" style="margin-top:8px;">
              ${this._subusersCache.map(u => `
                <div class="sc-info-row" style="cursor:pointer;" onclick="BotsView.openSubuserModal('${esc(u.child)}')">
                  <div style="display:flex;align-items:center;gap:10px;">
                    ${u.avatarUrl ? `<img src="${esc(u.avatarUrl)}" width="28" height="28" style="border-radius:50%;" alt="" />` : ''}
                    <div>
                      <div class="sc-info-val">${esc(u.displayName || u.username || u.child)}</div>
                      <div style="font-size:0.72rem;font-family:var(--font-mono);color:var(--text-dim);">${esc(u.child)} · Split: ${Number(u.split || 0)}%</div>
                    </div>
                  </div>
                  <div style="display:flex;gap:8px;" onclick="event.stopPropagation();">
                    <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.openSubuserModal('${esc(u.child)}')">Permissions</button>
                    <button type="button" class="btn btn-danger btn-sm" onclick="BotsView.removeSubuser('${esc(u.child)}')">Remove</button>
                  </div>
                </div>
              `).join('')}
            </div>
          ` : '<p style="font-size:0.82rem;color:var(--text-dim);padding:12px 0;">No sub-users added yet.</p>'}
        `)}
      </div>
    `;
  },

  openSubuserModal(child) {
    const u = this._subusersCache.find(x => x.child === child);
    if (!u) return;
    const esc = (v) => AccountDetailView.escapeHtml(v ?? '');
    const perms = [
      { key: 'claiming', label: 'Can claim accounts', val: u.claiming !== 0 },
      { key: 'admin', label: 'Admin access', val: u.admin === 1 },
      { key: 'bots', label: 'Manage bots', val: u.bots === 1 },
      { key: 'embeds', label: 'Edit embeds & modals', val: u.embeds === 1 },
      { key: 'stats', label: 'View stats', val: u.stats === 1 }
    ];
    Modal.open({
      title: `Sub-User · ${esc(u.displayName || u.username || child)}`,
      bodyHtml: `
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${perms.map(p => `
            <div class="sc-setting-row">
              <span class="sc-setting-label">${p.label}</span>
              <label class="sc-switch">
                <input type="checkbox" id="sub-perm-${p.key}" ${p.val ? 'checked' : ''} />
                <span class="sc-switch-track"></span>
              </label>
            </div>
          `).join('')}
          <div class="form-group" style="margin-top:6px;">
            <label class="form-label" for="sub-perm-split">Claim split (%)</label>
            <input type="number" id="sub-perm-split" class="form-input" min="0" max="100" value="${Number(u.split || 0)}" />
          </div>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="Modal.close()">Cancel</button>
        <button type="button" class="btn btn-primary" onclick="BotsView.saveSubuserModal('${esc(child)}')">Save permissions</button>
      `
    });
  },

  async saveSubuserModal(child) {
    const payload = {
      child,
      claiming: document.getElementById('sub-perm-claiming')?.checked ? 1 : 0,
      admin: document.getElementById('sub-perm-admin')?.checked ? 1 : 0,
      bots: document.getElementById('sub-perm-bots')?.checked ? 1 : 0,
      embeds: document.getElementById('sub-perm-embeds')?.checked ? 1 : 0,
      stats: document.getElementById('sub-perm-stats')?.checked ? 1 : 0,
      split: parseInt(document.getElementById('sub-perm-split')?.value || '0', 10) || 0
    };
    try {
      await API.post('/api/builder/subusers', payload);
      Modal.close();
      Toasts.success('Sub-user permissions saved');
      const res = await API.get('/api/builder/subusers');
      this._subusersCache = Array.isArray(res.subusers) ? res.subusers : [];
      this.paintBotSettings();
    } catch (err) {
      Toasts.error(err.message || 'Failed to update sub-user');
    }
  },

  async addSubuser() {
    const child = document.getElementById('bot-subuser-id')?.value.trim() || '';
    if (!child) return;
    try {
      await API.post('/api/builder/subusers', { child });
      Toasts.success('Sub-user added');
      const res = await API.get('/api/builder/subusers');
      this._subusersCache = Array.isArray(res.subusers) ? res.subusers : [];
      this.paintBotSettings();
    } catch (err) {
      Toasts.error(err.message || 'Failed to add user');
    }
  },

  async removeSubuser(child) {
    try {
      await API.delete(`/api/builder/subusers/${encodeURIComponent(child)}`);
      Toasts.success('Sub-user removed');
      this._subusersCache = this._subusersCache.filter(u => u.child !== child);
      this.paintBotSettings();
    } catch (err) {
      Toasts.error(err.message || 'Failed to remove user');
    }
  },

  renderCommandsTab(bot) {
    const esc = (v) => AccountDetailView.escapeHtml(v ?? '');
    const ex = bot.extra || {};
    const cmdConfig = ex.slash_commands || {};
    const defaultCommands = [
      { key: 'auth', desc: 'Authentication commands (TOTP code generation)' },
      { key: 'claim', desc: 'Claim accounts' },
      { key: 'config', desc: 'Configure secure settings for this bot' },
      { key: 'mail', desc: 'Email inbox and notifications' },
      { key: 'presets', desc: 'Manage DM presets' },
      { key: 'requestotp', desc: 'Request OTP for an email' },
      { key: 'secure', desc: 'Secure a Microsoft account' },
      { key: 'send', desc: 'Send a verification embed' },
      { key: 'stats', desc: 'Look up Hypixel stats for a Minecraft username' },
      { key: 'status', desc: 'Check account status by UID' },
      { key: 'verify', desc: 'Start the verification process' }
    ];

    return `
      <div class="sc-acc-stack">
        ${defaultCommands.map(c => {
          const cur = cmdConfig[c.key] || { enabled: true, name: c.key, description: c.desc };
          return `
            <div class="sc-card sc-detail-section">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px;">
                <div>
                  <span class="badge-tag primary">/${esc(cur.name || c.key)}</span>
                  <div style="font-size:0.78rem;color:var(--text-muted);margin-top:4px;">${esc(c.desc)}</div>
                </div>
                <label class="sc-switch">
                  <input type="checkbox" id="cmd-en-${c.key}" ${cur.enabled !== false ? 'checked' : ''} />
                  <span class="sc-switch-track"></span>
                </label>
              </div>
              <div style="display:grid;grid-template-columns:1fr 1.6fr;gap:10px;">
                <div>
                  <label class="form-label" for="cmd-name-${c.key}">Custom slash name</label>
                  <input type="text" id="cmd-name-${c.key}" class="form-input" value="${esc(cur.name || c.key)}" />
                </div>
                <div>
                  <label class="form-label" for="cmd-desc-${c.key}">Custom description</label>
                  <input type="text" id="cmd-desc-${c.key}" class="form-input" value="${esc(cur.description || c.desc)}" />
                </div>
              </div>
            </div>
          `;
        }).join('')}
        <div style="display:flex;justify-content:flex-end;">
          <button type="button" class="btn btn-primary" onclick="BotsView.saveSlashCommands(${bot.id})">Save &amp; sync slash commands</button>
        </div>
      </div>
    `;
  },

  renderButtonsTab() {
    const esc = (v) => AccountDetailView.escapeHtml(v ?? '');
    const buttonDefs = [
      { type: 'main', name: 'Main Verify', defLabel: 'Verify Account', defEmoji: '✅', defStyle: 3 },
      { type: 'sec', name: 'Security Email', defLabel: 'Enter Email', defEmoji: '📧', defStyle: 1 },
      { type: 'authenticator', name: 'Authenticator', defLabel: 'Use Auth App', defEmoji: '🔑', defStyle: 2 },
      { type: 'claimticket', name: 'Claim Ticket', defLabel: 'Claim Account', defEmoji: '🎯', defStyle: 3 },
      { type: 'tfa', name: '2FA', defLabel: '2FA', defEmoji: '🔑', defStyle: 2 },
      { type: 'extra_info', name: 'Extra Info', defLabel: 'Extra Info', defEmoji: 'ℹ️', defStyle: 1 },
      { type: 'mc_info', name: 'MC Info', defLabel: 'MC Info', defEmoji: '🎮', defStyle: 1 },
      { type: 'copy', name: 'Copy', defLabel: 'Copy', defEmoji: '✅', defStyle: 3 },
      { type: 'mail', name: 'Mail', defLabel: 'Mail', defEmoji: '📧', defStyle: 1 },
      { type: 'logs', name: 'Logs', defLabel: 'Logs', defEmoji: '📄', defStyle: 2 }
    ];

    return `
      <div class="sc-acc-stack">
        ${buttonDefs.map(b => {
          const cur = this._buttonsCache[b.type] || {};
          const styleVal = cur.style ?? b.defStyle;
          return `
            <div class="sc-card sc-detail-section">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;">
                <span class="badge-tag primary">${b.name}</span>
                <span style="font-family:var(--font-mono);font-size:0.74rem;color:var(--text-dim);">ID: ${b.type}</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;align-items:end;">
                <div>
                  <label class="form-label" for="btn-lbl-${b.type}">Label</label>
                  <input type="text" id="btn-lbl-${b.type}" class="form-input" value="${esc(cur.label || b.defLabel)}" />
                </div>
                <div>
                  <label class="form-label" for="btn-emj-${b.type}">Emoji</label>
                  <input type="text" id="btn-emj-${b.type}" class="form-input" value="${esc(cur.emoji || b.defEmoji)}" />
                </div>
                <div>
                  <label class="form-label" for="btn-sty-${b.type}">Style</label>
                  <select id="btn-sty-${b.type}" class="form-select">
                    <option value="1" ${Number(styleVal) === 1 ? 'selected' : ''}>Primary (Blurple)</option>
                    <option value="2" ${Number(styleVal) === 2 ? 'selected' : ''}>Secondary (Grey)</option>
                    <option value="3" ${Number(styleVal) === 3 ? 'selected' : ''}>Success (Green)</option>
                    <option value="4" ${Number(styleVal) === 4 ? 'selected' : ''}>Danger (Red)</option>
                  </select>
                </div>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="btn btn-primary btn-sm" style="flex:1;" onclick="BotsView.saveButton('${b.type}')">Save</button>
                  <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.resetButton('${b.type}')">Reset</button>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  },

  async saveSlashCommands(botId) {
    const keys = ['auth', 'claim', 'config', 'mail', 'presets', 'requestotp', 'secure', 'send', 'stats', 'status', 'verify'];
    const slash_commands = {};
    for (const k of keys) {
      slash_commands[k] = {
        enabled: Boolean(document.getElementById(`cmd-en-${k}`)?.checked),
        name: document.getElementById(`cmd-name-${k}`)?.value.trim() || k,
        description: document.getElementById(`cmd-desc-${k}`)?.value.trim() || ''
      };
    }
    try {
      await API.put(`/api/bots/${botId}/settings`, { extra: { slash_commands } });
      await API.post(`/api/bots/${botId}/sync-commands`, {});
      Toasts.success('Slash commands saved & synced to Discord');
      await this.renderBotSettings(botId);
    } catch (err) {
      Toasts.error(err.message || 'Failed to save commands');
    }
  },

  async saveButton(type) {
    const label = document.getElementById(`btn-lbl-${type}`)?.value || '';
    const emoji = document.getElementById(`btn-emj-${type}`)?.value || '';
    const style = parseInt(document.getElementById(`btn-sty-${type}`)?.value || '1', 10);
    try {
      await API.post('/api/builder/buttons', { type, button: { label, emoji, style } });
      this._buttonsCache[type] = { label, emoji, style };
      Toasts.success(`Saved ${type} button`);
    } catch (err) {
      Toasts.error(err.message || 'Failed to save button');
    }
  },

  async resetButton(type) {
    try {
      await API.delete(`/api/builder/buttons?type=${encodeURIComponent(type)}`);
      delete this._buttonsCache[type];
      Toasts.success(`Reset ${type} button to default`);
      this.paintBotSettings();
    } catch (err) {
      Toasts.error(err.message || 'Failed to reset button');
    }
  },

  renderEmbedsTab(bot) {
    const esc = (v) => AccountDetailView.escapeHtml(v ?? '');
    const tplMap = (typeof BuilderView !== 'undefined' && BuilderView.defaultTemplates) ? BuilderView.defaultTemplates : {};
    const categories = {};
    Object.entries(tplMap).forEach(([key, tpl]) => {
      const cat = tpl.category || 'Other Embeds';
      if (!categories[cat]) categories[cat] = [];
      categories[cat].push({ key, ...tpl });
    });

    if (!tplMap[this._selectedEmbedType] && Object.keys(tplMap).length) {
      this._selectedEmbedType = Object.keys(tplMap)[0];
    }

    return `
      <div class="sc-embed-studio" style="grid-template-columns:220px minmax(0,1fr);">
        <aside class="sc-embed-nav" aria-label="Embed templates">
          ${Object.entries(categories).map(([catName, items]) => `
            <div class="sc-embed-nav-group">${esc(catName.replace(' Embeds', ''))}</div>
            ${items.map(it => `
              <button type="button" class="sc-embed-nav-item ${this._selectedEmbedType === it.key ? 'active' : ''}" data-emb-key="${esc(it.key)}" onclick="BotsView.selectEmbedType('${esc(it.key)}')">${esc(it.name)}</button>
            `).join('')}
          `).join('')}
        </aside>

        <div class="sc-card sc-detail-section" style="min-width:0;">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px;">
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              <span id="emb-status-badge" class="badge-tag info">Bot Default</span>
              <span id="preview-type-name" style="font-family:var(--font-display);font-weight:700;color:var(--text-main);"></span>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.sendVerifyEmbed(${bot.id})">Send verify embed</button>
              <button type="button" class="btn btn-secondary btn-sm" onclick="BuilderView.resetToDefault()">
                <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#undo"/></svg> Reset to Default
              </button>
            </div>
          </div>

          <div id="emb-placeholders-banner" style="display:none;margin-bottom:16px;padding:10px 14px;background:var(--primary-soft);border:1px solid var(--primary-border);border-radius:10px;font-size:0.8rem;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span style="color:var(--text-muted);">Variables:</span>
              <span id="emb-placeholders-list" style="display:flex;gap:6px;flex-wrap:wrap;"></span>
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:16px;margin-bottom:16px;padding:10px 14px;border:1px solid var(--border-color);border-radius:10px;background:rgba(14,10,22,0.65);">
            <div style="display:flex;align-items:center;gap:10px;">
              <span class="form-label" style="margin:0;">Format Mode</span>
              <select id="emb-mode" class="form-select" style="width:auto;padding:6px 12px;font-size:0.82rem;" onchange="BuilderView.updateLivePreview()">
                <option value="classic">Classic Embed</option>
                <option value="v2">Components V2 (Container)</option>
              </select>
            </div>
            <label class="form-checkbox-label" style="margin:0;padding:0;font-size:0.82rem;">
              <input type="checkbox" id="emb-v2-separator" checked onchange="BuilderView.updateLivePreview()" />
              <span>Show V2 Separators</span>
            </label>
            <span id="emb-v2-badge" class="badge-tag info" style="margin-left:auto;display:none;">Components V2 Enabled</span>
          </div>

          <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(290px,420px);gap:22px;align-items:start;">
            <div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
                <div class="form-group">
                  <label class="form-label">Embed Title</label>
                  <input type="text" id="emb-title" class="form-input" oninput="BuilderView.updateLivePreview()" placeholder="Optional embed title" />
                </div>
                <div class="form-group">
                  <label class="form-label">Accent Color (Hex)</label>
                  <div style="display:flex;gap:8px;">
                    <input type="color" id="emb-color-picker" value="#df6fc0" style="width:40px;height:40px;border:none;border-radius:4px;cursor:pointer;background:none;" onchange="document.getElementById('emb-color').value=this.value;BuilderView.updateLivePreview();" />
                    <input type="text" id="emb-color" class="form-input" value="#df6fc0" oninput="BuilderView.updateColorFromInput(this.value)" />
                  </div>
                </div>
              </div>

              <div class="form-group">
                <label class="form-label">Description / Body</label>
                <textarea id="emb-desc" class="form-textarea" style="height:110px;" oninput="BuilderView.updateLivePreview()" placeholder="Embed description text..."></textarea>
              </div>

              <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
                <div class="form-group">
                  <label class="form-label">Author Name</label>
                  <input type="text" id="emb-author-name" class="form-input" placeholder="e.g. Verification Bot" oninput="BuilderView.updateLivePreview()" />
                </div>
                <div class="form-group">
                  <label class="form-label">Author Icon URL</label>
                  <input type="text" id="emb-author-icon" class="form-input" placeholder="https://..." oninput="BuilderView.updateLivePreview()" />
                </div>
              </div>

              <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
                <div class="form-group">
                  <label class="form-label">Thumbnail URL</label>
                  <input type="text" id="emb-thumbnail" class="form-input" placeholder="https://..." oninput="BuilderView.updateLivePreview()" />
                </div>
                <div class="form-group">
                  <label class="form-label">Banner Image URL</label>
                  <input type="text" id="emb-image" class="form-input" placeholder="https://..." oninput="BuilderView.updateLivePreview()" />
                </div>
              </div>

              <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
                <div class="form-group">
                  <label class="form-label">Footer Text</label>
                  <input type="text" id="emb-footer-text" class="form-input" placeholder="e.g. Powered by secured.cat" oninput="BuilderView.updateLivePreview()" />
                </div>
                <div class="form-group">
                  <label class="form-label">Footer Icon URL</label>
                  <input type="text" id="emb-footer-icon" class="form-input" placeholder="https://..." oninput="BuilderView.updateLivePreview()" />
                </div>
              </div>

              <div style="margin-top:12px;">
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
                  <span style="font-size:0.85rem;font-weight:600;color:var(--text-muted);">
                    Embed Fields (<span id="emb-fields-count">0</span>)
                  </span>
                  <button type="button" class="btn btn-secondary btn-sm" onclick="BuilderView.addField()">
                    <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#plus"/></svg> Add Field
                  </button>
                </div>
                <div id="emb-fields-container" style="display:flex;flex-direction:column;gap:8px;"></div>
              </div>

              <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:20px;border-top:1px solid var(--border-color);padding-top:16px;">
                <button type="button" class="btn btn-primary" onclick="BuilderView.saveEmbedConfig()">
                  <svg class="sc-ic" width="16" height="16" aria-hidden="true"><use href="/assets/icons/sprite.svg#floppy"/></svg> Save Configuration
                </button>
                <button type="button" class="btn btn-secondary" onclick="BuilderView.exportEmbedJson()">
                  <svg class="sc-ic" width="16" height="16" aria-hidden="true"><use href="/assets/icons/sprite.svg#code"/></svg> Export JSON
                </button>
                <button type="button" class="btn btn-secondary" onclick="BuilderView.importEmbedJson()">
                  <svg class="sc-ic" width="16" height="16" aria-hidden="true"><use href="/assets/icons/sprite.svg#upload"/></svg> Import JSON
                </button>
              </div>
            </div>

            <div class="sc-discord-preview">
              <div style="font-size:0.75rem;font-weight:700;text-transform:uppercase;color:var(--text-dim);margin-bottom:8px;">
                Live Discord Message Preview
              </div>
              <div style="background:#313338;padding:16px;border-radius:8px;border:1px solid var(--border-color);min-height:220px;">
                <div id="discord-preview-box" class="discord-embed-preview"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  selectEmbedType(key) {
    this._selectedEmbedType = key;
    document.querySelectorAll('.sc-embed-nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-emb-key') === key);
    });
    if (typeof BuilderView !== 'undefined') {
      BuilderView.selectType(key);
    }
  },

  copyInviteLink() {
    const bot = this.botSettingsData?.bot;
    if (bot?.oauth_link) {
      API.copyText(bot.oauth_link, 'Invite URL');
      return;
    }
    if (bot?.clientId) {
      const url = `https://discord.com/oauth2/authorize?client_id=${bot.clientId}&permissions=8&scope=bot%20applications.commands`;
      API.copyText(url, 'Discord Invite URL');
      return;
    }
    Toasts.info('Set an OAuth invite link in the Server tab.');
  },

  updateBotPreview() {
    const actTypeEl = document.getElementById('bot-ex-acttype');
    const actTextEl = document.getElementById('bot-cfg-activity');
    const prefixEl = document.getElementById('bot-cfg-prefix');
    const pType = document.getElementById('bot-preview-acttype');
    const pText = document.getElementById('bot-preview-acttext');
    const pPrefix = document.getElementById('bot-preview-prefix');
    if (pType && actTypeEl) pType.textContent = actTypeEl.value || 'Playing';
    if (pText && actTextEl) pText.textContent = actTextEl.value.trim() || 'Status';
    if (pPrefix && prefixEl) pPrefix.textContent = prefixEl.value.trim() || 'cat';
  },

  async startBot(botId) {
    try {
      const res = await API.post(`/api/bots/${botId}/start`, {});
      if (this.botSettingsData?.bot) this.botSettingsData.bot.isRunning = true;
      Toasts.success({
        title: 'Bot online',
        message: res.message || `Bot #${botId} is now running.`,
        category: 'alerts',
        actionRoute: { view: 'bots' },
        action: { label: 'Open bots', onClick: () => App.navigate('bots') }
      });
      this.paintBotSettings();
    } catch (err) {
      Toasts.error({ title: 'Bot start failed', message: err.message, category: 'alerts' });
    }
  },

  async stopBot(botId) {
    try {
      const res = await API.post(`/api/bots/${botId}/stop`, {});
      if (this.botSettingsData?.bot) this.botSettingsData.bot.isRunning = false;
      Toasts.warning({
        title: 'Bot stopped',
        message: res.message || `Bot #${botId} has been stopped.`,
        category: 'alerts',
        actionRoute: { view: 'bots' },
        action: { label: 'Open bots', onClick: () => App.navigate('bots') }
      });
      this.paintBotSettings();
    } catch (err) {
      Toasts.error({ title: 'Bot stop failed', message: err.message, category: 'alerts' });
    }
  },

  async syncCommands(botId) {
    try {
      const res = await API.post(`/api/bots/${botId}/sync-commands`, {});
      Toasts.success(res.message || 'Command sync queued');
    } catch (err) { Toasts.error(err.message); }
  },

  async sendVerifyEmbed(botId) {
    try {
      const channelId = document.getElementById('bot-cfg-notifch')?.value?.trim() || this.botSettingsData?.bot?.notification_channel || '';
      const res = await API.post(`/api/bots/${botId}/send-verify`, { channelId });
      Toasts.success(res.message || 'Verification embed queued');
    } catch (err) { Toasts.error(err.message); }
  },

  async postClaimLeaderboard(botId) {
    try {
      const channelIds = document.getElementById('bot-ex-claimlbch-claim')?.value?.trim()
        || document.getElementById('bot-ex-claimlbch')?.value?.trim()
        || document.getElementById('bot-cfg-usersch')?.value?.trim()
        || this.botSettingsData?.bot?.extra?.claim_leaderboard_channels
        || this.botSettingsData?.bot?.users_channel
        || '';
      const res = await API.post(`/api/bots/${botId}/post-claim-leaderboard`, { channelIds });
      Toasts.success(res.message || 'Claim leaderboard queued');
    } catch (err) { Toasts.error(err.message); }
  },

  async viewClaimLeaderboard(botId) {
    try {
      const res = await API.get(`/api/bots/${botId}/claim-leaderboard`);
      const esc = (v) => AccountDetailView.escapeHtml(v ?? '');
      const fmtUsd = (n) => `$${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      const renderRows = (rows, byValue) => rows?.length
        ? rows.map((r, i) => {
            const label = r.displayName || (r.username ? `@${r.username}` : r.claimer_id);
            const av = r.avatarUrl ? `<img src="${esc(r.avatarUrl)}" alt="" style="width:20px;height:20px;border-radius:50%;object-fit:cover;" />` : '';
            return `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.06);"><span style="display:inline-flex;align-items:center;gap:6px;min-width:0;"><strong>#${i + 1}</strong> ${av} <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${esc(r.claimer_id)}">${esc(label)}</span></span><span style="font-family:var(--font-mono);flex-shrink:0;">${byValue ? `${fmtUsd(r.value)} (${r.claims})` : `${r.claims} claims (${fmtUsd(r.value)})`}</span></div>`;
          }).join('')
        : '<div style="color:var(--text-muted);font-size:0.85rem;">No claims recorded yet.</div>';

      Modal.open({
        title: `Claim Leaderboard · Bot #${botId}`,
        bodyHtml: `
          <div style="display:flex;gap:12px;margin-bottom:14px;font-size:0.85rem;color:var(--text-muted);">
            <span>Total Claims: <strong style="color:var(--text);">${res.totalClaims || 0}</strong></span>
            <span>Total Value: <strong style="color:var(--text);">${fmtUsd(res.totalValue)}</strong></span>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
            <div>
              <div style="font-weight:600;margin-bottom:8px;">Most Claims</div>
              ${renderRows(res.mostClaims, false)}
            </div>
            <div>
              <div style="font-weight:600;margin-bottom:8px;">Highest Total Value</div>
              ${renderRows(res.mostValued, true)}
            </div>
          </div>
        `,
        footerHtml: `
          <button type="button" class="btn btn-secondary" onclick="Modal.close()">Close</button>
          <button type="button" class="btn btn-primary" onclick="Modal.close();BotsView.postClaimLeaderboard(${botId})">Post to Discord</button>
        `
      });
    } catch (err) { Toasts.error(err.message); }
  },

  openImportConfigModal(botId) {
    Modal.open({
      title: `Import Configuration · Bot #${botId}`,
      bodyHtml: `
        <div class="form-group">
          <label class="form-label" for="modal-import-json">Paste exported JSON configuration</label>
          <textarea id="modal-import-json" class="form-textarea" rows="8" placeholder='{"prefix":"cat","auto_secure":1}'></textarea>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="Modal.close()">Cancel</button>
        <button type="button" class="btn btn-primary" onclick="BotsView.submitImportConfig(${botId})">Import &amp; Sync</button>
      `
    });
  },

  async submitImportConfig(botId) {
    const raw = document.getElementById('modal-import-json')?.value?.trim() || '';
    if (!raw) return Toasts.warning('Paste configuration JSON first');
    try {
      const parsed = JSON.parse(raw);
      const res = await API.post(`/api/bots/${botId}/import-config`, { config: parsed });
      Modal.close();
      Toasts.success(res.message || 'Configuration imported');
      await this.renderBotSettings(botId);
    } catch (err) {
      Toasts.error(err.message || 'Invalid JSON');
    }
  },

  openChangeTokenModal(botId) {
    Modal.open({
      title: `Update Token · Bot #${botId}`,
      bodyHtml: `
        <div class="form-group">
          <label class="form-label" for="modal-new-bot-token">New Discord Bot Token</label>
          <input type="password" id="modal-new-bot-token" class="form-input" placeholder="Paste new bot token" autocomplete="off" required />
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="Modal.close()">Cancel</button>
        <button type="button" class="btn btn-primary" onclick="BotsView.submitNewToken(${botId})">Update &amp; Restart</button>
      `
    });
  },

  async submitNewToken(botId) {
    const token = document.getElementById('modal-new-bot-token')?.value.trim() || '';
    if (!token) return Toasts.warning('Token is required');
    try {
      const res = await API.put(`/api/bots/${botId}/settings`, { token });
      Modal.close();
      Toasts.success(res.message || 'Token updated');
      this.renderBotSettings(botId);
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async saveSettings(botId, section) {
    const val = (id) => document.getElementById(id)?.value?.trim();
    const chk = (id) => Boolean(document.getElementById(id)?.checked);
    const payload = {};

    if (section === 'bot') {
      payload.activity = val('bot-cfg-activity') || '';
      payload.prefix = val('bot-cfg-prefix') || 'cat';
      payload.webhook = val('bot-cfg-webhook') || '';
      const tok = val('bot-cfg-token');
      if (tok) payload.token = tok;
      payload.extra = {
        activity_type: val('bot-ex-acttype') || 'Playing',
        intent_members: chk('bot-ex-int-members'),
        intent_presence: chk('bot-ex-int-presence'),
        intent_message: chk('bot-ex-int-msg'),
        owner_id: val('bot-ex-ownerid') || ''
      };
    } else if (section === 'server') {
      payload.server_id = val('bot-cfg-server') || '';
      payload.oauth_link = val('bot-cfg-oauth') || '';
      payload.extra = {
        welcome_enabled: chk('bot-ex-welcome'),
        member_count_channel: val('bot-ex-memcount') || ''
      };
    } else if (section === 'autosecure') {
      payload.auto_secure = chk('bot-cfg-autosecure');
      payload.addzyger = chk('bot-cfg-addzyger');
      payload.signout = chk('bot-cfg-signout');
      payload.exploit = chk('bot-cfg-exploit');
      payload.oauthapps = chk('bot-cfg-oauthapps');
      payload.removedevices = chk('bot-cfg-devices');
      payload.autoquarantine = chk('bot-cfg-quarantine');
      payload.subscribemail = chk('bot-cfg-subscribemail');
      payload.changename = chk('bot-cfg-changename');
      payload.changedob = chk('bot-cfg-changedob');
      payload.changepfp = chk('bot-cfg-changepfp');
      payload.changelanguage = chk('bot-cfg-changelanguage');
      payload.name = val('bot-ex-fname') || '';
      payload.dob = val('bot-cfg-dob') || '';
      payload.language = val('bot-cfg-language') || '';
      payload.pfp = val('bot-cfg-pfp') || '';
      payload.change_ign = chk('bot-cfg-changeign');
      payload.secureifnomc = chk('bot-cfg-secureifnomc');
      payload.checkban = chk('bot-cfg-checkban');
      payload.changegamertag = chk('bot-cfg-gamertag');
      payload.multiplayer = chk('bot-cfg-multiplayer');
      payload.changeprimary = chk('bot-cfg-changeprimary');
      payload.domain = val('bot-cfg-domain') || '';
      payload.extra = {
        remove_cards: chk('bot-ex-removecards'),
        remove_addresses: chk('bot-ex-removeaddr'),
        cancel_subs: chk('bot-ex-cancelsubs'),
        proxy_pool: val('bot-ex-proxypool') || 'main',
        auto_ban: chk('bot-ex-autoban'),
        info_swap_mode: val('bot-ex-infoswap') || 'recovery',
        auto_register_email: chk('bot-ex-autoregemail'),
        leave_family: chk('bot-ex-leavefamily'),
        first_name: val('bot-ex-fname') || '',
        last_name: val('bot-ex-lname') || '',
        change_skin: chk('bot-ex-changeskin'),
        skin_username: val('bot-ex-skinuser') || '',
        non_mc_types: val('bot-ex-nonmc') || '',
        email_mode: val('bot-ex-emailmode') || 'mc_username',
        swap_count: parseInt(val('bot-ex-swapcount') || '1', 10),
        email_prefix: val('bot-ex-eprefix') || '',
        keep_outlook: chk('bot-ex-keepoutlook')
      };
    } else if (section === 'verification') {
      payload.claiming = chk('bot-cfg-claiming');
      payload.validateusername = chk('bot-cfg-validateuser');
      payload.verifymsg = val('bot-cfg-verifymsg') || '';
      payload.notification_channel = val('bot-cfg-notifch') || '';
      payload.logs_channel = val('bot-cfg-logsch') || '';
      payload.hits_channel = val('bot-cfg-hitsch') || '';
      payload.users_channel = val('bot-cfg-usersch') || '';
      payload.high_value_channel = val('bot-cfg-hvch') || '';
      payload.extra = {
        commercial_verify: chk('bot-ex-commverify'),
        flow_mode: val('bot-ex-flowmode') || 'sequential',
        username_filter: val('bot-ex-userfilter') || 'java',
        claim_mode: val('bot-ex-claimmode') || 'full',
        unclaimed_channel: val('bot-ex-unclaimedch') || '',
        unclaimed_interval: parseInt(val('bot-ex-unclaimedhrs') || '24', 10) || 24,
        claim_leaderboard_channels: val('bot-ex-claimlbch') || '',
        auto_ping: chk('bot-ex-autoping'),
        auto_ping_channel: val('bot-ex-autopingch') || '',
        claim_attempts_channel: val('bot-ex-claimattch') || '',
        claim_alerts_channel: val('bot-ex-claimalertch') || ''
      };
    } else if (section === 'roles') {
      payload.claim_role = val('bot-cfg-claimrole') || '';
      payload.ping = val('bot-cfg-ping') || '';
      payload.high_value_threshold = parseInt(val('bot-cfg-hvthresh') || '0', 10) || 0;
      payload.extra = {
        admin_role: val('bot-ex-adminrole') || '',
        verified_role: val('bot-ex-verrole') || '',
        fail_action: val('bot-ex-failact') || 'none',
        after_join_action: val('bot-ex-afterjoin') || 'none',
        name_mod_action: val('bot-ex-namemod') || 'none',
        name_mod_keywords: val('bot-ex-namekw') || '',
        claim_limit: parseInt(val('bot-ex-claimlimit') || '0', 10) || 0,
        block_minecon_capes: chk('bot-ex-blockminecon'),
        block_high_value: chk('bot-ex-blockhv'),
        auto_claim: chk('bot-ex-autoclaim'),
        auto_claim_delay: Math.max(0, Math.min(3600, parseInt(val('bot-ex-autoclaimdelay') ?? '5', 10) || 0))
      };
    }

    try {
      const res = await API.put(`/api/bots/${botId}/settings`, payload);
      this._isDirty = false;
      Toasts.success(res.message || 'Settings saved and synced to live bot!');
      await this.renderBotSettings(botId);
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async addBlacklistUser(botId) {
    const userId = document.getElementById('bot-bl-user-input')?.value.trim() || '';
    if (!userId) return Toasts.warning('Enter a Discord user ID');
    try {
      await API.post(`/api/bots/${botId}/blacklist/users`, { userId });
      Toasts.success(`Blacklisted user ${userId}`);
      await this.renderBotSettings(botId);
    } catch (err) { Toasts.error(err.message); }
  },

  async removeBlacklistUser(botId, targetId) {
    try {
      await API.delete(`/api/bots/${botId}/blacklist/users/${encodeURIComponent(targetId)}`);
      Toasts.success('User removed from blacklist');
      await this.renderBotSettings(botId);
    } catch (err) { Toasts.error(err.message); }
  },

  async addBlacklistEmail(botId) {
    const email = document.getElementById('bot-bl-email-input')?.value.trim() || '';
    if (!email) return Toasts.warning('Enter an email address');
    try {
      await API.post(`/api/bots/${botId}/blacklist/emails`, { email });
      Toasts.success(`Blacklisted email ${email}`);
      await this.renderBotSettings(botId);
    } catch (err) { Toasts.error(err.message); }
  },

  async removeBlacklistEmail(botId, email) {
    try {
      await API.delete(`/api/bots/${botId}/blacklist/emails?email=${encodeURIComponent(email)}`);
      Toasts.success('Email removed from blacklist');
      await this.renderBotSettings(botId);
    } catch (err) { Toasts.error(err.message); }
  },

  openAddBotModal() {
    Modal.open({
      title: 'Register New Bot Instance',
      bodyHtml: `
        <div class="form-group">
          <label class="form-label" for="bot-add-token">Discord Bot Token</label>
          <input type="password" id="bot-add-token" class="form-input" style="font-family:var(--font-mono);" placeholder="MTAxOTk…" autocomplete="off" required />
        </div>
        <div class="form-group">
          <label class="form-label" for="bot-add-prefix">Command Prefix</label>
          <input type="text" id="bot-add-prefix" class="form-input" value="cat" />
        </div>
        <div class="form-group">
          <label class="form-label" for="bot-add-server">Primary Server ID (Optional)</label>
          <input type="text" id="bot-add-server" class="form-input" style="font-family:var(--font-mono);" placeholder="Guild ID" />
        </div>
        <div class="form-group">
          <label class="form-label" for="bot-add-activity">Presence Activity Status</label>
          <input type="text" id="bot-add-activity" class="form-input" value="Playing /verify" />
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" onclick="Modal.close()">Cancel</button>
        <button type="button" id="bot-add-submit-btn" class="btn btn-primary" onclick="BotsView.submitAddBot()">Register Bot</button>
      `
    });
  },

  async submitAddBot() {
    const token = document.getElementById('bot-add-token')?.value.trim() || '';
    const prefix = document.getElementById('bot-add-prefix')?.value.trim() || 'cat';
    const domain = this.defaultDomain || '';
    const server_id = document.getElementById('bot-add-server')?.value.trim() || '';
    const activity = document.getElementById('bot-add-activity')?.value.trim() || '';

    if (!token) return Toasts.warning('Bot token is required');

    const btn = document.getElementById('bot-add-submit-btn');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Registering…';
    }
    try {
      const res = await API.post('/api/bots', { token, prefix, domain, server_id, activity });
      Modal.close();
      Toasts.success(res.message || 'Bot added successfully');
      this.loadBots();
    } catch (err) {
      Toasts.error(err.message);
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Register Bot';
      }
    }
  },

  async restartBot(botId) {
    try {
      const res = await API.post(`/api/bots/${botId}/restart`, {});
      if (this.botSettingsData?.bot) this.botSettingsData.bot.isRunning = true;
      Toasts.success(res.message || 'Restart signal queued for bot');
      if (this.selectedBotId) this.paintBotSettings();
      else this.loadBots();
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async exportConfig(botId) {
    try {
      const res = await API.get(`/api/bots/${botId}/export`);
      const jsonStr = JSON.stringify(res.config, null, 2);
      Modal.open({
        title: `Bot Configuration #${botId}`,
        bodyHtml: `
          <pre style="background:var(--bg-input);padding:14px;border-radius:var(--radius-md);font-family:var(--font-mono);font-size:0.75rem;color:#34d399;max-height:400px;overflow:auto;">${AccountDetailView.escapeHtml(jsonStr)}</pre>
        `,
        footerHtml: `
          <button type="button" class="btn btn-secondary" onclick="API.copyText(\`${jsonStr.replace(/`/g, '\\`')}\`, 'Config JSON')">Copy JSON</button>
          <button type="button" class="btn btn-primary" onclick="Modal.close()">Done</button>
        `
      });
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async openCloneModal(botId) {
    try {
      const listRes = await API.get('/api/bots');
      const otherBots = (listRes.bots || []).filter(b => b.id !== botId);
      const esc = (v) => AccountDetailView.escapeHtml(v ?? '');
      Modal.open({
        title: `Clone Config into Bot #${botId}`,
        bodyHtml: `
          <div style="display:flex;flex-direction:column;gap:14px;">
            <div>
              <label class="form-label">Source Bot (optional)</label>
              <select id="clone-source-bot" class="form-select">
                <option value="">— Select another bot —</option>
                ${otherBots.map(b => `<option value="${b.id}">${esc(b.lastsavedname || `Bot #${b.botnumber || b.id}`)} (ID ${b.id})</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="form-label">Or paste exported JSON config</label>
              <textarea id="clone-json-input" class="form-input" rows="6" placeholder='{"auto_secure":1,"extra":{...}}'></textarea>
            </div>
          </div>
        `,
        footerHtml: `
          <button type="button" class="btn btn-secondary" onclick="Modal.close()">Cancel</button>
          <button type="button" class="btn btn-primary" onclick="BotsView.submitClone(${botId})">Clone & Sync</button>
        `
      });
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async submitClone(botId) {
    try {
      const sourceId = document.getElementById('clone-source-bot')?.value;
      const jsonRaw = (document.getElementById('clone-json-input')?.value || '').trim();
      const payload = {};
      if (sourceId) {
        payload.source_bot_id = Number(sourceId);
      } else if (jsonRaw) {
        payload.config = JSON.parse(jsonRaw);
      } else {
        return Toasts.error('Select a source bot or paste exported JSON');
      }
      await API.post(`/api/bots/${botId}/clone`, payload);
      Modal.close();
      Toasts.success('Configuration cloned and synced');
      await this.renderBotSettings(botId);
    } catch (err) {
      Toasts.error(err.message || 'Clone failed');
    }
  },

  async loadAuditLogs(botId) {
    const el = document.getElementById('bot-audit-container');
    if (!el) return;
    try {
      const res = await API.get(`/api/bots/${botId}/audit`);
      const logs = res.logs || [];
      const claims = res.claims || [];
      const esc = (v) => AccountDetailView.escapeHtml(v ?? '');
      const fmt = (ts) => ts ? new Date(ts).toLocaleString() : '-';
      el.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px;">
          <div class="card" style="padding:14px;">
            <div style="font-weight:700;margin-bottom:10px;">Audit Events (${logs.length})</div>
            ${logs.length ? logs.slice(0, 20).map(l => `
              <div style="padding:8px 0;border-bottom:1px solid var(--border);font-size:0.82rem;">
                <div style="display:flex;justify-content:space-between;gap:8px;">
                  <strong>${esc(l.action)}</strong>
                  <span style="color:var(--text-muted);">${esc(fmt(l.created_at))}</span>
                </div>
                <div style="color:var(--text-muted);">${esc(l.details || '')} ${l.actor_id ? `· by ${esc(l.actor_id)}` : ''}</div>
              </div>
            `).join('') : '<div style="color:var(--text-muted);font-size:0.85rem;">No audit events recorded yet.</div>'}
          </div>
          <div class="card" style="padding:14px;">
            <div style="font-weight:700;margin-bottom:10px;">Recent Claims (${claims.length})</div>
            ${claims.length ? claims.map(c => `
              <div style="padding:8px 0;border-bottom:1px solid var(--border);font-size:0.82rem;">
                <div style="display:flex;justify-content:space-between;gap:8px;">
                  <strong>${esc(c.username || 'Unknown')}</strong>
                  <span style="color:var(--text-muted);">${esc(fmt(c.claimed_at))}</span>
                </div>
                <div style="color:var(--text-muted);">Claimer: ${esc(c.claimer_id)} · Mode: ${esc(c.claim_mode || 'full')}</div>
              </div>
            `).join('') : '<div style="color:var(--text-muted);font-size:0.85rem;">No persistent claims recorded yet.</div>'}
          </div>
        </div>
      `;
    } catch (err) {
      el.innerHTML = `<div class="empty-state">${AccountDetailView.escapeHtml(err.message)}</div>`;
    }
  },

  _connectSSE() {
    if (this._sse || typeof EventSource === 'undefined') return;
    try {
      const es = new EventSource('/api/bots/events/stream', { withCredentials: true });
      es.addEventListener('snapshot', (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (!Array.isArray(data.bots) || !this.botSettingsData?.bot) return;
          const match = data.bots.find(b => b.id === this.botSettingsData.bot.id);
          if (match) {
            this.botSettingsData.bot.online = match.online;
          }
        } catch (_) {}
      });
      es.onerror = () => {
        try { es.close(); } catch (_) {}
        this._sse = null;
      };
      this._sse = es;
    } catch (_) {}
  },

  async openSnapshotsModal() {
    try {
      const res = await API.get('/api/bots/snapshots');
      const snaps = res.snapshots || [];
      const esc = (v) => AccountDetailView.escapeHtml(v ?? '');
      Modal.open({
        title: 'Config Snapshots (Daily & Manual)',
        bodyHtml: `
          <div style="display:flex;flex-direction:column;gap:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span style="font-size:0.84rem;color:var(--text-muted);">Automatic daily backups + manual restore points</span>
              <button type="button" class="btn btn-primary btn-sm" onclick="BotsView.createSnapshot()">Create Snapshot</button>
            </div>
            <div id="snapshots-list-body" style="max-height:320px;overflow:auto;">
              ${snaps.length ? snaps.map(s => `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px;border:1px solid var(--border);border-radius:8px;margin-bottom:8px;">
                  <div>
                    <div style="font-weight:600;font-size:0.85rem;">${esc(s.label)}</div>
                    <div style="font-size:0.75rem;color:var(--text-muted);">${new Date(s.created_at).toLocaleString()}</div>
                  </div>
                  <div style="display:flex;gap:6px;">
                    <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.restoreSnapshot(${s.id})">Restore</button>
                  </div>
                </div>
              `).join('') : '<div style="color:var(--text-muted);font-size:0.85rem;">No snapshots saved yet.</div>'}
            </div>
          </div>
        `,
        footerHtml: `<button type="button" class="btn btn-secondary" onclick="Modal.close()">Close</button>`
      });
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async createSnapshot() {
    try {
      const res = await API.post('/api/bots/snapshots', {});
      Toasts.success(res.message || 'Snapshot created');
      await this.openSnapshotsModal();
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async restoreSnapshot(snapId) {
    if (!confirm('Restore all bot configs from this snapshot?')) return;
    try {
      const res = await API.post(`/api/bots/snapshots/${snapId}/restore`, {});
      Toasts.success(res.message || 'Snapshot restored');
      Modal.close();
      if (this.selectedBotId) await this.renderBotSettings(this.selectedBotId);
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  markDirty() {
    this._isDirty = true;
    document.getElementById('sc-unsaved-bar')?.classList.add('is-visible');
    document.getElementById('sc-unsaved-pill')?.classList.add('is-visible');
  },

  discardChanges(nextTab = null) {
    this._isDirty = false;
    document.getElementById('sc-unsaved-bar')?.classList.remove('is-visible', 'is-shaking');
    if (nextTab) {
      this.switchSettingsTab(nextTab, true);
    } else {
      this.paintBotSettings();
      Toasts.info('Unsaved changes discarded');
    }
  },

  async saveActiveTabChanges(nextTab = null, explicitBotId = null, explicitSection = null) {
    const botId = explicitBotId || this.selectedBotId;
    const section = explicitSection || this.activeSettingsTab;
    if (!botId) return;
    if (this._isSaveableTab(section)) {
      await this.saveSettings(botId, section);
      if (nextTab && !this._isDirty) {
        this.switchSettingsTab(nextTab, true);
      }
    } else if (section === 'embeds' && typeof BuilderView !== 'undefined') {
      await BuilderView.saveEmbedConfig();
      this._isDirty = false;
      document.getElementById('sc-unsaved-bar')?.classList.remove('is-visible', 'is-shaking');
      if (nextTab) this.switchSettingsTab(nextTab, true);
    } else {
      this._isDirty = false;
      document.getElementById('sc-unsaved-bar')?.classList.remove('is-visible', 'is-shaking');
      if (nextTab) this.switchSettingsTab(nextTab, true);
    }
  },

  setFleetFilter(f) {
    this._fleetFilter = f;
    this.loadBots();
  },

  setFleetQuery(q) {
    this._fleetQuery = q || '';
    const container = document.getElementById('bots-table-container');
    if (!container) return;
    const ql = this._fleetQuery.trim().toLowerCase();
    const filtered = (this._fleetBotsCache || []).filter(b => {
      if (this._fleetFilter === 'running' && b.isRunning === false) return false;
      if (this._fleetFilter === 'stopped' && b.isRunning !== false) return false;
      if (this._fleetFilter === 'warnings' && !(b.warnings && b.warnings.length)) return false;
      if (ql) {
        const hay = `${b.lastsavedname || ''} ${b.prefix || ''} ${b.domain || ''} ${b.server_id || ''} ${b.botnumber || ''}`.toLowerCase();
        if (!hay.includes(ql)) return false;
      }
      return true;
    });
    this._paintFleetCards(filtered, container);
  },

  _paintFleetCards(bots, container) {
    const esc = (v) => AccountDetailView.escapeHtml(v ?? '');
    if (!bots.length) {
      container.innerHTML = `
        <div class="sc-orbital-empty">
          <p class="sc-empty-title">No bots match this filter</p>
          <p class="sc-empty-sub">Clear your search or switch the status filter above.</p>
        </div>
      `;
      return;
    }
    container.innerHTML = `
      <div class="sc-fleet-grid">
        ${bots.map(b => {
          const bName = esc(b.lastsavedname || `Bot #${b.botnumber || b.id}`);
          const isRunning = b.isRunning !== false;
          return `
            <div class="sc-bot-card" role="button" tabindex="0" onclick="BotsView.openBotSettings(${b.id})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();BotsView.openBotSettings(${b.id});}">
              <div class="sc-bot-card-top">
                <div class="sc-bot-card-avatar">
                  ${b.avatarUrl
                    ? `<img src="${esc(b.avatarUrl)}" alt="${bName}" width="44" height="44" />`
                    : `<svg class="sc-ic" width="20" height="20" aria-hidden="true"><use href="/assets/icons/sprite.svg#bot-slot"/></svg>`}
                </div>
                <div style="min-width:0;flex:1;">
                  <div class="sc-bot-card-title">${bName}</div>
                  <div class="sc-bot-card-sub">Slot #${b.botnumber || b.id} · ${esc(b.prefix || 'cat')}</div>
                </div>
                <span class="badge-tag ${isRunning ? 'success' : 'danger'}">${isRunning ? 'Running' : 'Stopped'}</span>
              </div>
              <div class="sc-bot-card-metrics">
                <div>
                  <div class="sc-bot-metric-lbl">Domain</div>
                  <div class="sc-bot-metric-val">${esc(b.domain || this.defaultDomain || 'Default')}</div>
                </div>
                <div>
                  <div class="sc-bot-metric-lbl">Server</div>
                  <div class="sc-bot-metric-val" title="${esc(b.server_id || '')}">${esc(b.guildName || b.server_id || 'Global')}</div>
                </div>
                <div>
                  <div class="sc-bot-metric-lbl">Health</div>
                  <div class="sc-bot-metric-val">${(b.warnings && b.warnings.length) ? `${b.warnings.length} warn` : 'Ready'}</div>
                </div>
              </div>
              <div class="sc-bot-card-foot" onclick="event.stopPropagation();">
                <span style="font-size:0.75rem;color:var(--text-dim);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:145px;">${esc(b.activity || 'Status')}</span>
                <div class="btn-group">
                  <button type="button" class="btn btn-primary btn-sm" onclick="BotsView.openBotSettings(${b.id})">Open</button>
                  <button type="button" class="btn btn-secondary btn-sm" onclick="BotsView.restartBot(${b.id})" title="Restart bot" aria-label="Restart bot">
                    <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#refresh"/></svg>
                  </button>
                  <button type="button" class="btn btn-danger btn-sm" onclick="BotsView.deleteBot(${b.id})" title="Delete bot" aria-label="Delete bot">
                    <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#trash"/></svg>
                  </button>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  },

  async fleetAction(action) {
    try {
      const res = await API.post('/api/bots/fleet/action', { action });
      Toasts.success(res.message || 'Fleet action queued');
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async deleteBot(botId, fromSettings = false) {
    if (!confirm('Are you sure you want to unregister and delete this bot?')) return;
    try {
      await API.delete(`/api/bots/${botId}`);
      Toasts.success('Bot deleted');
      if (fromSettings) {
        this.backToFleet();
      } else {
        this.loadBots();
      }
    } catch (err) {
      Toasts.error(err.message);
    }
  }
};

window.BotsView = BotsView;
