// Dashboard View Module — secured.cat
const OverviewView = {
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

  _formatEpoch(rawTime) {
    let t = Number(rawTime);
    if (!Number.isFinite(t) || t <= 0) return null;
    if (t < 1e12) t *= 1000;
    const d = new Date(t);
    if (Number.isNaN(d.getTime())) return null;
    return d;
  },

  _formatDay(isoDay) {
    if (!isoDay) return '';
    const parts = String(isoDay).split('-');
    if (parts.length !== 3) return isoDay;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return Number.isNaN(d.getTime())
      ? isoDay
      : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  },

  _formatMonth(isoMonth) {
    if (!isoMonth) return '';
    const parts = String(isoMonth).split('-');
    if (parts.length !== 2) return isoMonth;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, 1);
    return Number.isNaN(d.getTime())
      ? isoMonth
      : d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  },

  _formatUsd(val) {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return null;
    return `$${n >= 1000 ? n.toLocaleString(undefined, { maximumFractionDigits: 0 }) : n.toFixed(0)}`;
  },

  _accountStatus(acc) {
    const mc = String(acc?.ownsmc || '').trim();
    if (!mc || mc === 'No MC' || mc === 'false') return { label: 'Secured', cls: 'success' };
    if (mc === 'true') return { label: 'MC Secured', cls: 'success' };
    return { label: mc, cls: 'success' };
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
      recentAccounts: [],
      topAccount: null,
      bestDay: null,
      bestMonth: null
    };

    try {
      const statsRes = await API.get('/api/stats/overview');
      if (statsRes?.success && statsRes.data) {
        stats = { ...stats, ...statsRes.data };
      }
    } catch (_) {}

    this.lastData = stats;

    const topAcc = stats.topAccount || null;
    const topUsd = topAcc ? this._formatUsd(topAcc.estimatedValue) : null;
    const topName = topAcc ? (topAcc.username && topAcc.username !== 'none' ? topAcc.username : (topAcc.email || topAcc.uid)) : null;
    const topDate = topAcc ? this._formatEpoch(topAcc.time) : null;

    const bestDay = stats.bestDay && stats.bestDay.count > 0 ? stats.bestDay : null;
    const bestMonth = stats.bestMonth && stats.bestMonth.count > 0 ? stats.bestMonth : null;

    const recentList = Array.isArray(stats.recentAccounts) ? stats.recentAccounts.slice(0, 5) : [];

    container.innerHTML = `
      <div class="sc-page sc-dash-page">
        <header class="sc-dash-head">
          <h1 class="sc-dash-greeting">${this._greeting()}, ${this._escape(displayName)}</h1>
        </header>

        <!-- Three Separate Statistic Cards inside Unified Container -->
        <section class="sc-stat-trio" aria-label="Account securing highlights">
          <div class="sc-stat-trio-card ${topAcc ? 'is-clickable' : ''}" ${topAcc ? `role="button" tabindex="0" onclick="App.navigate('account', { uid: '${this._escape(topAcc.uid)}' })" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();App.navigate('account',{uid:'${this._escape(topAcc.uid)}'});}"` : ''}>
            <span class="sc-stat-trio-label">Top account</span>
            <div class="sc-stat-trio-value ${topAcc ? '' : 'is-empty'}">
              ${topAcc ? this._escape(topUsd || topName) : 'No data yet'}
            </div>
            <div class="sc-stat-trio-sub">
              ${topAcc
                ? `${this._escape(topName)}${topDate ? ` · ${topDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : ''}`
                : 'No secured accounts yet'}
            </div>
          </div>

          <div class="sc-stat-trio-card">
            <span class="sc-stat-trio-label">Best day</span>
            <div class="sc-stat-trio-value ${bestDay ? '' : 'is-empty'}">
              ${bestDay ? `${bestDay.count} secured` : 'No data yet'}
            </div>
            <div class="sc-stat-trio-sub">
              ${bestDay ? this._escape(this._formatDay(bestDay.date)) : 'Waiting for daily activity'}
            </div>
          </div>

          <div class="sc-stat-trio-card">
            <span class="sc-stat-trio-label">Best month</span>
            <div class="sc-stat-trio-value ${bestMonth ? '' : 'is-empty'}">
              ${bestMonth ? `${bestMonth.count} secured` : 'No data yet'}
            </div>
            <div class="sc-stat-trio-sub">
              ${bestMonth ? this._escape(this._formatMonth(bestMonth.month)) : 'Waiting for monthly activity'}
            </div>
          </div>
        </section>

        <!-- Recently Secured Accounts -->
        <section class="sc-card sc-recent-secured" aria-label="Recently secured accounts">
          <div class="sc-recent-head">
            <h2 class="sc-panel-title">Recently secured accounts</h2>
            ${recentList.length ? `<button type="button" class="sc-recent-viewall" onclick="App.navigate('accounts')">View all</button>` : ''}
          </div>

          ${recentList.length ? `
            <div class="sc-recent-list">
              ${recentList.map(acc => {
                const name = acc.username && acc.username !== 'none' ? acc.username : (acc.email || acc.uid);
                const hasMcAvatar = acc.username && acc.username !== 'none';
                const dt = this._formatEpoch(acc.time);
                const dateStr = dt
                  ? `${dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · ${dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                  : 'Secured';
                const st = this._accountStatus(acc);
                const estUsd = this._formatUsd(acc.estimatedValue);

                return `
                  <button type="button" class="sc-recent-row" onclick="App.navigate('account', { uid: '${this._escape(acc.uid)}' })">
                    <div class="sc-recent-left">
                      <span class="sc-recent-avatar">
                        ${hasMcAvatar
                          ? `<img src="https://mc-heads.net/avatar/${encodeURIComponent(acc.username)}/36" alt="" width="34" height="34" loading="lazy">`
                          : `<svg class="sc-ic" width="16" height="16" aria-hidden="true"><use href="/assets/icons/sprite.svg#accounts"/></svg>`}
                      </span>
                      <div class="sc-recent-meta">
                        <span class="sc-recent-name">${this._escape(name)}</span>
                        <span class="sc-recent-sub">${this._escape(acc.email || acc.uid)}${estUsd ? ` · ${estUsd}` : ''}</span>
                      </div>
                    </div>
                    <div class="sc-recent-right">
                      <span class="badge-tag ${st.cls}">${this._escape(st.label)}</span>
                      <span class="sc-recent-time">${this._escape(dateStr)}</span>
                    </div>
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
        </section>
      </div>
    `;
  }
};

window.OverviewView = OverviewView;
