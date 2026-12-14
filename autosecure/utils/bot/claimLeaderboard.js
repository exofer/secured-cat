const { EmbedBuilder } = require("discord.js");
const { calculateAccountValueFromRecord } = require("../accounts/valueCalculator");

let migratedClaimLogs = false;

async function ensureClaimLogsSchema(queryFn) {
  if (migratedClaimLogs) return;
  migratedClaimLogs = true;
  try {
    await queryFn(
      `CREATE TABLE IF NOT EXISTS claim_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        bot_user_id TEXT NOT NULL,
        claimer_id TEXT NOT NULL,
        username TEXT,
        claim_mode TEXT,
        estimated_value REAL DEFAULT 0,
        claimed_at INTEGER NOT NULL
      )`
    );
    const cols = await queryFn(`PRAGMA table_info(claim_logs)`).catch(() => []);
    if (Array.isArray(cols) && !cols.some((c) => c.name === "estimated_value")) {
      await queryFn(`ALTER TABLE claim_logs ADD COLUMN estimated_value REAL DEFAULT 0`).catch(() => {});
    }
  } catch (_) {}
}

function estimateHitValue(acc, fallbackUsername = "") {
  if (!acc || typeof acc !== "object") return 0;
  try {
    const val = calculateAccountValueFromRecord(
      {
        username: acc.newName || acc.oldName || fallbackUsername || "",
        ownsmc: acc.mc,
        capes: acc.capes || [],
      },
      acc.stats || {}
    );
    return Number(val?.totalUsd) || 0;
  } catch (_) {
    return 0;
  }
}

async function recordClaimLog(queryFn, { botUserId, claimerId, username, claimMode = "full", acc = null }) {
  await ensureClaimLogsSchema(queryFn);
  const estimatedValue = estimateHitValue(acc, username);
  await queryFn(
    `INSERT INTO claim_logs (bot_user_id, claimer_id, username, claim_mode, estimated_value, claimed_at) VALUES (?, ?, ?, ?, ?, ?)`,
    [String(botUserId), String(claimerId), String(username || ""), String(claimMode || "full"), estimatedValue, Date.now()]
  ).catch(() => {});
  return estimatedValue;
}

async function getClaimLeaderboardStats(queryFn, botUserId, limit = 10) {
  await ensureClaimLogsSchema(queryFn);
  const safeLimit = Math.max(1, Math.min(25, Number(limit) || 10));
  const [totalsRows, mostClaimsRows, mostValuedRows] = await Promise.all([
    queryFn(
      `SELECT COUNT(*) AS total_claims, COALESCE(SUM(estimated_value), 0) AS total_value FROM claim_logs WHERE bot_user_id = ?`,
      [String(botUserId)]
    ).catch(() => []),
    queryFn(
      `SELECT claimer_id, COUNT(*) AS cnt, COALESCE(SUM(estimated_value), 0) AS total_val
       FROM claim_logs WHERE bot_user_id = ?
       GROUP BY claimer_id
       ORDER BY cnt DESC, total_val DESC
       LIMIT ?`,
      [String(botUserId), safeLimit]
    ).catch(() => []),
    queryFn(
      `SELECT claimer_id, COUNT(*) AS cnt, COALESCE(SUM(estimated_value), 0) AS total_val
       FROM claim_logs WHERE bot_user_id = ?
       GROUP BY claimer_id
       ORDER BY total_val DESC, cnt DESC
       LIMIT ?`,
      [String(botUserId), safeLimit]
    ).catch(() => []),
  ]);

  const totals = totalsRows?.[0] || { total_claims: 0, total_value: 0 };
  return {
    totalClaims: Number(totals.total_claims) || 0,
    totalValue: Math.round((Number(totals.total_value) || 0) * 100) / 100,
    mostClaims: (mostClaimsRows || []).map((r) => ({
      claimer_id: String(r.claimer_id),
      claims: Number(r.cnt) || 0,
      value: Math.round((Number(r.total_val) || 0) * 100) / 100,
    })),
    mostValued: (mostValuedRows || []).map((r) => ({
      claimer_id: String(r.claimer_id),
      claims: Number(r.cnt) || 0,
      value: Math.round((Number(r.total_val) || 0) * 100) / 100,
    })),
  };
}

function formatRankMedal(index) {
  if (index === 0) return "🥇";
  if (index === 1) return "🥈";
  if (index === 2) return "🥉";
  return `**#${index + 1}**`;
}

function formatUsd(val) {
  return `$${Number(val || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

async function buildClaimLeaderboardEmbed(queryFn, botUserId, { limit = 10 } = {}) {
  const stats = await getClaimLeaderboardStats(queryFn, botUserId, limit);

  const claimsLines = stats.mostClaims.length
    ? stats.mostClaims
        .map((r, i) => `${formatRankMedal(i)} <@${r.claimer_id}> — \`${r.claims}\` claim${r.claims === 1 ? "" : "s"} (\`${formatUsd(r.value)}\`)`)
        .join("\n")
    : "*No claims recorded yet.*";

  const valueLines = stats.mostValued.length
    ? stats.mostValued
        .map((r, i) => `${formatRankMedal(i)} <@${r.claimer_id}> — \`${formatUsd(r.value)}\` (\`${r.claims}\` claim${r.claims === 1 ? "" : "s"})`)
        .join("\n")
    : "*No valued claims recorded yet.*";

  const embed = new EmbedBuilder()
    .setColor(0xF06BCB)
    .setTitle("<:sc_trophy:1578646738737303634> Claim Leaderboard")
    .setDescription(
      `Total Claims: **${stats.totalClaims.toLocaleString("en-US")}** • Total Value: **${formatUsd(stats.totalValue)}**`
    )
    .addFields(
      { name: "Most Claims", value: claimsLines, inline: false },
      { name: "Highest Total Value", value: valueLines, inline: false }
    )
    .setFooter({ text: "secured.cat • Claim Leaderboard" })
    .setTimestamp();

  return { embed, stats };
}

async function postClaimLeaderboardToChannels(client, botUserId, channelIds = []) {
  if (!client || !Array.isArray(channelIds) || channelIds.length === 0) return 0;
  const { embed } = await buildClaimLeaderboardEmbed(client.queryParams.bind(client), botUserId);
  let sent = 0;
  for (const rawId of channelIds) {
    const chId = String(rawId || "").split("|")[0].trim();
    if (!chId) continue;
    try {
      const ch = await client.channels.fetch(chId).catch(() => null);
      if (ch && ch.isTextBased?.()) {
        await ch.send({ embeds: [embed] });
        sent++;
      }
    } catch (_) {}
  }
  return sent;
}

module.exports = {
  ensureClaimLogsSchema,
  estimateHitValue,
  recordClaimLog,
  getClaimLeaderboardStats,
  buildClaimLeaderboardEmbed,
  postClaimLeaderboardToChannels,
};
