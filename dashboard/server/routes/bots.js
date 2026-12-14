const express = require('express');
const router = express.Router();
const { query, get, run, getDefaultDomain, getConfig, queueBotSync, logBotAudit } = require('../db');

const botProfileCache = new Map();

async function fetchBotDiscordProfile(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const cached = botProfileCache.get(token);
  if (cached && Date.now() - cached.ts < 60000) return cached.profile;
  try {
    const resp = await fetch('https://discord.com/api/v10/users/@me', {
      headers: { Authorization: `Bot ${token.trim()}` }
    });
    if (!resp.ok) return null;
    const u = await resp.json();
    const avatarUrl = u.avatar
      ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.${u.avatar.startsWith('a_') ? 'gif' : 'png'}?size=128`
      : `https://cdn.discordapp.com/embed/avatars/${Number(BigInt(u.id || '0') >> 22n) % 6}.png`;
    const profile = { id: u.id, username: u.username || u.global_name || 'Bot', avatarUrl };
    botProfileCache.set(token, { profile, ts: Date.now() });
    return profile;
  } catch {
    return null;
  }
}

function parseExtra(raw) {
  try { return raw ? JSON.parse(raw) : {}; } catch { return {}; }
}

// List bots
router.get('/', async (req, res) => {
  try {
    const userId = req.user.id;
    const isAdmin = req.user.isAdmin;
    const { scope = 'user' } = req.query;

    const rawBots = query(
      isAdmin && scope === 'all'
        ? 'SELECT id, botnumber, lastsavedname, server_id, user_id, prefix, domain, activity, verification_type, token, extra_settings FROM autosecure ORDER BY id ASC'
        : 'SELECT id, botnumber, lastsavedname, server_id, user_id, prefix, domain, activity, verification_type, token, extra_settings FROM autosecure WHERE user_id = ? ORDER BY id ASC',
      isAdmin && scope === 'all' ? [] : [userId]
    );

    const bots = await Promise.all(rawBots.map(async (b) => {
      const extra = parseExtra(b.extra_settings);
      const prof = await fetchBotDiscordProfile(b.token);
      if (prof?.username && prof.username !== b.lastsavedname) {
        try { run('UPDATE autosecure SET lastsavedname = ? WHERE id = ?', [prof.username, b.id]); } catch (_) {}
      }
      const warnings = [];
      if (!b.token || !prof) warnings.push('Token offline/invalid');
      if (!b.server_id) warnings.push('No server ID');
      if (!extra.intent_members) warnings.push('Members intent off');
      return {
        id: b.id,
        botnumber: b.botnumber,
        lastsavedname: prof?.username || b.lastsavedname,
        avatarUrl: prof?.avatarUrl || '',
        isRunning: extra.is_running !== false,
        warnings,
        server_id: b.server_id,
        guildName: extra._guild_meta?.guildName || '',
        guildIcon: extra._guild_meta?.guildIcon || '',
        user_id: b.user_id,
        prefix: b.prefix,
        domain: b.domain,
        activity: b.activity,
        verification_type: b.verification_type
      };
    }));

    // Slots info
    const slotsRow = get('SELECT slots FROM slots WHERE user_id = ?', [userId]);
    const maxSlots = slotsRow?.slots || 1;

    res.json({
      success: true,
      data: {
        bots,
        usedSlots: bots.length,
        maxSlots,
        defaultDomain: getDefaultDomain()
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Add new bot
router.post('/', async (req, res) => {
  try {
    const userId = req.user.id;
    const defaultDomain = getDefaultDomain();
    const { token, prefix = 'cat', domain = defaultDomain, server_id = '', activity = '' } = req.body;

    const trimmedToken = String(token || '').trim();
    if (!trimmedToken) {
      return res.status(400).json({ success: false, error: 'Bot token is required' });
    }
    if (trimmedToken.split('.').length !== 3 || trimmedToken.length < 40) {
      return res.status(400).json({ success: false, error: 'Invalid Discord bot token format.' });
    }

    const prof = await fetchBotDiscordProfile(trimmedToken);
    if (!prof || !prof.id) {
      return res.status(400).json({ success: false, error: 'Invalid Discord bot token — Discord rejected authentication.' });
    }

    const duplicate = get('SELECT id FROM autosecure WHERE token = ? LIMIT 1', [trimmedToken]);
    if (duplicate) {
      return res.status(400).json({ success: false, error: 'This bot token is already added.' });
    }

    // Check user slots
    const slotsRow = get('SELECT slots FROM slots WHERE user_id = ?', [userId]);
    const maxSlots = slotsRow?.slots || 1;
    const currentBots = get('SELECT COUNT(*) as count FROM autosecure WHERE user_id = ?', [userId])?.count || 0;

    if (currentBots >= maxSlots && !req.user.isAdmin) {
      return res.status(400).json({
        success: false,
        error: `Slot limit reached (${currentBots}/${maxSlots}). Contact administrator to upgrade bot slots.`
      });
    }

    const nextBotNumber = currentBots + 1;
    const nowEpoch = Math.floor(Date.now() / 1000);

    run(
      `INSERT INTO autosecure (
        botnumber, user_id, lastsavedname, token, prefix, domain, server_id, activity, creationdate
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [nextBotNumber, userId, prof.username || '', trimmedToken, prefix.trim(), domain.trim(), server_id.trim(), activity.trim(), nowEpoch]
    );

    queueBotSync('start_bot', userId, nextBotNumber);
    res.json({ success: true, message: `Bot "${prof.username}" (#${nextBotNumber}) added and queued to start!` });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update bot activity
router.put('/:id/activity', (req, res) => {
  try {
    const { id } = req.params;
    const { activity } = req.body;

    const bot = get('SELECT * FROM autosecure WHERE id = ?', [id]);
    if (!bot) return res.status(404).json({ success: false, error: 'Bot not found' });

    if (!req.user.isAdmin && bot.user_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Unauthorized to edit this bot' });
    }

    run('UPDATE autosecure SET activity = ? WHERE id = ?', [activity || '', id]);
    queueBotSync('update_activity', bot.user_id, bot.botnumber || 1, { activity: activity || '' });
    res.json({ success: true, message: 'Bot activity updated and synced' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Delete bot
router.delete('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const bot = get('SELECT * FROM autosecure WHERE id = ?', [id]);
    if (!bot) return res.status(404).json({ success: false, error: 'Bot not found' });

    if (!req.user.isAdmin && bot.user_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Unauthorized to delete this bot' });
    }

    run('DELETE FROM autosecure WHERE id = ?', [id]);
    queueBotSync('stop_bot', bot.user_id, bot.botnumber || 1);
    res.json({ success: true, message: 'Bot deleted and stopped' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stop bot on the running bot engine
router.post('/:id/stop', (req, res) => {
  try {
    const { id } = req.params;
    const bot = get('SELECT * FROM autosecure WHERE id = ?', [id]);
    if (!bot) return res.status(404).json({ success: false, error: 'Bot not found' });
    if (!req.user.isAdmin && bot.user_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }
    const extra = parseExtra(bot.extra_settings);
    extra.is_running = false;
    extra._online = false;
    run('UPDATE autosecure SET extra_settings = ? WHERE id = ?', [JSON.stringify(extra), id]);
    queueBotSync('stop_bot', bot.user_id, bot.botnumber || 1);
    logBotAudit(bot.user_id, bot.botnumber || 1, 'bot_stopped', req.user.id, `Stopped Bot #${bot.botnumber || 1}`);
    res.json({ success: true, isRunning: false, message: `Bot #${bot.botnumber || 1} stopped` });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Start bot on the running bot engine
router.post('/:id/start', (req, res) => {
  try {
    const { id } = req.params;
    const bot = get('SELECT * FROM autosecure WHERE id = ?', [id]);
    if (!bot) return res.status(404).json({ success: false, error: 'Bot not found' });
    if (!req.user.isAdmin && bot.user_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }
    const extra = parseExtra(bot.extra_settings);
    extra.is_running = true;
    run('UPDATE autosecure SET extra_settings = ? WHERE id = ?', [JSON.stringify(extra), id]);
    queueBotSync('start_bot', bot.user_id, bot.botnumber || 1);
    logBotAudit(bot.user_id, bot.botnumber || 1, 'bot_started', req.user.id, `Started Bot #${bot.botnumber || 1}`);
    res.json({ success: true, isRunning: true, message: `Bot #${bot.botnumber || 1} starting` });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Refresh live Discord channels & roles for a bot's server
router.post('/:id/refresh-guild', async (req, res) => {
  try {
    const bot = get('SELECT * FROM autosecure WHERE id = ?', [req.params.id]);
    if (!bot) return res.status(404).json({ success: false, error: 'Bot not found' });
    if (!req.user.isAdmin && bot.user_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }
    if (!bot.token) {
      return res.status(400).json({ success: false, error: 'Bot token is not configured' });
    }

    const token = bot.token.trim();
    let guildId = String(req.body?.serverId || bot.server_id || '').trim();
    if (!guildId) {
      const gResp = await fetch('https://discord.com/api/v10/users/@me/guilds', {
        headers: { Authorization: `Bot ${token}` }
      });
      if (gResp.ok) {
        const guilds = await gResp.json();
        if (Array.isArray(guilds) && guilds[0]?.id) guildId = guilds[0].id;
      }
    }
    if (!guildId) {
      return res.status(400).json({ success: false, error: 'Set a Primary Server ID first.' });
    }

    const [guildResp, chResp, roleResp] = await Promise.all([
      fetch(`https://discord.com/api/v10/guilds/${guildId}?with_counts=true`, { headers: { Authorization: `Bot ${token}` } }).catch(() => null),
      fetch(`https://discord.com/api/v10/guilds/${guildId}/channels`, { headers: { Authorization: `Bot ${token}` } }),
      fetch(`https://discord.com/api/v10/guilds/${guildId}/roles`, { headers: { Authorization: `Bot ${token}` } })
    ]);

    if (!chResp.ok || !roleResp.ok) {
      queueBotSync('sync_guild_meta', bot.user_id, bot.botnumber || 1);
      return res.status(400).json({ success: false, error: 'Could not fetch guild channels/roles (verify bot is in the server).' });
    }

    const rawGuild = guildResp && guildResp.ok ? await guildResp.json().catch(() => null) : null;
    const rawChannels = await chResp.json();
    const rawRoles = await roleResp.json();
    const channels = (Array.isArray(rawChannels) ? rawChannels : [])
      .filter(c => [0, 2, 5].includes(c.type))
      .sort((a, b) => (a.position || 0) - (b.position || 0))
      .slice(0, 120)
      .map(c => ({ id: c.id, name: c.name, type: c.type }));
    const roles = (Array.isArray(rawRoles) ? rawRoles : [])
      .filter(r => r.id !== guildId && !r.managed)
      .sort((a, b) => (b.position || 0) - (a.position || 0))
      .slice(0, 120)
      .map(r => ({ id: r.id, name: r.name }));

    const extra = parseExtra(bot.extra_settings);
    const prevMeta = extra._guild_meta || {};
    const guildIcon = rawGuild?.icon
      ? `https://cdn.discordapp.com/icons/${guildId}/${rawGuild.icon}.${rawGuild.icon.startsWith('a_') ? 'gif' : 'png'}?size=128`
      : (prevMeta.guildIcon || null);
    const guildBanner = rawGuild?.banner
      ? `https://cdn.discordapp.com/banners/${guildId}/${rawGuild.banner}.${rawGuild.banner.startsWith('a_') ? 'gif' : 'png'}?size=512`
      : (prevMeta.guildBanner || null);

    extra._guild_meta = {
      guildId,
      guildName: rawGuild?.name || prevMeta.guildName || `Server ${guildId}`,
      guildIcon,
      guildBanner,
      memberCount: Number(rawGuild?.approximate_member_count ?? prevMeta.memberCount ?? 0) || 0,
      boostCount: Number(rawGuild?.premium_subscription_count ?? prevMeta.boostCount ?? 0) || 0,
      channels,
      roles,
      updatedAt: Date.now()
    };
    run('UPDATE autosecure SET extra_settings = ? WHERE id = ?', [JSON.stringify(extra), bot.id]);

    res.json({ success: true, guildMeta: extra._guild_meta, message: `Loaded ${channels.length} channel(s) and ${roles.length} role(s)` });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Sync slash commands on the running bot
router.post('/:id/sync-commands', (req, res) => {
  try {
    const { id } = req.params;
    const bot = get('SELECT * FROM autosecure WHERE id = ?', [id]);
    if (!bot) return res.status(404).json({ success: false, error: 'Bot not found' });
    if (!req.user.isAdmin && bot.user_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }
    queueBotSync('sync_commands', bot.user_id, bot.botnumber || 1);
    res.json({ success: true, message: `Slash command sync queued for Bot #${bot.botnumber || 1}` });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Send verification embed to configured channel
router.post('/:id/send-verify', (req, res) => {
  try {
    const { id } = req.params;
    const bot = get('SELECT * FROM autosecure WHERE id = ?', [id]);
    if (!bot) return res.status(404).json({ success: false, error: 'Bot not found' });
    if (!req.user.isAdmin && bot.user_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }
    const channelId = String(req.body?.channelId || bot.notification_channel || '').trim();
    if (!channelId) {
      return res.status(400).json({ success: false, error: 'Set a Verify / Notification channel ID first.' });
    }
    queueBotSync('send_verify', bot.user_id, bot.botnumber || 1, { channelId });
    res.json({ success: true, message: `Verification embed dispatch queued to #${channelId}` });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get live claim leaderboard stats for this bot
router.get('/:id/claim-leaderboard', async (req, res) => {
  try {
    const { id } = req.params;
    const bot = get('SELECT * FROM autosecure WHERE id = ?', [id]);
    if (!bot) return res.status(404).json({ success: false, error: 'Bot not found' });
    if (!req.user.isAdmin && bot.user_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }
    const { getClaimLeaderboardStats } = require('../../../autosecure/utils/bot/claimLeaderboard');
    const queryFn = async (sql, params = []) => all(sql, params);
    const stats = await getClaimLeaderboardStats(queryFn, bot.user_id, 10);
    const resolveUser = async (uid) => {
      if (!bot.token || !/^\d{17,20}$/.test(String(uid || ''))) return null;
      try {
        const r = await fetch(`https://discord.com/api/v10/users/${encodeURIComponent(uid)}`, {
          headers: { Authorization: `Bot ${bot.token.trim()}` }
        });
        if (!r.ok) return null;
        const u = await r.json();
        return {
          username: u.username,
          displayName: u.global_name || u.username,
          avatarUrl: u.avatar ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=64` : ''
        };
      } catch (_) { return null; }
    };
    const uniqueIds = [...new Set([...(stats.mostClaims || []), ...(stats.mostValued || [])].map(r => r.claimer_id))];
    const profileMap = {};
    await Promise.all(uniqueIds.map(async (uid) => { profileMap[uid] = await resolveUser(uid); }));
    const enrichRows = (rows) => (rows || []).map(r => ({ ...r, ...(profileMap[r.claimer_id] || {}) }));
    res.json({
      success: true,
      totalClaims: stats.totalClaims,
      totalValue: stats.totalValue,
      mostClaims: enrichRows(stats.mostClaims),
      mostValued: enrichRows(stats.mostValued)
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Post claim leaderboard embed to configured or specified channel(s)
router.post('/:id/post-claim-leaderboard', (req, res) => {
  try {
    const { id } = req.params;
    const bot = get('SELECT * FROM autosecure WHERE id = ?', [id]);
    if (!bot) return res.status(404).json({ success: false, error: 'Bot not found' });
    if (!req.user.isAdmin && bot.user_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }
    let ex = {};
    try { ex = bot.extra_settings ? JSON.parse(bot.extra_settings) : {}; } catch (_) {}
    const rawInput = String(req.body?.channelIds || req.body?.channelId || ex.claim_leaderboard_channels || bot.users_channel || bot.notification_channel || '').trim();
    const channelIds = rawInput.split(',').map((s) => s.split('|')[0].trim()).filter(Boolean);
    if (!channelIds.length) {
      return res.status(400).json({ success: false, error: 'Set Claim leaderboard channels (or Claims channel) first.' });
    }
    queueBotSync('post_claim_leaderboard', bot.user_id, bot.botnumber || 1, { channelIds });
    res.json({ success: true, message: `Claim leaderboard queued to ${channelIds.length} channel(s)` });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Apply server template (autosetup)
router.post('/:id/apply-template', (req, res) => {
  try {
    const { id } = req.params;
    const bot = get('SELECT * FROM autosecure WHERE id = ?', [id]);
    if (!bot) return res.status(404).json({ success: false, error: 'Bot not found' });
    if (!req.user.isAdmin && bot.user_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }
    const { templateId = 'bare_logs', gamePreset = 'bedwars', keepChannels = '', keepRoles = '', serverId = '' } = req.body || {};
    const targetGuild = String(serverId || bot.server_id || '').trim();
    if (!targetGuild) {
      return res.status(400).json({ success: false, error: 'Primary Server ID is required before applying a template.' });
    }

    let extra = {};
    try { extra = bot.extra_settings ? JSON.parse(bot.extra_settings) : {}; } catch (_) {}
    extra.last_template = { templateId, gamePreset, appliedAt: Date.now() };
    run('UPDATE autosecure SET extra_settings = ?, server_id = ? WHERE id = ?', [JSON.stringify(extra), targetGuild, id]);

    queueBotSync('apply_template', bot.user_id, bot.botnumber || 1, {
      serverId: targetGuild,
      templateId,
      gamePreset,
      keepChannels: String(keepChannels || ''),
      keepRoles: String(keepRoles || '')
    });
    res.json({ success: true, message: `Template "${templateId}" (${gamePreset}) queued for server ${targetGuild}` });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Import bot config JSON
router.post('/:id/import-config', (req, res) => {
  try {
    const { id } = req.params;
    const bot = get('SELECT * FROM autosecure WHERE id = ?', [id]);
    if (!bot) return res.status(404).json({ success: false, error: 'Bot not found' });
    if (!req.user.isAdmin && bot.user_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }
    const incoming = req.body?.config || req.body || {};
    if (!incoming || typeof incoming !== 'object') {
      return res.status(400).json({ success: false, error: 'Invalid JSON configuration object' });
    }
    const allowedBool = [
      'auto_secure', 'changeprimary', 'change_ign', 'multiplayer', 'oauthapps',
      'removedevices', 'changegamertag', 'signout', 'autoquarantine', 'checkban',
      'claiming', 'changedob', 'changename', 'changepfp', 'changelanguage',
      'secureifnomc', 'addzyger', 'subscribemail', 'validateusername', 'exploit', 'blacklistemails'
    ];
    const allowedStr = [
      'prefix', 'activity', 'server_id', 'domain', 'aftersecure', 'ping', 'dob',
      'name', 'pfp', 'language', 'webhook', 'verifymsg', 'oauth_link',
      'logs_channel', 'notification_channel', 'hits_channel', 'users_channel',
      'high_value_channel', 'claim_role'
    ];
    const sets = [];
    const params = [];
    for (const c of allowedBool) {
      if (c in incoming) { sets.push(`${c} = ?`); params.push(incoming[c] ? 1 : 0); }
    }
    for (const c of allowedStr) {
      if (c in incoming) { sets.push(`${c} = ?`); params.push(String(incoming[c] ?? '').trim()); }
    }
    if (incoming.extra && typeof incoming.extra === 'object') {
      sets.push('extra_settings = ?');
      params.push(JSON.stringify(incoming.extra));
    }
    if (!sets.length) {
      return res.status(400).json({ success: false, error: 'No recognized settings fields in imported JSON' });
    }
    params.push(id);
    run(`UPDATE autosecure SET ${sets.join(', ')} WHERE id = ?`, params);
    queueBotSync('reload_config', bot.user_id, bot.botnumber || 1);
    res.json({ success: true, message: 'Configuration imported and synced to bot' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Restart bot on the running bot engine
router.post('/:id/restart', (req, res) => {
  try {
    const { id } = req.params;
    const bot = get('SELECT * FROM autosecure WHERE id = ?', [id]);
    if (!bot) return res.status(404).json({ success: false, error: 'Bot not found' });

    if (!req.user.isAdmin && bot.user_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Unauthorized to restart this bot' });
    }

    const extra = parseExtra(bot.extra_settings);
    extra.is_running = true;
    run('UPDATE autosecure SET extra_settings = ? WHERE id = ?', [JSON.stringify(extra), id]);
    queueBotSync('restart_bot', bot.user_id, bot.botnumber || 1);
    logBotAudit(bot.user_id, bot.botnumber || 1, 'bot_restarted', req.user.id, `Restarted Bot #${bot.botnumber || 1}`);
    res.json({ success: true, isRunning: true, message: `Restarting Bot #${bot.botnumber || 1}` });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Export bot config
router.get('/:id/config', (req, res) => {
  try {
    const { id } = req.params;
    const bot = get('SELECT * FROM autosecure WHERE id = ?', [id]);
    if (!bot) return res.status(404).json({ success: false, error: 'Bot not found' });

    if (!req.user.isAdmin && bot.user_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }

    // Mask sensitive token
    const safeBot = {
      ...bot,
      token: bot.token ? `${bot.token.substring(0, 10)}...` : ''
    };

    res.json({ success: true, config: safeBot });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get full Discord-/bots-equivalent settings & blacklists for a specific bot
router.get('/:id/settings', async (req, res) => {
  try {
    const { id } = req.params;
    const bot = get('SELECT * FROM autosecure WHERE id = ?', [id]);
    if (!bot) return res.status(404).json({ success: false, error: 'Bot not found' });
    if (!req.user.isAdmin && bot.user_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }

    const botNum = bot.botnumber || 1;
    const rawBlacklistedUsers = query(
      'SELECT id, user_id FROM blacklisted WHERE client_id = ? AND (botnumber = ? OR botnumber IS NULL)',
      [bot.user_id, botNum]
    );
    const blacklistedUsers = await Promise.all(rawBlacklistedUsers.map(async (u) => {
      if (!bot.token || !/^\d{17,20}$/.test(String(u.user_id || ''))) return u;
      try {
        const r = await fetch(`https://discord.com/api/v10/users/${encodeURIComponent(u.user_id)}`, {
          headers: { Authorization: `Bot ${bot.token.trim()}` }
        });
        if (!r.ok) return u;
        const du = await r.json();
        return {
          ...u,
          username: du.username,
          displayName: du.global_name || du.username,
          avatarUrl: du.avatar ? `https://cdn.discordapp.com/avatars/${du.id}/${du.avatar}.png?size=64` : ''
        };
      } catch (_) { return u; }
    }));
    const blacklistedEmails = query(
      'SELECT id, email FROM blacklistedemails WHERE client_id = ? AND (botnumber = ? OR botnumber IS NULL)',
      [bot.user_id, botNum]
    );
    const claimUsers = query(
      'SELECT id, child, addedby, claiming FROM users WHERE user_id = ? AND (botnumber = ? OR botnumber IS NULL)',
      [bot.user_id, botNum]
    );

    const cfg = getConfig() || {};
    let clientId = '';
    try {
      if (bot.token && bot.token.includes('.')) {
        const decoded = Buffer.from(bot.token.split('.')[0], 'base64').toString('utf8');
        if (/^\d{17,20}$/.test(decoded)) clientId = decoded;
      }
    } catch (_) {}

    const extra = parseExtra(bot.extra_settings);
    const prof = await fetchBotDiscordProfile(bot.token);

    const safeBot = {
      ...bot,
      lastsavedname: prof?.username || bot.lastsavedname,
      avatarUrl: prof?.avatarUrl || '',
      isRunning: extra.is_running !== false,
      token: bot.token ? `${bot.token.slice(0, 8)}...${bot.token.slice(-4)}` : '',
      hasToken: Boolean(bot.token),
      clientId: prof?.id || clientId,
      extra
    };

    res.json({
      success: true,
      data: {
        bot: safeBot,
        blacklistedUsers,
        blacklistedEmails,
        claimUsers,
        availableDomains: Array.isArray(cfg.domains) ? cfg.domains : [getDefaultDomain()].filter(Boolean)
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update bot settings (Identity, Autosecure modules/profile, Phisher/channels) and sync to running bot
router.put('/:id/settings', async (req, res) => {
  try {
    const { id } = req.params;
    const bot = get('SELECT * FROM autosecure WHERE id = ?', [id]);
    if (!bot) return res.status(404).json({ success: false, error: 'Bot not found' });
    if (!req.user.isAdmin && bot.user_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }

    const body = req.body || {};
    const boolCols = [
      'auto_secure', 'changeprimary', 'change_ign', 'multiplayer', 'oauthapps',
      'removedevices', 'changegamertag', 'signout', 'autoquarantine', 'checkban',
      'claiming', 'changedob', 'changename', 'changepfp', 'changelanguage',
      'secureifnomc', 'addzyger', 'subscribemail', 'validateusername', 'exploit',
      'blacklistemails'
    ];
    const strCols = [
      'prefix', 'activity', 'server_id', 'postserver', 'domain', 'aftersecure',
      'ping', 'dob', 'name', 'pfp', 'language', 'webhook', 'verifymsg', 'oauth_link',
      'logs_channel', 'notification_channel', 'hits_channel', 'users_channel',
      'high_value_channel', 'claim_role'
    ];
    const intCols = ['verification_type', 'high_value_threshold'];

    const sets = [];
    const params = [];

    for (const col of boolCols) {
      if (Object.prototype.hasOwnProperty.call(body, col)) {
        sets.push(`${col} = ?`);
        params.push(body[col] ? 1 : 0);
      }
    }
    for (const col of strCols) {
      if (Object.prototype.hasOwnProperty.call(body, col)) {
        sets.push(`${col} = ?`);
        params.push(String(body[col] ?? '').trim());
      }
    }
    for (const col of intCols) {
      if (Object.prototype.hasOwnProperty.call(body, col)) {
        sets.push(`${col} = ?`);
        params.push(parseInt(body[col], 10) || 0);
      }
    }

    let tokenChanged = false;
    if (typeof body.token === 'string' && body.token.trim() && !body.token.includes('...')) {
      const nextToken = body.token.trim();
      if (nextToken.split('.').length !== 3 || nextToken.length < 40) {
        return res.status(400).json({ success: false, error: 'Invalid Discord bot token format.' });
      }
      const prof = await fetchBotDiscordProfile(nextToken);
      if (!prof || !prof.id) {
        return res.status(400).json({ success: false, error: 'Invalid Discord bot token — Discord rejected authentication.' });
      }
      sets.push('token = ?');
      params.push(nextToken);
      sets.push('lastsavedname = ?');
      params.push(prof.username || '');
      tokenChanged = true;
    }

    if (body.extra && typeof body.extra === 'object') {
      let curExtra = {};
      try { curExtra = bot.extra_settings ? JSON.parse(bot.extra_settings) : {}; } catch (_) {}
      const mergedExtra = { ...curExtra, ...body.extra };
      sets.push('extra_settings = ?');
      params.push(JSON.stringify(mergedExtra));
    }

    if (!sets.length) {
      return res.status(400).json({ success: false, error: 'No valid settings fields provided' });
    }

    params.push(id);
    run(`UPDATE autosecure SET ${sets.join(', ')} WHERE id = ?`, params);

    const botNum = bot.botnumber || 1;
    logBotAudit(bot.user_id, botNum, tokenChanged ? 'token_updated' : 'settings_updated', req.user.id, `Updated ${sets.length} field(s)`);
    if (tokenChanged) {
      queueBotSync('restart_bot', bot.user_id, botNum);
    } else {
      if (Object.prototype.hasOwnProperty.call(body, 'activity')) {
        queueBotSync('update_activity', bot.user_id, botNum, { activity: String(body.activity || '') });
      }
      queueBotSync('reload_config', bot.user_id, botNum);
    }

    res.json({ success: true, message: tokenChanged ? 'Settings saved and bot restarting with new token' : 'Bot settings saved and synced to live bot' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Blacklisted Users for a bot
router.post('/:id/blacklist/users', (req, res) => {
  try {
    const bot = get('SELECT * FROM autosecure WHERE id = ?', [req.params.id]);
    if (!bot) return res.status(404).json({ success: false, error: 'Bot not found' });
    if (!req.user.isAdmin && bot.user_id !== req.user.id) return res.status(403).json({ success: false, error: 'Unauthorized' });

    const targetId = String(req.body?.userId || '').trim();
    if (!targetId) return res.status(400).json({ success: false, error: 'Discord User ID is required' });

    const botNum = bot.botnumber || 1;
    const exists = get('SELECT id FROM blacklisted WHERE client_id = ? AND botnumber = ? AND user_id = ?', [bot.user_id, botNum, targetId]);
    if (!exists) {
      run('INSERT INTO blacklisted (botnumber, client_id, user_id) VALUES (?, ?, ?)', [botNum, bot.user_id, targetId]);
      queueBotSync('reload_config', bot.user_id, botNum);
    }
    res.json({ success: true, message: 'User added to bot blacklist' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/:id/blacklist/users/:targetId', (req, res) => {
  try {
    const bot = get('SELECT * FROM autosecure WHERE id = ?', [req.params.id]);
    if (!bot) return res.status(404).json({ success: false, error: 'Bot not found' });
    if (!req.user.isAdmin && bot.user_id !== req.user.id) return res.status(403).json({ success: false, error: 'Unauthorized' });

    const botNum = bot.botnumber || 1;
    run('DELETE FROM blacklisted WHERE client_id = ? AND (botnumber = ? OR botnumber IS NULL) AND user_id = ?', [bot.user_id, botNum, req.params.targetId]);
    queueBotSync('reload_config', bot.user_id, botNum);
    res.json({ success: true, message: 'User removed from bot blacklist' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Blacklisted Emails for a bot
router.post('/:id/blacklist/emails', (req, res) => {
  try {
    const bot = get('SELECT * FROM autosecure WHERE id = ?', [req.params.id]);
    if (!bot) return res.status(404).json({ success: false, error: 'Bot not found' });
    if (!req.user.isAdmin && bot.user_id !== req.user.id) return res.status(403).json({ success: false, error: 'Unauthorized' });

    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email) return res.status(400).json({ success: false, error: 'Email is required' });

    const botNum = bot.botnumber || 1;
    const exists = get('SELECT id FROM blacklistedemails WHERE client_id = ? AND botnumber = ? AND LOWER(email) = ?', [bot.user_id, botNum, email]);
    if (!exists) {
      run('INSERT INTO blacklistedemails (botnumber, client_id, email) VALUES (?, ?, ?)', [botNum, bot.user_id, email]);
      queueBotSync('reload_config', bot.user_id, botNum);
    }
    res.json({ success: true, message: 'Email added to bot blacklist' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/:id/blacklist/emails', (req, res) => {
  try {
    const bot = get('SELECT * FROM autosecure WHERE id = ?', [req.params.id]);
    if (!bot) return res.status(404).json({ success: false, error: 'Bot not found' });
    if (!req.user.isAdmin && bot.user_id !== req.user.id) return res.status(403).json({ success: false, error: 'Unauthorized' });

    const email = String(req.body?.email || req.query?.email || '').trim().toLowerCase();
    const botNum = bot.botnumber || 1;
    run('DELETE FROM blacklistedemails WHERE client_id = ? AND (botnumber = ? OR botnumber IS NULL) AND LOWER(email) = ?', [bot.user_id, botNum, email]);
    queueBotSync('reload_config', bot.user_id, botNum);
    res.json({ success: true, message: 'Email removed from bot blacklist' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Bulk fleet actions (restart_all | sync_all)
router.post('/fleet/action', (req, res) => {
  try {
    const action = String(req.body?.action || '').trim();
    if (!['restart_all', 'sync_all'].includes(action)) {
      return res.status(400).json({ success: false, error: 'Invalid fleet action' });
    }
    const bots = query('SELECT id, user_id, botnumber FROM autosecure WHERE user_id = ?', [req.user.id]);
    const syncEvent = action === 'restart_all' ? 'restart_bot' : 'reload_config';
    for (const b of bots) {
      queueBotSync(syncEvent, b.user_id, b.botnumber || 1);
      logBotAudit(b.user_id, b.botnumber || 1, `fleet_${action}`, req.user.id, `Bulk fleet ${action}`);
    }
    res.json({ success: true, count: bots.length, message: `${action === 'restart_all' ? 'Restart' : 'Sync'} queued for ${bots.length} bot(s)` });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Real-time SSE stream for bot status & audit updates
router.get('/events/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendSnapshot = () => {
    try {
      const bots = query(
        req.user.isAdmin
          ? 'SELECT id, botnumber, user_id, lastsavedname, extra_settings FROM autosecure ORDER BY id ASC'
          : 'SELECT id, botnumber, user_id, lastsavedname, extra_settings FROM autosecure WHERE user_id = ? ORDER BY id ASC',
        req.user.isAdmin ? [] : [req.user.id]
      );
      const payload = bots.map(b => {
        const ex = parseExtra(b.extra_settings);
        const unclaimedRow = get('SELECT COUNT(*) AS cnt FROM unclaimed WHERE user_id = ?', [b.user_id]);
        return {
          id: b.id,
          botnumber: b.botnumber,
          online: ex._online === true,
          unclaimed: Number(unclaimedRow?.cnt || 0)
        };
      });
      res.write(`event: snapshot\ndata: ${JSON.stringify({ bots: payload, ts: Date.now() })}\n\n`);
    } catch (_) {}
  };

  sendSnapshot();
  const timer = setInterval(sendSnapshot, 5000);
  req.on('close', () => clearInterval(timer));
});

// Per-bot audit log & recent claims
router.get('/:id/audit', (req, res) => {
  try {
    const bot = get('SELECT * FROM autosecure WHERE id = ?', [req.params.id]);
    if (!bot) return res.status(404).json({ success: false, error: 'Bot not found' });
    if (!req.user.isAdmin && bot.user_id !== req.user.id) return res.status(403).json({ success: false, error: 'Unauthorized' });

    const logs = query(
      'SELECT id, action, actor_id, details, created_at FROM bot_audit_logs WHERE bot_user_id = ? ORDER BY created_at DESC LIMIT 50',
      [bot.user_id]
    );
    const claims = query(
      'SELECT id, claimer_id, username, claim_mode, claimed_at FROM claim_logs WHERE bot_user_id = ? ORDER BY claimed_at DESC LIMIT 20',
      [bot.user_id]
    );
    res.json({ success: true, logs, claims });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Export bot config JSON (without token)
router.get('/:id/export', (req, res) => {
  try {
    const bot = get('SELECT * FROM autosecure WHERE id = ?', [req.params.id]);
    if (!bot) return res.status(404).json({ success: false, error: 'Bot not found' });
    if (!req.user.isAdmin && bot.user_id !== req.user.id) return res.status(403).json({ success: false, error: 'Unauthorized' });

    const exportData = {
      auto_secure: bot.auto_secure,
      addzyger: bot.addzyger,
      signout: bot.signout,
      exploit: bot.exploit,
      oauthapps: bot.oauthapps,
      removedevices: bot.removedevices,
      subscribemail: bot.subscribemail,
      autoquarantine: bot.autoquarantine,
      changename: bot.changename,
      changedob: bot.changedob,
      changepfp: bot.changepfp,
      changelanguage: bot.changelanguage,
      change_ign: bot.change_ign,
      secureifnomc: bot.secureifnomc,
      checkban: bot.checkban,
      changegamertag: bot.changegamertag,
      multiplayer: bot.multiplayer,
      changeprimary: bot.changeprimary,
      domain: bot.domain,
      claiming: bot.claiming,
      verification_type: bot.verification_type,
      extra: parseExtra(bot.extra_settings)
    };
    res.json({ success: true, config: exportData });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Clone config from another bot or imported JSON
router.post('/:id/clone', (req, res) => {
  try {
    const target = get('SELECT * FROM autosecure WHERE id = ?', [req.params.id]);
    if (!target) return res.status(404).json({ success: false, error: 'Target bot not found' });
    if (!req.user.isAdmin && target.user_id !== req.user.id) return res.status(403).json({ success: false, error: 'Unauthorized' });

    let src = req.body?.config || null;
    if (!src && req.body?.source_bot_id) {
      const sourceBot = get('SELECT * FROM autosecure WHERE id = ?', [req.body.source_bot_id]);
      if (!sourceBot) return res.status(404).json({ success: false, error: 'Source bot not found' });
      if (!req.user.isAdmin && sourceBot.user_id !== req.user.id) return res.status(403).json({ success: false, error: 'Unauthorized source bot' });
      src = { ...sourceBot, extra: parseExtra(sourceBot.extra_settings) };
    }
    if (!src || typeof src !== 'object') {
      return res.status(400).json({ success: false, error: 'Provide source_bot_id or config JSON' });
    }

    const fields = [
      'auto_secure', 'addzyger', 'signout', 'exploit', 'oauthapps', 'removedevices',
      'subscribemail', 'autoquarantine', 'changename', 'changedob', 'changepfp', 'changelanguage',
      'change_ign', 'secureifnomc', 'checkban', 'changegamertag', 'multiplayer', 'changeprimary',
      'domain', 'claiming', 'verification_type'
    ];
    const sets = [];
    const params = [];
    for (const f of fields) {
      if (src[f] !== undefined) {
        sets.push(`${f} = ?`);
        params.push(src[f]);
      }
    }
    if (src.extra && typeof src.extra === 'object') {
      const cur = parseExtra(target.extra_settings);
      const merged = { ...cur, ...src.extra, _online: cur._online };
      sets.push('extra_settings = ?');
      params.push(JSON.stringify(merged));
    }

    if (sets.length) {
      params.push(target.id);
      run(`UPDATE autosecure SET ${sets.join(', ')} WHERE id = ?`, params);
      queueBotSync('reload_config', target.user_id, target.botnumber || 1);
      logBotAudit(target.user_id, target.botnumber || 1, 'config_cloned', req.user.id, `Cloned ${sets.length} setting(s)`);
    }

    res.json({ success: true, message: 'Configuration cloned and synced to bot' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Automated daily config snapshots (keep up to 7 per user)
function createUserSnapshot(userId, label = 'Manual Snapshot') {
  const bots = query(
    `SELECT id, botnumber, auto_secure, addzyger, signout, exploit, oauthapps, removedevices,
            subscribemail, autoquarantine, changename, changedob, changepfp, changelanguage,
            change_ign, secureifnomc, checkban, changegamertag, multiplayer, changeprimary,
            domain, claiming, verification_type, extra_settings
     FROM autosecure WHERE user_id = ? ORDER BY botnumber ASC`,
    [userId]
  );
  if (!bots.length) return null;
  const payload = bots.map(b => ({ ...b, extra: parseExtra(b.extra_settings), extra_settings: undefined }));
  const res = run(
    'INSERT INTO bot_snapshots (user_id, label, snapshot_json, created_at) VALUES (?, ?, ?, ?)',
    [userId, label, JSON.stringify(payload), Date.now()]
  );
  // Prune old snapshots beyond 15
  try {
    run(
      'DELETE FROM bot_snapshots WHERE user_id = ? AND id NOT IN (SELECT id FROM bot_snapshots WHERE user_id = ? ORDER BY created_at DESC LIMIT 15)',
      [userId, userId]
    );
  } catch (_) {}
  return { id: res.lastInsertRowid, count: payload.length };
}

const _dailySnapTimer = setInterval(() => {
  try {
    const owners = query('SELECT DISTINCT user_id FROM autosecure WHERE user_id IS NOT NULL');
    for (const o of owners) {
      createUserSnapshot(o.user_id, `Daily Auto-Snapshot (${new Date().toISOString().slice(0, 10)})`);
    }
  } catch (_) {}
}, 24 * 3600 * 1000);
if (typeof _dailySnapTimer.unref === 'function') _dailySnapTimer.unref();

router.get('/snapshots', (req, res) => {
  try {
    const rows = query(
      'SELECT id, label, created_at, length(snapshot_json) AS size_bytes FROM bot_snapshots WHERE user_id = ? ORDER BY created_at DESC LIMIT 15',
      [req.user.id]
    );
    res.json({ success: true, snapshots: rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/snapshots', (req, res) => {
  try {
    const label = String(req.body?.label || `Snapshot ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`).slice(0, 80);
    const created = createUserSnapshot(req.user.id, label);
    if (!created) return res.status(400).json({ success: false, error: 'No bots found to snapshot' });
    res.json({ success: true, ...created, message: `Snapshot saved (${created.count} bot(s))` });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/snapshots/:snapId/download', (req, res) => {
  try {
    const row = get('SELECT * FROM bot_snapshots WHERE id = ? AND user_id = ?', [req.params.snapId, req.user.id]);
    if (!row) return res.status(404).json({ success: false, error: 'Snapshot not found' });
    res.json({ success: true, label: row.label, created_at: row.created_at, bots: JSON.parse(row.snapshot_json) });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/snapshots/:snapId/restore', (req, res) => {
  try {
    const row = get('SELECT * FROM bot_snapshots WHERE id = ? AND user_id = ?', [req.params.snapId, req.user.id]);
    if (!row) return res.status(404).json({ success: false, error: 'Snapshot not found' });
    const bots = JSON.parse(row.snapshot_json || '[]');
    const fields = [
      'auto_secure', 'addzyger', 'signout', 'exploit', 'oauthapps', 'removedevices',
      'subscribemail', 'autoquarantine', 'changename', 'changedob', 'changepfp', 'changelanguage',
      'change_ign', 'secureifnomc', 'checkban', 'changegamertag', 'multiplayer', 'changeprimary',
      'domain', 'claiming', 'verification_type'
    ];
    let restored = 0;
    for (const src of bots) {
      const target = get('SELECT id, extra_settings FROM autosecure WHERE user_id = ? AND botnumber = ?', [req.user.id, src.botnumber]);
      if (!target) continue;
      const sets = [];
      const params = [];
      for (const f of fields) {
        if (src[f] !== undefined) {
          sets.push(`${f} = ?`);
          params.push(src[f]);
        }
      }
      if (src.extra && typeof src.extra === 'object') {
        const cur = parseExtra(target.extra_settings);
        sets.push('extra_settings = ?');
        params.push(JSON.stringify({ ...cur, ...src.extra, _online: cur._online }));
      }
      if (sets.length) {
        params.push(target.id);
        run(`UPDATE autosecure SET ${sets.join(', ')} WHERE id = ?`, params);
        queueBotSync('reload_config', req.user.id, src.botnumber || 1);
        logBotAudit(req.user.id, src.botnumber || 1, 'snapshot_restored', req.user.id, `Restored snapshot #${row.id}`);
        restored++;
      }
    }
    res.json({ success: true, restored, message: `Restored ${restored} bot(s) from snapshot` });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
