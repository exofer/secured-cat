// Public API v1 Documentation & Interactive Reference
const ApiDocsView = {
  _activeLang: 'curl',
  _activeSection: 'auth',

  _endpoints() {
    const base = `${window.location.origin}/api/v1`;
    return [
      {
        id: 'auth',
        group: 'Authentication',
        title: 'Key Status & Quota',
        method: 'GET',
        path: '/api/v1/me',
        summary: 'Verify your API key, inspect your active tier, and check remaining daily and monthly request quotas.',
        headers: [
          { name: 'Authorization', type: 'string', req: true, desc: 'Bearer sc_live_your_api_key_here' }
        ],
        params: [],
        reqExample: null,
        resExample: `{
  "success": true,
  "data": {
    "key_prefix": "sc_live_8f3a",
    "name": "Production Bot",
    "tier": "pro",
    "rate_limit_per_min": 120,
    "daily_quota": 5000,
    "monthly_quota": 100000,
    "requests_today": 42,
    "requests_month": 1280,
    "user_id": "123456789012345678"
  }
}`,
        curl: `curl -s "${base}/me" \\\n  -H "Authorization: Bearer sc_live_YOUR_KEY"`,
        js: `const res = await fetch("${base}/me", {\n  headers: { "Authorization": "Bearer sc_live_YOUR_KEY" }\n});\nconst data = await res.json();`,
        py: `import requests\nr = requests.get("${base}/me", headers={"Authorization": "Bearer sc_live_YOUR_KEY"})\nprint(r.json())`
      },
      {
        id: 'verify-start',
        group: 'Verification Flow',
        title: 'Start 2-Step OTP Verification',
        method: 'POST',
        path: '/api/v1/verify/start',
        summary: 'Looks up Microsoft security proofs for an email address and dispatches a one-time verification code. Use this as step 1 in custom Discord verification embeds or web portals.',
        params: [
          { name: 'email', type: 'string', req: true, desc: 'Target Microsoft account email address.' },
          { name: 'securityProof', type: 'string', req: false, desc: 'Optional specific proof ID if the account has multiple recovery emails.' }
        ],
        reqExample: `{
  "email": "player@outlook.com"
}`,
        resExample: `{
  "success": true,
  "email": "player@outlook.com",
  "proofs": ["pl***@gmail.com"],
  "sent": true
}`,
        curl: `curl -s -X POST "${base}/verify/start" \\\n  -H "Authorization: Bearer sc_live_YOUR_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{"email":"player@outlook.com"}'`,
        js: `const res = await fetch("${base}/verify/start", {\n  method: "POST",\n  headers: {\n    "Authorization": "Bearer sc_live_YOUR_KEY",\n    "Content-Type": "application/json"\n  },\n  body: JSON.stringify({ email: "player@outlook.com" })\n});`,
        py: `requests.post("${base}/verify/start",\n  headers={"Authorization": "Bearer sc_live_YOUR_KEY"},\n  json={"email": "player@outlook.com"})`
      },
      {
        id: 'verify-complete',
        group: 'Verification Flow',
        title: 'Complete 2-Step OTP Verification',
        method: 'POST',
        path: '/api/v1/verify/complete',
        summary: 'Submits the 6-digit Microsoft OTP code, executes your configured securing modules (primary email swap, recovery code, password, 2FA, Minecraft profile), and stores the secured account in your vault.',
        params: [
          { name: 'email', type: 'string', req: true, desc: 'Target Microsoft account email address.' },
          { name: 'otp', type: 'string', req: true, desc: '6-digit verification code entered by the user.' },
          { name: 'mcign', type: 'string', req: false, desc: 'Optional new Minecraft IGN to apply if change_ign is enabled.' }
        ],
        reqExample: `{
  "email": "player@outlook.com",
  "otp": "524183",
  "mcign": "OptionalNewIGN"
}`,
        resExample: `{
  "success": true,
  "uid": "acc_9f2a1c4b",
  "username": "Steve",
  "email": "secured-alias@secured.cat",
  "recoveryCode": "XXXXX-XXXXX-XXXXX-XXXXX-XXXXX",
  "ownsmc": true
}`,
        curl: `curl -s -X POST "${base}/verify/complete" \\\n  -H "Authorization: Bearer sc_live_YOUR_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{"email":"player@outlook.com","otp":"524183"}'`,
        js: `const res = await fetch("${base}/verify/complete", {\n  method: "POST",\n  headers: {\n    "Authorization": "Bearer sc_live_YOUR_KEY",\n    "Content-Type": "application/json"\n  },\n  body: JSON.stringify({ email: "player@outlook.com", otp: "524183" })\n});`,
        py: `requests.post("${base}/verify/complete",\n  headers={"Authorization": "Bearer sc_live_YOUR_KEY"},\n  json={"email": "player@outlook.com", "otp": "524183"})`
      },
      {
        id: 'secure-otp',
        group: 'Securing',
        title: 'Secure via OTP Code',
        method: 'POST',
        path: '/api/v1/secure/otp',
        summary: 'Directly secures a Microsoft account using an already-obtained OTP code, applying all modules configured in your Securing Studio.',
        params: [
          { name: 'email', type: 'string', req: true, desc: 'Microsoft account email.' },
          { name: 'otp', type: 'string', req: true, desc: 'Valid 6-digit Microsoft OTP.' },
          { name: 'mcign', type: 'string', req: false, desc: 'Optional target Minecraft username.' }
        ],
        reqExample: `{
  "email": "player@outlook.com",
  "otp": "524183",
  "mcign": "OptionalNewIGN"
}`,
        resExample: `{
  "success": true,
  "uid": "acc_9f2a1c4b",
  "email": "new-alias@secured.cat",
  "recoveryCode": "XXXXX-XXXXX-XXXXX-XXXXX-XXXXX"
}`,
        curl: `curl -s -X POST "${base}/secure/otp" \\\n  -H "Authorization: Bearer sc_live_YOUR_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{"email":"player@outlook.com","otp":"524183"}'`,
        js: `await fetch("${base}/secure/otp", {\n  method: "POST",\n  headers: { "Authorization": "Bearer sc_live_YOUR_KEY", "Content-Type": "application/json" },\n  body: JSON.stringify({ email: "player@outlook.com", otp: "524183" })\n});`,
        py: `requests.post("${base}/secure/otp", headers={"Authorization": "Bearer sc_live_YOUR_KEY"}, json={"email": "player@outlook.com", "otp": "524183"})`
      },
      {
        id: 'secure-rec',
        group: 'Securing',
        title: 'Secure via Recovery Code',
        method: 'POST',
        path: '/api/v1/secure/rec',
        summary: 'Secures an account using its 25-character Microsoft recovery code and rotates credentials.',
        params: [
          { name: 'email', type: 'string', req: true, desc: 'Microsoft account email.' },
          { name: 'recoveryCode', type: 'string', req: true, desc: '25-character Microsoft recovery code.' },
          { name: 'mcign', type: 'string', req: false, desc: 'Optional target Minecraft username.' }
        ],
        reqExample: `{
  "email": "player@outlook.com",
  "recoveryCode": "XXXXX-XXXXX-XXXXX-XXXXX-XXXXX"
}`,
        resExample: `{
  "success": true,
  "uid": "acc_4b8e2d10",
  "email": "new-alias@secured.cat",
  "recoveryCode": "YYYYY-YYYYY-YYYYY-YYYYY-YYYYY"
}`,
        curl: `curl -s -X POST "${base}/secure/rec" \\\n  -H "Authorization: Bearer sc_live_YOUR_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{"email":"player@outlook.com","recoveryCode":"XXXXX-XXXXX-XXXXX-XXXXX-XXXXX"}'`,
        js: `await fetch("${base}/secure/rec", {\n  method: "POST",\n  headers: { "Authorization": "Bearer sc_live_YOUR_KEY", "Content-Type": "application/json" },\n  body: JSON.stringify({ email: "player@outlook.com", recoveryCode: "XXXXX-XXXXX-XXXXX-XXXXX-XXXXX" })\n});`,
        py: `requests.post("${base}/secure/rec", headers={"Authorization": "Bearer sc_live_YOUR_KEY"}, json={"email": "player@outlook.com", "recoveryCode": "XXXXX-XXXXX-XXXXX-XXXXX-XXXXX"})`
      },
      {
        id: 'secure-zyger',
        group: 'Securing',
        title: 'Secure via Zyger (Password + 2FA Secret)',
        method: 'POST',
        path: '/api/v1/secure/zyger',
        summary: 'Logs in with email, password, and TOTP secret key to generate a fresh 2FA code automatically and secure the account.',
        params: [
          { name: 'email', type: 'string', req: true, desc: 'Microsoft account email.' },
          { name: 'password', type: 'string', req: true, desc: 'Current Microsoft password.' },
          { name: 'secretKey', type: 'string', req: true, desc: 'Base32 TOTP authenticator secret key.' },
          { name: 'mcign', type: 'string', req: false, desc: 'Optional target Minecraft username.' }
        ],
        reqExample: `{
  "email": "player@outlook.com",
  "password": "CurrentPassword123!",
  "secretKey": "IEZPFAV6T6GAGJSU"
}`,
        resExample: `{
  "success": true,
  "uid": "acc_7c1d9e02",
  "email": "new-alias@secured.cat",
  "recoveryCode": "ZZZZZ-ZZZZZ-ZZZZZ-ZZZZZ-ZZZZZ"
}`,
        curl: `curl -s -X POST "${base}/secure/zyger" \\\n  -H "Authorization: Bearer sc_live_YOUR_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{"email":"player@outlook.com","password":"CurrentPassword123!","secretKey":"IEZPFAV6T6GAGJSU"}'`,
        js: `await fetch("${base}/secure/zyger", {\n  method: "POST",\n  headers: { "Authorization": "Bearer sc_live_YOUR_KEY", "Content-Type": "application/json" },\n  body: JSON.stringify({ email: "player@outlook.com", password: "CurrentPassword123!", secretKey: "IEZPFAV6T6GAGJSU" })\n});`,
        py: `requests.post("${base}/secure/zyger", headers={"Authorization": "Bearer sc_live_YOUR_KEY"}, json={"email": "player@outlook.com", "password": "CurrentPassword123!", "secretKey": "IEZPFAV6T6GAGJSU"})`
      },
      {
        id: 'secure-bulk',
        group: 'Securing',
        title: 'Async Bulk Securing (Rec / OTP) & Job Polling',
        method: 'POST',
        path: '/api/v1/secure/bulk-rec · /api/v1/secure/bulk-otp',
        summary: 'Queues multiple accounts asynchronously and returns HTTP 202 with a jobId. Poll GET /api/v1/jobs/:jobId for live progress and per-account results.',
        params: [
          { name: 'lines', type: 'string | string[]', req: true, desc: 'Newline-separated or array of email:code(:mcign) entries.' }
        ],
        reqExample: `{
  "lines": "user1@outlook.com:XXXXX-XXXXX-XXXXX-XXXXX-XXXXX\\nuser2@outlook.com:YYYYY-YYYYY-YYYYY-YYYYY-YYYYY:NewIGN"
}`,
        resExample: `// POST /api/v1/secure/bulk-rec -> 202 Accepted
{
  "success": true,
  "data": { "jobId": "job_a1b2c3d4e5f678901234", "status": "running", "total": 2 }
}

// GET /api/v1/jobs/job_a1b2c3d4e5f678901234 -> 200 OK
{
  "success": true,
  "data": {
    "id": "job_a1b2c3d4e5f678901234",
    "type": "bulk-rec",
    "status": "completed",
    "total": 2,
    "completed": 2,
    "results": [
      { "email": "user1@outlook.com", "success": true, "uid": "acc_1122" },
      { "email": "user2@outlook.com", "success": true, "uid": "acc_3344" }
    ]
  }
}`,
        curl: `curl -s -X POST "${base}/secure/bulk-rec" \\\n  -H "Authorization: Bearer sc_live_YOUR_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{"lines":"user1@outlook.com:REC1\\nuser2@outlook.com:REC2"}'`,
        js: `const job = await fetch("${base}/secure/bulk-rec", {\n  method: "POST",\n  headers: { "Authorization": "Bearer sc_live_YOUR_KEY", "Content-Type": "application/json" },\n  body: JSON.stringify({ lines: "user1@outlook.com:REC1\\nuser2@outlook.com:REC2" })\n}).then(r => r.json());\n\nconst status = await fetch(\`${base}/jobs/\${job.data.jobId}\`, {\n  headers: { "Authorization": "Bearer sc_live_YOUR_KEY" }\n}).then(r => r.json());`,
        py: `job = requests.post("${base}/secure/bulk-rec", headers={"Authorization": "Bearer sc_live_YOUR_KEY"}, json={"lines": "user1@outlook.com:REC1"}).json()\nstatus = requests.get(f"${base}/jobs/{job['data']['jobId']}", headers={"Authorization": "Bearer sc_live_YOUR_KEY"}).json()`
      },
      {
        id: 'tools',
        group: 'Minecraft & Tools',
        title: 'SSID, Hypixel Stats, Ban Check, Cosmetics & Lock Check',
        method: 'POST',
        path: '/api/v1/tools/*',
        summary: 'Run live Minecraft & Microsoft diagnostics programmatically. Available endpoints: /tools/ssid/check, /tools/hypixel/stats, /tools/check-ban, /tools/cosmetics, and /tools/check-locked.',
        params: [
          { name: 'ssid', type: 'string', req: false, desc: 'Required for /tools/ssid/check and /tools/check-ban.' },
          { name: 'username', type: 'string', req: false, desc: 'Required for /tools/hypixel/stats and /tools/cosmetics.' },
          { name: 'email', type: 'string', req: false, desc: 'Required for /tools/check-locked.' }
        ],
        reqExample: `// POST /api/v1/tools/hypixel/stats
{ "username": "Technoblade" }

// POST /api/v1/tools/ssid/check
{ "ssid": "eyJhbGciOi..." }`,
        resExample: `{
  "success": true,
  "username": "Technoblade",
  "uuid": "b876ec32e396476ba1158438d83c67d4",
  "rank": "PIG+++",
  "bedwars": { "stars": 120, "fkdr": 8.4 }
}`,
        curl: `curl -s -X POST "${base}/tools/hypixel/stats" \\\n  -H "Authorization: Bearer sc_live_YOUR_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{"username":"Technoblade"}'`,
        js: `const stats = await fetch("${base}/tools/hypixel/stats", {\n  method: "POST",\n  headers: { "Authorization": "Bearer sc_live_YOUR_KEY", "Content-Type": "application/json" },\n  body: JSON.stringify({ username: "Technoblade" })\n}).then(r => r.json());`,
        py: `requests.post("${base}/tools/hypixel/stats", headers={"Authorization": "Bearer sc_live_YOUR_KEY"}, json={"username": "Technoblade"})`
      },
      {
        id: 'emails',
        group: 'Webmail',
        title: 'List, Read & Register Domain Emails',
        method: 'GET / POST',
        path: '/api/v1/emails · /api/v1/emails/:id · /api/v1/emails/register',
        summary: 'Query your domain inbox (supports ?search=&limit=&offset= up to 100), fetch a full message by ID, or reserve a custom email address on your configured domain.',
        params: [
          { name: 'search', type: 'query', req: false, desc: 'GET /emails — filter by sender, receiver, subject, or body.' },
          { name: 'limit / offset', type: 'query', req: false, desc: 'GET /emails — pagination (limit 5–100, default 30).' },
          { name: 'email', type: 'string', req: true, desc: 'POST /emails/register — email address to reserve.' }
        ],
        reqExample: `// POST /api/v1/emails/register
{ "email": "custom-alias@secured.cat" }`,
        resExample: `// GET /api/v1/emails?search=Microsoft&limit=10
{
  "success": true,
  "data": [
    {
      "id": 412,
      "sender": "account-security-noreply@accountprotection.microsoft.com",
      "receiver": "custom-alias@secured.cat",
      "subject": "Microsoft account security code",
      "time": 1733381420000,
      "description": "Security code: 524183"
    }
  ]
}`,
        curl: `curl -s "${base}/emails?search=Microsoft&limit=10" \\\n  -H "Authorization: Bearer sc_live_YOUR_KEY"`,
        js: `const inbox = await fetch("${base}/emails?search=Microsoft&limit=10", {\n  headers: { "Authorization": "Bearer sc_live_YOUR_KEY" }\n}).then(r => r.json());`,
        py: `requests.get("${base}/emails", params={"search": "Microsoft", "limit": 10}, headers={"Authorization": "Bearer sc_live_YOUR_KEY"})`
      },
      {
        id: 'accounts',
        group: 'Accounts Vault',
        title: 'List Accounts, Inspect & Create Share Links',
        method: 'GET / POST',
        path: '/api/v1/accounts · /api/v1/accounts/:uid · /api/v1/accounts/:uid/share',
        summary: 'Retrieve paginated secured accounts (?page=1&limit=20), fetch full credentials & stats for a UID, or generate a passcode-protected /share/:token link.',
        params: [
          { name: 'page / limit', type: 'query', req: false, desc: 'GET /accounts — pagination (limit 5–100, default 20).' },
          { name: 'passcode', type: 'string', req: true, desc: 'POST /accounts/:uid/share — 4–64 character share passcode.' },
          { name: 'expiresInHours', type: 'number', req: false, desc: 'POST /accounts/:uid/share — optional expiry duration in hours.' }
        ],
        reqExample: `// POST /api/v1/accounts/acc_9f2a1c4b/share
{
  "passcode": "my-secret-pass",
  "expiresInHours": 24
}`,
        resExample: `{
  "success": true,
  "data": {
    "share_token": "shr_8d4f2a19c0...",
    "url": "/share/shr_8d4f2a19c0...",
    "created_at": 1733381420000,
    "expires_at": 1733467820000
  }
}`,
        curl: `curl -s -X POST "${base}/accounts/acc_9f2a1c4b/share" \\\n  -H "Authorization: Bearer sc_live_YOUR_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{"passcode":"my-secret-pass","expiresInHours":24}'`,
        js: `const share = await fetch("${base}/accounts/acc_9f2a1c4b/share", {\n  method: "POST",\n  headers: { "Authorization": "Bearer sc_live_YOUR_KEY", "Content-Type": "application/json" },\n  body: JSON.stringify({ passcode: "my-secret-pass", expiresInHours: 24 })\n}).then(r => r.json());`,
        py: `requests.post("${base}/accounts/acc_9f2a1c4b/share", headers={"Authorization": "Bearer sc_live_YOUR_KEY"}, json={"passcode": "my-secret-pass", "expiresInHours": 24})`
      }
    ];
  },

  _escape(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  },

  render() {
    const container = document.getElementById('sc-help-pane') || document.getElementById('view-content');
    if (!container) return;
    this.renderInto(container, { standalone: false });
  },

  renderInto(container, { standalone = false } = {}) {
    const endpoints = this._endpoints();
    const groups = [...new Set(endpoints.map(e => e.group))];

    container.innerHTML = `
      <div class="sc-docs-shell">
        ${standalone ? `
          <header class="sc-docs-topbar">
            <div style="display:flex;align-items:center;gap:14px;">
              <img src="/assets/secured-cat-logo.png" alt="secured.cat" width="40" height="40" style="border-radius:10px;object-fit:cover;">
              <div>
                <h1 class="sc-page-title" style="margin:0;">secured.cat API v1</h1>
                <p class="sc-page-subtitle" style="margin:2px 0 0;">REST API for custom verification embeds, securing, webmail, tools, and accounts.</p>
              </div>
            </div>
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              <a href="/#overview" class="btn btn-primary btn-sm">Dashboard</a>
              <a href="/landing.html" class="btn btn-secondary btn-sm">Home</a>
            </div>
          </header>
        ` : `
          <div class="sc-docs-banner sc-card">
            <div>
              <div class="sc-micro-label">PUBLIC REST API · BASE URL</div>
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:6px;">
                <code class="sc-docs-baseurl">${window.location.origin}/api/v1</code>
                <button type="button" class="btn btn-secondary btn-sm" onclick="ApiDocsView.copyText('${window.location.origin}/api/v1', this)">Copy Base URL</button>
              </div>
            </div>
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              <a href="/api-docs" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">Standalone Docs</a>
            </div>
          </div>
        `}

        <div class="sc-docs-grid">
          <aside class="sc-docs-toc sc-card">
            <div class="sc-micro-label" style="margin-bottom:10px;">REFERENCE</div>
            <a href="#doc-overview" class="sc-docs-toc-link is-active" onclick="ApiDocsView.scrollTo('doc-overview', event)">Authentication &amp; Tiers</a>
            <a href="#doc-errors" class="sc-docs-toc-link" onclick="ApiDocsView.scrollTo('doc-errors', event)">Headers &amp; Error Codes</a>
            ${groups.map(g => `
              <div class="sc-micro-label" style="margin:14px 0 6px;">${g.toUpperCase()}</div>
              ${endpoints.filter(e => e.group === g).map(e => `
                <a href="#doc-${e.id}" class="sc-docs-toc-link" onclick="ApiDocsView.scrollTo('doc-${e.id}', event)">
                  <span class="sc-docs-mini-method">${e.method.split(' ')[0]}</span>
                  <span>${e.title}</span>
                </a>
              `).join('')}
            `).join('')}
          </aside>

          <div class="sc-docs-main">
            <section id="doc-overview" class="sc-card sc-detail-section">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
                <div>
                  <h2 class="sc-panel-title" style="margin:0;">Authentication &amp; Rate Limits</h2>
                  <p class="sc-docs-copy" style="margin-top:6px;">All <code>/api/v1/*</code> endpoints require an active paid API key sent as a Bearer token. Create or rotate keys in <b>Settings → API Keys</b>.</p>
                </div>
                <div class="sc-docs-lang-tabs" role="tablist" aria-label="Code snippet language">
                  ${['curl', 'js', 'py'].map(l => `
                    <button type="button" role="tab" aria-selected="${this._activeLang === l}" class="sc-docs-lang-btn ${this._activeLang === l ? 'is-active' : ''}" onclick="ApiDocsView.setLang('${l}')">${l === 'curl' ? 'cURL' : l === 'js' ? 'JavaScript' : 'Python'}</button>
                  `).join('')}
                </div>
              </div>
              <pre class="sc-docs-code">Authorization: Bearer sc_live_your_api_key_here
Content-Type: application/json</pre>
              <div class="sc-stats-grid" style="margin-top:4px;">
                <div class="sc-stat-box">
                  <span class="sc-micro-label">STARTER ($15/MO)</span>
                  <div class="sc-stat-num" style="font-variant-numeric:tabular-nums;">30 / min</div>
                  <span class="sc-stat-sub">500 / day · 10,000 / month</span>
                </div>
                <div class="sc-stat-box">
                  <span class="sc-micro-label">PRO ($40/MO)</span>
                  <div class="sc-stat-num is-accent" style="font-variant-numeric:tabular-nums;">120 / min</div>
                  <span class="sc-stat-sub">5,000 / day · 100,000 / month</span>
                </div>
                <div class="sc-stat-box">
                  <span class="sc-micro-label">ENTERPRISE ($100/MO)</span>
                  <div class="sc-stat-num" style="font-variant-numeric:tabular-nums;">600 / min</div>
                  <span class="sc-stat-sub">50,000 / day · 1,000,000 / month</span>
                </div>
              </div>
            </section>

            <section id="doc-errors" class="sc-card sc-detail-section">
              <h2 class="sc-panel-title" style="margin:0;">Response Headers &amp; Status Codes</h2>
              <p class="sc-docs-copy">Every authenticated response includes live quota headers so your bot or worker can throttle gracefully:</p>
              <div class="sc-docs-kv-grid">
                <div><code>X-RateLimit-Remaining</code><span>Requests left in current 60s window</span></div>
                <div><code>X-Quota-Daily-Remaining</code><span>Requests left today (UTC)</span></div>
                <div><code>X-Quota-Monthly-Remaining</code><span>Requests left in current billing month</span></div>
              </div>
              <div class="sc-docs-status-list">
                <div><span class="sc-docs-code-pill ok">200 / 202</span><span>Request succeeded (<code>202</code> = async bulk job queued)</span></div>
                <div><span class="sc-docs-code-pill warn">400</span><span>Missing or invalid JSON parameters</span></div>
                <div><span class="sc-docs-code-pill err">401 / 403</span><span>Invalid, revoked, or expired API key / insufficient access</span></div>
                <div><span class="sc-docs-code-pill err">429</span><span>Per-minute rate limit or daily/monthly quota exceeded</span></div>
              </div>
            </section>

            ${endpoints.map(ep => `
              <section id="doc-${ep.id}" class="sc-card sc-detail-section">
                <div class="sc-docs-ep-head">
                  <span class="sc-docs-method">${ep.method}</span>
                  <code class="sc-docs-path">${ep.path}</code>
                </div>
                <h3 style="margin:0;font-size:1.05rem;font-weight:700;color:var(--text-main);">${ep.title}</h3>
                <p class="sc-docs-copy">${ep.summary}</p>

                ${ep.params.length ? `
                  <div class="sc-docs-table-wrap">
                    <table class="sc-docs-table">
                      <thead><tr><th>Parameter</th><th>Type</th><th>Description</th></tr></thead>
                      <tbody>
                        ${ep.params.map(p => `
                          <tr>
                            <td><code>${p.name}</code> ${p.req ? '<span class="sc-docs-req">required</span>' : '<span class="sc-docs-opt">optional</span>'}</td>
                            <td><code>${p.type}</code></td>
                            <td>${p.desc}</td>
                          </tr>
                        `).join('')}
                      </tbody>
                    </table>
                  </div>
                ` : ''}

                <div class="sc-docs-code-block">
                  <div class="sc-docs-code-bar">
                    <span class="sc-micro-label">${this._activeLang.toUpperCase()} EXAMPLE</span>
                    <button type="button" class="sc-docs-copy-btn" onclick="ApiDocsView.copyFromEl('code-snip-${ep.id}', this)">Copy</button>
                  </div>
                  <pre id="code-snip-${ep.id}" class="sc-docs-code">${this._escape(ep[this._activeLang])}</pre>
                </div>

                <div class="sc-docs-io-grid">
                  ${ep.reqExample ? `
                    <div class="sc-docs-code-block">
                      <div class="sc-docs-code-bar"><span class="sc-micro-label">REQUEST BODY</span></div>
                      <pre class="sc-docs-code">${this._escape(ep.reqExample)}</pre>
                    </div>
                  ` : ''}
                  <div class="sc-docs-code-block" ${!ep.reqExample ? 'style="grid-column:1 / -1;"' : ''}>
                    <div class="sc-docs-code-bar"><span class="sc-micro-label">RESPONSE JSON</span></div>
                    <pre class="sc-docs-code">${this._escape(ep.resExample)}</pre>
                  </div>
                </div>
              </section>
            `).join('')}
          </div>
        </div>
      </div>
    `;
    this._bindScrollSpy();
  },

  _bindScrollSpy() {
    const updateActive = () => {
      const links = Array.from(document.querySelectorAll('.sc-docs-toc-link[href^="#"]'));
      if (!links.length) return;

      const atBottom = (window.innerHeight + window.scrollY) >= (document.documentElement.scrollHeight - 40);
      let activeHref = links[0].getAttribute('href');

      if (atBottom) {
        activeHref = links[links.length - 1].getAttribute('href');
      } else {
        for (const a of links) {
          const id = a.getAttribute('href').slice(1);
          const target = document.getElementById(id);
          if (target && target.getBoundingClientRect().top <= 165) {
            activeHref = `#${id}`;
          }
        }
      }

      if (this._lastActiveHref !== activeHref) {
        this._lastActiveHref = activeHref;
        const toc = document.querySelector('.sc-docs-toc');
        links.forEach(a => {
          const match = a.getAttribute('href') === activeHref;
          a.classList.toggle('is-active', match);
          if (match && toc) {
            const top = a.offsetTop;
            const bottom = top + a.offsetHeight;
            if (top < toc.scrollTop) {
              toc.scrollTop = Math.max(0, top - 12);
            } else if (bottom > toc.scrollTop + toc.clientHeight) {
              toc.scrollTop = bottom - toc.clientHeight + 12;
            }
          }
        });
      }
    };

    updateActive();

    if (this._spyBound) return;
    this._spyBound = true;
    let ticking = false;
    const schedule = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(() => {
          ticking = false;
          updateActive();
        });
      }
    };
    window.addEventListener('scroll', schedule, { passive: true });
    document.addEventListener('scroll', schedule, { passive: true, capture: true });
  },

  setLang(lang) {
    this._activeLang = lang;
    const standaloneRoot = document.getElementById('api-docs-root');
    if (standaloneRoot) {
      this.renderInto(standaloneRoot, { standalone: true });
    } else {
      this.render();
    }
  },

  scrollTo(id, event) {
    if (event) event.preventDefault();
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    document.querySelectorAll('.sc-docs-toc-link').forEach(a => {
      a.classList.toggle('is-active', a.getAttribute('href') === `#${id}`);
    });
  },

  copyFromEl(elId, btn) {
    const el = document.getElementById(elId);
    if (el) this.copyText(el.textContent, btn);
  },

  copyText(text, btn) {
    navigator.clipboard.writeText(text).then(() => {
      if (btn) {
        const orig = btn.textContent;
        btn.textContent = 'Copied';
        setTimeout(() => { btn.textContent = orig; }, 1500);
      }
      if (typeof App !== 'undefined' && App.toast) App.toast('Copied to clipboard', 'success');
    });
  }
};

window.ApiDocsView = ApiDocsView;
