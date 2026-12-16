// Overview View Module — secured.cat
const OverviewView = {
  selectedPeriod: 'week',
  quickTab: 'otp',
  lastData: null,
  _recent: [],
  _liveBound: false,

  formatCoins(num) {
    const n = Number(num) || 0;
    if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
    if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
    if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
    return String(Math.round(n));
  },

  _timeAgo(ts) {
    const raw = Number(ts) || 0;
    if (!raw) return '';
    const ms = raw > 1e12 ? raw : raw * 1000;
    const diff = Date.now() - ms;
    if (!Number.isFinite(diff)) return '';
    if (diff < 60e3) return 'just now';
    if (diff < 3600e3) return `${Math.floor(diff / 60e3)}m ago`;
    if (diff < 86400e3) return `${Math.floor(diff / 3600e3)}h ago`;
    if (diff < 7 * 86400e3) return `${Math.floor(diff / 86400e3)}d ago`;
    return new Date(ms).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
  },

  _timeFull(ts) {
    const raw = Number(ts) || 0;
    if (!raw) return '';
    const ms = raw > 1e12 ? raw : raw * 1000;
    return new Date(ms).toLocaleString('en-GB', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  },

  _greeting() {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
  },

  _smoothPath(pts) {
    if (!pts.length) return '';
    if (pts.length === 1) return `M${pts[0].x},${pts[0].y}`;
    let d = `M${pts[0].x},${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = ((p0.x + p1.x) / 2).toFixed(1);
      d += ` C${cx},${p0.y} ${cx},${p1.y} ${p1.x},${p1.y}`;
    }
    return d;
  },

  _renderSvgAreaChart(cadence) {
    const w = 580;
    const h = 178;
    const padX = 20;
    const padTop = 18;
    const padBot = 28;
    const plotH = h - padTop - padBot;
    const series = cadence.map(b => {
      const secured = Number(b.secured ?? b.count) || 0;
      const total = Math.max(secured, Number(b.total ?? b.attempts ?? secured) || 0);
      return { label: b.label, secured, total };
    });
    const maxVal = Math.max(...series.map(s => s.total), 1);
    const stepX = series.length > 1 ? (w - padX * 2) / (series.length - 1) : 0;

    const ptsSecured = series.map((s, i) => ({
      x: Number((series.length > 1 ? padX + i * stepX : w / 2).toFixed(1)),
      y: Number((padTop + plotH - (s.secured / maxVal) * plotH).toFixed(1)),
      ...s
    }));
    const ptsTotal = series.map((s, i) => ({
      x: Number((series.length > 1 ? padX + i * stepX : w / 2).toFixed(1)),
      y: Number((padTop + plotH - (s.total / maxVal) * plotH).toFixed(1)),
      ...s
    }));

    const lineSec = this._smoothPath(ptsSecured);
    const lineTot = this._smoothPath(ptsTotal);
    const baseLineY = padTop + plotH;
    const areaSec = ptsSecured.length ? `${lineSec} L${ptsSecured[ptsSecured.length - 1].x},${baseLineY} L${ptsSecured[0].x},${baseLineY} Z` : '';
    const gridLines = [0.25, 0.5, 0.75, 1].map(f => Number((padTop + plotH * (1 - f)).toFixed(1)));

    return `
      <div style="position:relative;">
        <svg viewBox="0 0 ${w} ${h}" class="sc-svg-chart" role="img" aria-label="Securing cadence chart" onmouseleave="const t=document.getElementById('sc-chart-tip');const c=document.getElementById('sc-chart-cross');if(t)t.style.opacity='0';if(c)c.style.opacity='0';">
          <defs>
            <linearGradient id="scAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="var(--primary)" stop-opacity="0.34"/>
              <stop offset="100%" stop-color="var(--primary)" stop-opacity="0.0"/>
            </linearGradient>
          </defs>
          ${gridLines.map(gy => `<line x1="${padX}" y1="${gy}" x2="${w - padX}" y2="${gy}" stroke="rgba(255,255,255,0.06)" stroke-dasharray="3 4"/>`).join('')}
          <line id="sc-chart-cross" x1="0" y1="${padTop}" x2="0" y2="${baseLineY}" stroke="rgba(255,255,255,0.22)" stroke-width="1" stroke-dasharray="2 3" style="opacity:0;transition:opacity 120ms ease;pointer-events:none;"/>
          <path d="${lineTot}" fill="none" stroke="rgba(245, 158, 11, 0.65)" stroke-width="1.6" stroke-dasharray="4 3" stroke-linecap="round"/>
          <path d="${areaSec}" fill="url(#scAreaGrad)"/>
          <path d="${lineSec}" fill="none" stroke="var(--primary)" stroke-width="2.5" stroke-linecap="round"/>
          ${ptsSecured.map((p, idx) => `
            <g class="sc-chart-pt" style="cursor:crosshair;"
               onmouseenter="const c=document.getElementById('sc-chart-cross');const t=document.getElementById('sc-chart-tip');if(c){c.setAttribute('x1','${p.x}');c.setAttribute('x2','${p.x}');c.style.opacity='1';}if(t){t.innerHTML='<strong>${AccountDetailView.escapeHtml(p.label)}</strong> · Secured: <b>${p.secured}</b> · Total: <b>${p.total}</b>';t.style.opacity='1';}">
              <rect x="${p.x - Math.max(14, stepX / 2)}" y="${padTop}" width="${Math.max(28, stepX)}" height="${plotH + 20}" fill="transparent"/>
              <circle cx="${p.x}" cy="${p.y}" r="3.5" fill="var(--bg-card)" stroke="var(--primary)" stroke-width="2"/>
              ${idx % Math.max(1, Math.floor(ptsSecured.length / 7)) === 0 || idx === ptsSecured.length - 1 ? `<text x="${p.x}" y="${h - 6}" text-anchor="middle" fill="var(--text-dim)" font-size="10" font-family="var(--font-mono)">${AccountDetailView.escapeHtml(p.label)}</text>` : ''}
            </g>
          `).join('')}
        </svg>
        <div id="sc-chart-tip" style="position:absolute;top:6px;right:10px;padding:4px 10px;border-radius:8px;background:rgba(26,23,34,0.92);border:1px solid rgba(255,255,255,0.1);font-size:0.75rem;color:var(--text-main);pointer-events:none;opacity:0;transition:opacity 120ms ease;font-variant-numeric:tabular-nums;"></div>
      </div>
    `;
  },

  async render() {
    const container = document.getElementById('view-content');
    if (!container) return;

    if (!this.lastData) {
      container.innerHTML = App.skeleton('overview');
    }

    if (!this._liveBound) {
      this._liveBound = true;
      window.addEventListener('sc:live-event', (e) => {
        const d = e.detail;
        if (!d || d.type !== 'account_secured' || !d.data) return;
        const acc = {
          uid: d.data.uid,
          username: d.data.username,
          ownsmc: d.data.ownsmc,
          time: d.data.ts ? Math.floor(Number(d.data.ts) / 1000) : Math.floor(Date.now() / 1000)
        };
        this._recent = [acc, ...this._recent.filter(a => a.uid !== acc.uid)].slice(0, 5);
        this._paintRecent();
      });
    }

    const u = (typeof App !== 'undefined' && App.currentUser) ? App.currentUser : {};
    const displayName = u.username || u.discordUsername || 'User';

    let stats = {
      totalAccounts: 0,
      totalNetworth: 0,
      activeBots: 0,
      onlineBots: 0,
      recentAccounts: [],
      bots: [],
      cadence: [],
      topAccount: null,
      bestDay: null,
      bestMonth: null
    };

    let botsList = [];
    try {
      const [statsRes, botsRes] = await Promise.all([
        API.get('/api/stats/overview', { period: this.selectedPeriod }),
        API.get('/api/bots').catch(() => ({ data: { bots: [] } }))
      ]);
      if (statsRes.success && statsRes.data) stats = { ...stats, ...statsRes.data };
      if (Array.isArray(botsRes?.data?.bots)) botsList = botsRes.data.bots;
    } catch (_) {}

    this._recent = (Array.isArray(stats.recentAccounts) ? stats.recentAccounts : []).slice(0, 5);
    this.lastData = stats;

    const fleetBots = botsList.length ? botsList : (Array.isArray(stats.bots) ? stats.bots : []);
    const activeBotsCount = fleetBots.length || Number(stats.activeBots) || 0;
    const onlineBotsCount = botsList.length
      ? botsList.filter(b => b.isRunning !== false).length
      : (Number(stats.onlineBots) || 0);

    const totalAccounts = Number(stats.totalAccounts) || 0;
    const networth = this.formatCoins(stats.totalNetworth || 0);
    const botsOnline = `${onlineBotsCount} / ${activeBotsCount}`;
    const hasCadenceData = Array.isArray(stats.cadence) && stats.cadence.some(b => b.count > 0);
    const dailyAvg = totalAccounts > 0 ? (totalAccounts / 30).toFixed(1) : '0.0';

    container.innerHTML = `
      <div class="sc-page sc-dashboard">
        <header class="sc-dash-header">
          <h1 class="sc-dash-greeting">${this._greeting()}, ${AccountDetailView.escapeHtml(displayName)}</h1>
        </header>

        <!-- 5-Cell KPI Strip -->
        <section class="sc-card sc-kpi-strip sc-hud-beam" aria-label="Key metrics">
          <div class="sc-kpi-cell">
            <div class="sc-kpi-value is-accent">${totalAccounts}</div>
            <div class="sc-kpi-label">ACCOUNTS SECURED</div>
          </div>
          <div class="sc-kpi-cell">
            <div class="sc-kpi-value">${networth}</div>
            <div class="sc-kpi-label">SKYBLOCK NET WORTH</div>
          </div>
          <div class="sc-kpi-cell">
            <div class="sc-kpi-value">${botsOnline}</div>
            <div class="sc-kpi-label">BOTS ONLINE</div>
          </div>
          <div class="sc-kpi-cell">
            <div class="sc-kpi-value">${dailyAvg}</div>
            <div class="sc-kpi-label">DAILY AVERAGE</div>
          </div>
          <div class="sc-kpi-cell">
            <div class="sc-kpi-value">${stats.bestDay ? stats.bestDay.count : 0}</div>
            <div class="sc-kpi-label">PEAK DAY</div>
          </div>
        </section>

        <!-- Main Two-Column Split (Cadence / Recently secured) -->
        <section class="sc-card sc-main-split" aria-label="Cadence and recently secured accounts">
          <div class="sc-panel-cadence">
            <div class="sc-panel-head">
              <h2 class="sc-panel-title">Secure cadence</h2>
              <div class="sc-segmented" role="tablist" aria-label="Cadence timeframe">
                <button type="button" class="sc-seg-btn ${this.selectedPeriod === 'week' ? 'active' : ''}" role="tab" aria-selected="${this.selectedPeriod === 'week'}" onclick="OverviewView.setPeriod('week')">Week</button>
                <button type="button" class="sc-seg-btn ${this.selectedPeriod === 'month' ? 'active' : ''}" role="tab" aria-selected="${this.selectedPeriod === 'month'}" onclick="OverviewView.setPeriod('month')">Month</button>
                <button type="button" class="sc-seg-btn ${this.selectedPeriod === 'year' ? 'active' : ''}" role="tab" aria-selected="${this.selectedPeriod === 'year'}" onclick="OverviewView.setPeriod('year')">Year</button>
              </div>
            </div>

            <div class="sc-chart-box">
              <div class="sc-chart-grid" aria-hidden="true">
                <span></span><span></span><span></span><span></span>
              </div>
              ${hasCadenceData ? this._renderSvgAreaChart(stats.cadence) : `
                <div class="sc-chart-empty">
                  <p id="sc-cadence-empty-msg">${this.getPeriodEmptyText()}</p>
                </div>
              `}
            </div>

            <div class="sc-cad-cards" id="sc-cad-cards" aria-label="Account highlights"></div>
          </div>

          <div class="sc-panel-recent">
            <div class="sc-panel-head">
              <h2 class="sc-panel-title">Recently secured</h2>
              <span class="sc-micro-label">LAST 5</span>
            </div>
            <div id="sc-recent-list" class="sc-recent-list"></div>
            <button type="button" class="sc-recent-more" onclick="App.navigate('accounts')">
              All accounts
              <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#arrow-right"/></svg>
            </button>
          </div>
        </section>

        <!-- Your Bots Hybrid Card Grid -->
        <section aria-label="Your bots">
          <div class="sc-fleet-section-head">
            <div>
              <h2 class="sc-panel-title">Your bots</h2>
              <p class="sc-empty-sub" style="margin:2px 0 0;">Click any bot to open its dedicated workspace.</p>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" onclick="App.navigate('bots')">Manage all bots</button>
          </div>

          ${fleetBots.length ? `
            <div class="sc-fleet-grid">
              ${fleetBots.map(b => {
                const bName = AccountDetailView.escapeHtml(b.lastsavedname || `Bot #${b.botnumber || b.id}`);
                const isRunning = b.isRunning !== false;
                return `
                  <div class="sc-bot-card" role="button" tabindex="0" onclick="BotsView.selectedBotId=${b.id}; App.navigate('bots');" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();BotsView.selectedBotId=${b.id};App.navigate('bots');}">
                    <div class="sc-bot-card-top">
                      <div class="sc-bot-card-avatar">
                        ${b.avatarUrl
                          ? `<img src="${AccountDetailView.escapeHtml(b.avatarUrl)}" alt="${bName}" width="44" height="44" />`
                          : `<svg class="sc-ic" width="20" height="20" aria-hidden="true"><use href="/assets/icons/sprite.svg#bot-slot"/></svg>`}
                      </div>
                      <div style="min-width:0;flex:1;">
                        <div class="sc-bot-card-title">${bName}</div>
                        <div class="sc-bot-card-sub">Slot #${b.botnumber || b.id} · ${AccountDetailView.escapeHtml(b.prefix || 'cat')}</div>
                      </div>
                      <span class="badge-tag ${isRunning ? 'success' : 'danger'}">${isRunning ? 'Online' : 'Stopped'}</span>
                    </div>
                    <div class="sc-bot-card-metrics">
                      <div>
                        <div class="sc-bot-metric-lbl">Domain</div>
                        <div class="sc-bot-metric-val">${AccountDetailView.escapeHtml(b.domain || 'Default')}</div>
                      </div>
                      <div>
                        <div class="sc-bot-metric-lbl">Server</div>
                        <div class="sc-bot-metric-val">${b.server_id ? 'Linked' : 'Unset'}</div>
                      </div>
                      <div>
                        <div class="sc-bot-metric-lbl">Health</div>
                        <div class="sc-bot-metric-val">${(b.warnings && b.warnings.length) ? `${b.warnings.length} warn` : 'Ready'}</div>
                      </div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          ` : `
            <div class="sc-orbital-empty">
              <img src="/assets/orbital-network.svg" alt="" width="112" height="88" style="margin-bottom:10px;opacity:0.88;" />
              <p class="sc-empty-title">No bots connected yet</p>
              <p class="sc-empty-sub">Deploy a Discord bot token to start securing and verifying accounts.</p>
              <button type="button" class="btn btn-primary btn-sm" style="margin-top:10px;" onclick="App.navigate('bots')">Add your first bot</button>
            </div>
          `}
        </section>
      </div>
    `;

    this._paintRecent();
    this._paintCadCards();
  },

  _paintRecent() {
    const el = document.getElementById('sc-recent-list');
    if (!el) return;
    const esc = (s) => AccountDetailView.escapeHtml(s);

    if (!this._recent.length) {
      el.innerHTML = `
        <div class="sc-recent-empty">
          <svg class="sc-ic" width="20" height="20" aria-hidden="true"><use href="/assets/icons/sprite.svg#shield-check"/></svg>
          <p class="sc-recent-empty-title">No accounts secured yet</p>
          <p class="sc-recent-empty-sub">Finished accounts appear here the moment a bot secures one.</p>
          <button type="button" class="btn btn-secondary btn-sm" style="margin-top:10px;" onclick="App.navigate('secure')">Secure an account</button>
        </div>
      `;
      return;
    }

    el.innerHTML = this._recent.map(acc => {
      const name = acc.username && acc.username !== 'No Minecraft!' ? acc.username : acc.uid;
      const ownsMc = Boolean(acc.ownsmc) && !/^(no mc|no minecraft!?|none|null)$/i.test(acc.ownsmc) && !/Failed/i.test(acc.ownsmc);
      const head = acc.username && acc.username !== 'No Minecraft!'
        ? `https://mc-heads.net/avatar/${encodeURIComponent(acc.username)}/40`
        : 'https://mc-heads.net/avatar/MHF_Steve/40';
      return `
        <button type="button" class="sc-recent-row" onclick="App.navigate('account', { uid: '${esc(acc.uid)}' })">
          <img class="sc-recent-avatar" src="${head}" alt="" width="32" height="32" loading="lazy" onerror="this.src='https://mc-heads.net/avatar/MHF_Steve/40'">
          <span class="sc-recent-body">
            <span class="sc-recent-name">${esc(name)}</span>
            <span class="sc-recent-meta">
              <span class="sc-recent-status ${ownsMc ? 'is-owned' : ''}">${ownsMc ? 'MC owned' : 'No MC'}</span>
              <span aria-hidden="true">·</span>
              <time datetime="${this._timeFull(acc.time)}" title="${this._timeFull(acc.time)}">${this._timeAgo(acc.time)}</time>
            </span>
          </span>
          <span class="sc-recent-tag">Secured</span>
        </button>
      `;
    }).join('');
  },

  _formatUsd(value) {
    const n = Number(value) || 0;
    return `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
  },

  _formatDay(iso) {
    if (!iso) return '';
    const d = new Date(`${iso}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
  },

  _formatMonth(iso) {
    if (!iso) return '';
    const d = new Date(`${iso}-01T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  },

  _paintCadCards() {
    const el = document.getElementById('sc-cad-cards');
    if (!el) return;
    const data = this.lastData || {};
    const top = data.topAccount;
    const day = data.bestDay;
    const month = data.bestMonth;
    const esc = (s) => AccountDetailView.escapeHtml(s);

    const topCard = top
      ? `<div class="sc-cad-card sc-cad-card--account">
           <div class="sc-cad-label">Top account</div>
           <button type="button" class="sc-cad-account-btn" onclick="App.navigate('account', { uid: '${esc(top.uid)}' })">
             <img class="sc-cad-avatar" src="https://mc-heads.net/avatar/${encodeURIComponent(top.username || 'MHF_Steve')}/32" alt="" width="24" height="24" loading="lazy" onerror="this.src='https://mc-heads.net/avatar/MHF_Steve/32'">
             <span class="sc-cad-value">${this._formatUsd(top.valueUsd ?? top.estimatedValue)}</span>
           </button>
           <div class="sc-cad-meta sc-cad-meta--ellipsis" title="${esc(top.username && top.username !== 'No Minecraft!' ? top.username : top.uid)}">${esc(top.username && top.username !== 'No Minecraft!' ? top.username : top.uid)}</div>
         </div>`
      : `<div class="sc-cad-card">
           <div class="sc-cad-label">Top account</div>
           <div class="sc-cad-value">—</div>
           <div class="sc-cad-meta">No accounts yet</div>
         </div>`;

    const dayCard = day
      ? `<div class="sc-cad-card">
           <div class="sc-cad-label">Best day</div>
           <div class="sc-cad-value">${Number(day.count) || 0} <span class="sc-cad-unit">${Number(day.count) === 1 ? 'account' : 'accounts'}</span></div>
           <div class="sc-cad-meta">${esc(this._formatDay(day.date))}</div>
         </div>`
      : `<div class="sc-cad-card">
           <div class="sc-cad-label">Best day</div>
           <div class="sc-cad-value">—</div>
           <div class="sc-cad-meta">No data yet</div>
         </div>`;

    const monthCard = month
      ? `<div class="sc-cad-card">
           <div class="sc-cad-label">Best month</div>
           <div class="sc-cad-value">${Number(month.count) || 0} <span class="sc-cad-unit">${Number(month.count) === 1 ? 'account' : 'accounts'}</span></div>
           <div class="sc-cad-meta">${esc(this._formatMonth(month.month))}</div>
         </div>`
      : `<div class="sc-cad-card">
           <div class="sc-cad-label">Best month</div>
           <div class="sc-cad-value">—</div>
           <div class="sc-cad-meta">No data yet</div>
         </div>`;

    el.innerHTML = topCard + dayCard + monthCard;
  },

  getPeriodEmptyText() {
    if (this.selectedPeriod === 'month') return 'No secure history in this month.';
    if (this.selectedPeriod === 'year') return 'No secure history in this year.';
    return 'No secure history in this period.';
  },

  setPeriod(period) {
    this.selectedPeriod = period;
    this.render();
  }
};

window.OverviewView = OverviewView;
