const express = require('express');
const router = express.Router();
const os = require('os');
const { query, get, run, getConfig } = require('../db');
const { calculateAccountValueFromRecord } = require('../../../autosecure/utils/accounts/valueCalculator');

router.get('/overview', async (req, res) => {
  try {
    const userId = req.user.id;
    const isAdmin = req.user.isAdmin;

    // Filter by strict ownership unless admin view requested
    const userPairParams = isAdmin ? [] : [userId, userId];

    // Total Accounts
    let totalAccounts = 0;
    try {
      const accRow = get(
        isAdmin 
          ? 'SELECT COUNT(*) as count FROM accounts'
          : 'SELECT COUNT(DISTINCT a.uid) as count FROM accounts a INNER JOIN accountsbyuser u ON a.uid = u.uid WHERE u.user_id = ? AND a.user_id = ?',
        userPairParams
      );
      totalAccounts = accRow?.count || 0;
    } catch (e) {}

    // Accounts with Minecraft
    let ownsMcCount = 0;
    try {
      const mcRow = get(
        isAdmin
          ? "SELECT COUNT(*) as count FROM accounts WHERE ownsmc IS NOT NULL AND ownsmc != 'No MC' AND ownsmc NOT LIKE '%Failed%'"
          : "SELECT COUNT(DISTINCT a.uid) as count FROM accounts a INNER JOIN accountsbyuser u ON a.uid = u.uid WHERE u.user_id = ? AND a.user_id = ? AND a.ownsmc IS NOT NULL AND a.ownsmc != 'No MC' AND a.ownsmc NOT LIKE '%Failed%'",
        userPairParams
      );
      ownsMcCount = mcRow?.count || 0;
    } catch (e) {}

    // Accounts with Capes
    let capesCount = 0;
    try {
      const capeRow = get(
        isAdmin
          ? "SELECT COUNT(*) as count FROM accounts WHERE capes IS NOT NULL AND capes != 'None' AND capes != '' AND capes != '[]'"
          : "SELECT COUNT(DISTINCT a.uid) as count FROM accounts a INNER JOIN accountsbyuser u ON a.uid = u.uid WHERE u.user_id = ? AND a.user_id = ? AND a.capes IS NOT NULL AND a.capes != 'None' AND a.capes != '' AND a.capes != '[]'",
        userPairParams
      );
      capesCount = capeRow?.count || 0;
    } catch (e) {}

    // Total Networth
    let totalNetworth = 0;
    try {
      const nwRow = get(
        isAdmin
          ? 'SELECT SUM(networth) as total FROM leaderboard'
          : 'SELECT networth as total FROM leaderboard WHERE user_id = ?',
        isAdmin ? [] : [userId]
      );
      totalNetworth = nwRow?.total || 0;
    } catch (e) {}

    // Active Bots
    let activeBots = 0;
    try {
      const botRow = get(
        isAdmin
          ? 'SELECT COUNT(*) as count FROM autosecure'
          : 'SELECT COUNT(*) as count FROM autosecure WHERE user_id = ?',
        isAdmin ? [] : [userId]
      );
      activeBots = botRow?.count || 0;
    } catch (e) {}

    // Quarantined accounts
    let quarantineCount = 0;
    try {
      const qRow = get(
        isAdmin
          ? 'SELECT COUNT(*) as count FROM quarantine'
          : 'SELECT COUNT(*) as count FROM quarantine WHERE user_id = ?',
        isAdmin ? [] : [userId]
      );
      quarantineCount = qRow?.count || 0;
    } catch (e) {}

    // Recent 5 successfully secured accounts (newest first)
    let recentAccounts = [];
    try {
      const rawRecent = query(
        isAdmin
          ? "SELECT * FROM accounts WHERE (ownsmc IS NULL OR ownsmc NOT LIKE '%Failed%') ORDER BY COALESCE(CAST(time AS INTEGER), 0) DESC, id DESC LIMIT 5"
          : "SELECT DISTINCT a.* FROM accounts a INNER JOIN accountsbyuser u ON a.uid = u.uid WHERE u.user_id = ? AND a.user_id = ? AND (a.ownsmc IS NULL OR a.ownsmc NOT LIKE '%Failed%') ORDER BY COALESCE(CAST(a.time AS INTEGER), 0) DESC, a.id DESC LIMIT 5",
        userPairParams
      );
      recentAccounts = rawRecent.map((a) => {
        let parsedStats = null;
        if (a.stats_id) {
          try {
            const sr = get('SELECT stats FROM stats WHERE id = ?', [a.stats_id]);
            if (sr?.stats) parsedStats = JSON.parse(sr.stats);
          } catch (_) {}
        }
        let capesList = [];
        try {
          if (a.capes && a.capes.startsWith('[')) capesList = JSON.parse(a.capes);
          else if (a.capes && a.capes !== 'None') capesList = a.capes.split(',').map(s => s.trim()).filter(Boolean);
        } catch (_) {}
        const valueInfo = calculateAccountValueFromRecord({ ...a, capes: capesList }, parsedStats);
        return {
          uid: a.uid,
          user_id: a.user_id,
          username: a.username,
          ownsmc: a.ownsmc,
          capes: a.capes,
          email: a.email,
          time: a.time,
          estimatedValue: valueInfo?.totalUsd || 0
        };
      });
    } catch (e) {}

    // Leaderboard top 8
    let leaderboard = [];
    try {
      leaderboard = query('SELECT user_id, networth, amount FROM leaderboard ORDER BY networth DESC, amount DESC LIMIT 8');
    } catch (e) {}

    // User's bots summary
    let bots = [];
    try {
      bots = query(
        isAdmin
          ? 'SELECT id, botnumber, lastsavedname, user_id FROM autosecure ORDER BY id DESC LIMIT 10'
          : 'SELECT id, botnumber, lastsavedname, user_id FROM autosecure WHERE user_id = ? ORDER BY id DESC LIMIT 10',
        isAdmin ? [] : [userId]
      );
    } catch (e) {}

    // Cadence & highlights from accounts.time (stored as epoch seconds)
    const period = ['week', 'month', 'year'].includes(req.query.period) ? req.query.period : 'week';
    const nowSec = Math.floor(Date.now() / 1000);
    const windowSec = period === 'year' ? 365 * 86400 : (period === 'month' ? 30 * 86400 : 7 * 86400);
    let cadence = [];
    let bestDay = null;
    let bestMonth = null;
    let topAccount = null;

    try {
      const timeRows = query(
        isAdmin
          ? "SELECT * FROM accounts WHERE (ownsmc IS NULL OR ownsmc NOT LIKE '%Failed%')"
          : "SELECT DISTINCT a.* FROM accounts a INNER JOIN accountsbyuser u ON a.uid = u.uid WHERE u.user_id = ? AND a.user_id = ? AND (a.ownsmc IS NULL OR a.ownsmc NOT LIKE '%Failed%')",
        userPairParams
      );

      const dayCounts = {};
      const monthCounts = {};
      const bucketCount = period === 'year' ? 12 : (period === 'month' ? 10 : 7);
      const bucketSec = Math.ceil(windowSec / bucketCount);
      const buckets = Array.from({ length: bucketCount }, (_, i) => ({
        label: period === 'year' ? `M${i + 1}` : (period === 'month' ? `P${i + 1}` : `D${i + 1}`),
        count: 0
      }));

      let highestVal = -1;
      for (const r of timeRows) {
        let parsedStats = null;
        if (r.stats_id) {
          try {
            const sr = get('SELECT stats FROM stats WHERE id = ?', [r.stats_id]);
            if (sr?.stats) parsedStats = JSON.parse(sr.stats);
          } catch (_) {}
        }
        let capesList = [];
        try {
          if (r.capes && r.capes.startsWith('[')) capesList = JSON.parse(r.capes);
          else if (r.capes && r.capes !== 'None') capesList = r.capes.split(',').map(s => s.trim()).filter(Boolean);
        } catch (_) {}
        const valueInfo = calculateAccountValueFromRecord({ ...r, capes: capesList }, parsedStats);
        const estVal = Number(valueInfo?.totalUsd) || 0;
        if (estVal > highestVal) {
          highestVal = estVal;
          topAccount = {
            uid: r.uid,
            username: r.username,
            ownsmc: r.ownsmc,
            email: r.email,
            time: r.time,
            valueUsd: estVal,
            estimatedValue: estVal
          };
        }

        let t = Number(r.time);
        if (!Number.isFinite(t) || t <= 0) continue;
        if (t > 1e12) t = Math.floor(t / 1000);
        const d = new Date(t * 1000);
        const dayKey = d.toISOString().slice(0, 10);
        const monthKey = d.toISOString().slice(0, 7);
        dayCounts[dayKey] = (dayCounts[dayKey] || 0) + 1;
        monthCounts[monthKey] = (monthCounts[monthKey] || 0) + 1;

        const age = nowSec - t;
        if (age >= 0 && age <= windowSec) {
          const idx = Math.min(bucketCount - 1, Math.max(0, bucketCount - 1 - Math.floor(age / bucketSec)));
          buckets[idx].count += 1;
        }
      }

      cadence = buckets;

      const bestDayEntry = Object.entries(dayCounts).sort((a, b) => b[1] - a[1])[0];
      if (bestDayEntry) bestDay = { date: bestDayEntry[0], count: bestDayEntry[1] };

      const bestMonthEntry = Object.entries(monthCounts).sort((a, b) => b[1] - a[1])[0];
      if (bestMonthEntry) bestMonth = { month: bestMonthEntry[0], count: bestMonthEntry[1] };
    } catch (e) {}

    // System info
    const uptimeSec = os.uptime();
    const systemInfo = {
      platform: os.platform(),
      release: os.release(),
      arch: os.arch(),
      totalMemMB: Math.round(os.totalmem() / (1024 * 1024)),
      freeMemMB: Math.round(os.freemem() / (1024 * 1024)),
      cpuCount: os.cpus().length,
      nodeVersion: process.version,
      uptimeHours: (uptimeSec / 3600).toFixed(1)
    };

    res.json({
      success: true,
      data: {
        totalAccounts,
        ownsMcCount,
        capesCount,
        totalNetworth,
        activeBots,
        onlineBots: activeBots,
        bots,
        cadence,
        topAccount,
        bestDay,
        bestMonth,
        recentAccounts,
        leaderboard,
        systemInfo,
        currentUser: {
          id: userId,
          isAdmin: req.user.isAdmin
        }
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// In-memory cache for Discord user profiles (30m TTL)
const discordProfileCache = new Map();

async function resolveDiscordProfile(userId) {
  const id = String(userId || '').trim();
  if (!/^\d{17,20}$/.test(id)) return { username: id, avatarUrl: null };

  const cached = discordProfileCache.get(id);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  // 1. Check dashboard_users first
  const webRow = get('SELECT username, discord_username, discord_avatar FROM dashboard_users WHERE discord_id = ?', [id]);
  let username = webRow?.discord_username || webRow?.username || null;
  let avatarUrl = (webRow?.discord_avatar)
    ? `https://cdn.discordapp.com/avatars/${id}/${webRow.discord_avatar}.png?size=128`
    : null;

  // 2. Fallback to Discord Bot API if token is configured
  if (!username || !avatarUrl) {
    try {
      const cfg = getConfig();
      const botToken = Array.isArray(cfg.tokens) && cfg.tokens[0] ? cfg.tokens[0] : null;
      if (botToken) {
        const res = await fetch(`https://discord.com/api/v10/users/${id}`, {
          headers: { Authorization: `Bot ${botToken}` }
        });
        if (res.ok) {
          const d = await res.json();
          username = d.global_name || d.username || username;
          if (d.avatar) {
            avatarUrl = `https://cdn.discordapp.com/avatars/${id}/${d.avatar}.png?size=128`;
          }
        }
      }
    } catch (_) {}
  }

  const data = {
    username: username || `User ${id.slice(-4)}`,
    avatarUrl: avatarUrl || `https://cdn.discordapp.com/embed/avatars/${Number(BigInt(id) % 5n)}.png`
  };
  discordProfileCache.set(id, { data, expiresAt: Date.now() + 30 * 60 * 1000 });
  return data;
}

// Dedicated Leaderboard endpoint (supports metric + time period + privacy redaction)
router.get('/leaderboard', async (req, res) => {
  try {
    const metric = ['valued', 'total_value', 'secured', 'mc', 'skyblock'].includes(req.query.metric) ? req.query.metric : 'total_value';
    const period = ['all', 'month', 'week', 'today'].includes(req.query.period) ? req.query.period : 'all';

    const nowSec = Math.floor(Date.now() / 1000);
    const cutoffMap = {
      today: nowSec - 86400,
      week: nowSec - 7 * 86400,
      month: nowSec - 30 * 86400,
      all: 0
    };
    const cutoff = cutoffMap[period] || 0;

    // Aggregate from accounts + accountsbyuser
    const agg = new Map();
    const ensure = (uid) => {
      if (!agg.has(uid)) {
        agg.set(uid, { user_id: uid, networth: 0, skyblockNetworth: 0, totalValue: 0, amount: 0, mcCount: 0 });
      }
      return agg.get(uid);
    };

    if (period === 'all') {
      try {
        const lbRows = query('SELECT user_id, networth, amount FROM leaderboard');
        for (const r of lbRows) {
          if (!r.user_id) continue;
          const entry = ensure(String(r.user_id));
          entry.networth = Math.max(entry.networth, Number(r.networth) || 0);
          entry.amount = Math.max(entry.amount, Number(r.amount) || 0);
        }
      } catch (_) {}
    }

    try {
      const accRows = query(
        `SELECT a.uid, a.user_id, a.username, a.ownsmc, a.capes, a.stats_id, a.time
         FROM accounts a
         WHERE a.user_id IS NOT NULL AND a.user_id != ''`
      );
      for (const a of accRows) {
        let t = Number(a.time) || 0;
        if (t > 1e12) t = Math.floor(t / 1000);
        if (cutoff > 0 && t < cutoff) continue;

        const entry = ensure(String(a.user_id));
        if (period !== 'all') {
          entry.amount += 1;
        } else {
          entry._accCount = (entry._accCount || 0) + 1;
        }

        const isMc = a.ownsmc && a.ownsmc !== 'No MC' && !String(a.ownsmc).includes('Failed');
        if (isMc) entry.mcCount += 1;

        let parsedStats = null;
        if (a.stats_id && a.stats_id !== 'null') {
          try { parsedStats = JSON.parse(a.stats_id); } catch (_) {}
        }
        const profile = parsedStats?.skyblock?.find(p => p.current) || parsedStats?.skyblock?.[0];
        const nw = Number(profile?.networth) || 0;
        entry.skyblockNetworth += nw;
        const val = calculateAccountValueFromRecord(a, parsedStats);
        entry.totalValue += Number(val.totalUsd || 0);
        if (period !== 'all') {
          entry.networth += nw;
        } else {
          entry._accNw = (entry._accNw || 0) + nw;
        }
      }

      if (period === 'all') {
        for (const entry of agg.values()) {
          if (!entry.amount && entry._accCount) entry.amount = entry._accCount;
          if (!entry.networth && entry._accNw) entry.networth = entry._accNw;
          if (!entry.skyblockNetworth && entry.networth) entry.skyblockNetworth = entry.networth;
        }
      }
    } catch (_) {}

    // Privacy settings lookup
    const settingsRows = query('SELECT user_id, showleaderboard FROM settings');
    const hiddenMap = new Map();
    for (const s of settingsRows) {
      hiddenMap.set(String(s.user_id), s.showleaderboard === 0 || s.showleaderboard === '0');
    }

    const sortKey = metric === 'secured'
      ? 'amount'
      : (metric === 'mc' ? 'mcCount' : (metric === 'skyblock' ? 'skyblockNetworth' : (metric === 'total_value' ? 'totalValue' : 'networth')));
    const sorted = Array.from(agg.values())
      .filter(e => (e[sortKey] || 0) > 0 || e.amount > 0 || e.networth > 0 || e.totalValue > 0)
      .sort((a, b) => (b[sortKey] - a[sortKey]) || (b.totalValue - a.totalValue) || (b.networth - a.networth) || (b.amount - a.amount));

    const topSlice = sorted.slice(0, 25);
    const enriched = await Promise.all(topSlice.map(async (r, idx) => {
      const isHidden = hiddenMap.get(r.user_id) === true;
      const isSelf = r.user_id === req.user.id;
      let username = 'Hidden User';
      let avatarUrl = null;

      if (!isHidden) {
        const prof = await resolveDiscordProfile(r.user_id);
        username = prof.username;
        avatarUrl = prof.avatarUrl;
      }

      return {
        rank: idx + 1,
        user_id: isHidden && !isSelf ? null : r.user_id,
        isHidden,
        isSelf,
        username,
        avatarUrl,
        networth: r.networth,
        skyblockNetworth: r.skyblockNetworth,
        totalValue: Math.round((r.totalValue || 0) * 100) / 100,
        amount: r.amount,
        mcCount: r.mcCount
      };
    }));

    const myIdx = sorted.findIndex(r => r.user_id === req.user.id);
    const myHidden = hiddenMap.get(req.user.id) === true;

    res.json({
      success: true,
      data: {
        metric,
        period,
        entries: enriched,
        me: {
          rank: myIdx >= 0 ? myIdx + 1 : null,
          isHidden: myHidden,
          entry: myIdx >= 0 ? sorted[myIdx] : null
        }
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Toggle current user's leaderboard visibility (showleaderboard)
router.post('/leaderboard/visibility', (req, res) => {
  try {
    const visible = req.body?.visible ? 1 : 0;
    const existing = get('SELECT id FROM settings WHERE user_id = ?', [req.user.id]);
    if (existing) {
      run('UPDATE settings SET showleaderboard = ? WHERE user_id = ?', [visible, req.user.id]);
    } else {
      run('INSERT INTO settings (user_id, showleaderboard) VALUES (?, ?)', [req.user.id, visible]);
    }
    res.json({ success: true, isHidden: visible === 0 });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
