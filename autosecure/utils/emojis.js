const fs = require("fs");
const path = require("path");
const axios = require("axios");

const CUSTOM_EMOJIS = {
  shield: { name: "sc_shield", id: "1578646739983007764", fallback: "🛡️" },
  mail: { name: "sc_mail", id: "1578646716536721519", fallback: "📧" },
  key: { name: "sc_key", id: "1578646706772254754", fallback: "🔑" },
  download: { name: "sc_download", id: "1578646686853767301", fallback: "📥" },
  refresh: { name: "sc_refresh", id: "1578646733364265040", fallback: "🔄" },
  bell: { name: "sc_bell", id: "1578646662396518480", fallback: "🔔" },
  plus: { name: "sc_plus", id: "1578646726464503868", fallback: "➕" },
  minus: { name: "sc_minus", id: "1578646719749562518", fallback: "➖" },
  first: { name: "sc_first", id: "1578646693958914108", fallback: "⏪" },
  prev: { name: "sc_prev", id: "1578646729949970582", fallback: "◀️" },
  next: { name: "sc_next", id: "1578646722995822622", fallback: "➡️" },
  last: { name: "sc_last", id: "1578646710136078406", fallback: "⏩" },
  search: { name: "sc_search", id: "1578646736686022666", fallback: "🔍" },
  ticket: { name: "sc_ticket", id: "1578646750057463868", fallback: "🎫" },
  check: { name: "sc_check", id: "1578646668742754443", fallback: "✅" },
  cross: { name: "sc_cross", id: "1578646679815585864", fallback: "❌" },
  clock: { name: "sc_clock", id: "1578646672106323992", fallback: "⏳" },
  lock: { name: "sc_lock", id: "1578646713399509042", fallback: "🔒" },
  card: { name: "sc_card", id: "1578646665579995187", fallback: "💳" },
  device: { name: "sc_device", id: "1578646683548651673", fallback: "🖥️" },
  globe: { name: "sc_globe", id: "1578646697205170337", fallback: "🌐" },
  wallet: { name: "sc_wallet", id: "1578646760153153677", fallback: "💸" },
  sword: { name: "sc_sword", id: "1578646742801318000", fallback: "⚔️" },
  bed: { name: "sc_bed", id: "1578646658512855092", fallback: "🛏️" },
  island: { name: "sc_island", id: "1578646703555477597", fallback: "🏝️" },
  cloud: { name: "sc_cloud", id: "1578646676074401823", fallback: "☁️" },
  trophy: { name: "sc_trophy", id: "1578646753346060422", fallback: "🏆" },
  edit: { name: "sc_edit", id: "1578646690674507858", fallback: "📝" },
  help: { name: "sc_help", id: "1578646700480790711", fallback: "❓" },
  terminal: { name: "sc_terminal", id: "1578646746433724436", fallback: "⌨️" },
  warn: { name: "sc_warn", id: "1578646764091609148", fallback: "⚠️" },
  arrow: { name: "sc_arrow", id: "1578646655723638844", fallback: "➡️" },
  user: { name: "sc_user", id: "1578646756575543397", fallback: "👤" }
};

const MAINBOT_APP_ID = "1497847149738590268";
const botEmojiMap = new Map(); // appId -> { [key]: { id, name } }
const keyByName = Object.fromEntries(
  Object.entries(CUSTOM_EMOJIS).map(([k, v]) => [v.name, k])
);

async function syncBotEmojis(client) {
  hookClientEmojis(client);
  const appId = client?.user?.id;
  const token = client?.token;
  if (!appId || !token) return;

  if (appId === MAINBOT_APP_ID) {
    botEmojiMap.set(appId, CUSTOM_EMOJIS);
    return;
  }

  try {
    const existingRes = await axios.get(
      `https://discord.com/api/v10/applications/${appId}/emojis`,
      { headers: { Authorization: `Bot ${token}` }, timeout: 15000 }
    );
    const existingItems = existingRes?.data?.items || [];
    const byName = new Map(existingItems.map((e) => [e.name, e]));
    const resolved = {};

    for (const [key, entry] of Object.entries(CUSTOM_EMOJIS)) {
      const found = byName.get(entry.name);
      if (found) {
        resolved[key] = { id: found.id, name: found.name, fallback: entry.fallback };
        continue;
      }

      try {
        const localPng = path.join(__dirname, "assets/emojis", `${entry.name}.png`);
        let b64;
        if (fs.existsSync(localPng)) {
          b64 = fs.readFileSync(localPng).toString("base64");
        } else {
          const imgRes = await axios.get(
            `https://cdn.discordapp.com/emojis/${entry.id}.png?size=128&quality=lossless`,
            { responseType: "arraybuffer", timeout: 15000 }
          );
          b64 = Buffer.from(imgRes.data).toString("base64");
        }
        const created = await axios.post(
          `https://discord.com/api/v10/applications/${appId}/emojis`,
          { name: entry.name, image: `data:image/png;base64,${b64}` },
          { headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json" }, timeout: 15000 }
        );
        if (created?.data?.id) {
          resolved[key] = { id: created.data.id, name: created.data.name, fallback: entry.fallback };
        }
        await new Promise((r) => setTimeout(r, 150));
      } catch (uploadErr) {
        console.warn(`[EMOJIS] Failed syncing ${entry.name} for bot ${appId}:`, uploadErr?.response?.data || uploadErr.message);
      }
    }

    botEmojiMap.set(appId, resolved);
    console.log(`[EMOJIS] Synced ${Object.keys(resolved).length}/${Object.keys(CUSTOM_EMOJIS).length} secured.cat emojis for bot ${appId}`);
  } catch (err) {
    console.error(`[EMOJIS] Could not sync emojis for bot ${appId}:`, err?.response?.data || err.message);
  }
}

function resolveEntry(key, client = null) {
  const base = CUSTOM_EMOJIS[key];
  if (!base) return null;

  const appId = client?.user?.id;
  if (appId && appId !== MAINBOT_APP_ID) {
    const appEmojis = botEmojiMap.get(appId);
    if (appEmojis && appEmojis[key]) {
      return appEmojis[key];
    }
    return { id: null, name: base.name, fallback: base.fallback };
  }
  return base;
}

function btnEmoji(key, client = null) {
  const entry = resolveEntry(key, client);
  if (!entry) return undefined;
  if (!entry.id) return entry.fallback;
  return { id: entry.id, name: entry.name };
}

function emojiText(key, client = null) {
  const entry = resolveEntry(key, client);
  if (!entry) return "";
  if (!entry.id) return entry.fallback || "";
  return `<:${entry.name}:${entry.id}>`;
}

function remapEmojiString(str, client) {
  if (typeof str !== "string" || (!str.includes("sc_") && !str.includes("nova_"))) return str;
  const appId = client?.user?.id;
  if (!appId || appId === MAINBOT_APP_ID) return str;

  return str.replace(/<:(?:sc|nova)_([a-z0-9_]+):(\d+)>/g, (full, key) => {
    if (!CUSTOM_EMOJIS[key]) return full;
    return emojiText(key, client);
  });
}

function hookClientEmojis(client) {
  if (!client?.rest || client.rest._scEmojiHooked) return;
  client.rest._scEmojiHooked = true;
  const origRequest = client.rest.request.bind(client.rest);
  client.rest.request = async function (options) {
    try {
      const appId = client?.user?.id;
      if (appId && appId !== MAINBOT_APP_ID && options?.body && typeof options.body === "object" && !Buffer.isBuffer(options.body)) {
        const remapPayload = (p) => {
          if (!p || typeof p !== "object") return;
          if (typeof p.content === "string") p.content = remapEmojiString(p.content, client);
          if (Array.isArray(p.embeds)) p.embeds = remapBotEmojis(p.embeds, client);
          if (Array.isArray(p.components)) p.components = remapBotEmojis(p.components, client);
        };
        remapPayload(options.body);
        if (options.body.data && typeof options.body.data === "object") {
          remapPayload(options.body.data);
        }
      }
    } catch (_) {}
    return origRequest(options);
  };
}

function remapBotEmojis(obj, client) {
  const appId = client?.user?.id;
  if (!obj || !appId || appId === MAINBOT_APP_ID) return obj;

  if (typeof obj === "string") return remapEmojiString(obj, client);
  if (typeof obj !== "object") return obj;
  if (Buffer.isBuffer(obj) || ArrayBuffer.isView(obj) || obj instanceof Date || obj instanceof RegExp) return obj;
  if (Array.isArray(obj)) return obj.map((item) => remapBotEmojis(item, client));

  const plain = typeof obj.toJSON === "function" ? obj.toJSON() : obj;
  if (plain && typeof plain === "object" && plain.id && plain.name && keyByName[plain.name]) {
    const entry = resolveEntry(keyByName[plain.name], client);
    if (!entry) return plain;
    return entry.id ? { id: entry.id, name: entry.name } : { name: entry.fallback };
  }
  const out = {};
  for (const [k, v] of Object.entries(plain)) {
    out[k] = remapBotEmojis(v, client);
  }
  return out;
}

module.exports = {
  CUSTOM_EMOJIS,
  btnEmoji,
  emojiText,
  syncBotEmojis,
  remapBotEmojis,
  remapEmojiString,
  hookClientEmojis
};
