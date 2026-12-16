const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { query, get, run, getConfig } = require('../db');
const { requireAdmin } = require('../auth');
const { API_TIERS, generateApiKey } = require('../middleware/apiKeyAuth');
const { redactObject } = require('../utils/logger');
const { validateWalletAddress, fulfillOrderAtomically } = require('../services/checkoutService');

// Protect all admin routes
router.use(requireAdmin);

// Audit log helper & automatic mutating-action recorder
function logAdminAction(req, action, target = '', details = '') {
  try {
    run(
      'INSERT INTO admin_audit_logs (admin_id, admin_username, action, target, details, ip, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [
        String(req.user?.id || 'unknown'),
        String(req.user?.username || ''),
        String(action),
        String(target || '').slice(0, 120),
        String(details || '').slice(0, 300),
        String(req.ip || req.socket?.remoteAddress || ''),
        Date.now()
      ]
    );
  } catch (_) {}
}

router.use((req, res, next) => {
  if (['POST', 'PUT', 'DELETE'].includes(req.method)) {
    res.on('finish', () => {
      if (res.statusCode < 400) {
        const safeBody = redactObject(req.body || {});
        logAdminAction(req, `${req.method} ${req.path}`, req.params?.id || req.body?.user_id || req.body?.userId || '', JSON.stringify(safeBody));
      }
    });
  }
  next();
});

function generateKey(prefix = 'Exo-') {
  return `${prefix}${crypto.randomBytes(8).toString('hex')}`;
}

// Get all keys (both available and used)
router.get('/keys', (req, res) => {
  try {
    const unredeemed = query('SELECT license, duration FROM licenses ORDER BY rowid DESC');
    const redeemed = query('SELECT license, user_id, expiry, istrial FROM usedLicenses ORDER BY rowid DESC');

    const formattedRedeemed = redeemed.map(k => {
      const exp = parseInt(k.expiry, 10);
      let expiresAt = 'Lifetime';
      let isExpired = false;
      let daysLeft = 'Lifetime';

      try {
        const d = new Date(exp);
        if (!isNaN(d.getTime()) && exp < 8640000000000000) {
          expiresAt = d.toISOString();
          isExpired = exp < Date.now();
          daysLeft = ((exp - Date.now()) / (1000 * 60 * 60 * 24)).toFixed(1);
        }
      } catch (e) {
        expiresAt = 'Lifetime';
        daysLeft = 'Lifetime';
      }

      return {
        ...k,
        expiresAt,
        isExpired,
        daysLeft
      };
    });

    res.json({
      success: true,
      data: {
        unredeemed,
        redeemed: formattedRedeemed,
        totalUnredeemed: unredeemed.length,
        totalRedeemed: redeemed.length
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create new license key
router.post('/keys/create', (req, res) => {
  try {
    const { duration = 30, amount = 1, user_id } = req.body;
    const count = Math.min(50, Math.max(1, parseInt(amount, 10) || 1));
    const days = parseInt(duration, 10) || 30;

    const generated = [];

    for (let i = 0; i < count; i++) {
      const key = generateKey();
      if (user_id && user_id.trim()) {
        // Direct assignment to user
        const expiry = String(Date.now() + (days * 24 * 60 * 60 * 1000));
        run(
          'INSERT INTO usedLicenses (license, user_id, expiry, istrial) VALUES (?, ?, ?, 0)',
          [key, user_id.trim(), expiry]
        );
      } else {
        run('INSERT INTO licenses (license, duration) VALUES (?, ?)', [key, String(days)]);
      }
      generated.push(key);
    }

    res.json({
      success: true,
      message: `Created ${generated.length} license key(s) with ${days} days duration`,
      keys: generated
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Extend all active keys
router.post('/keys/extend-all', (req, res) => {
  try {
    const { days = 7 } = req.body;
    const addMs = (parseInt(days, 10) || 7) * 24 * 60 * 60 * 1000;

    const activeKeys = query('SELECT license, expiry FROM usedLicenses');
    let updated = 0;

    for (const k of activeKeys) {
      const current = parseInt(k.expiry, 10);
      const newExp = String(current + addMs);
      run('UPDATE usedLicenses SET expiry = ? WHERE license = ?', [newExp, k.license]);
      updated++;
    }

    res.json({ success: true, message: `Extended ${updated} active license(s) by ${days} days!` });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Delete specific key
router.delete('/keys/:key', (req, res) => {
  try {
    const { key } = req.params;
    run('DELETE FROM licenses WHERE license = ?', [key]);
    run('DELETE FROM usedLicenses WHERE license = ?', [key]);
    res.json({ success: true, message: 'License key removed' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Delete all unredeemed keys
router.delete('/keys', (req, res) => {
  try {
    const count = get('SELECT COUNT(*) as c FROM licenses')?.c || 0;
    run('DELETE FROM licenses');
    res.json({ success: true, message: `Deleted ${count} unredeemed license keys` });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// View all users
router.get('/users', (req, res) => {
  try {
    const users = query(`
      SELECT 
        u.user_id,
        u.license,
        u.expiry,
        u.istrial,
        s.slots,
        (SELECT COUNT(*) FROM accountsbyuser a WHERE a.user_id = u.user_id) as accountsCount,
        (SELECT networth FROM leaderboard l WHERE l.user_id = u.user_id) as networth
      FROM usedLicenses u
      LEFT JOIN slots s ON u.user_id = s.user_id
      ORDER BY accountsCount DESC
    `);

    res.json({ success: true, users });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Add / set user slots
router.post('/users/slots', (req, res) => {
  try {
    const { user_id, slots = 1, mode = 'set' } = req.body;
    if (!user_id) return res.status(400).json({ success: false, error: 'user_id required' });

    const numSlots = parseInt(slots, 10) || 1;
    const existing = get('SELECT slots FROM slots WHERE user_id = ?', [user_id]);

    if (!existing) {
      run('INSERT INTO slots (user_id, slots) VALUES (?, ?)', [user_id, numSlots]);
    } else {
      const finalSlots = mode === 'add' ? existing.slots + numSlots : numSlots;
      run('UPDATE slots SET slots = ? WHERE user_id = ?', [finalSlots, user_id]);
    }

    res.json({ success: true, message: `Updated slots for user ${user_id}` });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Remove user access completely
router.delete('/users/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    run('DELETE FROM usedLicenses WHERE user_id = ?', [userId]);
    run('DELETE FROM slots WHERE user_id = ?', [userId]);
    run('DELETE FROM trial WHERE user_id = ?', [userId]);
    run('DELETE FROM secureconfig WHERE user_id = ?', [userId]);
    res.json({ success: true, message: `Access revoked for user ${userId}` });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Blacklist - List
router.get('/blacklist', (req, res) => {
  try {
    const list = query("SELECT user_id, reason FROM autosecureblacklist UNION SELECT user_id, 'Blacklisted' as reason FROM blacklisted");
    res.json({ success: true, blacklist: list });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Blacklist - Add
router.post('/blacklist', (req, res) => {
  try {
    const { user_id, reason = 'No reason provided' } = req.body;
    if (!user_id) return res.status(400).json({ success: false, error: 'user_id required' });

    run('INSERT OR REPLACE INTO autosecureblacklist (user_id, reason) VALUES (?, ?)', [user_id.trim(), reason.trim()]);
    // Revoke license if any
    run('DELETE FROM usedLicenses WHERE user_id = ?', [user_id.trim()]);

    res.json({ success: true, message: `User ${user_id} blacklisted` });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Blacklist - Remove
router.delete('/blacklist/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    run('DELETE FROM autosecureblacklist WHERE user_id = ?', [userId]);
    run('DELETE FROM blacklisted WHERE user_id = ?', [userId]);
    res.json({ success: true, message: `User ${userId} unblacklisted` });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// System info & DB table row counts
router.get('/system/info', (req, res) => {
  try {
    const tables = [
      'accounts', 'accountsbyuser', 'usedLicenses', 'licenses', 'slots',
      'autosecure', 'quarantine', 'emails', 'proxies', 'leaderboard',
      'presets', 'embeds', 'buttons', 'modals', 'users', 'autosecureblacklist'
    ];

    const tableCounts = {};
    for (const tbl of tables) {
      try {
        tableCounts[tbl] = get(`SELECT COUNT(*) as c FROM ${tbl}`)?.c || 0;
      } catch (e) {
        tableCounts[tbl] = 0;
      }
    }

    res.json({
      success: true,
      data: {
        tables: tableCounts,
        os: {
          platform: os.platform(),
          arch: os.arch(),
          uptime: os.uptime(),
          loadavg: os.loadavg(),
          totalmem: os.totalmem(),
          freemem: os.freemem(),
          cpus: os.cpus().length
        },
        process: {
          version: process.version,
          pid: process.pid,
          memoryUsage: process.memoryUsage()
        }
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Restart bot PM2 process
router.post('/system/restart', (req, res) => {
  try {
    const pm2 = require('pm2');
    pm2.connect((err) => {
      if (err) {
        return res.status(500).json({ success: false, error: `PM2 connect failed: ${err.message}` });
      }
      pm2.restart('autosecure', (rErr) => {
        pm2.disconnect();
        if (rErr) {
          return res.status(500).json({ success: false, error: `PM2 restart error: ${rErr.message}` });
        }
        res.json({ success: true, message: 'Autosecure bot restarted successfully!' });
      });
    });
  } catch (error) {
    res.json({
      success: true,
      message: 'Restart command executed (PM2 service triggered)'
    });
  }
});

// ============================================================================
// Web Users Management
// ============================================================================
router.get('/web-users', (req, res) => {
  try {
    const users = query(
      `SELECT u.id, u.username, u.email, u.discord_id, u.discord_username, u.is_admin, u.created_at, u.last_login_at,
              (SELECT COUNT(*) FROM dashboard_sessions s WHERE s.user_id = u.id AND s.expires_at > ?) as active_sessions
       FROM dashboard_users u
       ORDER BY u.id DESC`,
      [Date.now()]
    );
    res.json({ success: true, data: users });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/web-users/:id/role', (req, res) => {
  try {
    const targetId = Number(req.params.id);
    if (targetId === req.user.webUserId) {
      return res.status(400).json({ success: false, error: 'Cannot change your own admin status' });
    }
    const isAdmin = req.body?.isAdmin ? 1 : 0;
    const upd = run('UPDATE dashboard_users SET is_admin = ? WHERE id = ?', [isAdmin, targetId]);
    if (!upd.changes) return res.status(404).json({ success: false, error: 'Web user not found' });
    if (!isAdmin) {
      // Immediately clear any elevated master-password sessions when demoting an admin
      run('UPDATE dashboard_sessions SET admin_elevated_until = 0 WHERE user_id = ?', [targetId]);
    }
    res.json({ success: true, message: isAdmin ? 'Promoted to Admin' : 'Demoted to Standard User' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/web-users/:id', (req, res) => {
  try {
    const targetId = Number(req.params.id);
    if (targetId === req.user.webUserId) {
      return res.status(400).json({ success: false, error: 'Cannot delete your own active account' });
    }
    const del = run('DELETE FROM dashboard_users WHERE id = ?', [targetId]);
    if (!del.changes) return res.status(404).json({ success: false, error: 'Web user not found' });
    run('DELETE FROM dashboard_sessions WHERE user_id = ?', [targetId]);
    res.json({ success: true, message: 'Web user and sessions deleted' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// Crypto Wallets & Chain Watcher Config
// ============================================================================
router.get('/wallets', (req, res) => {
  try {
    const wallets = query('SELECT coin, name, address, network, min_confirmations, enabled, updated_at FROM checkout_wallets ORDER BY rowid ASC');
    res.json({ success: true, data: wallets });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/wallets', (req, res) => {
  try {
    const { coin, address, minConfirmations = 1, enabled = true } = req.body || {};
    const coinCode = String(coin || '').toUpperCase().trim();
    const existing = get('SELECT * FROM checkout_wallets WHERE coin = ?', [coinCode]);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Unknown coin' });
    }
    const cleanAddr = String(address || '').trim();
    if (!validateWalletAddress(coinCode, cleanAddr)) {
      return res.status(400).json({ success: false, error: `Invalid ${coinCode} wallet address format` });
    }
    const minConf = Math.max(1, Math.min(20, parseInt(minConfirmations, 10) || 1));
    run(
      'UPDATE checkout_wallets SET address = ?, min_confirmations = ?, enabled = ?, updated_at = ? WHERE coin = ?',
      [cleanAddr, minConf, enabled ? 1 : 0, Date.now(), coinCode]
    );
    res.json({ success: true, message: `${coinCode} wallet updated` });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// Purchase Orders Management
// ============================================================================
router.get('/orders', (req, res) => {
  try {
    const orders = query('SELECT * FROM purchase_orders ORDER BY id DESC LIMIT 100');
    res.json({ success: true, data: orders });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/orders/:id/approve', (req, res) => {
  try {
    const order = get('SELECT * FROM purchase_orders WHERE id = ?', [req.params.id]);
    if (!order) return res.status(404).json({ success: false, error: 'Order not found' });
    if (!['pending', 'confirming', 'expired'].includes(order.status)) {
      return res.status(400).json({ success: false, error: `Cannot approve order with status "${order.status}"` });
    }

    if (order.status === 'expired') {
      run("UPDATE purchase_orders SET status = 'pending' WHERE id = ? AND status = 'expired'", [order.id]);
      order.status = 'pending';
    }

    const result = fulfillOrderAtomically(order, {
      txHash: order.tx_hash || `MANUAL-${order.order_ref}`,
      paidCrypto: order.paid_crypto || order.expected_crypto || null,
      confirmations: 1
    });

    if (result.alreadyFulfilled) {
      return res.status(409).json({ success: false, error: 'Order already fulfilled' });
    }

    res.json({
      success: true,
      message: `Order ${order.order_ref} approved and fulfilled`,
      fulfilled: result.fulfilled
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/orders/:id/cancel', (req, res) => {
  try {
    const upd = run('UPDATE purchase_orders SET status = ? WHERE id = ?', ['cancelled', req.params.id]);
    if (!upd.changes) return res.status(404).json({ success: false, error: 'Order not found' });
    res.json({ success: true, message: 'Order cancelled' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// Global API Keys Management
// ============================================================================
router.get('/apikeys', (req, res) => {
  try {
    const keys = query(
      `SELECT id, key_prefix, name, user_id, tier, rate_limit_per_min, daily_quota, monthly_quota,
              requests_today, requests_month, is_active, created_at, last_used_at
       FROM api_keys ORDER BY id DESC LIMIT 100`
    );
    res.json({ success: true, data: keys });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/apikeys', (req, res) => {
  try {
    const { name = 'Admin Issued Key', tier = 'pro', userId } = req.body || {};
    const tierSpec = API_TIERS[tier] || API_TIERS.pro;
    const ownerId = String(userId || req.user.id).trim();
    const { fullKey, prefix, hash } = generateApiKey();
    const today = new Date().toISOString().slice(0, 10);
    const month = today.slice(0, 7);
    const now = Date.now();

    const result = run(
      `INSERT INTO api_keys (
        key_hash, key_prefix, name, user_id, tier, rate_limit_per_min, daily_quota, monthly_quota,
        requests_today, requests_month, last_reset_day, last_reset_month, is_active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, 1, ?)`,
      [hash, prefix, String(name).trim().slice(0, 48) || 'API Key', ownerId, tierSpec.id, tierSpec.rateLimitPerMin, tierSpec.dailyQuota, tierSpec.monthlyQuota, today, month, now]
    );
    res.json({ success: true, data: { id: result.lastInsertRowid, apiKey: fullKey, key_prefix: prefix, tier: tierSpec.id, user_id: ownerId } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/apikeys/:id', (req, res) => {
  try {
    const upd = run('UPDATE api_keys SET is_active = 0 WHERE id = ?', [req.params.id]);
    if (!upd.changes) return res.status(404).json({ success: false, error: 'API key not found' });
    res.json({ success: true, message: 'API key revoked' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// Share Links & Audit Log
// ============================================================================
router.get('/shares', (req, res) => {
  try {
    const shares = query('SELECT id, share_token, uid, owner_user_id, created_at, expires_at, views FROM account_shares ORDER BY id DESC LIMIT 100');
    res.json({ success: true, data: shares });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/shares/:id', (req, res) => {
  try {
    const del = run('DELETE FROM account_shares WHERE id = ?', [req.params.id]);
    if (!del.changes) return res.status(404).json({ success: false, error: 'Share link not found' });
    res.json({ success: true, message: 'Share link revoked' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/audit', (req, res) => {
  try {
    const logs = query('SELECT * FROM admin_audit_logs ORDER BY id DESC LIMIT 100');
    res.json({ success: true, data: logs });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/logs', (req, res) => {
  try {
    const { channel = 'all', status = 'all', search = '', limit = 100 } = req.query;
    const limitNum = Math.min(300, Math.max(10, parseInt(limit, 10) || 100));
    const where = [];
    const params = [];

    if (channel === 'api-v1' || channel === 'dashboard') {
      where.push('channel = ?');
      params.push(channel);
    } else if (channel === 'errors') {
      where.push('(status_code >= 400 OR error_message IS NOT NULL)');
    }

    if (status === '2xx') where.push('status_code >= 200 AND status_code < 300');
    else if (status === '4xx') where.push('status_code >= 400 AND status_code < 500');
    else if (status === '5xx') where.push('status_code >= 500');

    if (String(search).trim()) {
      const term = `%${String(search).trim()}%`;
      where.push('(path LIKE ? OR ip LIKE ? OR user_id LIKE ? OR api_key_prefix LIKE ? OR error_message LIKE ? OR request_id LIKE ?)');
      params.push(term, term, term, term, term, term);
    }

    const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = query(`SELECT * FROM request_logs ${whereClause} ORDER BY id DESC LIMIT ?`, [...params, limitNum]);
    const stats = get(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN channel = 'api-v1' THEN 1 ELSE 0 END) as api_v1_count,
        SUM(CASE WHEN channel = 'dashboard' THEN 1 ELSE 0 END) as dashboard_count,
        SUM(CASE WHEN status_code >= 500 THEN 1 ELSE 0 END) as error_5xx_count,
        ROUND(AVG(duration_ms), 1) as avg_ms
      FROM request_logs
    `) || {};

    res.json({ success: true, data: { rows, stats } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

function maskKey(k) {
  if (!k || k.length < 10) return k ? '••••••••' : '';
  return `${k.slice(0, 6)}...${k.slice(-4)}`;
}

function getConfigJsonPath() {
  return path.join(__dirname, '../../../config.json');
}

router.get('/hypixel-key', (req, res) => {
  try {
    const envKey = process.env.HYPIXEL_API_KEY && process.env.HYPIXEL_API_KEY.trim();
    const cfg = getConfig() || {};
    const cfgKey = typeof cfg.hypixelApiKey === 'string' ? cfg.hypixelApiKey.trim() : '';
    const dbRow = get('SELECT apikey, time FROM apikey WHERE id = 2');
    const dbKey = dbRow?.apikey ? String(dbRow.apikey).trim() : '';

    const activeKey = envKey || cfgKey || dbKey || '';
    const source = envKey ? 'env' : (cfgKey ? 'config.json' : (dbKey ? 'database' : 'none'));

    res.json({
      success: true,
      data: {
        configured: Boolean(activeKey),
        maskedKey: maskKey(activeKey),
        source,
        updatedAt: dbRow?.time ? Number(dbRow.time) : null
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/hypixel-key', (req, res) => {
  try {
    const apiKey = String(req.body?.apiKey || '').trim();
    if (!apiKey) {
      return res.status(400).json({ success: false, error: 'Hypixel API key is required' });
    }

    const now = Date.now().toString();
    const existing = get('SELECT id FROM apikey WHERE id = 2');
    if (existing) {
      run('UPDATE apikey SET apikey = ?, time = ? WHERE id = 2', [apiKey, now]);
    } else {
      run('INSERT INTO apikey (id, apikey, time) VALUES (2, ?, ?)', [apiKey, now]);
    }

    // Keep config.json in sync if hypixelApiKey is already defined there so it doesn't shadow the DB key
    const cfgPath = getConfigJsonPath();
    if (fs.existsSync(cfgPath)) {
      try {
        const rawCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
        if (Object.prototype.hasOwnProperty.call(rawCfg, 'hypixelApiKey')) {
          rawCfg.hypixelApiKey = apiKey;
          fs.writeFileSync(cfgPath, JSON.stringify(rawCfg, null, 2));
        }
      } catch (_) {}
    }

    res.json({
      success: true,
      message: 'Hypixel API key saved',
      data: { configured: true, maskedKey: maskKey(apiKey), source: 'database' }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/hypixel-key', (req, res) => {
  try {
    run('DELETE FROM apikey WHERE id = 2');
    const cfgPath = getConfigJsonPath();
    if (fs.existsSync(cfgPath)) {
      try {
        const rawCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
        if (Object.prototype.hasOwnProperty.call(rawCfg, 'hypixelApiKey')) {
          delete rawCfg.hypixelApiKey;
          fs.writeFileSync(cfgPath, JSON.stringify(rawCfg, null, 2));
        }
      } catch (_) {}
    }
    res.json({ success: true, message: 'Hypixel API key removed' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/donut-key', (req, res) => {
  try {
    const envKey = process.env.DONUT_API_KEY && process.env.DONUT_API_KEY.trim();
    const cfg = getConfig() || {};
    const cfgKey = typeof cfg.donutApiKey === 'string' ? cfg.donutApiKey.trim() : '';
    const dbRow = get('SELECT apikey, time FROM apikey WHERE id = 3');
    const dbKey = dbRow?.apikey ? String(dbRow.apikey).trim() : '';

    const activeKey = envKey || cfgKey || dbKey || '';
    const source = envKey ? 'env' : (cfgKey ? 'config.json' : (dbKey ? 'database' : 'none'));

    res.json({
      success: true,
      data: {
        configured: Boolean(activeKey),
        maskedKey: maskKey(activeKey),
        source,
        updatedAt: dbRow?.time ? Number(dbRow.time) : null
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/donut-key', (req, res) => {
  try {
    const apiKey = String(req.body?.apiKey || '').trim();
    if (!apiKey) {
      return res.status(400).json({ success: false, error: 'DonutAPI key is required' });
    }

    const now = Date.now().toString();
    const existing = get('SELECT id FROM apikey WHERE id = 3');
    if (existing) {
      run('UPDATE apikey SET apikey = ?, time = ? WHERE id = 3', [apiKey, now]);
    } else {
      run('INSERT INTO apikey (id, apikey, time) VALUES (3, ?, ?)', [apiKey, now]);
    }

    const cfgPath = getConfigJsonPath();
    if (fs.existsSync(cfgPath)) {
      try {
        const rawCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
        if (Object.prototype.hasOwnProperty.call(rawCfg, 'donutApiKey')) {
          rawCfg.donutApiKey = apiKey;
          fs.writeFileSync(cfgPath, JSON.stringify(rawCfg, null, 2));
        }
      } catch (_) {}
    }

    res.json({
      success: true,
      message: 'DonutAPI key saved',
      data: { configured: true, maskedKey: maskKey(apiKey), source: 'database' }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/donut-key', (req, res) => {
  try {
    run('DELETE FROM apikey WHERE id = 3');
    const cfgPath = getConfigJsonPath();
    if (fs.existsSync(cfgPath)) {
      try {
        const rawCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
        if (Object.prototype.hasOwnProperty.call(rawCfg, 'donutApiKey')) {
          delete rawCfg.donutApiKey;
          fs.writeFileSync(cfgPath, JSON.stringify(rawCfg, null, 2));
        }
      } catch (_) {}
    }
    res.json({ success: true, message: 'DonutAPI key removed' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
