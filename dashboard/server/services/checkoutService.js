const crypto = require('crypto');
const axios = require('axios');
const { query, get, run } = require('../db');

const API_TIERS = {
  api_starter: { id: 'starter', name: 'Starter API', rateLimitPerMin: 30, dailyQuota: 500, monthlyQuota: 10000 },
  api_pro: { id: 'pro', name: 'Pro API', rateLimitPerMin: 120, dailyQuota: 5000, monthlyQuota: 100000 },
  api_enterprise: { id: 'enterprise', name: 'Enterprise API', rateLimitPerMin: 300, dailyQuota: 50000, monthlyQuota: 1000000 }
};

const COIN_META = {
  LTC: { coingeckoId: 'litecoin', ccSym: 'LTC', decimals: 6, step: 0.00001, explorerTx: 'https://litecoinspace.org/tx/' },
  BTC: { coingeckoId: 'bitcoin', ccSym: 'BTC', decimals: 6, step: 0.000005, explorerTx: 'https://mempool.space/tx/' },
  ETH: { coingeckoId: 'ethereum', ccSym: 'ETH', decimals: 6, step: 0.00001, explorerTx: 'https://eth.blockscout.com/tx/' },
  SOL: { coingeckoId: 'solana', ccSym: 'SOL', decimals: 5, step: 0.0001, explorerTx: 'https://solscan.io/tx/' },
  BNB: { coingeckoId: 'binancecoin', ccSym: 'BNB', decimals: 5, step: 0.0001, explorerTx: 'https://bsc.blockscout.com/tx/' },
  USDT: { coingeckoId: 'tether', ccSym: 'USDT', decimals: 2, step: 0.01, explorerTx: 'https://eth.blockscout.com/tx/' }
};

const USDT_ERC20_CONTRACT = '0xdac17f958d2ee523a2206206994597c13d831ec7';
const priceCache = new Map();
const INVOICE_TTL_MS = 30 * 60 * 1000;

function validateWalletAddress(coin, address) {
  const addr = String(address || '').trim();
  if (!addr) return false;
  switch (String(coin || '').toUpperCase()) {
    case 'LTC':
      return /^(ltc1[a-z0-9]{38,58}|[LM3][a-km-zA-HJ-NP-Z1-9]{26,34})$/.test(addr);
    case 'BTC':
      return /^(bc1[a-z0-9]{38,58}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/.test(addr);
    case 'ETH':
    case 'BNB':
    case 'USDT':
      return /^0x[a-fA-F0-9]{40}$/.test(addr);
    case 'SOL':
      return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(addr);
    default:
      return false;
  }
}

async function getCoinPriceUsd(coin) {
  const c = String(coin || '').toUpperCase();
  if (c === 'USDT') return 1.0;
  const meta = COIN_META[c];
  if (!meta) throw new Error(`Unsupported coin: ${c}`);

  const cached = priceCache.get(c);
  if (cached && Date.now() - cached.ts < 60000) return cached.usd;

  let usd = null;
  try {
    const res = await axios.get(`https://api.coingecko.com/api/v3/simple/price?ids=${meta.coingeckoId}&vs_currencies=usd`, { timeout: 7000 });
    const val = Number(res.data?.[meta.coingeckoId]?.usd);
    if (Number.isFinite(val) && val > 0) usd = val;
  } catch (_) {}

  if (!usd) {
    try {
      const res = await axios.get(`https://min-api.cryptocompare.com/data/price?fsym=${meta.ccSym}&tsyms=USD`, { timeout: 7000 });
      const val = Number(res.data?.USD);
      if (Number.isFinite(val) && val > 0) usd = val;
    } catch (_) {}
  }

  if (!usd) {
    if (cached?.usd) return cached.usd;
    throw new Error(`Unable to fetch live ${c} price`);
  }

  priceCache.set(c, { usd, ts: Date.now() });
  return usd;
}

function computeUniqueCryptoAmount(coin, amountUsd, priceUsd) {
  const meta = COIN_META[coin] || { decimals: 6, step: 0.00001 };
  const base = Number((amountUsd / priceUsd).toFixed(meta.decimals));
  const step = Math.max(meta.step, Number((base * 0.003).toFixed(meta.decimals)) || meta.step);
  const activeOrders = query(
    "SELECT expected_crypto FROM purchase_orders WHERE coin = ? AND status IN ('pending', 'confirming') AND (expires_at IS NULL OR expires_at > ?)",
    [coin, Date.now()]
  );
  const used = new Set(activeOrders.map((r) => Number(r.expected_crypto).toFixed(meta.decimals)));

  let candidate = base;
  for (let i = 0; i < 99; i++) {
    const formatted = candidate.toFixed(meta.decimals);
    if (!used.has(formatted)) {
      return Number(formatted);
    }
    candidate = Number((candidate + step).toFixed(meta.decimals));
  }
  return Number((base + step).toFixed(meta.decimals));
}

function generateLicenseKey() {
  const part = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  return `SC-${part()}-${part()}-${part()}`;
}

function generateApiKey() {
  const secret = crypto.randomBytes(24).toString('hex');
  const fullKey = `sc_live_${secret}`;
  const prefix = fullKey.slice(0, 16);
  const hash = crypto.createHash('sha256').update(fullKey).digest('hex');
  return { fullKey, prefix, hash };
}

function fulfillOrderAtomically(order, { txHash = null, paidCrypto = null, confirmations = 1 } = {}) {
  const now = Date.now();
  const safeTxHash = txHash ? String(txHash).trim() : null;

  if (safeTxHash) {
    const dup = get('SELECT id FROM purchase_orders WHERE tx_hash = ? AND id != ?', [safeTxHash, order.id]);
    if (dup) {
      throw new Error('Transaction hash already claimed by another order');
    }
  }

  let fulfilledPayload = {};
  const apiTier = API_TIERS[order.plan_id];
  const durationMap = { monthly: 30, quarterly: 90, yearly: 365, lifetime: 36500 };

  if (apiTier) {
    const { fullKey, prefix, hash } = generateApiKey();
    const today = new Date().toISOString().slice(0, 10);
    const month = today.slice(0, 7);
    fulfilledPayload = { kind: 'api', tier: apiTier.name, apiKey: fullKey, prefix };

    const upd = run(
      "UPDATE purchase_orders SET status = 'completed', tx_hash = COALESCE(?, tx_hash), paid_crypto = COALESCE(?, paid_crypto), confirmations = ?, paid_at = COALESCE(paid_at, ?), fulfilled_info = ? WHERE id = ? AND status IN ('pending', 'confirming')",
      [safeTxHash, paidCrypto, confirmations, now, JSON.stringify(fulfilledPayload), order.id]
    );
    if (!upd.changes) return { alreadyFulfilled: true };

    run(
      `INSERT INTO api_keys (
        key_hash, key_prefix, name, user_id, web_user_id, tier,
        rate_limit_per_min, daily_quota, monthly_quota,
        requests_today, requests_month, last_reset_day, last_reset_month, is_active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, 1, ?)`,
      [hash, prefix, `${apiTier.name} (${order.order_ref})`, order.user_id, order.web_user_id || null, apiTier.id, apiTier.rateLimitPerMin, apiTier.dailyQuota, apiTier.monthlyQuota, today, month, now]
    );
    return { success: true, fulfilled: fulfilledPayload };
  }

  if (String(order.plan_id).startsWith('slot_')) {
    const qty = Math.max(1, parseInt(order.slot_count, 10) || 1);
    fulfilledPayload = { kind: 'slots', slotsAdded: qty };
    const upd = run(
      "UPDATE purchase_orders SET status = 'completed', tx_hash = COALESCE(?, tx_hash), paid_crypto = COALESCE(?, paid_crypto), confirmations = ?, paid_at = COALESCE(paid_at, ?), fulfilled_info = ? WHERE id = ? AND status IN ('pending', 'confirming')",
      [safeTxHash, paidCrypto, confirmations, now, JSON.stringify(fulfilledPayload), order.id]
    );
    if (!upd.changes) return { alreadyFulfilled: true };

    const existingSlot = get('SELECT slots FROM slots WHERE user_id = ?', [order.user_id]);
    if (existingSlot) {
      run('UPDATE slots SET slots = COALESCE(slots, 1) + ? WHERE user_id = ?', [qty, order.user_id]);
    } else {
      run('INSERT INTO slots (user_id, slots) VALUES (?, ?)', [order.user_id, 1 + qty]);
    }
    return { success: true, fulfilled: fulfilledPayload };
  }

  const days = durationMap[order.plan_id] || 30;
  const key = generateLicenseKey();
  const addMs = days * 24 * 60 * 60 * 1000;
  const existing = get('SELECT * FROM usedLicenses WHERE user_id = ?', [order.user_id]);
  const baseExp = existing ? Math.max(now, parseInt(existing.expiry, 10) || now) : now;
  const nextExp = baseExp + addMs;
  fulfilledPayload = { kind: 'license', days, expiresAt: nextExp, key: existing ? existing.license : key };

  const upd = run(
    "UPDATE purchase_orders SET status = 'completed', tx_hash = COALESCE(?, tx_hash), paid_crypto = COALESCE(?, paid_crypto), confirmations = ?, paid_at = COALESCE(paid_at, ?), fulfilled_info = ? WHERE id = ? AND status IN ('pending', 'confirming')",
    [safeTxHash, paidCrypto, confirmations, now, JSON.stringify(fulfilledPayload), order.id]
  );
  if (!upd.changes) return { alreadyFulfilled: true };

  if (existing) {
    run('UPDATE usedLicenses SET expiry = ?, istrial = 0 WHERE user_id = ?', [String(nextExp), order.user_id]);
  } else {
    run('INSERT INTO usedLicenses (license, user_id, expiry, istrial) VALUES (?, ?, ?, 0)', [key, order.user_id, String(nextExp)]);
  }
  return { success: true, fulfilled: fulfilledPayload };
}

function isTxClaimedElsewhere(txHash, orderId) {
  if (!txHash) return false;
  return Boolean(get('SELECT id FROM purchase_orders WHERE tx_hash = ? AND id != ?', [String(txHash), orderId]));
}

async function checkOrderOnChain(order) {
  if (!order || !order.coin || !order.address || !order.expected_crypto) return order;
  if (order.status === 'completed' || order.status === 'cancelled' || order.status === 'expired') return order;

  const now = Date.now();
  if (order.expires_at && now > order.expires_at && order.status === 'pending') {
    run("UPDATE purchase_orders SET status = 'expired' WHERE id = ? AND status = 'pending'", [order.id]);
    return get('SELECT * FROM purchase_orders WHERE id = ?', [order.id]);
  }

  const coin = String(order.coin).toUpperCase();
  const wallet = get('SELECT min_confirmations FROM checkout_wallets WHERE coin = ?', [coin]);
  const minConf = Math.max(1, Number(wallet?.min_confirmations) || 1);
  const minAccepted = Number(order.expected_crypto) * 0.998;
  const createdSec = Math.floor((Number(order.created_at) - 60000) / 1000);

  run('UPDATE purchase_orders SET last_checked_at = ? WHERE id = ?', [now, order.id]);

  let matched = null; // { txHash, amount, confirmed, confirmations }

  try {
    if (coin === 'LTC') {
      try {
        const res = await axios.get(`https://litecoinspace.org/api/address/${order.address}/txs`, { timeout: 8000 });
        for (const tx of Array.isArray(res.data) ? res.data : []) {
          const txTime = tx.status?.block_time || Math.floor(now / 1000);
          if (tx.status?.confirmed && txTime < createdSec) continue;
          if (isTxClaimedElsewhere(tx.txid, order.id)) continue;
          const sat = (tx.vout || []).filter((v) => v.scriptpubkey_address === order.address).reduce((s, v) => s + Number(v.value || 0), 0);
          const amt = sat / 1e8;
          if (amt >= minAccepted) {
            matched = { txHash: tx.txid, amount: amt, confirmed: Boolean(tx.status?.confirmed), confirmations: tx.status?.confirmed ? minConf : 0 };
            break;
          }
        }
      } catch (_) {
        const res = await axios.get(`https://api.blockcypher.com/v1/ltc/main/addrs/${order.address}`, { timeout: 8000 });
        const refs = [...(res.data?.txrefs || []), ...(res.data?.unconfirmed_txrefs || [])];
        for (const tx of refs) {
          if (tx.tx_output_n < 0) continue;
          const txMs = tx.confirmed ? new Date(tx.confirmed).getTime() : (tx.received ? new Date(tx.received).getTime() : now);
          if (txMs < Number(order.created_at) - 60000) continue;
          if (isTxClaimedElsewhere(tx.tx_hash, order.id)) continue;
          const amt = Number(tx.value || 0) / 1e8;
          if (amt >= minAccepted) {
            const confs = Number(tx.confirmations || 0);
            matched = { txHash: tx.tx_hash, amount: amt, confirmed: confs >= minConf, confirmations: confs };
            break;
          }
        }
      }
    } else if (coin === 'BTC') {
      const res = await axios.get(`https://mempool.space/api/address/${order.address}/txs`, { timeout: 8000 });
      for (const tx of Array.isArray(res.data) ? res.data : []) {
        const txTime = tx.status?.block_time || Math.floor(now / 1000);
        if (tx.status?.confirmed && txTime < createdSec) continue;
        if (isTxClaimedElsewhere(tx.txid, order.id)) continue;
        const sat = (tx.vout || []).filter((v) => v.scriptpubkey_address === order.address).reduce((s, v) => s + Number(v.value || 0), 0);
        const amt = sat / 1e8;
        if (amt >= minAccepted) {
          matched = { txHash: tx.txid, amount: amt, confirmed: Boolean(tx.status?.confirmed), confirmations: tx.status?.confirmed ? minConf : 0 };
          break;
        }
      }
    } else if (coin === 'SOL') {
      const sigRes = await axios.post('https://api.mainnet-beta.solana.com', {
        jsonrpc: '2.0', id: 1, method: 'getSignaturesForAddress', params: [order.address, { limit: 10 }]
      }, { timeout: 8000 });
      for (const s of sigRes.data?.result || []) {
        if (s.err) continue;
        if (s.blockTime && s.blockTime < createdSec) continue;
        if (isTxClaimedElsewhere(s.signature, order.id)) continue;
        const txRes = await axios.post('https://api.mainnet-beta.solana.com', {
          jsonrpc: '2.0', id: 2, method: 'getTransaction', params: [s.signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }]
        }, { timeout: 8000 });
        const meta = txRes.data?.result?.meta;
        const keys = txRes.data?.result?.transaction?.message?.accountKeys?.map((k) => (typeof k === 'string' ? k : k.pubkey)) || [];
        const idx = keys.indexOf(order.address);
        if (meta && idx >= 0) {
          const amt = ((meta.postBalances[idx] || 0) - (meta.preBalances[idx] || 0)) / 1e9;
          if (amt >= minAccepted) {
            const conf = s.confirmationStatus === 'finalized' || s.confirmationStatus === 'confirmed';
            matched = { txHash: s.signature, amount: amt, confirmed: conf, confirmations: conf ? minConf : 0 };
            break;
          }
        }
      }
    } else if (coin === 'ETH' || coin === 'BNB') {
      const base = coin === 'ETH' ? 'https://eth.blockscout.com/api/v2' : 'https://bsc.blockscout.com/api/v2';
      const res = await axios.get(`${base}/addresses/${order.address}/transactions`, { timeout: 8000 });
      for (const tx of res.data?.items || []) {
        if (tx.to?.hash?.toLowerCase() !== order.address.toLowerCase()) continue;
        const txMs = tx.timestamp ? new Date(tx.timestamp).getTime() : now;
        if (txMs < Number(order.created_at) - 60000) continue;
        if (isTxClaimedElsewhere(tx.hash, order.id)) continue;
        const amt = Number(tx.value || 0) / 1e18;
        if (amt >= minAccepted) {
          const confs = Number(tx.confirmations ?? (tx.status === 'ok' ? 1 : 0));
          const conf = tx.status === 'ok' && confs >= minConf;
          matched = { txHash: tx.hash, amount: amt, confirmed: conf, confirmations: confs };
          break;
        }
      }
    } else if (coin === 'USDT') {
      const res = await axios.get(`https://eth.blockscout.com/api/v2/addresses/${order.address}/token-transfers?type=ERC-20`, { timeout: 8000 });
      for (const t of res.data?.items || []) {
        if (t.to?.hash?.toLowerCase() !== order.address.toLowerCase()) continue;
        if (t.token?.address?.toLowerCase() !== USDT_ERC20_CONTRACT) continue;
        const txMs = t.timestamp ? new Date(t.timestamp).getTime() : now;
        if (txMs < Number(order.created_at) - 60000) continue;
        if (isTxClaimedElsewhere(t.tx_hash, order.id)) continue;
        const decimals = Number(t.token?.decimals || 6);
        const amt = Number(t.total?.value || 0) / Math.pow(10, decimals);
        if (amt >= minAccepted) {
          matched = { txHash: t.tx_hash, amount: amt, confirmed: true, confirmations: minConf };
          break;
        }
      }
    }
  } catch (_) {}

  if (matched) {
    if (matched.confirmed) {
      fulfillOrderAtomically(order, { txHash: matched.txHash, paidCrypto: matched.amount, confirmations: matched.confirmations });
    } else {
      run(
        "UPDATE purchase_orders SET status = 'confirming', tx_hash = COALESCE(tx_hash, ?), paid_crypto = ?, confirmations = ? WHERE id = ? AND status = 'pending'",
        [matched.txHash, matched.amount, matched.confirmations, order.id]
      );
    }
  }

  return get('SELECT * FROM purchase_orders WHERE id = ?', [order.id]);
}

let watcherStarted = false;
let watcherBusy = false;

function startChainWatcher() {
  if (watcherStarted) return;
  watcherStarted = true;
  setInterval(async () => {
    if (watcherBusy) return;
    watcherBusy = true;
    try {
      const now = Date.now();
      run("UPDATE purchase_orders SET status = 'expired' WHERE status = 'pending' AND expires_at IS NOT NULL AND expires_at < ?", [now]);
      const active = query(
        "SELECT * FROM purchase_orders WHERE status IN ('pending', 'confirming') AND coin IS NOT NULL AND address IS NOT NULL AND (expires_at IS NULL OR expires_at >= ?) ORDER BY id DESC LIMIT 15",
        [now]
      );
      for (const order of active) {
        await checkOrderOnChain(order);
      }
    } catch (_) {}
    watcherBusy = false;
  }, 15000);
}

module.exports = {
  COIN_META,
  INVOICE_TTL_MS,
  validateWalletAddress,
  getCoinPriceUsd,
  computeUniqueCryptoAmount,
  fulfillOrderAtomically,
  checkOrderOnChain,
  startChainWatcher
};
