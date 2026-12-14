const HttpClient = require('../process/HttpClient');

module.exports = async (ssid) => {
  let mc = { source: null };
  let axios = new HttpClient();

  const licenses = await axios.get(
    `https://api.minecraftservices.com/entitlements/license?requestId=c24114ab-1814-4d5c-9b1f-e8825edaec1f`,
    {
      headers: {
        Authorization: `Bearer ${ssid}`,
      },
    }
  );

  let rawItems = [];
  if (licenses?.data?.items) {
    rawItems = licenses.data.items;
  }

  if (licenses?.data?.items) {
    let hasPurchase = false;
    let hasGamepass = false;
    let otherSource = null;
    for (const item of licenses.data.items) {
      if (item.name === "product_minecraft" || item.name === "game_minecraft") {
        const src = String(item.source || "").toUpperCase();
        if (src === "PURCHASE" || src === "MC_PURCHASE") {
          hasPurchase = true;
        } else if (src.includes("GAMEPASS")) {
          hasGamepass = true;
        } else if (src && !otherSource) {
          otherSource = String(item.source);
        }
      }
    }
    if (hasPurchase) mc.source = "Purchased";
    else if (hasGamepass) mc.source = "Gamepass";
    else if (otherSource) mc.source = otherSource;
  }

 // console.log("Raw Items:", rawItems);

  const seen = new Map();

  for (const item of rawItems) {
    let baseName = item.name.replace(/^product_/, '').replace(/^game_/, '');
    let prettyName;

    if (baseName === 'minecraft') {
      prettyName = 'Minecraft Java';
    } else if (baseName === 'minecraft_bedrock') {
      prettyName = 'Minecraft Bedrock';
    } else {
      prettyName = baseName.replace(/_/g, ' ').split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
    }

    if (seen.has(prettyName)) {
      // Prefer MC_PURCHASE over PURCHASE
      const existing = seen.get(prettyName);
      if (existing.source === 'PURCHASE' && item.source === 'MC_PURCHASE') {
        seen.set(prettyName, { name: prettyName, source: item.source });
      }
    } else {
      seen.set(prettyName, { name: prettyName, source: item.source });
    }
  }

  const finalItems = Array.from(seen.values());


  const profile = await axios.get(
    `https://api.minecraftservices.com/minecraft/profile`,
    {
      headers: {
        Authorization: `Bearer ${ssid}`,
      },
    }
  );

  const data = profile.data;
  let capes = [];

  if (data && Array.isArray(data.capes)) {
    capes = data.capes.filter(cape => cape.alias).map(cape => cape.alias);
  }

  mc.name = data?.name || null;
  mc.uuid = data?.id || null;

  if (mc.name) {
    try {
      const ofRes = await axios.get(
        `http://s.optifine.net/capes/${encodeURIComponent(mc.name)}.png`,
        { timeout: 4000, proxy: false, validateStatus: () => true }
      );
      if (ofRes?.status === 200 && !capes.some((c) => String(c).toLowerCase() === 'optifine')) {
        capes.push('OptiFine');
      }
    } catch (_) {}
  }

  mc.capes = capes || null;
  mc.skins = data?.skins || null;
  mc.ssid = ssid;
  mc.items = finalItems;
  if (mc.name && !mc.source) {
    mc.source = "Owned";
  }

  return mc;
};
