const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const { query, get, run, getConfig } = require('../db');
const {
  COIN_META,
  INVOICE_TTL_MS,
  getCoinPriceUsd,
  computeUniqueCryptoAmount,
  checkOrderOnChain
} = require('../services/checkoutService');

function generateKey(prefix = 'Exo-') {
  return `${prefix}${crypto.randomBytes(8).toString('hex')}`;
}

// Get license status
router.get('/', (req, res) => {
  try {
    const userId = req.user.id;
    const isUserOwner = req.user.isAdmin;

    const licenseInfo = get('SELECT * FROM usedLicenses WHERE user_id = ?', [userId]);
    const slotsRow = get('SELECT slots FROM slots WHERE user_id = ?', [userId]);
    const lbRow = get('SELECT networth, amount FROM leaderboard WHERE user_id = ?', [userId]);

    const botSlots = slotsRow?.slots || 1;
    const securedCount = lbRow?.amount || 0;
    const totalNetworth = lbRow?.networth || 0;

    let expiresAt = null;
    let isExpired = false;
    let daysRemaining = null;

    if (licenseInfo?.expiry) {
      try {
        const expEpoch = parseInt(licenseInfo.expiry, 10);
        const d = new Date(expEpoch);
        if (!isNaN(d.getTime()) && expEpoch < 8640000000000000) {
          expiresAt = d.toISOString();
          const diffMs = expEpoch - Date.now();
          isExpired = diffMs <= 0;
          daysRemaining = (diffMs / (1000 * 60 * 60 * 24)).toFixed(1);
        } else {
          expiresAt = 'Lifetime';
          daysRemaining = 'Lifetime';
        }
      } catch (e) {
        expiresAt = 'Lifetime';
        daysRemaining = 'Lifetime';
      }
    }

    res.json({
      success: true,
      data: {
        userId,
        isOwner: isUserOwner,
        hasLicense: !!licenseInfo || isUserOwner,
        licenseKey: licenseInfo?.license || (isUserOwner ? 'LIFETIME_OWNER_ACCESS' : null),
        isTrial: licenseInfo?.istrial === 1,
        expiresAt,
        isExpired,
        daysRemaining: isUserOwner ? 'Lifetime' : daysRemaining,
        botSlots,
        securedCount,
        totalNetworth
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Redeem license key
router.post('/redeem', (req, res) => {
  try {
    const userId = req.user.id;
    const { key } = req.body;

    if (!key || !key.trim()) {
      return res.status(400).json({ success: false, error: 'License key is required' });
    }

    const cleanKey = key.trim();

    // Check if key is available in licenses table
    const availableKey = get('SELECT * FROM licenses WHERE license = ?', [cleanKey]);

    if (!availableKey) {
      // Check if already used
      const alreadyUsed = get('SELECT * FROM usedLicenses WHERE license = ?', [cleanKey]);
      if (alreadyUsed) {
        return res.status(400).json({ success: false, error: 'This license key has already been redeemed!' });
      }
      return res.status(404).json({ success: false, error: 'Invalid license key.' });
    }

    // Calculate duration in milliseconds
    let durationDays = 30; // default 30 days
    if (availableKey.duration) {
      const dur = parseInt(availableKey.duration, 10);
      if (!isNaN(dur) && dur > 0) durationDays = dur;
    }

    const expiryTime = String(Date.now() + (durationDays * 24 * 60 * 60 * 1000));

    // Remove from unredeemed
    run('DELETE FROM licenses WHERE license = ?', [cleanKey]);

    // Check existing license
    const existing = get('SELECT * FROM usedLicenses WHERE user_id = ?', [userId]);
    if (existing) {
      // Extend expiry
      const currentExp = parseInt(existing.expiry, 10);
      const base = currentExp > Date.now() ? currentExp : Date.now();
      const newExp = String(base + (durationDays * 24 * 60 * 60 * 1000));
      run('UPDATE usedLicenses SET expiry = ?, license = ?, istrial = 0 WHERE user_id = ?', [newExp, cleanKey, userId]);
    } else {
      run(
        'INSERT INTO usedLicenses (license, user_id, expiry, istrial) VALUES (?, ?, ?, 0)',
        [cleanKey, userId, expiryTime]
      );
    }

    // Ensure slot exists
    const slotCheck = get('SELECT slots FROM slots WHERE user_id = ?', [userId]);
    if (!slotCheck) {
      run('INSERT INTO slots (user_id, slots) VALUES (?, 1)', [userId]);
    }

    res.json({
      success: true,
      message: `License successfully redeemed! Added ${durationDays} days.`
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Claim free trial
router.post('/trial', (req, res) => {
  try {
    const userId = req.user.id;

    // Check if user already claimed trial
    const claimed = get('SELECT trial FROM trial WHERE user_id = ?', [userId]);
    if (claimed) {
      return res.status(400).json({ success: false, error: 'You have already claimed your free trial!' });
    }

    const existingLicense = get('SELECT * FROM usedLicenses WHERE user_id = ?', [userId]);
    if (existingLicense && parseInt(existingLicense.expiry, 10) > Date.now()) {
      return res.status(400).json({ success: false, error: 'You already have an active license!' });
    }

    const trialKey = generateKey('ExoTrial-');
    const twelveHoursMs = 12 * 60 * 60 * 1000;
    const expiry = String(Date.now() + twelveHoursMs);

    run('INSERT INTO trial (user_id, trial) VALUES (?, ?)', [userId, '1']);

    if (existingLicense) {
      run(
        'UPDATE usedLicenses SET license = ?, expiry = ?, istrial = 1 WHERE user_id = ?',
        [trialKey, expiry, userId]
      );
    } else {
      run(
        'INSERT INTO usedLicenses (license, user_id, expiry, istrial) VALUES (?, ?, ?, 1)',
        [trialKey, userId, expiry]
      );
    }

    // Give 1 slot
    const slotCheck = get('SELECT slots FROM slots WHERE user_id = ?', [userId]);
    if (!slotCheck) {
      run('INSERT INTO slots (user_id, slots) VALUES (?, 1)', [userId]);
    }

    res.json({
      success: true,
      message: '12-Hour Free Trial activated!',
      key: trialKey
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Recover / Transfer account data using the old account's license key (prevents impersonation)
router.post('/recover', (req, res) => {
  try {
    const currentUserId = req.user.id;
    const { oldUserId, licenseKey, targetUserId } = req.body || {};

    const cleanKey = licenseKey ? String(licenseKey).trim() : '';
    const cleanOldId = oldUserId ? String(oldUserId).trim() : '';
    const toUser = (targetUserId && req.user.isAdmin) ? String(targetUserId).trim() : currentUserId;

    if (!cleanKey) {
      return res.status(400).json({ success: false, error: 'Old account license key is required to verify ownership' });
    }

    const licRow = get('SELECT user_id, license, expiry FROM usedLicenses WHERE license = ?', [cleanKey]);
    if (!licRow || !licRow.user_id) {
      return res.status(404).json({ success: false, error: 'License key not found or not linked to any account' });
    }

    const verifiedOldUser = String(licRow.user_id).trim();
    if (cleanOldId && cleanOldId !== verifiedOldUser) {
      return res.status(403).json({ success: false, error: 'License key does not match the specified old User ID' });
    }

    if (verifiedOldUser === toUser) {
      return res.status(400).json({ success: false, error: 'This license is already on your current account' });
    }

    const cfg = getConfig();
    if (Array.isArray(cfg.owners) && cfg.owners.includes(verifiedOldUser) && !req.user.isAdmin) {
      return res.status(403).json({ success: false, error: 'Cannot transfer an owner account' });
    }

    const newLicenseKey = generateKey(cfg.footer1 ? `${cfg.footer1}-` : 'secured-');

    // Transfer all data & rotate license key atomically from verifiedOldUser to toUser
    run('UPDATE accounts SET user_id = ? WHERE user_id = ?', [toUser, verifiedOldUser]);
    run('UPDATE accountsbyuser SET user_id = ? WHERE user_id = ?', [toUser, verifiedOldUser]);
    run('UPDATE usedLicenses SET user_id = ?, license = ? WHERE license = ?', [toUser, newLicenseKey, cleanKey]);
    run('UPDATE usedLicenses SET user_id = ? WHERE user_id = ?', [toUser, verifiedOldUser]);
    run('UPDATE slots SET user_id = ? WHERE user_id = ?', [toUser, verifiedOldUser]);
    run('UPDATE leaderboard SET user_id = ? WHERE user_id = ?', [toUser, verifiedOldUser]);
    run('UPDATE autosecure SET user_id = ? WHERE user_id = ?', [toUser, verifiedOldUser]);
    run('UPDATE profiles SET user_id = ? WHERE user_id = ?', [toUser, verifiedOldUser]);
    run('UPDATE settings SET user_id = ? WHERE user_id = ?', [toUser, verifiedOldUser]);

    res.json({
      success: true,
      message: `Verified license and transferred all data from ${verifiedOldUser} to ${toUser}!`,
      data: {
        newLicenseKey,
        expiresAt: licRow.expiry ? Number(licRow.expiry) : null
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

const PURCHASE_PLANS = [
  {
    id: 'monthly',
    name: 'Monthly',
    durationDays: 30,
    priceUsd: 10,
    badge: '30 Days',
    features: ['30 days full autosecure access', 'Webmail & OTP extraction', '1 concurrent bot slot', 'Passcode account sharing']
  },
  {
    id: 'quarterly',
    name: 'Quarterly',
    durationDays: 90,
    priceUsd: 25,
    badge: 'Popular',
    features: ['90 days full autosecure access', 'Priority proxy & checker tools', '2 concurrent bot slots', 'Discord OAuth & embed designer']
  },
  {
    id: 'yearly',
    name: 'Yearly',
    durationDays: 365,
    priceUsd: 90,
    badge: 'Best Value',
    features: ['365 days full autosecure access', '3 concurrent bot slots', 'All securing & webmail modules', 'Priority support']
  },
  {
    id: 'lifetime',
    name: 'Lifetime',
    durationDays: 36500,
    priceUsd: 120,
    badge: 'Permanent',
    features: ['Lifetime access & updates', '5 concurrent bot slots', 'All securing & webmail modules', 'Priority support']
  }
];

const API_PLANS = [
  {
    id: 'api_starter',
    name: 'Public API Access',
    durationDays: 30,
    priceUsd: 12,
    rateLimitPerMin: 100,
    badge: '100 / min',
    features: ['100 requests / minute', '10,000 requests / day', '250,000 requests / month', 'Full v1 verify, secure, bulk & webmail API']
  }
];

const BOT_SLOT_DURATIONS = [
  { id: 'slot_30d', name: '30 Days', durationDays: 30, pricePerSlotUsd: 5, badge: 'Monthly' },
  { id: 'slot_90d', name: '90 Days', durationDays: 90, pricePerSlotUsd: 12, badge: 'Save 20%' },
  { id: 'slot_365d', name: '365 Days', durationDays: 365, pricePerSlotUsd: 40, badge: 'Save 33%' },
  { id: 'slot_lifetime', name: 'Lifetime', durationDays: 36500, pricePerSlotUsd: 60, badge: 'Permanent' }
];

router.get('/plans', (req, res) => {
  const cfg = getConfig();
  const discordUrl = cfg.discordServer && cfg.discordServer !== 'https://discord.gg/' ? cfg.discordServer : (cfg.shoplink || cfg.discordServer || 'https://discord.gg/');
  const wallets = query('SELECT coin, name, network, min_confirmations FROM checkout_wallets WHERE enabled = 1 ORDER BY rowid ASC');
  res.json({
    success: true,
    data: {
      plans: PURCHASE_PLANS,
      apiPlans: API_PLANS,
      slotDurations: BOT_SLOT_DURATIONS,
      wallets,
      discordServer: discordUrl,
      shopLink: cfg.shoplink || null
    }
  });
});

function canAccessOrder(order, user) {
  if (!order || !user) return false;
  if (user.isAdmin) return true;
  if (order.user_id && user.id && String(order.user_id) === String(user.id)) return true;
  if (order.web_user_id && user.webUserId && Number(order.web_user_id) === Number(user.webUserId)) return true;
  return false;
}

function serializeInvoice(order) {
  if (!order) return null;
  const meta = COIN_META[String(order.coin || '').toUpperCase()] || {};
  let fulfilled = null;
  if (order.status === 'completed' && order.fulfilled_info) {
    try { fulfilled = JSON.parse(order.fulfilled_info); } catch (_) {}
  }
  const wallet = order.coin ? get('SELECT min_confirmations, network FROM checkout_wallets WHERE coin = ?', [order.coin]) : null;
  return {
    id: order.id,
    order_ref: order.order_ref,
    plan_id: order.plan_id,
    plan_name: order.plan_name,
    amount_usd: order.amount_usd,
    coin: order.coin,
    network: wallet?.network || order.coin,
    address: order.address,
    expected_crypto: order.expected_crypto,
    paid_crypto: order.paid_crypto,
    tx_hash: order.tx_hash,
    tx_url: order.tx_hash && meta.explorerTx ? `${meta.explorerTx}${encodeURIComponent(order.tx_hash)}` : null,
    confirmations: order.confirmations || 0,
    min_confirmations: wallet?.min_confirmations || 1,
    status: order.status,
    created_at: order.created_at,
    expires_at: order.expires_at,
    paid_at: order.paid_at,
    fulfilled
  };
}

router.get('/orders', (req, res) => {
  try {
    const rows = query(
      'SELECT id, order_ref, plan_id, plan_name, amount_usd, coin, expected_crypto, tx_hash, status, created_at, expires_at FROM purchase_orders WHERE user_id = ? OR web_user_id = ? ORDER BY id DESC LIMIT 20',
      [req.user.id, req.user.webUserId]
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/order', async (req, res) => {
  try {
    const { planId, durationMonths = 1, slotCount = 1, coin = 'LTC' } = req.body || {};
    const autosecurePlan = PURCHASE_PLANS.find(p => p.id === planId);
    const apiPlan = API_PLANS.find(p => p.id === planId);
    const slotPlan = BOT_SLOT_DURATIONS.find(p => p.id === planId);

    if (!autosecurePlan && !apiPlan && !slotPlan) {
      return res.status(400).json({ success: false, error: 'Invalid plan selected' });
    }

    const openCount = get(
      "SELECT COUNT(*) as cnt FROM purchase_orders WHERE (user_id = ? OR web_user_id = ?) AND status IN ('pending', 'confirming') AND (expires_at IS NULL OR expires_at > ?)",
      [req.user.id, req.user.webUserId || null, Date.now()]
    )?.cnt || 0;
    if (openCount >= 5) {
      return res.status(429).json({ success: false, error: 'You already have 5 active pending invoices. Complete or cancel one first.' });
    }

    const coinCode = String(coin || 'LTC').toUpperCase();
    const wallet = get('SELECT * FROM checkout_wallets WHERE coin = ? AND enabled = 1', [coinCode]);
    if (!wallet || !wallet.address) {
      return res.status(400).json({ success: false, error: `${coinCode} payments are currently unavailable` });
    }

    let orderPlanName = '';
    let amountUsd = 0;
    let qty = 1;

    if (autosecurePlan) {
      orderPlanName = `Autosecure · ${autosecurePlan.name}`;
      amountUsd = autosecurePlan.priceUsd;
    } else if (apiPlan) {
      const allowedMonths = [1, 3, 6, 12];
      const months = allowedMonths.includes(Number(durationMonths)) ? Number(durationMonths) : 1;
      orderPlanName = `${apiPlan.name} (${months}mo)`;
      amountUsd = apiPlan.priceUsd * months;
    } else if (slotPlan) {
      qty = Math.max(1, Math.min(25, parseInt(slotCount, 10) || 1));
      orderPlanName = `${qty} Bot Slot${qty > 1 ? 's' : ''} · ${slotPlan.name}`;
      amountUsd = slotPlan.pricePerSlotUsd * qty;
    }

    const priceUsd = await getCoinPriceUsd(coinCode);
    const expectedCrypto = computeUniqueCryptoAmount(coinCode, amountUsd, priceUsd);

    const orderRef = `SC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const now = Date.now();
    const expiresAt = now + INVOICE_TTL_MS;

    run(
      `INSERT INTO purchase_orders (
        order_ref, user_id, web_user_id, plan_id, plan_name, amount_usd,
        coin, address, expected_crypto, slot_count, status, created_at, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
      [orderRef, req.user.id, req.user.webUserId || null, planId, orderPlanName, amountUsd, coinCode, wallet.address, expectedCrypto, qty, now, expiresAt]
    );

    const created = get('SELECT * FROM purchase_orders WHERE order_ref = ?', [orderRef]);
    res.json({ success: true, data: serializeInvoice(created) });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/invoice/:ref', (req, res) => {
  try {
    const ref = String(req.params.ref || '').trim().toUpperCase();
    if (!/^SC-[A-F0-9]{8}$/.test(ref)) {
      return res.status(400).json({ success: false, error: 'Invalid invoice reference' });
    }
    const order = get('SELECT * FROM purchase_orders WHERE order_ref = ?', [ref]);
    if (!order || !canAccessOrder(order, req.user)) {
      return res.status(404).json({ success: false, error: 'Invoice not found' });
    }
    if (order.status === 'pending' && order.expires_at && Date.now() > order.expires_at) {
      run("UPDATE purchase_orders SET status = 'expired' WHERE id = ? AND status = 'pending'", [order.id]);
      order.status = 'expired';
    }
    res.json({ success: true, data: serializeInvoice(order) });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/invoice/:ref/check', async (req, res) => {
  try {
    const ref = String(req.params.ref || '').trim().toUpperCase();
    if (!/^SC-[A-F0-9]{8}$/.test(ref)) {
      return res.status(400).json({ success: false, error: 'Invalid invoice reference' });
    }
    const order = get('SELECT * FROM purchase_orders WHERE order_ref = ?', [ref]);
    if (!order || !canAccessOrder(order, req.user)) {
      return res.status(404).json({ success: false, error: 'Invoice not found' });
    }
    if (order.status === 'completed' || order.status === 'cancelled' || order.status === 'expired') {
      return res.json({ success: true, data: serializeInvoice(order) });
    }
    const lastCheck = Number(order.last_checked_at || 0);
    if (Date.now() - lastCheck < 5000) {
      return res.json({ success: true, throttled: true, data: serializeInvoice(order) });
    }
    const updated = await checkOrderOnChain(order);
    res.json({ success: true, data: serializeInvoice(updated) });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/invoice/:ref/cancel', (req, res) => {
  try {
    const ref = String(req.params.ref || '').trim().toUpperCase();
    if (!/^SC-[A-F0-9]{8}$/.test(ref)) {
      return res.status(400).json({ success: false, error: 'Invalid invoice reference' });
    }
    const order = get('SELECT * FROM purchase_orders WHERE order_ref = ?', [ref]);
    if (!order || !canAccessOrder(order, req.user)) {
      return res.status(404).json({ success: false, error: 'Invoice not found' });
    }
    if (order.status !== 'pending') {
      return res.status(400).json({ success: false, error: `Cannot cancel invoice with status "${order.status}"` });
    }
    run("UPDATE purchase_orders SET status = 'cancelled' WHERE id = ? AND status = 'pending'", [order.id]);
    const updated = get('SELECT * FROM purchase_orders WHERE id = ?', [order.id]);
    res.json({ success: true, data: serializeInvoice(updated) });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
