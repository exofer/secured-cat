const { ApplicationCommandOptionType } = require("discord.js");
const { 
  handleAutosecureHit,
  handleBotOwnerClaim,
  handleFullAccount,
  handleSSIDOnly,
  handleSplitClaim
} = require("../../utils/bot/claimutils");

module.exports = {
  name: "claim",
  description: "Claim a hit using its Minecraft username",
  options: [
    {
      name: "username",
      description: "The Minecraft username (IGN) to claim",
      type: ApplicationCommandOptionType.String,
      required: true
    }
  ],
  callback: async (client, interaction) => {
    try {
      const name = interaction.options.getString("username");
      let settings = await client.queryParams(`SELECT * FROM autosecure WHERE user_id=?`, [client.username]);
      if (settings.length === 0) {
        console.log(`Server not configured for ${client.user.tag}`);
        return interaction.reply({ content: `This server isn't setup properly!`, ephemeral: true });
      }
      settings = settings[0];
      let ex = {};
      try { ex = settings.extra_settings ? JSON.parse(settings.extra_settings) : {}; } catch (_) {}

      const sendClaimLog = async (targetChannelId, message) => {
        if (!targetChannelId) return;
        try {
          const ch = await client.channels.fetch(String(targetChannelId)).catch(() => null);
          if (ch) await ch.send({ content: message });
        } catch (_) {}
      };

      const isBotOwner = interaction.user.id === client.username || (ex.owner_id && interaction.user.id === String(ex.owner_id));
      const hasClaimRole = Boolean(
        (settings.claim_role && interaction.member?.roles?.cache?.has(String(settings.claim_role))) ||
        (ex.admin_role && interaction.member?.roles?.cache?.has(String(ex.admin_role))) ||
        interaction.member?.roles?.cache?.some(r => r.name.toLowerCase() === "claim")
      );
      let user = null;

      if (!isBotOwner) {
        user = await client.queryParams(`SELECT * FROM users WHERE user_id=? AND child=?`, [client.username, interaction.user.id]);

        if (user.length === 0) {
          if (!hasClaimRole) {
            console.log(`Unauthorized claim attempt by ${interaction.user.tag}`);
            return interaction.reply({ content: `You're not a user of this bot!`, ephemeral: true });
          }
          user = { claiming: 1, split: 0, rest: 0 };
        } else {
          user = user[0];
          if (user.claiming === -1 && !hasClaimRole) {
            console.log(`User ${interaction.user.tag} tried claiming without permission`);
            return interaction.reply({ content: `You don't have access to claim hits!`, ephemeral: true });
          }
        }
      }

      if (settings.claiming === 0) {
        console.log(`Claiming disabled attempt by ${interaction.user.tag}`);
        return interaction.reply({ content: `Claiming is currently disabled!`, ephemeral: true });
      }

      let channelId, guildId = null;
      if (settings.logs_channel) {
        [channelId, guildId] = settings.logs_channel.split("|");
      } else {
        console.log(`No logs channel for ${client.user.tag}`);
        return interaction.reply({
          content: `Add a logs channel first!\nYour admins can do that using the command **/set**`,
          ephemeral: true
        });
      }

      if (!name) {
        return interaction.reply({ content: `You need to provide a username to claim!`, ephemeral: true });
      }

      if (ex.claim_attempts_channel) {
        sendClaimLog(ex.claim_attempts_channel, `Claim attempt by <@${interaction.user.id}> (\`${interaction.user.tag}\`) for \`${name}\`.`);
      }

      // Ensure persistent claim_logs and bot_audit_logs tables exist
      await client.queryParams(`CREATE TABLE IF NOT EXISTS claim_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, bot_user_id TEXT NOT NULL, claimer_id TEXT NOT NULL, username TEXT, claim_mode TEXT, claimed_at INTEGER NOT NULL)`).catch(() => {});
      await client.queryParams(`CREATE TABLE IF NOT EXISTS bot_audit_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, bot_user_id TEXT NOT NULL, botnumber INTEGER DEFAULT 1, action TEXT NOT NULL, actor_id TEXT, details TEXT, created_at INTEGER NOT NULL)`).catch(() => {});

      if (!isBotOwner && Number(ex.claim_limit) > 0) {
        const cntRow = await client.queryParams(
          `SELECT COUNT(*) AS cnt FROM claim_logs WHERE bot_user_id = ? AND claimer_id = ?`,
          [client.username, interaction.user.id],
          "get"
        ).catch(() => ({ cnt: 0 }));
        const used = Number(cntRow?.cnt || 0);
        if (used >= Number(ex.claim_limit)) {
          if (ex.claim_alerts_channel) {
            sendClaimLog(ex.claim_alerts_channel, `Claim blocked (limit ${ex.claim_limit} reached): <@${interaction.user.id}> tried to claim \`${name}\`.`);
          }
          await client.queryParams(
            `INSERT INTO bot_audit_logs (bot_user_id, botnumber, action, actor_id, details, created_at) VALUES (?, 1, ?, ?, ?, ?)`,
            [client.username, 'claim_blocked', interaction.user.id, `Limit ${ex.claim_limit} reached for ${name}`, Date.now()]
          ).catch(() => {});
          return interaction.reply({ content: `You have reached the claim limit (${ex.claim_limit})!`, ephemeral: true });
        }
      }

      const hitData = await client.queryParams("SELECT * FROM unclaimed WHERE user_id = ? AND username = ?", [client.username, name]);
      if (!hitData || hitData.length === 0) {
        console.log(`Hit not found for ${name}`);
        return interaction.reply({ content: `Couldn't find your hit!`, ephemeral: true });
      }
      const hit = JSON.parse(hitData[0].data);

      if (!isBotOwner) {
        const hitText = JSON.stringify(hit).toLowerCase();
        if (ex.block_minecon_capes && hitText.includes('minecon')) {
          if (ex.claim_alerts_channel) {
            sendClaimLog(ex.claim_alerts_channel, `Claim blocked (Minecon cape): <@${interaction.user.id}> tried to claim \`${name}\`.`);
          }
          return interaction.reply({ content: `Accounts with Minecon capes are blocked from claiming.`, ephemeral: true });
        }
        if (ex.block_high_value && (hit.high_value || hit.highValue || hitText.includes('high value'))) {
          if (ex.claim_alerts_channel) {
            sendClaimLog(ex.claim_alerts_channel, `Claim blocked (High value): <@${interaction.user.id}> tried to claim \`${name}\`.`);
          }
          return interaction.reply({ content: `High value accounts are blocked from claiming.`, ephemeral: true });
        }
      }

      try {
        if (hit.embeds) {
          await handleAutosecureHit(client, interaction, hit, guildId, channelId, name, isBotOwner);
          await client.queryParams("DELETE FROM unclaimed WHERE user_id = ? AND username = ?", [client.username, name]);
        } else {
          const { acc, uid, mcname } = hit;

          if (isBotOwner) {
            await handleBotOwnerClaim(client, interaction, acc, uid, guildId, channelId, name);
          } else if (user?.split > 1) {
            await handleSplitClaim(client, interaction, acc, uid, guildId, channelId, name, user);
          } else if (ex.claim_mode === 'ssid' && !isBotOwner) {
            await handleSSIDOnly(client, interaction, acc, guildId, channelId, name, user);
          } else if (user?.claiming === 1) {
            await handleFullAccount(client, interaction, acc, uid, guildId, channelId, name, user);
          } else {
            await handleSSIDOnly(client, interaction, acc, guildId, channelId, name, user);
          }

          await client.queryParams("DELETE FROM unclaimed WHERE user_id = ? AND username = ?", [client.username, mcname]);
          await client.queryParams("DELETE FROM unclaimed WHERE user_id = ? AND username = ?", [client.username, acc.oldName]);
        }
        await client.queryParams(
          `INSERT INTO claim_logs (bot_user_id, claimer_id, username, claim_mode, claimed_at) VALUES (?, ?, ?, ?, ?)`,
          [client.username, interaction.user.id, name, ex.claim_mode || 'full', Date.now()]
        ).catch(() => {});
        await client.queryParams(
          `INSERT INTO bot_audit_logs (bot_user_id, botnumber, action, actor_id, details, created_at) VALUES (?, 1, ?, ?, ?, ?)`,
          [client.username, 'claim_completed', interaction.user.id, `Claimed ${name} (${ex.claim_mode || 'full'})`, Date.now()]
        ).catch(() => {});
        if (ex.claim_alerts_channel) {
          sendClaimLog(ex.claim_alerts_channel, `Claim completed: <@${interaction.user.id}> claimed \`${name}\`.`);
        }
        if (ex.claim_leaderboard_channels) {
          const lbIds = String(ex.claim_leaderboard_channels).split(',').map(s => s.trim()).filter(Boolean);
          if (lbIds.length) {
            const topRows = await client.queryParams(
              `SELECT claimer_id, COUNT(*) AS cnt FROM claim_logs WHERE bot_user_id = ? GROUP BY claimer_id ORDER BY cnt DESC LIMIT 10`,
              [client.username]
            ).catch(() => []);
            if (topRows && topRows.length) {
              const lines = topRows.map((r, i) => `**#${i + 1}** <@${r.claimer_id}> — \`${r.cnt}\` claim(s)`).join('\n');
              const lbEmbed = {
                color: 0xF06BCB,
                title: 'Claim Leaderboard (Top 10)',
                description: lines,
                timestamp: new Date().toISOString()
              };
              for (const chId of lbIds) {
                try {
                  const ch = await client.channels.fetch(chId).catch(() => null);
                  if (ch && ch.isTextBased?.()) await ch.send({ embeds: [lbEmbed] }).catch(() => {});
                } catch (_) {}
              }
            }
          }
        }
      } catch (error) {
        console.log('Claim processing error:', error);
        return interaction.reply({
          content: `Error processing claim`,
          ephemeral: true
        });
      }
    } catch (error) {
      console.log('MAIN CLAIM ERROR:', error);
      return interaction.reply({
        content: `An error occurred`,
        ephemeral: true
      });
    }
  }
};