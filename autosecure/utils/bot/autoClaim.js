const listAccount = require("../accounts/listAccount");
const { recordClaimLog } = require("./claimLeaderboard");

function getAutoClaimDelayMs(ex = {}) {
  const raw = ex?.auto_claim_delay;
  const sec = Number.isFinite(Number(raw)) ? Math.max(0, Math.min(3600, Number(raw))) : 5;
  return Math.round(sec * 1000);
}

function scheduleAutoClaim(client, settings, ex, { acc, uid, mcname, interaction }) {
  if (!ex?.auto_claim || !client || !acc) return;
  const delayMs = getAutoClaimDelayMs(ex);
  const ownerTargetId = String(ex.owner_id || client.username);
  const candidates = [acc.oldName, mcname].filter(Boolean);

  const timer = setTimeout(async () => {
    try {
      if (candidates.length > 0) {
        const placeholders = candidates.map(() => "?").join(", ");
        const stillUnclaimed = await client.queryParams(
          `SELECT 1 FROM unclaimed WHERE user_id = ? AND username IN (${placeholders}) LIMIT 1`,
          [client.username, ...candidates]
        );
        if (!stillUnclaimed || stillUnclaimed.length === 0) return;

        await client.queryParams(
          `DELETE FROM unclaimed WHERE user_id = ? AND username IN (${placeholders})`,
          [client.username, ...candidates]
        );
      }

      await recordClaimLog(client.queryParams.bind(client), {
        botUserId: client.username,
        claimerId: ownerTargetId,
        username: acc.newName || acc.oldName || mcname || "",
        claimMode: ex.claim_mode || "full",
        acc,
      });

      const ownerUser = await client.users.fetch(ownerTargetId).catch(() => null);
      if (ownerUser) {
        const autoMsg = await listAccount(acc, uid, client, interaction);
        await ownerUser
          .send({ content: `Auto-claimed **${acc.newName || acc.oldName || mcname}**`, ...autoMsg })
          .catch(() => {});
      }
    } catch (err) {
      console.error("[AUTOCLAIM] Error:", err.message);
    }
  }, delayMs);

  if (typeof timer.unref === "function") timer.unref();
}

module.exports = {
  getAutoClaimDelayMs,
  scheduleAutoClaim,
};
