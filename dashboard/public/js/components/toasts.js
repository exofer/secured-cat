// Physical Sonner-style Toast Stack + Notification Center + Web Audio Chimes
const Toasts = {
  container: null,
  drawer: null,
  backdrop: null,
  _stack: [],
  _history: [],
  _filter: 'all',
  _maxVisible: 4,
  _maxHistory: 40,
  _audioCtx: null,
  _expanded: false,
  _escape(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  },

  isSoundEnabled() {
    const val = localStorage.getItem('sc_toast_sound');
    return val === null ? true : val === 'true';
  },

  setSoundEnabled(enabled) {
    localStorage.setItem('sc_toast_sound', enabled ? 'true' : 'false');
    this._renderDrawer();
    const sw = document.getElementById('sc-setting-toast-sound');
    if (sw) sw.checked = Boolean(enabled);
  },

  _playChime(type) {
    if (!this.isSoundEnabled()) return;
    if (document.documentElement.getAttribute('data-reduced-motion') === 'true') return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!this._audioCtx) this._audioCtx = new Ctx();
      if (this._audioCtx.state === 'suspended') {
        this._audioCtx.resume().catch(() => {});
      }
      const ctx = this._audioCtx;
      const now = ctx.currentTime;

      const tone = (freq, start, dur, vol = 0.045, wave = 'sine') => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(vol, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + dur + 0.01);
      };

      if (type === 'success') {
        tone(587.33, now, 0.14, 0.045, 'triangle'); // D5
        tone(880.0, now + 0.07, 0.22, 0.04, 'sine');  // A5
      } else if (type === 'error') {
        tone(220.0, now, 0.12, 0.05, 'triangle');
        tone(174.61, now + 0.08, 0.18, 0.045, 'triangle');
      } else if (type === 'warning') {
        tone(523.25, now, 0.18, 0.04, 'triangle');
      } else {
        tone(659.25, now, 0.12, 0.032, 'sine');
      }
    } catch (_) {}
  },

  _loadHistory() {
    try {
      const raw = localStorage.getItem('sc_notif_history');
      const parsed = raw ? JSON.parse(raw) : [];
      this._history = Array.isArray(parsed) ? parsed.slice(0, this._maxHistory) : [];
    } catch (_) {
      this._history = [];
    }
  },

  _saveHistory() {
    try {
      localStorage.setItem('sc_notif_history', JSON.stringify(this._history.slice(0, this._maxHistory)));
    } catch (_) {}
  },

  init() {
    this._loadHistory();

    this.container = document.getElementById('toast-container');
    if (!this.container) {
      this.container = document.createElement('div');
      this.container.id = 'toast-container';
      document.body.appendChild(this.container);
    }
    this.container.setAttribute('aria-live', 'polite');
    this.container.setAttribute('aria-relevant', 'additions');

    if (!this.container.dataset.bound) {
      this.container.dataset.bound = '1';
      this.container.addEventListener('mouseenter', () => {
        this._expanded = true;
        this.container.classList.add('is-expanded');
        this._layoutStack();
      });
      this.container.addEventListener('mouseleave', () => {
        this._expanded = false;
        this.container.classList.remove('is-expanded');
        this._layoutStack();
      });
      window.addEventListener('resize', () => this._layoutStack());
    }

    this._ensureDrawer();
    this._updateUnreadBadge();
  },

  _ensureDrawer() {
    if (document.getElementById('sc-notif-drawer')) {
      this.drawer = document.getElementById('sc-notif-drawer');
      this.backdrop = document.getElementById('sc-notif-backdrop');
      return;
    }
    const backdrop = document.createElement('div');
    backdrop.id = 'sc-notif-backdrop';
    backdrop.className = 'sc-notif-backdrop';
    backdrop.setAttribute('aria-hidden', 'true');
    backdrop.addEventListener('click', () => this.closeDrawer());

    const drawer = document.createElement('aside');
    drawer.id = 'sc-notif-drawer';
    drawer.className = 'sc-notif-drawer';
    drawer.setAttribute('role', 'dialog');
    drawer.setAttribute('aria-label', 'Notifications');
    drawer.setAttribute('aria-hidden', 'true');

    document.body.appendChild(backdrop);
    document.body.appendChild(drawer);
    this.backdrop = backdrop;
    this.drawer = drawer;
  },

  _updateUnreadBadge() {
    const unread = this._history.filter((n) => !n.read).length;
    const badge = document.getElementById('nav-notif-badge');
    const mobileBadge = document.getElementById('mobile-nav-notif-badge');
    [badge, mobileBadge].forEach((el) => {
      if (!el) return;
      if (unread > 0) {
        el.textContent = unread > 99 ? '99+' : String(unread);
        el.style.display = 'inline-flex';
      } else {
        el.style.display = 'none';
      }
    });
  },

  _recordHistory(entry) {
    this._history.unshift(entry);
    if (this._history.length > this._maxHistory) {
      this._history = this._history.slice(0, this._maxHistory);
    }
    this._saveHistory();
    this._updateUnreadBadge();
    if (this.drawer?.classList.contains('is-open')) {
      this._renderDrawer();
    }
  },

  show(messageOrOpts, type = 'info', durationOrOpts = 4000) {
    if (!this.container) this.init();

    let opts = {};
    if (typeof messageOrOpts === 'object' && messageOrOpts !== null) {
      opts = { ...messageOrOpts };
    } else {
      opts = {
        message: messageOrOpts,
        type,
        ...(typeof durationOrOpts === 'object' && durationOrOpts !== null ? durationOrOpts : { duration: durationOrOpts })
      };
    }

    const kind = ['success', 'error', 'warning', 'info'].includes(opts.type) ? opts.type : 'info';
    const duration = Number.isFinite(Number(opts.duration)) ? Number(opts.duration) : (kind === 'error' ? 5000 : 4000);
    const title = opts.title ? String(opts.title) : '';
    const message = String(opts.message || '');
    const category = opts.category || (kind === 'error' || kind === 'warning' ? 'alerts' : 'general');

    let icon = 'info-circle';
    if (kind === 'success') icon = 'check-circle';
    else if (kind === 'error') icon = 'alert-triangle';
    else if (kind === 'warning') icon = 'alert-circle';

    if (!opts.silentHistory) {
      this._recordHistory({
        id: `n_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: kind,
        category,
        title: title || (kind === 'success' ? 'Success' : kind === 'error' ? 'Error' : kind === 'warning' ? 'Warning' : 'Notice'),
        message,
        avatarUrl: opts.avatarUrl || null,
        ts: Date.now(),
        read: Boolean(this.drawer?.classList.contains('is-open')),
        actionRoute: opts.actionRoute || null,
        copyValue: opts.copyValue || null,
        actionLabel: opts.action?.label || null
      });
    }

    if (opts.sound !== false) {
      this._playChime(kind);
    }

    const toast = document.createElement('div');
    toast.className = `toast sc-toast ${kind}`;
    toast.setAttribute('role', kind === 'error' ? 'alert' : 'status');

    const mediaHtml = opts.avatarUrl
      ? `<span class="sc-toast-avatar"><img src="${this._escape(opts.avatarUrl)}" alt="" width="30" height="30"></span>`
      : `<span class="sc-toast-icon" aria-hidden="true"><svg class="sc-ic" width="17" height="17"><use href="/assets/icons/sprite.svg#${icon}"/></svg></span>`;

    const actionHtml = opts.action?.label
      ? `<button type="button" class="sc-toast-action">${this._escape(opts.action.label)}</button>`
      : '';

    toast.innerHTML = `
      ${mediaHtml}
      <div class="sc-toast-body">
        ${title ? `<div class="sc-toast-title">${this._escape(title)}</div>` : ''}
        <div class="sc-toast-msg">${this._escape(message)}</div>
      </div>
      ${actionHtml}
      <button type="button" class="toast-close-btn" aria-label="Close notification">
        <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#x"/></svg>
      </button>
      <div class="sc-toast-progress" aria-hidden="true"><span class="sc-toast-progress-bar"></span></div>
    `;

    const entry = { el: toast, closed: false, height: 0 };

    const closeToast = (swipeDir = 0) => {
      if (entry.closed) return;
      entry.closed = true;
      toast.classList.remove('open');
      toast.classList.add('closing');
      if (swipeDir !== 0) {
        toast.style.transform = `translate3d(${swipeDir * 110}%, var(--toast-y, 0px), 0) scale(0.95)`;
      }
      this._stack = this._stack.filter((item) => item !== entry);
      this._layoutStack();
      setTimeout(() => {
        if (toast.parentElement) toast.remove();
      }, 220);
    };

    toast.querySelector('.toast-close-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      closeToast();
    });

    if (opts.action?.onClick) {
      toast.querySelector('.sc-toast-action')?.addEventListener('click', (e) => {
        e.stopPropagation();
        try { opts.action.onClick(); } catch (_) {}
        closeToast();
      });
    }

    // Swipe-to-dismiss gesture
    let startX = 0;
    let startTimeDrag = 0;
    let currentDx = 0;
    let dragging = false;

    toast.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      dragging = true;
      startX = e.clientX;
      startTimeDrag = Date.now();
      currentDx = 0;
      toast.classList.add('is-dragging');
      toast.setPointerCapture?.(e.pointerId);
    });

    toast.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      currentDx = e.clientX - startX;
      toast.style.setProperty('--swipe-x', `${currentDx}px`);
      toast.style.opacity = String(Math.max(0.25, 1 - Math.abs(currentDx) / 220));
    });

    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      toast.classList.remove('is-dragging');
      const elapsed = Math.max(1, Date.now() - startTimeDrag);
      const velocity = Math.abs(currentDx) / elapsed;
      if (Math.abs(currentDx) > 72 || velocity > 0.45) {
        closeToast(currentDx >= 0 ? 1 : -1);
      } else {
        toast.style.setProperty('--swipe-x', '0px');
        toast.style.opacity = '';
      }
      toast.releasePointerCapture?.(e.pointerId);
    };

    toast.addEventListener('pointerup', endDrag);
    toast.addEventListener('pointercancel', endDrag);

    // Prepend newest to front of logical stack
    this._stack.unshift(entry);
    this.container.prepend(toast);

    // Measure natural height after attach
    entry.height = toast.getBoundingClientRect().height || 58;

    // Trim overflow beyond maxVisible + 1
    while (this._stack.length > this._maxVisible + 1) {
      const oldest = this._stack.pop();
      if (oldest && !oldest.closed) {
        oldest.closed = true;
        oldest.el.remove();
      }
    }

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        toast.classList.add('open');
        this._layoutStack();
      });
    });

    // Live countdown progress bar + pause on hover/hidden
    const bar = toast.querySelector('.sc-toast-progress-bar');
    let remaining = duration;
    let startTime = Date.now();
    let timer = null;
    let rafId = null;

    const tickBar = () => {
      if (entry.closed || !timer) return;
      const left = Math.max(0, remaining - (Date.now() - startTime));
      if (bar) {
        bar.style.transform = `scaleX(${Math.max(0, left / duration)})`;
      }
      if (left > 0) {
        rafId = requestAnimationFrame(tickBar);
      }
    };

    const startTimer = () => {
      if (entry.closed || timer || duration <= 0) return;
      startTime = Date.now();
      timer = setTimeout(() => closeToast(), remaining);
      rafId = requestAnimationFrame(tickBar);
    };

    const pauseTimer = () => {
      if (!timer) return;
      clearTimeout(timer);
      timer = null;
      if (rafId) cancelAnimationFrame(rafId);
      remaining = Math.max(0, remaining - (Date.now() - startTime));
    };

    const onVis = () => {
      if (entry.closed) {
        document.removeEventListener('visibilitychange', onVis);
        return;
      }
      if (document.hidden) pauseTimer();
      else startTimer();
    };

    toast.addEventListener('mouseenter', pauseTimer);
    toast.addEventListener('mouseleave', () => {
      if (!document.hidden) startTimer();
    });
    document.addEventListener('visibilitychange', onVis);

    if (duration > 0) startTimer();
    return toast;
  },

  _layoutStack() {
    if (!this.container) return;
    const isMobile = window.innerWidth <= 767;
    const dir = isMobile ? 1 : -1; // mobile top-down (+), desktop bottom-up (-)
    let expandedOffset = 0;

    this._stack.forEach((item, index) => {
      const el = item.el;
      if (!el || item.closed) return;
      const h = item.height || el.getBoundingClientRect().height || 58;
      el.style.setProperty('--toast-index', String(index));
      el.style.zIndex = String(100 - index);

      if (index >= this._maxVisible) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
      } else {
        el.style.pointerEvents = 'auto';
        if (this._expanded) {
          el.style.setProperty('--toast-y', `${dir * expandedOffset}px`);
          el.style.setProperty('--toast-scale', '1');
          el.style.opacity = '1';
        } else {
          el.style.setProperty('--toast-y', `${dir * index * 11}px`);
          el.style.setProperty('--toast-scale', String(Math.max(0.84, 1 - index * 0.05)));
          el.style.opacity = String(Math.max(0, 1 - index * 0.2));
        }
      }
      expandedOffset += h + 10;
    });
  },

  openDrawer() {
    if (!this.drawer) this.init();
    this.drawer.classList.add('is-open');
    this.backdrop.classList.add('is-open');
    this.drawer.setAttribute('aria-hidden', 'false');
    this._renderDrawer();
    this.markAllRead();
  },

  closeDrawer() {
    this.drawer?.classList.remove('is-open');
    this.backdrop?.classList.remove('is-open');
    this.drawer?.setAttribute('aria-hidden', 'true');
  },

  toggleDrawer() {
    if (this.drawer?.classList.contains('is-open')) this.closeDrawer();
    else this.openDrawer();
  },

  setFilter(f) {
    this._filter = f || 'all';
    this._renderDrawer();
  },

  markAllRead() {
    let changed = false;
    this._history.forEach((n) => {
      if (!n.read) { n.read = true; changed = true; }
    });
    if (changed) {
      this._saveHistory();
      this._updateUnreadBadge();
    }
  },

  clearHistory() {
    this._history = [];
    this._saveHistory();
    this._updateUnreadBadge();
    this._renderDrawer();
  },

  _renderDrawer() {
    if (!this.drawer) return;
    const filtered = this._history.filter((n) => {
      if (this._filter === 'all') return true;
      return n.category === this._filter;
    });
    const soundOn = this.isSoundEnabled();

    this.drawer.innerHTML = `
      <div class="sc-notif-head">
        <div>
          <h2 class="sc-panel-title" style="margin:0;font-size:1.05rem;">Notifications</h2>
          <p class="sc-notif-sub">${this._history.length} recent ${this._history.length === 1 ? 'event' : 'events'}</p>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          <button type="button" class="sc-notif-icon-btn ${soundOn ? 'is-on' : ''}" onclick="Toasts.setSoundEnabled(${!soundOn})" title="${soundOn ? 'Mute sounds' : 'Enable sounds'}" aria-label="Toggle notification sounds">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#${soundOn ? 'bell' : 'x'}"/></svg>
            <span>${soundOn ? 'Sound on' : 'Muted'}</span>
          </button>
          <button type="button" class="sc-notif-close" onclick="Toasts.closeDrawer()" aria-label="Close notifications">
            <svg class="sc-ic" width="16" height="16" aria-hidden="true"><use href="/assets/icons/sprite.svg#x"/></svg>
          </button>
        </div>
      </div>

      <div class="sc-notif-filters" role="tablist" aria-label="Notification categories">
        ${[
          { id: 'all', label: 'All' },
          { id: 'secured', label: 'Secured' },
          { id: 'otp', label: 'OTPs' },
          { id: 'alerts', label: 'Alerts' }
        ].map((f) => `
          <button type="button" role="tab" aria-selected="${this._filter === f.id}" class="sc-notif-pill ${this._filter === f.id ? 'is-active' : ''}" onclick="Toasts.setFilter('${f.id}')">${f.label}</button>
        `).join('')}
      </div>

      <div class="sc-notif-list">
        ${filtered.length ? filtered.map((n) => {
          const timeStr = new Date(n.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          let icon = 'info-circle';
          if (n.type === 'success') icon = 'check-circle';
          else if (n.type === 'error') icon = 'alert-triangle';
          else if (n.type === 'warning') icon = 'alert-circle';

          return `
            <div class="sc-notif-item ${n.type}">
              <div class="sc-notif-item-left">
                ${n.avatarUrl
                  ? `<span class="sc-toast-avatar"><img src="${this._escape(n.avatarUrl)}" alt="" width="30" height="30"></span>`
                  : `<span class="sc-toast-icon" aria-hidden="true"><svg class="sc-ic" width="16" height="16"><use href="/assets/icons/sprite.svg#${icon}"/></svg></span>`}
              </div>
              <div class="sc-notif-item-body">
                <div class="sc-notif-item-top">
                  <span class="sc-notif-item-title">${this._escape(n.title)}</span>
                  <span class="sc-notif-item-time">${this._escape(timeStr)}</span>
                </div>
                <div class="sc-notif-item-msg">${this._escape(n.message)}</div>
                ${n.copyValue ? `
                  <button type="button" class="sc-notif-action" onclick="API.copyText('${this._escape(n.copyValue)}', 'Code')">Copy ${this._escape(n.copyValue)}</button>
                ` : (n.actionRoute ? `
                  <button type="button" class="sc-notif-action" onclick="Toasts.closeDrawer();App.navigate('${this._escape(n.actionRoute.view)}', ${this._escape(JSON.stringify(n.actionRoute.params || {}))})">${this._escape(n.actionLabel || 'Open')}</button>
                ` : '')}
              </div>
            </div>
          `;
        }).join('') : `
          <div class="sc-notif-empty">
            <p class="sc-empty-title">No notifications yet</p>
            <p class="sc-empty-sub">Live secured accounts, OTPs, and alerts appear here.</p>
          </div>
        `}
      </div>

      ${this._history.length ? `
        <div class="sc-notif-foot">
          <button type="button" class="btn btn-secondary btn-sm" style="width:100%;" onclick="Toasts.clearHistory()">Clear notification history</button>
        </div>
      ` : ''}
    `;
  },

  success(msg, opts) { return this.show(msg, 'success', opts); },
  error(msg, opts) { return this.show(msg, 'error', typeof opts === 'object' ? { duration: 5000, ...opts } : (opts || 5000)); },
  warning(msg, opts) { return this.show(msg, 'warning', opts); },
  info(msg, opts) { return this.show(msg, 'info', opts); }
};

window.Toasts = Toasts;
