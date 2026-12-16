// Minecraft & Security Tools View Module
const ToolsView = {
  activeTool: 'ssid',

  async render(params = {}) {
    if (params.tool) this.activeTool = params.tool;

    const container = document.getElementById('view-content');
    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <span class="card-title"><svg class="sc-ic" width="18" height="18" aria-hidden="true"><use href="/assets/icons/sprite.svg#tools"/></svg> Minecraft & Security Tools</span>
          <span class="badge-tag info">Utilities Suite</span>
        </div>

        <div class="tabs-header" style="margin-top:14px;">
          <button class="tab-btn ${this.activeTool === 'ssid' ? 'active' : ''}" onclick="ToolsView.switchTool('ssid')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#user-id"/></svg> SSID Checker
          </button>
          <button class="tab-btn ${this.activeTool === 'skin' ? 'active' : ''}" onclick="ToolsView.switchTool('skin')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#tshirt"/></svg> Change Skin
          </button>
          <button class="tab-btn ${this.activeTool === 'ign' ? 'active' : ''}" onclick="ToolsView.switchTool('ign')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#pen-writing"/></svg> Change IGN
          </button>
          <button class="tab-btn ${this.activeTool === 'hypixel' ? 'active' : ''}" onclick="ToolsView.switchTool('hypixel')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#bot-slot"/></svg> Hypixel Stats & Status
          </button>
          <button class="tab-btn ${this.activeTool === 'cosmetics' ? 'active' : ''}" onclick="ToolsView.switchTool('cosmetics')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#sparkles"/></svg> Cosmetics
          </button>
          <button class="tab-btn ${this.activeTool === 'ban' ? 'active' : ''}" onclick="ToolsView.switchTool('ban')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#ban"/></svg> Ban Check
          </button>
          <button class="tab-btn ${this.activeTool === 'locked' ? 'active' : ''}" onclick="ToolsView.switchTool('locked')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#shield-check"/></svg> Check Lock
          </button>
          <button class="tab-btn ${this.activeTool === 'otp' ? 'active' : ''}" onclick="ToolsView.switchTool('otp')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#sms"/></svg> Request OTP
          </button>
          <button class="tab-btn ${this.activeTool === 'quarantine' ? 'active' : ''}" onclick="ToolsView.switchTool('quarantine')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#shield-alert"/></svg> Quarantine Vault
          </button>
          <button class="tab-btn ${this.activeTool === 'value' ? 'active' : ''}" onclick="ToolsView.switchTool('value')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#chart"/></svg> Value Calculator
          </button>
          <button class="tab-btn ${this.activeTool === 'donut' ? 'active' : ''}" onclick="ToolsView.switchTool('donut')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#coins"/></svg> DonutSMP Stats
          </button>
          <button class="tab-btn ${this.activeTool === 'appeal' ? 'active' : ''}" onclick="ToolsView.switchTool('appeal')">
            <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#shield-check"/></svg> Ban Appeal
          </button>
        </div>

        <div class="card-body">
          <!-- TOOL 1: SSID CHECKER -->
          <div id="tool-view-ssid" style="${this.activeTool === 'ssid' ? 'display:block' : 'display:none'}">
            <div style="max-width:620px;">
              <p style="font-size:0.85rem;color:var(--text-muted);margin-bottom:14px;">
                Validate Minecraft SSID session token, decode expiration epoch, and preview account profile & skins.
              </p>
              <div class="form-group">
                <label class="form-label">SSID (Minecraft Bearer Token)</label>
                <textarea id="tool-ssid-input" class="form-textarea" placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." style="height:90px;"></textarea>
              </div>
              <button class="btn btn-primary" onclick="ToolsView.runSSIDCheck()">
                <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#search"/></svg> Inspect SSID
              </button>
            </div>
            <div id="tool-ssid-result" style="margin-top:20px;display:none;"></div>
          </div>

          <!-- TOOL 2: CHANGE SKIN -->
          <div id="tool-view-skin" style="${this.activeTool === 'skin' ? 'display:block' : 'display:none'}">
            <div style="max-width:620px;">
              <p style="font-size:0.85rem;color:var(--text-muted);margin-bottom:14px;">
                Change Minecraft skin via valid session SSID.
              </p>
              <div class="form-group">
                <label class="form-label">SSID Session Token *</label>
                <input type="text" id="tool-skin-ssid" class="form-input" placeholder="Bearer Token" />
              </div>
              <div class="form-group">
                <label class="form-label">Skin Image URL *</label>
                <input type="text" id="tool-skin-url" class="form-input" placeholder="https://textures.minecraft.net/texture/..." />
              </div>
              <div class="form-group">
                <label class="form-label">Model Variant</label>
                <select id="tool-skin-variant" class="form-select">
                  <option value="classic">Classic (4px Arms)</option>
                  <option value="slim">Slim / Alex (3px Arms)</option>
                </select>
              </div>
              <button class="btn btn-primary" onclick="ToolsView.runChangeSkin()">
                <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#paintbrush"/></svg> Update Skin
              </button>
            </div>
          </div>

          <!-- TOOL 3: CHANGE IGN -->
          <div id="tool-view-ign" style="${this.activeTool === 'ign' ? 'display:block' : 'display:none'}">
            <div style="max-width:620px;">
              <p style="font-size:0.85rem;color:var(--text-muted);margin-bottom:14px;">
                Change Minecraft in-game name (IGN) using account SSID token.
              </p>
              <div class="form-group">
                <label class="form-label">SSID Session Token *</label>
                <input type="text" id="tool-ign-ssid" class="form-input" placeholder="Bearer Token" />
              </div>
              <div class="form-group">
                <label class="form-label">New Minecraft Username *</label>
                <input type="text" id="tool-ign-newname" class="form-input" placeholder="3-16 characters" maxlength="16" />
              </div>
              <button class="btn btn-primary" onclick="ToolsView.runChangeIGN()">
                <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#check"/></svg> Change Name
              </button>
            </div>
          </div>

          <!-- TOOL 4: HYPIXEL STATS & STATUS -->
          <div id="tool-view-hypixel" style="${this.activeTool === 'hypixel' ? 'display:block' : 'display:none'}">
            <div style="max-width:620px;">
              <div style="display:flex;gap:10px;">
                <input type="text" id="tool-hypixel-user" class="form-input" placeholder="Minecraft username or UUID" />
                <button class="btn btn-primary" onclick="ToolsView.runHypixelLookup()">Lookup</button>
              </div>
            </div>
            <div id="tool-hypixel-result" style="margin-top:24px;display:none;"></div>
          </div>

          <!-- TOOL 5: COSMETICS -->
          <div id="tool-view-cosmetics" style="${this.activeTool === 'cosmetics' ? 'display:block' : 'display:none'}">
            <div style="max-width:620px;">
              <p style="font-size:0.85rem;color:var(--text-muted);margin-bottom:14px;">
                Query Lunar Client cosmetics, cloaks, and emotes for an account.
              </p>
              <div class="form-group">
                <label class="form-label">SSID Token</label>
                <input type="text" id="tool-cosmetics-ssid" class="form-input" placeholder="SSID Token" />
              </div>
              <button class="btn btn-primary" onclick="ToolsView.runCosmeticsCheck()">
                <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#sparkles"/></svg> Fetch Cosmetics
              </button>
            </div>
            <div id="tool-cosmetics-result" style="margin-top:20px;display:none;"></div>
          </div>

          <!-- TOOL 6: BAN CHECK -->
          <div id="tool-view-ban" style="${this.activeTool === 'ban' ? 'display:block' : 'display:none'}">
            <div style="max-width:620px;">
              <p style="font-size:0.85rem;color:var(--text-muted);margin-bottom:14px;">
                Check if account is banned from Hypixel Network or multiplayer servers.
              </p>
              <div class="form-group">
                <label class="form-label">SSID Token</label>
                <input type="text" id="tool-ban-ssid" class="form-input" placeholder="SSID Token" />
              </div>
              <button class="btn btn-primary" onclick="ToolsView.runBanCheck()">
                <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#judge"/></svg> Check Ban Status
              </button>
            </div>
            <div id="tool-ban-result" style="margin-top:20px;display:none;"></div>
          </div>

          <!-- TOOL 7: CHECK LOCKED -->
          <div id="tool-view-locked" style="${this.activeTool === 'locked' ? 'display:block' : 'display:none'}">
            <div style="max-width:620px;">
              <p style="font-size:0.85rem;color:var(--text-muted);margin-bottom:14px;">
                Check if Microsoft / Xbox account is locked, suspended, or flagged for suspicious activity.
              </p>
              <div class="form-group">
                <label class="form-label">Microsoft Account Email</label>
                <input type="email" id="tool-locked-email" class="form-input" placeholder="user@outlook.com" />
              </div>
              <button class="btn btn-primary" onclick="ToolsView.runLockCheck()">
                <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#shield-check"/></svg> Verify Account Status
              </button>
            </div>
            <div id="tool-locked-result" style="margin-top:20px;display:none;"></div>
          </div>

          <!-- TOOL 8: REQUEST OTP -->
          <div id="tool-view-otp" style="${this.activeTool === 'otp' ? 'display:block' : 'display:none'}">
            <div style="max-width:620px;">
              <p style="font-size:0.85rem;color:var(--text-muted);margin-bottom:14px;">
                Send verification code to an account's security email or phone number.
              </p>
              <div class="form-group">
                <label class="form-label">Target Email Address</label>
                <input type="email" id="tool-reqotp-email" class="form-input" placeholder="target@outlook.com" />
              </div>
              <button class="btn btn-primary" onclick="ToolsView.runRequestOTP()">
                <svg class="sc-ic" width="15" height="15" aria-hidden="true"><use href="/assets/icons/sprite.svg#paper-plane"/></svg> Send OTP
              </button>
            </div>
            <div id="tool-reqotp-result" style="margin-top:20px;display:none;"></div>
          </div>

          <!-- TOOL 9: QUARANTINE VAULT -->
          <div id="tool-view-quarantine" style="${this.activeTool === 'quarantine' ? 'display:block' : 'display:none'}">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:18px;">
              <p style="font-size:0.85rem;color:var(--text-muted);margin:0;">
                Quarantined accounts are isolated and protected from lock triggers.
              </p>
              <button class="btn btn-primary btn-sm" onclick="ToolsView.openAddQuarantineModal()">
                <svg class="sc-ic" width="14" height="14" aria-hidden="true"><use href="/assets/icons/sprite.svg#plus"/></svg> Quarantine Account
              </button>
            </div>
            <div id="tool-quarantine-table-container"></div>
          </div>

          <!-- TOOL 10: VALUE CALCULATOR -->
          <div id="tool-view-value" style="${this.activeTool === 'value' ? 'display:block' : 'display:none'}">
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:20px;align-items:start;">
              <div>
                <p style="font-size:0.85rem;color:var(--text-muted);margin-bottom:14px;">
                  Calculate exact USD valuation using Hypixel ranks, gifted ranks, 3-letter IGN, SkyBlock networth, Donut SMP, and rare capes.
                </p>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
                  <div class="form-group">
                    <label class="form-label">Username (IGN)</label>
                    <input type="text" id="val-username" class="form-input" placeholder="e.g. abc" oninput="ToolsView.runValueCalc()" />
                  </div>
                  <div class="form-group">
                    <label class="form-label">Hypixel Rank</label>
                    <select id="val-rank" class="form-select" onchange="ToolsView.runValueCalc()">
                      <option value="None">None ($0)</option>
                      <option value="VIP">VIP (+$1.00)</option>
                      <option value="VIP+">VIP+ (+$1.50)</option>
                      <option value="MVP">MVP (+$2.50)</option>
                      <option value="MVP+">MVP+ (+$6.00)</option>
                      <option value="MVP++">MVP++ (+$6.00)</option>
                      <option value="YOUTUBE">YOUTUBE (+$600.00)</option>
                    </select>
                  </div>
                  <div class="form-group">
                    <label class="form-label">Ranks Gifted</label>
                    <input type="number" min="0" id="val-gifted" class="form-input" value="0" oninput="ToolsView.runValueCalc()" />
                  </div>
                  <div class="form-group">
                    <label class="form-label">SkyBlock Networth (M)</label>
                    <input type="number" min="0" step="1" id="val-sb-nw" class="form-input" value="0" oninput="ToolsView.runValueCalc()" />
                  </div>
                  <div class="form-group">
                    <label class="form-label">Donut SMP Days ($0.50/d)</label>
                    <input type="number" min="0" step="0.5" id="val-donut-days" class="form-input" value="0" oninput="ToolsView.runValueCalc()" />
                  </div>
                  <div class="form-group">
                    <label class="form-label">Donut SMP Coins M ($0.04/M)</label>
                    <input type="number" min="0" step="1" id="val-donut-coins" class="form-input" value="0" oninput="ToolsView.runValueCalc()" />
                  </div>
                </div>
                <label class="form-checkbox-label" style="margin:6px 0 12px;">
                  <input type="checkbox" id="val-donut-plus" onchange="ToolsView.runValueCalc()" />
                  <span>Donut SMP+ Bonus (+$5.00)</span>
                </label>
                <div class="form-group">
                  <label class="form-label">Capes</label>
                  <div id="val-capes-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(165px,1fr));gap:6px;max-height:220px;overflow-y:auto;padding:10px;border:1px solid var(--border-color);border-radius:var(--radius-md);background:var(--bg-card);">
                    ${[
                      ['Minecon 2016', 1000], ['Minecon 2015', 800], ['Minecon 2013', 800],
                      ['Minecon 2012', 2000], ['Minecon 2011', 2000], ['Cobalt', 100000],
                      ['Crafter', 150], ["Founder's", 10], ['Minecraft Experience', 15],
                      ['Mojang', 50000], ['Mojang Classic', 60000], ['Mojang Studios', 50000],
                      ['Mojira Moderator', 30000], ['Moonlight Trail', 30], ['Realms Mapmaker', 800],
                      ['Scrolls', 100000], ['Translator', 30000]
                    ].map(([capeName, capePrice]) => `
                      <label class="form-checkbox-label" style="font-size:0.78rem;padding:4px 6px;">
                        <input type="checkbox" class="val-cape-cb" value="${capeName}" onchange="ToolsView.runValueCalc()" />
                        <span>${capeName} ($${capePrice.toLocaleString('en-US')})</span>
                      </label>
                    `).join('')}
                  </div>
                </div>
              </div>

              <div id="tool-value-result" style="padding:20px;background:var(--bg-card);border:1px solid var(--border-color);border-radius:var(--radius-lg);">
                <div style="font-size:0.75rem;color:var(--text-dim);text-transform:uppercase;letter-spacing:0.06em;">Estimated Account Value</div>
                <div id="val-total-display" style="font-size:2.1rem;font-weight:800;color:var(--accent);font-family:var(--font-mono);margin:6px 0 14px;">$4.75</div>
                <div id="val-breakdown-list" style="display:flex;flex-direction:column;gap:8px;font-size:0.85rem;">
                  <div style="display:flex;justify-content:space-between;"><span>Starting Price</span><span style="font-family:var(--font-mono);">$4.75</span></div>
                </div>
              </div>
            </div>
          </div>

          <!-- TOOL 11: DONUTSMP STATS -->
          <div id="tool-view-donut" style="${this.activeTool === 'donut' ? 'display:block' : 'display:none'}">
            <div style="max-width:660px;">
              <p style="font-size:0.85rem;color:var(--text-muted);margin-bottom:14px;">
                Look up live DonutSMP player balance, playtime, shards, kills, and blocks via <code>donutapi.xyz</code>.
              </p>
              <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:16px;">
                <input type="text" id="tool-donut-username" class="form-input" placeholder="Minecraft username (e.g. Notch)" style="flex:1;min-width:220px;" />
                <button class="btn btn-primary" onclick="ToolsView.runDonutStats()">Lookup DonutSMP</button>
              </div>
              <div id="tool-donut-result" style="display:none;"></div>
            </div>
          </div>

          <!-- TOOL 12: HYPIXEL BAN APPEAL (/appeal) -->
          <div id="tool-view-appeal" style="${this.activeTool === 'appeal' ? 'display:block' : 'display:none'}">
            <div style="max-width:620px;">
              <p style="font-size:0.85rem;color:var(--text-muted);margin-bottom:14px;">
                Automatically check and submit a Hypixel <strong>Security Ban</strong> appeal using an active Minecraft SSID token (<code>/appeal</code>).
              </p>
              <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:16px;">
                <input type="text" id="tool-appeal-ssid" class="form-input" placeholder="Paste Minecraft SSID token…" style="flex:1;min-width:240px;font-family:var(--font-mono);" autocomplete="off" />
                <button type="button" id="btn-run-appeal" class="btn btn-primary" onclick="ToolsView.runAppeal()">Run Security Appeal</button>
              </div>
              <div id="tool-appeal-result" style="display:none;"></div>
            </div>
          </div>
        </div>
      </div>
    `;

    if (this.activeTool === 'quarantine') {
      this.loadQuarantine();
    } else if (this.activeTool === 'value') {
      this.runValueCalc();
    }
  },

  switchTool(toolId) {
    this.activeTool = toolId;
    this.render();
  },

  async runSSIDCheck() {
    const ssid = document.getElementById('tool-ssid-input').value.trim();
    if (!ssid) return Toasts.warning('Please enter an SSID token');

    const resultBox = document.getElementById('tool-ssid-result');
    resultBox.style.display = 'block';
    resultBox.innerHTML = App.waveDots('Checking SSID token validity...', 'sm');

    try {
      const res = await API.post('/api/tools/ssid/check', { ssid });
      if (!res.valid) {
        resultBox.innerHTML = `
          <div style="padding:16px;background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.3);border-radius:var(--radius-md);color:#f87171;">
            <svg class="sc-ic" width="16" height="16" aria-hidden="true"><use href="/assets/icons/sprite.svg#close-circle"/></svg> <b>Invalid or Expired SSID</b>
            <div style="font-size:0.8rem;margin-top:6px;color:var(--text-muted);">${res.error || 'Token rejected'}</div>
          </div>
        `;
        return;
      }

      const p = res.profile;
      resultBox.innerHTML = `
        <div style="padding:20px;background:var(--bg-card);border:1px solid var(--border-color);border-radius:var(--radius-lg);">
          <div style="display:flex;align-items:center;gap:18px;margin-bottom:16px;">
            <img src="https://visage.surgeplay.com/full/${encodeURIComponent(p.name)}" 
                 onerror="this.src='/assets/secured-cat-logo.png'"
                 style="height:85px;object-fit:contain;" />
            <div>
              <h3 style="font-size:1.15rem;font-weight:700;">${p.name}</h3>
              <div style="font-family:var(--font-mono);font-size:0.75rem;color:var(--text-muted);margin:4px 0;">UUID: ${p.id}</div>
              <span class="badge-tag success"><svg class="sc-ic" width="12" height="12" aria-hidden="true"><use href="/assets/icons/sprite.svg#check"/></svg> Valid Token</span>
              <span class="badge-tag info">${res.isExpired ? 'Expired' : 'Active Session'}</span>
            </div>
          </div>
          <div style="font-size:0.8rem;color:var(--text-dim);">
            Expires At: ${res.expiresAt ? new Date(res.expiresAt).toLocaleString() : 'N/A'}
          </div>
        </div>
      `;
    } catch (err) {
      resultBox.innerHTML = `<div style="color:var(--danger);">${err.message}</div>`;
    }
  },

  async runChangeSkin() {
    const ssid = document.getElementById('tool-skin-ssid').value.trim();
    const skinUrl = document.getElementById('tool-skin-url').value.trim();
    const variant = document.getElementById('tool-skin-variant').value;

    if (!ssid || !skinUrl) return Toasts.warning('SSID and Skin URL are required');

    try {
      const res = await API.post('/api/tools/ssid/change-skin', { ssid, skinUrl, variant });
      if (res.success) {
        Toasts.success('Skin successfully updated!');
      } else {
        Toasts.error(res.error || 'Failed to update skin');
      }
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async runChangeIGN() {
    const ssid = document.getElementById('tool-ign-ssid').value.trim();
    const newName = document.getElementById('tool-ign-newname').value.trim();

    if (!ssid || !newName) return Toasts.warning('SSID and new username are required');

    try {
      const res = await API.post('/api/tools/ssid/change-ign', { ssid, newName });
      if (res.success) {
        Toasts.success(`Username changed to ${newName}!`);
      } else {
        Toasts.error(res.error || 'Failed to change name');
      }
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async runHypixelLookup() {
    const username = document.getElementById('tool-hypixel-user').value.trim();
    if (!username) return Toasts.warning('Please enter a username');

    const resultBox = document.getElementById('tool-hypixel-result');
    resultBox.style.display = 'block';
    resultBox.innerHTML = App.waveDots('Querying Hypixel & Mojang APIs...', 'sm');

    try {
      const [statsRes, statusRes] = await Promise.all([
        API.post('/api/tools/hypixel/stats', { username }),
        API.post('/api/tools/hypixel/status', { username }).catch(() => ({ success: false }))
      ]);

      if (!statsRes.success) {
        resultBox.innerHTML = `<div style="color:var(--danger);">${statsRes.error || 'Player not found'}</div>`;
        return;
      }

      const s = statsRes.stats;
      const status = statusRes.success ? statusRes : null;

      resultBox.innerHTML = `
        <div style="background:var(--bg-card);border:1px solid var(--border-color);border-radius:var(--radius-lg);padding:22px;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:18px;flex-wrap:wrap;gap:12px;">
            <div style="display:flex;align-items:center;gap:14px;">
              <img src="https://visage.surgeplay.com/bust/${encodeURIComponent(username)}?y=-40" 
                   onerror="this.src='/assets/secured-cat-logo.png'"
                   style="width:48px;height:48px;border-radius:6px;" />
              <div>
                <h3 style="font-size:1.2rem;font-weight:700;">${username}</h3>
                <div style="font-size:0.75rem;color:var(--text-dim);font-family:var(--font-mono);">${s.uuid || ''}</div>
              </div>
            </div>
            <div>
              ${status?.online ? `
                <span class="badge-tag success"><svg class="sc-ic" width="10" height="10" aria-hidden="true"><use href="/assets/icons/sprite.svg#record"/></svg> Online (${status.game || 'In Game'})</span>
              ` : `
                <span class="badge-tag danger"><svg class="sc-ic" width="10" height="10" aria-hidden="true"><use href="/assets/icons/sprite.svg#record"/></svg> Offline</span>
              `}
            </div>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:14px;">
            <div class="stat-card" style="padding:14px;">
              <div class="stat-label">Bedwars</div>
              <div class="stat-value" style="font-size:1.3rem;">${s.bedwars?.level || 0}★</div>
              <div class="stat-sub">Wins: ${s.bedwars?.wins || 0} | Final Kills: ${s.bedwars?.finalKills || 0}</div>
            </div>
            <div class="stat-card" style="padding:14px;">
              <div class="stat-label">Skywars</div>
              <div class="stat-value" style="font-size:1.3rem;">${s.skywars?.levels || 0}★</div>
              <div class="stat-sub">Wins: ${s.skywars?.wins || 0} | Kills: ${s.skywars?.kills || 0}</div>
            </div>
            <div class="stat-card" style="padding:14px;">
              <div class="stat-label">Duels</div>
              <div class="stat-value" style="font-size:1.3rem;">${s.duels?.wins || 0}</div>
              <div class="stat-sub">WLR: ${s.duels?.WLRatio || 0}</div>
            </div>
            <div class="stat-card" style="padding:14px;">
              <div class="stat-label">Skyblock Networth</div>
              <div class="stat-value" style="font-size:1.3rem;color:#34d399;">
                ${OverviewView.formatCoins(s.skyblock?.[0]?.networth || 0)}
              </div>
              <div class="stat-sub">${s.skyblock?.[0]?.cute_name || 'No Profile'}</div>
            </div>
          </div>
        </div>
      `;
    } catch (err) {
      resultBox.innerHTML = `<div style="color:var(--danger);">${err.message}</div>`;
    }
  },

  async runCosmeticsCheck() {
    const ssid = document.getElementById('tool-cosmetics-ssid').value.trim();
    if (!ssid) return Toasts.warning('Please enter an SSID');

    const resultBox = document.getElementById('tool-cosmetics-result');
    resultBox.style.display = 'block';
    resultBox.innerHTML = App.waveDots('Checking cosmetics on Lunar & Minecraft...', 'sm');

    try {
      const res = await API.post('/api/tools/cosmetics', { ssid });
      const cos = res.cosmetics || {};
      const esc = (v) => AccountDetailView.escapeHtml(v ?? '');
      const owned = Array.isArray(cos.cosmetics) ? cos.cosmetics : [];
      const emotes = Array.isArray(cos.emotes) ? cos.emotes : [];
      const cosCount = cos.cosmeticCount ?? owned.length ?? 0;
      const emoteCount = cos.emoteCount ?? emotes.length ?? 0;
      const lunarRank = cos.rankName || cos.rank || 'None';
      resultBox.innerHTML = `
        <div style="padding:16px;background:var(--bg-card);border:1px solid var(--border-color);border-radius:var(--radius-md);display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <h4 style="font-size:0.9rem;margin:0;">Lunar / MC Cosmetics</h4>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <span class="badge-tag primary">Rank: ${esc(lunarRank)}</span>
              <span class="badge-tag success">${cosCount} Cosmetics</span>
              <span class="badge-tag">${emoteCount} Emotes</span>
            </div>
          </div>
          ${owned.length ? `
            <div>
              <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:6px;">Owned Cosmetics</div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;max-height:140px;overflow-y:auto;">
                ${owned.slice(0, 60).map(c => `<span class="badge-tag">${esc(typeof c === 'string' ? c : (c.name || c.cosmeticId || c.id || 'Cosmetic'))}</span>`).join('')}
              </div>
            </div>
          ` : '<div style="font-size:0.82rem;color:var(--text-muted);">No owned Lunar cosmetics found.</div>'}
          ${emotes.length ? `
            <div>
              <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:6px;">Owned Emotes</div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;max-height:100px;overflow-y:auto;">
                ${emotes.slice(0, 40).map(e => `<span class="badge-tag">${esc(typeof e === 'string' ? e : (e.name || e.id || 'Emote'))}</span>`).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      `;
    } catch (err) {
      resultBox.innerHTML = `<div style="color:var(--danger);">${err.message}</div>`;
    }
  },

  async runBanCheck() {
    const ssid = document.getElementById('tool-ban-ssid').value.trim();
    if (!ssid) return Toasts.warning('Please enter an SSID');

    const resultBox = document.getElementById('tool-ban-result');
    resultBox.style.display = 'block';
    resultBox.innerHTML = App.waveDots('Checking account ban status...', 'sm');

    try {
      const res = await API.post('/api/tools/check-ban', { ssid });
      const r = res.result || {};
      const esc = (v) => AccountDetailView.escapeHtml(v ?? '');
      const isBanned = r.banned === true;
      const isUnbanned = r.banned === false;
      const badgeCls = isBanned ? 'danger' : (isUnbanned ? 'success' : 'warning');
      const statusText = isBanned ? 'Banned' : (isUnbanned ? 'Unbanned' : 'Unknown');
      resultBox.innerHTML = `
        <div style="padding:16px;background:var(--bg-card);border:1px solid var(--border-color);border-radius:var(--radius-md);display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <h4 style="font-size:0.9rem;margin:0;">Hypixel Ban Status</h4>
            <span class="badge-tag ${badgeCls}">${statusText}</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;font-size:0.82rem;">
            ${r.reason ? `<div><span style="color:var(--text-muted);">Reason:</span> <strong>${esc(r.reason)}</strong></div>` : ''}
            ${r.banId || r.id ? `<div><span style="color:var(--text-muted);">Ban ID:</span> <code>${esc(r.banId || r.id)}</code></div>` : ''}
            ${r.duration || r.remaining ? `<div><span style="color:var(--text-muted);">Duration:</span> <strong>${esc(r.duration || r.remaining)}</strong></div>` : ''}
          </div>
        </div>
      `;
    } catch (err) {
      resultBox.innerHTML = `<div style="color:var(--danger);">${err.message}</div>`;
    }
  },

  async runLockCheck() {
    const email = document.getElementById('tool-locked-email').value.trim();
    if (!email) return Toasts.warning('Please enter an email address');

    const resultBox = document.getElementById('tool-locked-result');
    resultBox.style.display = 'block';
    resultBox.innerHTML = App.waveDots('Inquiring Microsoft SAF API...', 'sm');

    try {
      const res = await API.post('/api/tools/check-locked', { email });
      const d = res.data;

      resultBox.innerHTML = `
        <div style="padding:18px;background:var(--bg-card);border:1px solid var(--border-color);border-radius:var(--radius-md);">
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;">
            <svg class="sc-ic" width="20" height="20" aria-hidden="true"><use href="/assets/icons/sprite.svg#${d.locked ? 'lock' : 'check-circle'}"/></svg>
            <h4 style="font-size:1rem;font-weight:700;">Account Lock Status: ${d.locked ? 'LOCKED / SUSPENDED' : 'CLEAN / ACTIVE'}</h4>
          </div>
          <div style="font-size:0.85rem;color:var(--text-muted);display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:10px;">
            <div>Suspended: <b>${d.locked ? 'Yes' : 'No'}</b></div>
            <div>Compromised: <b>${d.compromised ? 'Yes' : 'No'}</b></div>
            <div>Blocked: <b>${d.blocked ? 'Yes' : 'No'}</b></div>
            <div>2FA Enabled: <b>${d.tsvEnabled ? 'Yes' : 'No'}</b></div>
          </div>
          <div style="margin-top:10px;font-size:0.8rem;color:var(--text-dim);">
            Reason: ${d.reason || 'None reported'}
          </div>
        </div>
      `;
    } catch (err) {
      resultBox.innerHTML = `<div style="color:var(--danger);">${err.message}</div>`;
    }
  },

  async runRequestOTP() {
    const email = document.getElementById('tool-reqotp-email').value.trim();
    if (!email) return Toasts.warning('Please enter an email address');

    const resultBox = document.getElementById('tool-reqotp-result');
    resultBox.style.display = 'block';
    resultBox.innerHTML = App.waveDots('Triggering Microsoft OTP dispatch...', 'sm');

    try {
      const res = await API.post('/api/tools/request-otp', { email });
      if (res.requireProofSelection) {
        resultBox.innerHTML = `
          <div style="padding:16px;background:var(--bg-card);border:1px solid var(--border-color);border-radius:var(--radius-md);">
            <h4 style="font-size:0.9rem;margin-bottom:10px;">Select Security Proof Method:</h4>
            ${res.proofs.map(p => `
              <button class="btn btn-secondary btn-sm" style="margin-right:8px;margin-bottom:8px;" 
                      onclick="ToolsView.selectProofAndSend('${email}', '${p.id}')">
                ${p.display} (${p.type})
              </button>
            `).join('')}
          </div>
        `;
      } else if (res.success) {
        resultBox.innerHTML = `
          <div style="padding:14px;background:rgba(16,185,129,0.1);border:1px solid rgba(16,185,129,0.3);border-radius:var(--radius-md);color:#34d399;">
            <svg class="sc-ic" width="16" height="16" aria-hidden="true"><use href="/assets/icons/sprite.svg#check-circle"/></svg> OTP request dispatched successfully! Check inbox.
          </div>
        `;
      } else {
        resultBox.innerHTML = `<div style="color:var(--danger);">${res.error || 'Failed to dispatch OTP'}</div>`;
      }
    } catch (err) {
      resultBox.innerHTML = `<div style="color:var(--danger);">${err.message}</div>`;
    }
  },

  async selectProofAndSend(email, proofId) {
    try {
      const res = await API.post('/api/tools/request-otp', { email, securityProof: proofId });
      Toasts.success(res.message || 'OTP dispatched!');
      this.runRequestOTP();
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async loadQuarantine() {
    const container = document.getElementById('tool-quarantine-table-container');
    if (!container) return;

    try {
      const res = await API.get('/api/tools/quarantine');
      const list = res.quarantine || [];

      if (!list.length) {
        container.innerHTML = `
          <div style="text-align:center;padding:40px;color:var(--text-dim);">
            <svg class="sc-ic" width="32" height="32" aria-hidden="true"><use href="/assets/icons/sprite.svg#shield-check"/></svg>
            <p>No accounts currently in quarantine.</p>
          </div>
        `;
        return;
      }

      container.innerHTML = `
        <div class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>IGN / name</th>
                <th>UUID</th>
                <th class="num-col">Quarantined date</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${list.map(q => `
                <tr>
                  <td><b>${q.name || 'Unknown'}</b></td>
                  <td style="font-family:var(--font-mono);font-size:0.78rem;">${q.uuid || 'N/A'}</td>
                  <td class="num-col" style="font-size:0.75rem;color:var(--text-dim);">${new Date(parseInt(q.time, 10)).toLocaleString()}</td>
                  <td>
                    <button class="btn btn-danger btn-sm" onclick="ToolsView.removeQuarantine('${q.id}')">
                      Release
                    </button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    } catch (err) {
      container.innerHTML = `<div style="color:var(--danger);">${err.message}</div>`;
    }
  },

  openAddQuarantineModal() {
    const bodyHtml = `
      <div class="form-group">
        <label class="form-label">Minecraft Username</label>
        <input type="text" id="add-q-name" class="form-input" placeholder="Player username" />
      </div>
      <div class="form-group">
        <label class="form-label">Account UUID</label>
        <input type="text" id="add-q-uuid" class="form-input" placeholder="Minecraft UUID" />
      </div>
      <div class="form-group">
        <label class="form-label">Session SSID (Optional)</label>
        <input type="text" id="add-q-ssid" class="form-input" placeholder="Bearer token" />
      </div>
    `;

    Modal.open({
      title: 'Quarantine Minecraft Account',
      bodyHtml,
      footerHtml: `
        <button class="btn btn-secondary" onclick="Modal.close()">Cancel</button>
        <button class="btn btn-primary" onclick="ToolsView.submitAddQuarantine()">Quarantine</button>
      `
    });
  },

  async submitAddQuarantine() {
    const name = document.getElementById('add-q-name').value.trim();
    const uuid = document.getElementById('add-q-uuid').value.trim();
    const ssid = document.getElementById('add-q-ssid').value.trim();

    try {
      await API.post('/api/tools/quarantine', { name, uuid, ssid });
      Modal.close();
      Toasts.success('Account placed in quarantine vault');
      this.loadQuarantine();
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async removeQuarantine(id) {
    if (!confirm('Release account from quarantine?')) return;
    try {
      await API.delete(`/api/tools/quarantine/${id}`);
      Toasts.success('Quarantine removed');
      this.loadQuarantine();
    } catch (err) {
      Toasts.error(err.message);
    }
  },

  async runValueCalc() {
    const username = document.getElementById('val-username')?.value.trim() || '';
    const rank = document.getElementById('val-rank')?.value || 'None';
    const gifted = Number(document.getElementById('val-gifted')?.value || 0);
    const skyblockNetworthMillions = Number(document.getElementById('val-sb-nw')?.value || 0);
    const donutDays = Number(document.getElementById('val-donut-days')?.value || 0);
    const donutCoinsMillions = Number(document.getElementById('val-donut-coins')?.value || 0);
    const donutPlus = Boolean(document.getElementById('val-donut-plus')?.checked);
    const capes = Array.from(document.querySelectorAll('.val-cape-cb:checked')).map((el) => el.value);

    try {
      const res = await API.post('/api/tools/value', {
        username,
        rank,
        gifted,
        skyblockNetworthMillions,
        capes,
        donutDays,
        donutCoinsMillions,
        donutPlus
      });
      if (res.success && res.data) {
        const totalEl = document.getElementById('val-total-display');
        const listEl = document.getElementById('val-breakdown-list');
        if (totalEl) {
          totalEl.textContent = `$${Number(res.data.totalUsd).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        }
        if (listEl) {
          listEl.innerHTML = res.data.items.map((item) => `
            <div style="display:flex;justify-content:space-between;padding-bottom:6px;border-bottom:1px solid var(--border-subtle);">
              <span style="color:var(--text-muted);">${item.label}</span>
              <span style="font-family:var(--font-mono);font-weight:600;">$${Number(item.amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
          `).join('');
        }
      }
    } catch (_) {}
  },

  async runDonutStats() {
    const username = document.getElementById('tool-donut-username')?.value.trim();
    if (!username) return Toasts.warning('Please enter a Minecraft username');
    const out = document.getElementById('tool-donut-result');
    out.style.display = 'block';
    out.innerHTML = App.waveDots('Fetching DonutSMP stats...', 'sm');

    try {
      const res = await API.post('/api/tools/donut/stats', { username });
      const s = res.data.stats;
      out.innerHTML = `
        <div class="sc-stats-grid">
          <div class="sc-stat-box"><span class="sc-micro-label">BALANCE</span><div class="sc-stat-num is-accent">${OverviewView.formatCoins(s.money)}</div><span class="sc-stat-sub">${s.moneyMillions}M coins</span></div>
          <div class="sc-stat-box"><span class="sc-micro-label">PLAYTIME</span><div class="sc-stat-num">${s.playtimeDays}d</div><span class="sc-stat-sub">${s.playtimeHours}h total</span></div>
          <div class="sc-stat-box"><span class="sc-micro-label">SHARDS</span><div class="sc-stat-num">${Number(s.shards || 0).toLocaleString()}</div><span class="sc-stat-sub">Mobs: ${Number(s.mobsKilled || 0).toLocaleString()}</span></div>
          <div class="sc-stat-box"><span class="sc-micro-label">KILLS / DEATHS</span><div class="sc-stat-num">${s.kills} / ${s.deaths}</div><span class="sc-stat-sub">Broken: ${Number(s.brokenBlocks || 0).toLocaleString()}</span></div>
        </div>
      `;
    } catch (err) {
      out.innerHTML = `<div style="padding:14px;border-radius:10px;background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.3);color:#f87171;">${AccountDetailView.escapeHtml(err.message)}</div>`;
    }
  },

  async runAppeal() {
    const ssid = document.getElementById('tool-appeal-ssid')?.value.trim();
    if (!ssid) return Toasts.warning('Please enter an SSID token');
    const out = document.getElementById('tool-appeal-result');
    const btn = document.getElementById('btn-run-appeal');
    out.style.display = 'block';
    out.innerHTML = App.waveDots('Checking Hypixel ban & submitting appeal…', 'sm');
    if (btn) btn.disabled = true;

    try {
      const res = await API.post('/api/tools/appeal', { ssid });
      const d = res.data || {};
      out.innerHTML = `
        <div style="padding:16px;border-radius:12px;background:var(--bg-subtle);border:1px solid var(--border-color);">
          <div style="font-weight:700;color:var(--primary-blush);margin-bottom:6px;">${AccountDetailView.escapeHtml(d.title || 'Appeal Status')}</div>
          <p style="font-size:0.86rem;color:var(--text-main);margin-bottom:8px;">${AccountDetailView.escapeHtml(d.description || '')}</p>
          ${Array.isArray(d.fields) && d.fields.length ? `
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-top:10px;">
              ${d.fields.map(f => `
                <div style="padding:8px 10px;border-radius:8px;background:var(--bg-input);border:1px solid var(--border-subtle);">
                  <div style="font-size:0.72rem;color:var(--text-dim);">${AccountDetailView.escapeHtml(f.name || '')}</div>
                  <div style="font-size:0.82rem;font-family:var(--font-mono);color:var(--text-main);">${AccountDetailView.escapeHtml(f.value || '')}</div>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>
      `;
    } catch (err) {
      out.innerHTML = `<div style="padding:14px;border-radius:10px;background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.3);color:#f87171;">${AccountDetailView.escapeHtml(err.message)}</div>`;
    } finally {
      if (btn) btn.disabled = false;
    }
  }
};

window.ToolsView = ToolsView;
