// Dedicated Crypto Invoice View Module — secured.cat
const InvoiceView = {
  _ref: null,
  _pollTimer: null,
  _tickTimer: null,
  _data: null,

  _cleanup() {
    if (this._pollTimer) { clearInterval(this._pollTimer); this._pollTimer = null; }
    if (this._tickTimer) { clearInterval(this._tickTimer); this._tickTimer = null; }
  },

  _paymentUri(inv) {
    const addr = inv.address || '';
    const amt = inv.expected_crypto || '';
    const coin = String(inv.coin || '').toUpperCase();
    if (coin === 'BTC') return `bitcoin:${addr}?amount=${amt}`;
    if (coin === 'LTC') return `litecoin:${addr}?amount=${amt}`;
    if (coin === 'ETH') return `ethereum:${addr}?value=${amt}`;
    if (coin === 'SOL') return `solana:${addr}?amount=${amt}`;
    return addr;
  },

  _formatRemaining(expiresAt) {
    if (!expiresAt) return '—';
    const ms = Math.max(0, Number(expiresAt) - Date.now());
    const totalSec = Math.floor(ms / 1000);
    const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const s = String(totalSec % 60).padStart(2, '0');
    return `${m}:${s}`;
  },

  async render(ref) {
    this._cleanup();
    const container = document.getElementById('view-content');
    if (!container) return;

    this._ref = String(ref || '').trim().toUpperCase();
    if (!this._ref) {
      App.navigate('license');
      return;
    }

    container.innerHTML = App.skeleton('overview');

    try {
      const res = await API.get(`/api/license/invoice/${encodeURIComponent(this._ref)}`);
      this._data = res.data;
      this._paint();
      this._startTimers();
    } catch (err) {
      container.innerHTML = `
        <div class="sc-page">
          <div class="sc-card" style="padding:36px 24px;text-align:center;">
            <h2 class="sc-panel-title" style="margin:0 0 8px;">Invoice not found</h2>
            <p class="sc-empty-sub" style="margin:0 auto 16px;">${AccountDetailView.escapeHtml(err.message || 'This invoice does not exist or belongs to another account.')}</p>
            <button type="button" class="btn btn-primary btn-sm" onclick="App.navigate('license')">Back to purchase</button>
          </div>
        </div>
      `;
    }
  },

  _startTimers() {
    this._cleanup();
    if (!this._data) return;
    const active = this._data.status === 'pending' || this._data.status === 'confirming';
    if (!active) return;

    this._tickTimer = setInterval(() => {
      if (typeof App !== 'undefined' && App.currentView !== 'invoice') {
        this._cleanup();
        return;
      }
      const el = document.getElementById('sc-inv-countdown');
      if (el && this._data?.expires_at) {
        el.textContent = this._formatRemaining(this._data.expires_at);
        if (Date.now() > Number(this._data.expires_at) && this._data.status === 'pending') {
          this.checkPayment(true);
        }
      }
    }, 1000);

    this._pollTimer = setInterval(() => {
      if (typeof App !== 'undefined' && App.currentView !== 'invoice') {
        this._cleanup();
        return;
      }
      if (!document.hidden) {
        this.checkPayment(true);
      }
    }, 8000);
  },

  async checkPayment(silent = false) {
    if (!this._ref) return;
    const btn = document.getElementById('sc-inv-check-btn');
    if (btn && !silent) {
      btn.disabled = true;
      btn.textContent = 'Checking chain…';
    }
    try {
      const prevStatus = this._data?.status;
      const res = await API.post(`/api/license/invoice/${encodeURIComponent(this._ref)}/check`, {});
      if (res?.data) {
        this._data = res.data;
        this._paint();
        if (this._data.status === 'completed' && prevStatus !== 'completed') {
          Toasts.success({
            title: 'Payment confirmed',
            message: `${this._data.plan_name} has been activated on your account.`,
            category: 'alerts'
          });
          if (typeof App !== 'undefined' && App.checkMe) {
            API.checkMe().then((me) => { if (me) App.updateUserBadge(me); }).catch(() => {});
          }
          this._cleanup();
        } else if (this._data.status === 'expired' || this._data.status === 'cancelled') {
          this._cleanup();
        } else if (!silent) {
          Toasts.info(this._data.status === 'confirming' ? 'Transaction detected — awaiting confirmations' : 'No matching transaction detected yet');
        }
      }
    } catch (err) {
      if (!silent) Toasts.error(err.message || 'Could not check payment');
    } finally {
      const b = document.getElementById('sc-inv-check-btn');
      if (b && !silent) {
        b.disabled = false;
        b.textContent = 'Check payment';
      }
    }
  },

  async cancelInvoice() {
    if (!this._ref || !confirm('Cancel this pending invoice?')) return;
    try {
      const res = await API.post(`/api/license/invoice/${encodeURIComponent(this._ref)}/cancel`, {});
      this._data = res.data;
      this._cleanup();
      this._paint();
      Toasts.info('Invoice cancelled');
    } catch (err) {
      Toasts.error(err.message || 'Could not cancel invoice');
    }
  },

  _paint() {
    const container = document.getElementById('view-content');
    const inv = this._data;
    if (!container || !inv) return;

    const esc = (v) => AccountDetailView.escapeHtml(v ?? '');
    const statusMap = {
      pending: { label: 'Awaiting payment', cls: 'warning' },
      confirming: { label: `Confirming (${inv.confirmations || 0}/${inv.min_confirmations || 1})`, cls: 'info' },
      completed: { label: 'Completed', cls: 'success' },
      expired: { label: 'Expired', cls: 'danger' },
      cancelled: { label: 'Cancelled', cls: 'danger' }
    };
    const st = statusMap[inv.status] || { label: inv.status, cls: 'info' };
    const isActive = inv.status === 'pending' || inv.status === 'confirming';
    const uri = this._paymentUri(inv);
    const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=184x184&margin=6&data=${encodeURIComponent(uri)}`;

    let fulfilledHtml = '';
    if (inv.status === 'completed' && inv.fulfilled) {
      const f = inv.fulfilled;
      if (f.kind === 'api' && f.apiKey) {
        fulfilledHtml = `
          <div class="sc-inv-delivered">
            <div class="sc-micro-label" style="color:#34d399;">API KEY PROVISIONED</div>
            <p class="sc-helper-note" style="margin:4px 0 10px;">Your ${esc(f.tier)} key is active immediately. Save it safely.</p>
            <div class="sc-inv-copy-row">
              <code>${esc(f.apiKey)}</code>
              <button type="button" class="btn btn-primary btn-sm" onclick="API.copyText('${esc(f.apiKey)}', 'API key')">Copy key</button>
            </div>
          </div>
        `;
      } else if (f.kind === 'slots') {
        fulfilledHtml = `
          <div class="sc-inv-delivered">
            <div class="sc-micro-label" style="color:#34d399;">BOT SLOTS ACTIVATED</div>
            <p class="sc-helper-note" style="margin:6px 0 12px;">+${Number(f.slotsAdded) || 1} bot slot(s) added to your account.</p>
            <button type="button" class="btn btn-primary btn-sm" onclick="App.navigate('bots')">Open bots</button>
          </div>
        `;
      } else if (f.kind === 'license') {
        const expDate = f.expiresAt ? new Date(f.expiresAt).toLocaleDateString() : 'Active';
        fulfilledHtml = `
          <div class="sc-inv-delivered">
            <div class="sc-micro-label" style="color:#34d399;">LICENSE ACTIVATED</div>
            <p class="sc-helper-note" style="margin:4px 0 10px;">Added ${Number(f.days) || 30} days · Valid until ${esc(expDate)}.</p>
            ${f.key ? `
              <div class="sc-inv-copy-row">
                <code>${esc(f.key)}</code>
                <button type="button" class="btn btn-primary btn-sm" onclick="API.copyText('${esc(f.key)}', 'License key')">Copy key</button>
              </div>
            ` : ''}
          </div>
        `;
      }
    }

    container.innerHTML = `
      <div class="sc-page sc-inv-page">
        <div class="sc-inv-top">
          <button type="button" class="btn btn-secondary btn-sm" onclick="App.navigate('license')">
            <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#chevron-left"/></svg> Back to purchase
          </button>
          <span class="badge-tag ${st.cls}">${esc(st.label)}</span>
        </div>

        <section class="sc-card sc-inv-card" aria-label="Invoice ${esc(inv.order_ref)}">
          <div class="sc-inv-head">
            <div>
              <div class="sc-micro-label">CRYPTO INVOICE · ${esc(inv.network || inv.coin)}</div>
              <h1 class="sc-dash-greeting" style="margin-top:4px;">${esc(inv.plan_name)}</h1>
              <div class="sc-inv-ref-line">
                <span>Reference: <code>${esc(inv.order_ref)}</code></span>
                ${inv.expires_at && isActive ? `<span>· Expires in <strong id="sc-inv-countdown" style="font-variant-numeric:tabular-nums;">${this._formatRemaining(inv.expires_at)}</strong></span>` : ''}
              </div>
            </div>
            <div class="sc-inv-usd">
              <div class="sc-inv-usd-val">$${Number(inv.amount_usd).toFixed(2)}</div>
              <div class="sc-inv-usd-sub">USD total</div>
            </div>
          </div>

          ${inv.status === 'completed' ? `
            ${fulfilledHtml}
            ${inv.tx_hash ? `
              <div class="sc-checkout-box" style="margin-top:14px;">
                <div class="sc-micro-label">CONFIRMED TRANSACTION</div>
                <div class="sc-inv-copy-row" style="margin-top:6px;">
                  <code style="word-break:break-all;">${esc(inv.tx_hash)}</code>
                  ${inv.tx_url ? `<a href="${esc(inv.tx_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">View tx</a>` : ''}
                </div>
              </div>
            ` : ''}
          ` : (isActive ? `
            <div class="sc-inv-grid">
              <div class="sc-inv-qr-wrap">
                <img src="${esc(qrSrc)}" alt="Payment QR code" width="184" height="184" class="sc-inv-qr" />
                <span class="sc-inv-qr-cap">Scan with ${esc(inv.coin)} wallet</span>
              </div>

              <div class="sc-inv-fields">
                <div class="sc-checkout-box">
                  <div class="sc-micro-label">SEND EXACT AMOUNT (${esc(inv.coin)})</div>
                  <div class="sc-inv-copy-row" style="margin-top:6px;">
                    <code class="sc-inv-amount">${esc(inv.expected_crypto)} ${esc(inv.coin)}</code>
                    <button type="button" class="btn btn-secondary btn-sm" onclick="API.copyText('${esc(inv.expected_crypto)}', '${esc(inv.coin)} amount')">Copy amount</button>
                  </div>
                  <p class="sc-helper-note" style="margin:6px 0 0;">Send the exact amount shown above so the chain watcher matches your invoice automatically.</p>
                </div>

                <div class="sc-checkout-box">
                  <div class="sc-micro-label">DEPOSIT ADDRESS (${esc(inv.network || inv.coin)})</div>
                  <div class="sc-inv-copy-row" style="margin-top:6px;">
                    <code style="word-break:break-all;">${esc(inv.address)}</code>
                    <button type="button" class="btn btn-secondary btn-sm" onclick="API.copyText('${esc(inv.address)}', '${esc(inv.coin)} address')">Copy address</button>
                  </div>
                </div>
              </div>
            </div>

            <div class="sc-inv-foot">
              <button type="button" class="btn btn-danger btn-sm" style="margin-right:auto;" onclick="InvoiceView.cancelInvoice()">Cancel invoice</button>
              <span class="sc-inv-poll-note">Auto-checking blockchain every 8s…</span>
              <button type="button" id="sc-inv-check-btn" class="btn btn-primary" onclick="InvoiceView.checkPayment(false)">Check payment</button>
            </div>
          ` : `
            <div class="sc-recent-empty" style="padding:28px 16px;">
              <p class="sc-empty-title">Invoice ${esc(inv.status)}</p>
              <p class="sc-empty-sub">Create a new invoice from Purchase if you still need this plan.</p>
              <button type="button" class="btn btn-primary btn-sm" style="margin-top:12px;" onclick="App.navigate('license')">Create new invoice</button>
            </div>
          `)}
        </section>
      </div>
    `;
  }
};

window.InvoiceView = InvoiceView;
