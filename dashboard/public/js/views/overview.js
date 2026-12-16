// Dashboard Overview View Module — secured.cat
const OverviewView = {
  selectedPeriod: 'week',
  lastData: null,
  _liveBound: false,

  _greeting() {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
  },

  _escape(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  },

  _formatCoins(num) {
    const n = Number(num) || 0;
    if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
    if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
    if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
    return String(Math.round(n));
  },

  _formatUsd(val) {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return null;
    if (n >= 1000) return `$${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
    return `$${n.toFixed(2)}`;
  },

  _formatEpoch(rawTime) {
    let t = Number(rawTime);
    if (!Number.isFinite(t) || t <= 0) return null;
    if (t < 1e12) t *= 1000;
    const d = new Date(t);
    return Number.isNaN(d.getTime()) ? null : d;
  },

  _formatDayLong(isoDay) {
    if (!isoDay) return '';
    const parts = String(isoDay).split('-');
    if (parts.length !== 3) return isoDay;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return Number.isNaN(d.getTime())
      ? isoDay
      : d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
  },

  _formatMonthLong(isoMonth) {
    if (!isoMonth) return '';
    const parts = String(isoMonth).split('-');
    if (parts.length !== 2) return isoMonth;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, 1);
    return Number.isNaN(d.getTime())
      ? isoMonth
      : d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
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
    const w = 620;
    const h = 176;
    const padX = 18;
    const padTop = 18;
    const padBot = 28;
    const plotH = h - padTop - padBot;
    const series = cadence.map((b) => ({
      label: b.label,
      secured: Number(b.secured ?? b.count) || 0
    }));
    const maxVal = Math.max(...series.map((s) => s.secured), 1);
    const stepX = series.length > 1 ? (w - padX * 2) / (series.length - 1) : 0;

    const pts = series.map((s, i) => ({
      x: Number((series.length > 1 ? padX + i * stepX : w / 2).toFixed(1)),
      y: Number((padTop + plotH - (s.secured / maxVal) * plotH).toFixed(1)),
      ...s
    }));

    const line = this._smoothPath(pts);
    const baseY = padTop + plotH;
    const area = pts.length ? `${line} L${pts[pts.length - 1].x},${baseY} L${pts[0].x},${baseY} Z` : '';
    const gridLines = [0.25, 0.5, 0.75, 1].map((f) => Number((padTop + plotH * (1 - f)).toFixed(1)));

    return `
      <div style="position:relative;">
        <svg viewBox="0 0 ${w} ${h}" class="sc-svg-chart" role="img" aria-label="Securing cadence chart" onmouseleave="const t=document.getElementById('sc-chart-tip');const c=document.getElementById('sc-chart-cross');if(t)t.style.opacity='0';if(c)c.style.opacity='0';">
          <defs>
            <linearGradient id="scAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="var(--primary)" stop-opacity="0.32"/>
              <stop offset="100%" stop-color="var(--primary)" stop-opacity="0.0"/>
            </linearGradient>
          </defs>
          ${gridLines.map((gy) => `<line x1="${padX}" y1="${gy}" x2="${w - padX}" y2="${gy}" stroke="rgba(148,163,184,0.10)" stroke-dasharray="3 4"/>`).join('')}
          <line id="sc-chart-cross" x1="0" y1="${padTop}" x2="0" y2="${baseY}" stroke="rgba(226,232,240,0.22)" stroke-width="1" stroke-dasharray="2 3" style="opacity:0;transition:opacity 120ms ease;pointer-events:none;"/>
          <path d="${area}" fill="url(#scAreaGrad)"/>
          <path d="${line}" fill="none" stroke="var(--primary)" stroke-width="2.2" stroke-linecap="round"/>
          ${pts.map((p, idx) => `
            <g class="sc-chart-pt" style="cursor:crosshair;"
               onmouseenter="const c=document.getElementById('sc-chart-cross');const t=document.getElementById('sc-chart-tip');if(c){c.setAttribute('x1','${p.x}');c.setAttribute('x2','${p.x}');c.style.opacity='1';}if(t){t.innerHTML='<strong>${this._escape(p.label)}</strong> · Secured: <b>${p.secured}</b>';t.style.opacity='1';}">
              <rect x="${p.x - Math.max(14, stepX / 2)}" y="${padTop}" width="${Math.max(28, stepX)}" height="${plotH + 20}" fill="transparent"/>
              <circle cx="${p.x}" cy="${p.y}" r="3.2" fill="var(--bg-card)" stroke="var(--primary)" stroke-width="2"/>
              ${idx % Math.max(1, Math.floor(pts.length / 7)) === 0 || idx === pts.length - 1 ? `<text x="${p.x}" y="${h - 6}" text-anchor="middle" fill="var(--text-dim)" font-size="10" font-family="var(--font-mono)">${this._escape(p.label)}</text>` : ''}
            </g>
          `).join('')}
        </svg>
        <div id="sc-chart-tip" class="sc-chart-tip"></div>
      </div>
    `;
  },

  _getPeriodEmptyText() {
    if (this.selectedPeriod === 'month') return 'No secure history in this month.';
    if (this.selectedPeriod === 'year') return 'No secure history in this year.';
    return 'No secure history in this period.';
  },

  setPeriod(period) {
    this.selectedPeriod = period;
    this.render();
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
        if (e?.detail?.type === 'account_secured' && typeof App !== 'undefined' && App.currentView === 'overview') {
          this.render();
        }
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
      if (statsRes?.success && statsRes.data) stats = { ...stats, ...statsRes.data };
      if (Array.isArray(botsRes?.data?.bots)) botsList = botsRes.data.bots;
    } catch (_) {}

    this.lastData = stats;

    const fleetBots = botsList.length ? botsList : (Array.isArray(stats.bots) ? stats.bots : []);
    const activeBotsCount = fleetBots.length || Number(stats.activeBots) || 0;
    const onlineBotsCount = botsList.length
      ? botsList.filter((b) => b.isRunning !== false).length
      : (Number(stats.onlineBots) || 0);

    const totalAccounts = Number(stats.totalAccounts) || 0;
    const networth = this._formatCoins(stats.totalNetworth || 0);
    const botsOnline = `${onlineBotsCount} / ${activeBotsCount}`;
    const dailyAvg = totalAccounts > 0 ? (totalAccounts / 30).toFixed(1) : '0.0';
    const peakDayCount = stats.bestDay?.count || 0;

    const hasCadenceData = Array.isArray(stats.cadence) && stats.cadence.some((b) => (Number(b.count) || 0) > 0);

    const topAcc = stats.topAccount || null;
    const topName = topAcc ? (topAcc.username && topAcc.username !== 'none' ? topAcc.username : (topAcc.email || topAcc.uid)) : null;
    const topHasMc = Boolean(topAcc?.username && topAcc.username !== 'none');
    const topUsd = topAcc ? this._formatUsd(topAcc.estimatedValue) : null;

    const bestDay = stats.bestDay && stats.bestDay.count > 0 ? stats.bestDay : null;
    const bestMonth = stats.bestMonth && stats.bestMonth.count > 0 ? stats.bestMonth : null;

    const recentList = Array.isArray(stats.recentAccounts) ? stats.recentAccounts.slice(0, 5) : [];

    container.innerHTML = `
      <div class="sc-page sc-ov-page">
        <header class="sc-ov-head">
          <h1 class="sc-dash-greeting">${this._greeting()}, ${this._escape(displayName)}</h1>
        </header>

        <!-- 5-Cell KPI Strip -->
        <section class="sc-card sc-kpi-strip sc-ov-kpi" aria-label="Key metrics">
          <div class="sc-kpi-cell">
            <div class="sc-kpi-value is-accent">${totalAccounts}</div>
            <div class="sc-kpi-label">ACCOUNTS SECURED</div>
          </div>
          <div class="sc-kpi-cell">
            <div class="sc-kpi-value">${this._escape(networth)}</div>
            <div class="sc-kpi-label">SKYBLOCK NET WORTH</div>
          </div>
          <div class="sc-kpi-cell">
            <div class="sc-kpi-value">${this._escape(botsOnline)}</div>
            <div class="sc-kpi-label">BOTS ONLINE</div>
          </div>
          <div class="sc-kpi-cell">
            <div class="sc-kpi-value">${dailyAvg}</div>
            <div class="sc-kpi-label">DAILY AVERAGE</div>
          </div>
          <div class="sc-kpi-cell">
            <div class="sc-kpi-value">${peakDayCount}</div>
            <div class="sc-kpi-label">PEAK DAY</div>
          </div>
        </section>

        <!-- Main Split: Secure Cadence + 3 Highlight Cards (Left) & Recently Secured (Right) -->
        <section class="sc-ov-split" aria-label="Securing cadence and recent accounts">
          <div class="sc-card sc-ov-cadence-card">
            <div class="sc-panel-head">
              <h2 class="sc-panel-title">Secure cadence</h2>
              <div class="sc-segmented" role="tablist" aria-label="Cadence timeframe">
                <button type="button" class="sc-seg-btn ${this.selectedPeriod === 'week' ? 'active' : ''}" role="tab" aria-selected="${this.selectedPeriod === 'week'}" onclick="OverviewView.setPeriod('week')">Week</button>
                <button type="button" class="sc-seg-btn ${this.selectedPeriod === 'month' ? 'active' : ''}" role="tab" aria-selected="${this.selectedPeriod === 'month'}" onclick="OverviewView.setPeriod('month')">Month</button>
                <button type="button" class="sc-seg-btn ${this.selectedPeriod === 'year' ? 'active' : ''}" role="tab" aria-selected="${this.selectedPeriod === 'year'}" onclick="OverviewView.setPeriod('year')">Year</button>
              </div>
            </div>

            <div class="sc-chart-box sc-ov-chart-box">
              <div class="sc-chart-grid" aria-hidden="true">
                <span></span><span></span><span></span><span></span>
              </div>
              ${hasCadenceData ? this._renderSvgAreaChart(stats.cadence) : `
                <div class="sc-chart-empty">
                  <p>${this._getPeriodEmptyText()}</p>
                </div>
              `}
            </div>

            <!-- 3 Individual Statistic Cards -->
            <div class="sc-ov-trio" aria-label="Account securing highlights">
              <div class="sc-ov-trio-card ${topAcc ? 'is-clickable' : ''}" ${topAcc ? `role="button" tabindex="0" onclick="App.navigate('account', { uid: '${this._escape(topAcc.uid)}' })" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();App.navigate('account',{uid:'${this._escape(topAcc.uid)}'});}"` : ''}>
                <span class="sc-stat-trio-label">TOP ACCOUNT</span>
                <div class="sc-ov-trio-main">
                  ${topHasMc ? `<img class="sc-ov-mini-head" src="https://mc-heads.net/avatar/${encodeURIComponent(topAcc.username)}/24" alt="" width="22" height="22" loading="lazy">` : ''}
                  <span class="sc-ov-trio-val ${topAcc ? '' : 'is-empty'}">${topAcc ? this._escape(topUsd || topName) : 'No data yet'}</span>
                </div>
                <div class="sc-ov-trio-sub">${topAcc ? this._escape(topName) : 'No secured accounts yet'}</div>
              </div>

              <div class="sc-ov-trio-card">
                <span class="sc-stat-trio-label">BEST DAY</span>
                <div class="sc-ov-trio-main">
                  ${bestDay
                    ? `<span class="sc-ov-trio-val">${bestDay.count}</span><span class="sc-ov-trio-unit">${bestDay.count === 1 ? 'account' : 'accounts'}</span>`
                    : `<span class="sc-ov-trio-val is-empty">No data yet</span>`}
                </div>
                <div class="sc-ov-trio-sub">${bestDay ? this._escape(this._formatDayLong(bestDay.date)) : 'Waiting for daily activity'}</div>
              </div>

              <div class="sc-ov-trio-card">
                <span class="sc-stat-trio-label">BEST MONTH</span>
                <div class="sc-ov-trio-main">
                  ${bestMonth
                    ? `<span class="sc-ov-trio-val">${bestMonth.count}</span><span class="sc-ov-trio-unit">${bestMonth.count === 1 ? 'account' : 'accounts'}</span>`
                    : `<span class="sc-ov-trio-val is-empty">No data yet</span>`}
                </div>
                <div class="sc-ov-trio-sub">${bestMonth ? this._escape(this._formatMonthLong(bestMonth.month)) : 'Waiting for monthly activity'}</div>
              </div>
            </div>
          </div>

          <div class="sc-card sc-ov-recent-card">
            <div class="sc-ov-recent-head">
              <h2 class="sc-panel-title">Recently secured</h2>
              <span class="sc-micro-label sc-ov-mono-tag">// LAST 5</span>
            </div>

            <div class="sc-ov-recent-body">
              ${recentList.length ? `
                <div class="sc-ov-recent-list">
                  ${recentList.map((acc) => {
                    const name = acc.username && acc.username !== 'none' ? acc.username : (acc.email || acc.uid);
                    const hasMcAvatar = acc.username && acc.username !== 'none';
                    const mcRaw = String(acc.ownsmc || '').trim();
                    const hasMcOwned = mcRaw && mcRaw !== 'No MC' && mcRaw !== 'false';
                    const mcLabel = hasMcOwned ? (mcRaw === 'true' ? 'MC owned' : mcRaw) : 'No MC';
                    const dt = this._formatEpoch(acc.time);
                    const datePart = dt ? dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : '';

                    return `
                      <button type="button" class="sc-ov-recent-row" onclick="App.navigate('account', { uid: '${this._escape(acc.uid)}' })">
                        <div class="sc-recent-left">
                          <span class="sc-recent-avatar">
                            ${hasMcAvatar
                              ? `<img src="https://mc-heads.net/avatar/${encodeURIComponent(acc.username)}/32" alt="" width="32" height="32" loading="lazy">`
                              : `<svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#accounts"/></svg>`}
                          </span>
                          <div class="sc-recent-meta">
                            <span class="sc-recent-name">${this._escape(name)}</span>
                            <span class="sc-recent-sub">
                              <span class="${hasMcOwned ? 'sc-mc-owned' : ''}">${this._escape(mcLabel)}</span>${datePart ? ` · ${this._escape(datePart)}` : ''}
                            </span>
                          </div>
                        </div>
                        <span class="sc-ov-status-tag">SECURED</span>
                      </button>
                    `;
                  }).join('')}
                </div>
              ` : `
                <div class="sc-recent-empty">
                  <p class="sc-empty-title">No secured accounts yet</p>
                  <p class="sc-empty-sub">Successfully secured accounts will appear here automatically.</p>
                  <button type="button" class="btn btn-primary btn-sm" style="margin-top:12px;" onclick="App.navigate('secure')">Secure an account</button>
                </div>
              `}
            </div>

            <div class="sc-ov-recent-foot">
              <button type="button" class="sc-ov-all-link" onclick="App.navigate('accounts')">
                <span>All accounts</span>
                <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#arrow-right"/></svg>
              </button>
            </div>
          </div>
        </section>

        <!-- Your Bots -->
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
              ${fleetBots.map((b) => {
                const bName = this._escape(b.lastsavedname || `Bot #${b.botnumber || b.id}`);
                const isRunning = b.isRunning !== false;
                return `
                  <div class="sc-bot-card" role="button" tabindex="0" onclick="BotsView.selectedBotId=${b.id}; App.navigate('bots');" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();BotsView.selectedBotId=${b.id};App.navigate('bots');}">
                    <div class="sc-bot-card-top">
                      <div class="sc-bot-card-avatar">
                        ${b.avatarUrl
                          ? `<img src="${this._escape(b.avatarUrl)}" alt="${bName}" width="44" height="44" />`
                          : `<svg class="sc-ic" width="20" height="20" aria-hidden="true"><use href="/assets/icons/sprite.svg#bot-slot"/></svg>`}
                      </div>
                      <div style="min-width:0;flex:1;">
                        <div class="sc-bot-card-title">${bName}</div>
                        <div class="sc-bot-card-sub">Slot #${b.botnumber || b.id} · ${this._escape(b.prefix || 'cat')}</div>
                      </div>
                      <span class="badge-tag ${isRunning ? 'success' : 'danger'}">${isRunning ? 'Online' : 'Stopped'}</span>
                    </div>
                    <div class="sc-bot-card-metrics">
                      <div>
                        <div class="sc-bot-metric-lbl">Domain</div>
                        <div class="sc-bot-metric-val">${this._escape(b.domain || 'Default')}</div>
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
  }
};

window.OverviewView = OverviewView;
