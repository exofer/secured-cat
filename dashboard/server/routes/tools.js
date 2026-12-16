const express = require('express');
const router = express.Router();
const { query, get, run, getConfig } = require('../db');
const { bancheck } = require('../../../autosecure/utils/bancheckappeal/bancheck');
const { appealmsg } = require('../../../autosecure/utils/bancheckappeal/appealmsg');
const { getDonutStats } = require('../../../autosecure/utils/donutapi/getDonutStats');
const {
  checkSSID,
  changeSkin,
  changeIGN,
  getHypixelStatus,
  getPlayerStats,
  checkAccountLocked,
  checkLunarCosmetics,
  checkAccountBan,
  requestOTPCode
} = require('../services/minecraftService');
const {
  STARTING_PRICE,
  THREE_LETTER_BONUS,
  RANK_PRICES,
  GIFTED_CONFIG,
  SKYBLOCK_MULTIPLIERS,
  DONUT_SMP_CONFIG,
  CAPE_PRICES,
  calculateAccountValue
} = require('../../../autosecure/utils/accounts/valueCalculator');

// SSID Checker
router.post('/ssid/check', async (req, res) => {
  try {
    const { ssid } = req.body;
    if (!ssid) return res.status(400).json({ success: false, error: 'SSID required' });

    const result = await checkSSID(ssid.trim());
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Change Skin
router.post('/ssid/change-skin', async (req, res) => {
  try {
    const { ssid, skinUrl, variant = 'classic' } = req.body;
    if (!ssid || !skinUrl) {
      return res.status(400).json({ success: false, error: 'SSID and Skin URL required' });
    }

    const result = await changeSkin(ssid.trim(), skinUrl.trim(), variant);
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Change IGN
router.post('/ssid/change-ign', async (req, res) => {
  try {
    const { ssid, newName } = req.body;
    if (!ssid || !newName) {
      return res.status(400).json({ success: false, error: 'SSID and New Name required' });
    }

    const result = await changeIGN(ssid.trim(), newName.trim());
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Hypixel Online Status
router.post('/hypixel/status', async (req, res) => {
  try {
    const { username } = req.body;
    if (!username) return res.status(400).json({ success: false, error: 'Username or UUID required' });

    const result = await getHypixelStatus(username.trim());
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Hypixel Stats
router.post('/hypixel/stats', async (req, res) => {
  try {
    const { username } = req.body;
    if (!username) return res.status(400).json({ success: false, error: 'Username required' });

    const result = await getPlayerStats(username.trim());
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Lunar Cosmetics
router.post('/cosmetics', async (req, res) => {
  try {
    const { ssid } = req.body;
    if (!ssid) return res.status(400).json({ success: false, error: 'SSID required' });

    const result = await checkLunarCosmetics(ssid.trim());
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Ban Check
router.post('/check-ban', async (req, res) => {
  try {
    const { ssid } = req.body;
    if (!ssid) return res.status(400).json({ success: false, error: 'SSID required' });

    const result = await checkAccountBan(ssid.trim());
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Check Locked MS Account
router.post('/check-locked', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ success: false, error: 'Email required' });

    const result = await checkAccountLocked(email.trim());
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Request OTP
router.post('/request-otp', async (req, res) => {
  try {
    const { email, securityProof } = req.body;
    if (!email) return res.status(400).json({ success: false, error: 'Email required' });

    const result = await requestOTPCode(email.trim(), securityProof);
    if (!result.success) return res.status(400).json(result);
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Quarantine - List
router.get('/quarantine', (req, res) => {
  try {
    const userId = req.user.id;
    const isAdmin = req.user.isAdmin;
    const { scope = 'user' } = req.query;

    const list = query(
      isAdmin && scope === 'all'
        ? 'SELECT * FROM quarantine ORDER BY time DESC'
        : 'SELECT * FROM quarantine WHERE user_id = ? ORDER BY time DESC',
      isAdmin && scope === 'all' ? [] : [userId]
    );

    res.json({ success: true, quarantine: list });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Quarantine - Add
router.post('/quarantine', (req, res) => {
  try {
    const userId = req.user.id;
    const { id, ssid, uuid, name } = req.body;

    const qId = id || Math.random().toString(36).substring(2, 10);
    const timeNow = String(Date.now());

    run(
      'INSERT INTO quarantine (id, user_id, ssid, uuid, name, time) VALUES (?, ?, ?, ?, ?, ?)',
      [qId, userId, ssid || '', uuid || '', name || 'Unknown', timeNow]
    );

    res.json({ success: true, message: 'Account added to quarantine', id: qId });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Quarantine - Remove
router.delete('/quarantine/:id', (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;

    if (req.user.isAdmin) {
      run('DELETE FROM quarantine WHERE id = ?', [id]);
    } else {
      run('DELETE FROM quarantine WHERE id = ? AND user_id = ?', [id, userId]);
    }

    res.json({ success: true, message: 'Removed from quarantine' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Account Value Calculator Rules
router.get('/value/rules', (req, res) => {
  res.json({
    success: true,
    data: {
      startingPrice: STARTING_PRICE,
      threeLetterBonus: THREE_LETTER_BONUS,
      rankPrices: RANK_PRICES,
      giftedConfig: GIFTED_CONFIG,
      skyblockMultipliers: SKYBLOCK_MULTIPLIERS,
      donutSmpConfig: DONUT_SMP_CONFIG,
      capePrices: CAPE_PRICES
    }
  });
});

// Account Value Calculator
router.post('/value', (req, res) => {
  try {
    const {
      username = '',
      rank = 'None',
      gifted = 0,
      skyblockNetworthMillions = 0,
      skyblockNetworth = null,
      capes = [],
      donutDays = 0,
      donutCoinsMillions = 0,
      donutPlus = false
    } = req.body || {};

    const networthCoins = skyblockNetworth !== null && skyblockNetworth !== undefined
      ? Number(skyblockNetworth) || 0
      : (Number(skyblockNetworthMillions) || 0) * 1_000_000;

    const result = calculateAccountValue({
      username,
      rank,
      gifted,
      skyblockNetworth: networthCoins,
      capes,
      donutDays,
      donutCoinsMillions,
      donutPlus
    });

    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// DonutSMP Stats Lookup (donutapi.xyz)
router.post('/donut/stats', async (req, res) => {
  try {
    const username = String(req.body?.username || '').trim();
    if (!username) return res.status(400).json({ success: false, error: 'Username is required' });

    const envKey = process.env.DONUT_API_KEY && process.env.DONUT_API_KEY.trim();
    const cfgKey = typeof getConfig()?.donutApiKey === 'string' ? getConfig().donutApiKey.trim() : '';
    const dbRow = get('SELECT apikey FROM apikey WHERE id = 3');
    const key = envKey || cfgKey || (dbRow?.apikey ? String(dbRow.apikey).trim() : null);

    const result = await getDonutStats(username, key);
    if (!result.ok) {
      return res.status(result.needsKey ? 400 : 404).json({ success: false, error: result.error, needsKey: Boolean(result.needsKey) });
    }
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Hypixel Security Ban Appeal (/appeal)
router.post('/appeal', async (req, res) => {
  try {
    const ssid = String(req.body?.ssid || '').trim();
    if (!ssid) return res.status(400).json({ success: false, error: 'SSID token is required' });

    const banData = await bancheck(ssid);
    if (banData.banReason === 'invalid_token') {
      return res.status(400).json({ success: false, error: 'Invalid or expired SSID token' });
    }
    if (!banData.username) {
      return res.status(400).json({ success: false, error: 'Could not retrieve Minecraft profile data for this SSID' });
    }
    if (banData.ban === "Couldn't check ban:") {
      return res.status(400).json({ success: false, error: `Could not check ban: ${banData.banReason || 'unknown'}` });
    }
    if (!banData.ban) {
      return res.json({
        success: true,
        data: {
          appealed: false,
          username: banData.username,
          status: 'not_banned',
          title: 'Account Not Banned',
          description: `${banData.username} is not currently banned on Hypixel — no appeal needed.`
        }
      });
    }
    if (banData.banReason !== 'security') {
      return res.status(400).json({
        success: false,
        error: `Only security bans can be auto-appealed. ${banData.username} is banned for: ${banData.banReason || 'unknown'} (Ban ID: ${banData.banId || 'N/A'})`
      });
    }

    const msg = await appealmsg(req.user.id, ssid);
    const firstEmbed = msg?.embeds?.[0]?.toJSON ? msg.embeds[0].toJSON() : (msg?.embeds?.[0] || {});
    res.json({
      success: true,
      data: {
        appealed: true,
        username: banData.username,
        status: 'submitted',
        title: firstEmbed.title || 'Security Ban Appeal Processed',
        description: firstEmbed.description || msg?.content || `Appeal request processed for ${banData.username}.`,
        fields: firstEmbed.fields || []
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
