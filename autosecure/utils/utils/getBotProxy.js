const { queryParams } = require('../../../db/database');
const config = require('../../../config.json');

/**
 * Selects a proxy string according to bot extra_settings.proxy_pool ('main' | 'custom').
 * Falls back to main pool (config.proxy) if custom pool has no configured proxies.
 */
module.exports = async function getBotProxy(settings = {}, userId = null) {
  let ex = {};
  try { ex = settings?.extra_settings ? JSON.parse(settings.extra_settings) : {}; } catch (_) {}

  if (ex.proxy_pool === 'custom' && (userId || settings?.user_id)) {
    try {
      const uid = userId || settings.user_id;
      const rows = await queryParams('SELECT proxy FROM proxies WHERE user_id = ?', [String(uid)]);
      const list = (rows || []).map(r => r.proxy).filter(Boolean);
      if (list.length > 0) {
        return list[Math.floor(Math.random() * list.length)];
      }
    } catch (_) {}
  }

  const mainList = Array.isArray(config.proxy) ? config.proxy.filter(Boolean) : (config.proxy ? [config.proxy] : []);
  if (!mainList.length) return null;
  return mainList[Math.floor(Math.random() * mainList.length)];
};
