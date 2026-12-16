const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');

const dbPath = path.resolve(__dirname, '../../db/database.db');
const configPath = path.resolve(__dirname, '../../config.json');

let config = {};
try {
  config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
} catch (e) {
  console.error('[DB] Failed to load config.json:', e.message);
}

const db = new DatabaseSync(dbPath);

// Enable WAL mode and foreign keys for optimal performance and safety
try {
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
} catch (e) {
  // PRAGMA may not be critical
}

// Ensure user_id columns, indexes, and ownership backfills exist when dashboard starts standalone
try {
  for (const table of ['accounts', 'extrainformation']) {
    const tblExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(table);
    if (tblExists) {
      const cols = db.prepare(`PRAGMA table_info(${table})`).all();
      if (!cols.some(c => c.name === 'user_id')) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN user_id TEXT`);
      }
    }
  }
  const autoTbl = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='autosecure'").get();
  if (autoTbl) {
    const autoCols = db.prepare('PRAGMA table_info(autosecure)').all();
    if (!autoCols.some(c => c.name === 'claim_role')) {
      db.exec('ALTER TABLE autosecure ADD COLUMN claim_role TEXT');
    }
    if (!autoCols.some(c => c.name === 'extra_settings')) {
      db.exec('ALTER TABLE autosecure ADD COLUMN extra_settings TEXT');
    }
  }
  const hasAccounts = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='accounts'").get();
  const hasByUser = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='accountsbyuser'").get();
  const hasExtra = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='extrainformation'").get();

  if (hasAccounts) db.exec('CREATE INDEX IF NOT EXISTS idx_accounts_user_id ON accounts(user_id)');
  if (hasByUser) db.exec('CREATE INDEX IF NOT EXISTS idx_accountsbyuser_user_uid ON accountsbyuser(user_id, uid)');
  if (hasExtra) db.exec('CREATE INDEX IF NOT EXISTS idx_extrainformation_user_id ON extrainformation(user_id)');

  if (hasAccounts && hasByUser) {
    db.exec(`
      UPDATE accounts
      SET user_id = (
        SELECT user_id FROM accountsbyuser
        WHERE accountsbyuser.uid = accounts.uid AND user_id IS NOT NULL AND user_id != ''
        LIMIT 1
      )
      WHERE (user_id IS NULL OR user_id = '')
        AND EXISTS (
          SELECT 1 FROM accountsbyuser
          WHERE accountsbyuser.uid = accounts.uid AND user_id IS NOT NULL AND user_id != ''
        );
      INSERT INTO accountsbyuser (user_id, uid, time, claimed)
      SELECT a.user_id, a.uid, a.time, 0
      FROM accounts a
      WHERE a.user_id IS NOT NULL AND a.user_id != ''
        AND NOT EXISTS (
          SELECT 1 FROM accountsbyuser ab WHERE ab.uid = a.uid AND ab.user_id = a.user_id
        );
    `);
  }
  if (hasExtra && hasAccounts && hasByUser) {
    db.exec(`
      UPDATE extrainformation
      SET user_id = COALESCE(
        (SELECT user_id FROM accounts WHERE accounts.uid = extrainformation.uid AND user_id IS NOT NULL AND user_id != '' LIMIT 1),
        (SELECT user_id FROM accountsbyuser WHERE accountsbyuser.uid = extrainformation.uid AND user_id IS NOT NULL AND user_id != '' LIMIT 1)
      )
      WHERE user_id IS NULL OR user_id = '';
    `);
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS account_shares (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      share_token TEXT UNIQUE NOT NULL,
      uid TEXT NOT NULL,
      owner_user_id TEXT NOT NULL,
      passcode_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER,
      views INTEGER DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_account_shares_uid ON account_shares(uid);
    CREATE INDEX IF NOT EXISTS idx_account_shares_token ON account_shares(share_token);

    CREATE TABLE IF NOT EXISTS dashboard_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE,
      password_hash TEXT NOT NULL,
      discord_id TEXT UNIQUE,
      discord_username TEXT,
      discord_avatar TEXT,
      is_admin INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL,
      last_login_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_dashboard_users_discord ON dashboard_users(discord_id);

    CREATE TABLE IF NOT EXISTS dashboard_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_token TEXT UNIQUE NOT NULL,
      user_id INTEGER NOT NULL,
      user_agent TEXT,
      admin_elevated_until INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES dashboard_users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_dashboard_sessions_token ON dashboard_sessions(session_token);
  `);
  try {
    const sessCols = db.prepare('PRAGMA table_info(dashboard_sessions)').all();
    if (!sessCols.some(c => c.name === 'admin_elevated_until')) {
      db.exec('ALTER TABLE dashboard_sessions ADD COLUMN admin_elevated_until INTEGER DEFAULT 0');
    }
  } catch (_) {}
  db.exec(`

    CREATE TABLE IF NOT EXISTS discord_link_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      user_id INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES dashboard_users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS claim_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bot_user_id TEXT NOT NULL,
      claimer_id TEXT NOT NULL,
      username TEXT,
      claim_mode TEXT,
      estimated_value REAL DEFAULT 0,
      claimed_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_claim_logs_bot_claimer ON claim_logs(bot_user_id, claimer_id);

    CREATE TABLE IF NOT EXISTS bot_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bot_user_id TEXT NOT NULL,
      botnumber INTEGER DEFAULT 1,
      action TEXT NOT NULL,
      actor_id TEXT,
      details TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_bot_audit_logs_bot ON bot_audit_logs(bot_user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS bot_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      label TEXT NOT NULL,
      snapshot_json TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_bot_snapshots_user ON bot_snapshots(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS purchase_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_ref TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL,
      web_user_id INTEGER,
      plan_id TEXT NOT NULL,
      plan_name TEXT NOT NULL,
      amount_usd REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS api_keys (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key_hash TEXT UNIQUE NOT NULL,
      key_prefix TEXT NOT NULL,
      name TEXT NOT NULL,
      user_id TEXT NOT NULL,
      web_user_id INTEGER,
      tier TEXT NOT NULL DEFAULT 'starter',
      rate_limit_per_min INTEGER NOT NULL DEFAULT 30,
      daily_quota INTEGER NOT NULL DEFAULT 500,
      monthly_quota INTEGER NOT NULL DEFAULT 10000,
      requests_today INTEGER NOT NULL DEFAULT 0,
      requests_month INTEGER NOT NULL DEFAULT 0,
      last_reset_day TEXT,
      last_reset_month TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL,
      last_used_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_api_keys_hash ON api_keys(key_hash);
    CREATE INDEX IF NOT EXISTS idx_api_keys_user ON api_keys(user_id);

    CREATE TABLE IF NOT EXISTS api_usage_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      api_key_id INTEGER NOT NULL,
      endpoint TEXT NOT NULL,
      method TEXT NOT NULL,
      status_code INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (api_key_id) REFERENCES api_keys(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS api_jobs (
      id TEXT PRIMARY KEY,
      api_key_id INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued',
      total INTEGER NOT NULL DEFAULT 0,
      completed INTEGER NOT NULL DEFAULT 0,
      results_json TEXT,
      created_at INTEGER NOT NULL,
      finished_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id TEXT NOT NULL,
      admin_username TEXT,
      action TEXT NOT NULL,
      target TEXT,
      details TEXT,
      ip TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit_logs(created_at);

    CREATE TABLE IF NOT EXISTS bot_sync_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_type TEXT NOT NULL,
      user_id TEXT NOT NULL,
      botnumber INTEGER DEFAULT 1,
      payload TEXT,
      processed INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_bot_sync_unprocessed ON bot_sync_events(processed, id);

    CREATE TABLE IF NOT EXISTS request_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id TEXT NOT NULL,
      channel TEXT NOT NULL,
      method TEXT NOT NULL,
      path TEXT NOT NULL,
      status_code INTEGER NOT NULL,
      duration_ms INTEGER NOT NULL,
      ip TEXT,
      user_id TEXT,
      api_key_prefix TEXT,
      api_key_tier TEXT,
      user_agent TEXT,
      error_message TEXT,
      meta_json TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_request_logs_created ON request_logs(created_at);
    CREATE INDEX IF NOT EXISTS idx_request_logs_channel ON request_logs(channel, status_code);

    CREATE TABLE IF NOT EXISTS checkout_wallets (
      coin TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      address TEXT NOT NULL,
      network TEXT NOT NULL,
      min_confirmations INTEGER DEFAULT 1,
      enabled INTEGER DEFAULT 1,
      updated_at INTEGER NOT NULL
    );
  `);

  const orderCols = db.prepare('PRAGMA table_info(purchase_orders)').all().map((c) => c.name);
  const addOrderCol = (name, def) => {
    if (!orderCols.includes(name)) {
      db.exec(`ALTER TABLE purchase_orders ADD COLUMN ${name} ${def}`);
    }
  };
  addOrderCol('coin', 'TEXT');
  addOrderCol('address', 'TEXT');
  addOrderCol('expected_crypto', 'REAL');
  addOrderCol('paid_crypto', 'REAL');
  addOrderCol('tx_hash', 'TEXT');
  addOrderCol('confirmations', 'INTEGER DEFAULT 0');
  addOrderCol('expires_at', 'INTEGER');
  addOrderCol('paid_at', 'INTEGER');
  addOrderCol('slot_count', 'INTEGER DEFAULT 1');
  addOrderCol('fulfilled_info', 'TEXT');
  addOrderCol('last_checked_at', 'INTEGER DEFAULT 0');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_purchase_orders_tx_hash ON purchase_orders(tx_hash) WHERE tx_hash IS NOT NULL');

  const seedWallet = db.prepare(
    'INSERT OR IGNORE INTO checkout_wallets (coin, name, address, network, min_confirmations, enabled, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?)'
  );
  const nowSeed = Date.now();
  seedWallet.run('LTC', 'Litecoin', 'LadGwSniZ8NnRjCNrZweuGQ1RYzDoKyvW1', 'Litecoin', 1, nowSeed);
  seedWallet.run('BTC', 'Bitcoin', 'bc1qmlsv72swtg0g8snhes78t7udfmlpm3h2erwegp', 'Bitcoin', 1, nowSeed);
  seedWallet.run('ETH', 'Ethereum', '0x519cc15ABe426E156Cb33C258e4C2FA23245e291', 'Ethereum', 1, nowSeed);
  seedWallet.run('SOL', 'Solana', '5osc8pEPQvcWndYgQ35o6JYx76XsEvdopA9fGHAi54dr', 'Solana', 1, nowSeed);
  seedWallet.run('BNB', 'BNB (BSC)', '0x519cc15ABe426E156Cb33C258e4C2FA23245e291', 'BSC', 1, nowSeed);
  seedWallet.run('USDT', 'USDT (ERC20)', '0x519cc15ABe426E156Cb33C258e4C2FA23245e291', 'Ethereum (ERC20)', 1, nowSeed);
} catch (e) {
  console.error('[DB] Ownership schema migration error:', e.message);
}

function query(sql, params = []) {
  try {
    const stmt = db.prepare(sql);
    const rows = stmt.all(...params);
    // Convert to plain JS objects
    return rows.map(r => ({ ...r }));
  } catch (err) {
    console.error(`[DB Query Error] ${sql}`, params, err);
    throw err;
  }
}

function get(sql, params = []) {
  try {
    const stmt = db.prepare(sql);
    const row = stmt.get(...params);
    return row ? { ...row } : null;
  } catch (err) {
    console.error(`[DB Get Error] ${sql}`, params, err);
    throw err;
  }
}

function run(sql, params = []) {
  try {
    const stmt = db.prepare(sql);
    return stmt.run(...params);
  } catch (err) {
    console.error(`[DB Run Error] ${sql}`, params, err);
    throw err;
  }
}

function isOwner(userId) {
  if (!userId) return false;
  const owners = config.owners || [];
  return owners.includes(String(userId).trim());
}

function getConfig() {
  try {
    return JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch {
    return config;
  }
}

function queueBotSync(eventType, userId, botnumber = 1, payload = null) {
  try {
    run(
      'INSERT INTO bot_sync_events (event_type, user_id, botnumber, payload, processed, created_at) VALUES (?, ?, ?, ?, 0, ?)',
      [String(eventType), String(userId), Number(botnumber) || 1, payload ? JSON.stringify(payload) : null, Date.now()]
    );
  } catch (err) {
    console.error('[DB Sync Queue Error]', err.message);
  }
}

function getDefaultDomain() {
  const cfg = getConfig();
  if (Array.isArray(cfg.domains) && cfg.domains.find(Boolean)) return cfg.domains.find(Boolean);
  if (Array.isArray(cfg.domain) && cfg.domain.find(Boolean)) return cfg.domain.find(Boolean);
  if (typeof cfg.domain === 'string' && cfg.domain.trim()) return cfg.domain.trim();
  return '';
}

function logBotAudit(botUserId, botnumber = 1, action = 'update', actorId = '', details = '') {
  try {
    run(
      'INSERT INTO bot_audit_logs (bot_user_id, botnumber, action, actor_id, details, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [String(botUserId), Number(botnumber) || 1, String(action), String(actorId || ''), String(details || ''), Date.now()]
    );
  } catch (err) {
    console.error('[DB Audit Log Error]', err.message);
  }
}

module.exports = {
  db,
  query,
  get,
  run,
  isOwner,
  getConfig,
  getDefaultDomain,
  queueBotSync,
  logBotAudit
};
