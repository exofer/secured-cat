// API client and session manager — secured.cat
const API = {
  currentUserId: null,
  isAdmin: false,

  async request(endpoint, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    };

    try {
      const res = await fetch(endpoint, {
        credentials: 'same-origin',
        ...options,
        headers
      });

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('text/plain') || contentType.includes('text/csv')) {
        return await res.text();
      }

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401 && !endpoint.startsWith('/api/auth/')) {
          if (typeof App !== 'undefined' && App.handleUnauthorized) {
            App.handleUnauthorized();
          }
        } else if (res.status === 429 && typeof Toasts !== 'undefined') {
          Toasts.warning({
            title: 'Rate limit reached',
            message: data.error || 'Rotate proxies or wait a moment before retrying.',
            category: 'alerts',
            actionRoute: { view: 'proxies' },
            action: { label: 'Proxies', onClick: () => App.navigate('proxies') }
          });
        }
        throw new Error(data.error || `HTTP error ${res.status}`);
      }
      return data;
    } catch (err) {
      if (!endpoint.startsWith('/api/auth/me')) {
        console.error(`API Error on ${endpoint}:`, err);
      }
      throw err;
    }
  },

  get(endpoint, params = {}) {
    const url = new URL(endpoint, window.location.origin);
    Object.keys(params).forEach(k => {
      if (params[k] !== undefined && params[k] !== null && params[k] !== '') {
        url.searchParams.append(k, params[k]);
      }
    });
    return this.request(url.toString(), { method: 'GET' });
  },

  post(endpoint, body = {}) {
    return this.request(endpoint, {
      method: 'POST',
      body: JSON.stringify(body)
    });
  },

  put(endpoint, body = {}) {
    return this.request(endpoint, {
      method: 'PUT',
      body: JSON.stringify(body)
    });
  },

  delete(endpoint, params = {}) {
    const url = new URL(endpoint, window.location.origin);
    Object.keys(params).forEach(k => {
      if (params[k] !== undefined && params[k] !== null && params[k] !== '') {
        url.searchParams.append(k, params[k]);
      }
    });
    return this.request(url.toString(), { method: 'DELETE' });
  },

  async copyText(text, label = 'Text') {
    try {
      await navigator.clipboard.writeText(text);
      Toasts.success({ title: 'Copied to clipboard', message: `${label} ready to paste.`, silentHistory: true, duration: 2400 });
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      Toasts.success({ title: 'Copied to clipboard', message: `${label} ready to paste.`, silentHistory: true, duration: 2400 });
    }
  },

  async login(identifier, password) {
    const res = await this.post('/api/auth/login', { identifier, password });
    if (res.success && res.user) {
      this.currentUserId = res.user.id;
      this.isAdmin = res.user.isAdmin;
      Toasts.success(`Welcome back, ${res.user.username}`);
      return res.user;
    }
    throw new Error('Login failed');
  },

  async register(username, email, password) {
    const res = await this.post('/api/auth/register', { username, email, password });
    if (res.success && res.user) {
      this.currentUserId = res.user.id;
      this.isAdmin = res.user.isAdmin;
      Toasts.success(`Account created for ${res.user.username}`);
      return res.user;
    }
    throw new Error('Registration failed');
  },

  async logout() {
    await this.post('/api/auth/logout', {});
    this.currentUserId = null;
    this.isAdmin = false;
  },

  async linkDiscord(discordId, discordUsername = '') {
    const res = await this.post('/api/auth/link-discord', { discordId, discordUsername });
    if (res.success && res.user) {
      this.currentUserId = res.user.id;
      this.isAdmin = res.user.isAdmin;
      return res.user;
    }
    throw new Error('Failed to link Discord account');
  },

  async unlinkDiscord() {
    const res = await this.post('/api/auth/unlink-discord', {});
    if (res.success && res.user) {
      this.currentUserId = res.user.id;
      this.isAdmin = res.user.isAdmin;
      return res.user;
    }
    throw new Error('Failed to unlink Discord account');
  },

  async checkMe() {
    try {
      const res = await this.get('/api/auth/me');
      if (res.success && res.user) {
        this.currentUserId = res.user.id;
        this.isAdmin = res.user.isAdmin;
        return res.user;
      }
      return null;
    } catch (e) {
      return null;
    }
  }
};

window.API = API;
