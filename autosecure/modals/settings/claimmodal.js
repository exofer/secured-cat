const { ApplicationCommandOptionType, TextInputStyle } = require("discord.js");
const { queryParams } = require("../../../db/database");
const { 
    handleAutosecureHit,
    handleBotOwnerClaim,
    handleFullAccount,
    handleSSIDOnly,
    handleSplitClaim
} = require("../../utils/bot/claimutils");
const { recordClaimLog, postClaimLeaderboardToChannels } = require("../../utils/bot/claimLeaderboard");

module.exports = {
    name: "claimmodal",
    callback: async (client, interaction) => {
        let replied = false;
        const safeReply = async (options) => {
            if (!replied) {
                replied = true;
                return interaction.reply(options);
            }
        };

        try {
            const enteredUsername = String(interaction.fields.getTextInputValue('username') || '').trim();
            const customIdParts = interaction.customId.split('|');
            const storedName = customIdParts[1] || null;

            let settings = await client.queryParams(`SELECT * FROM autosecure WHERE user_id=?`, [client.username]);
            if (settings.length === 0) {
                return safeReply({ content: `This server isn't setup properly!`, ephemeral: true });
            }
            settings = settings[0];
            let ex = {};
            try { ex = settings.extra_settings ? JSON.parse(settings.extra_settings) : {}; } catch (_) {}

            const sendAttemptEmbed = async (targetChannelId, title, color, targetAcc, detail) => {
                if (!targetChannelId) return;
                try {
                    const ch = await client.channels.fetch(String(targetChannelId).split('|')[0]).catch(() => null);
                    if (!ch || !ch.isTextBased?.()) return;
                    await ch.send({
                        embeds: [{
                            color,
                            title,
                            fields: [
                                { name: "User", value: `<@${interaction.user.id}> (\`${interaction.user.username}\`)`, inline: true },
                                { name: "Account", value: `\`${targetAcc || enteredUsername || "Unknown"}\``, inline: true },
                                { name: "Result", value: detail, inline: false }
                            ],
                            timestamp: new Date().toISOString()
                        }]
                    }).catch(() => {});
                } catch (_) {}
            };

            const isBotOwner = interaction.user.id === client.username || (ex.owner_id && interaction.user.id === String(ex.owner_id));
            let user = null;
            
            if (!isBotOwner) {
                user = await client.queryParams(`SELECT * FROM users WHERE user_id=? AND child=?`, [client.username, interaction.user.id]);
                
                if (user.length === 0) {
                    await sendAttemptEmbed(ex.claim_attempts_channel, "Claim Attempt Denied", 0xEF4444, storedName || enteredUsername, "Not an authorized claimer");
                    return safeReply({ content: `You're not a user of this bot!`, ephemeral: true });
                }
                user = user[0];
                if (user.claiming === -1) {
                    await sendAttemptEmbed(ex.claim_attempts_channel, "Claim Attempt Denied", 0xEF4444, storedName || enteredUsername, "Claim access disabled");
                    return safeReply({ content: `You don't have access to claim hits!`, ephemeral: true });
                }
            }

            if (settings.claiming === 0) {
                return safeReply({ content: `Claiming is currently disabled!`, ephemeral: true });
            }

            let channelId, guildId = null;
            if (settings.logs_channel) {
                [channelId, guildId] = settings.logs_channel.split("|");
            } else {
                return safeReply({ content: `Add a logs channel first!\nYour admins can do that using the command **/set**`, ephemeral: true });
            }

            const lookupKey = storedName || enteredUsername.split(' ')[0] || enteredUsername;
            let hitData = await client.queryParams("SELECT * FROM unclaimed WHERE user_id = ? AND LOWER(username) = LOWER(?)", [client.username, lookupKey]);
            
            if ((!hitData || hitData.length === 0) && enteredUsername) {
                hitData = await client.queryParams("SELECT * FROM unclaimed WHERE user_id = ? AND LOWER(username) = LOWER(?)", [client.username, enteredUsername]);
            }

            if (!hitData || hitData.length === 0) {
                await sendAttemptEmbed(ex.claim_attempts_channel, "Claim Attempt Failed", 0xEF4444, lookupKey, "Hit not found or already claimed");
                return safeReply({ content: `Couldn't find your hit!`, ephemeral: true });
            }

            const hit = JSON.parse(hitData[0].data);
            const expectedName = storedName || hit.mcname || hit.acc?.oldName || hitData[0].username || "";
            
            // Check claim method validation
            const claimMethod = settings.claim_method || 0;
            
            if (claimMethod === 1) {
                const inputParts = enteredUsername.split(' ');
                const hasUserId = inputParts.length >= 2 && inputParts[1] === interaction.user.id;
                
                if (!hasUserId) {
                    return safeReply({ content: `Please enter both username and your User ID (${interaction.user.id}) separated by a space!`, ephemeral: true });
                }
                
                const usernameOnly = inputParts[0];
                const matchesExpected =
                    usernameOnly.toLowerCase() === expectedName.toLowerCase() ||
                    (hit.mcname && usernameOnly.toLowerCase() === String(hit.mcname).toLowerCase()) ||
                    (hit.acc?.oldName && usernameOnly.toLowerCase() === String(hit.acc.oldName).toLowerCase());
                if (!matchesExpected) {
                    await sendAttemptEmbed(ex.claim_attempts_channel, "Claim Attempt Failed", 0xEF4444, expectedName, `Entered wrong username (\`${usernameOnly}\`)`);
                    return safeReply({ content: `You didn't enter the right username for the selected hit!`, ephemeral: true });
                }
            } else {
                const matchesExpected =
                    enteredUsername.toLowerCase() === expectedName.toLowerCase() ||
                    (hit.mcname && enteredUsername.toLowerCase() === String(hit.mcname).toLowerCase()) ||
                    (hit.acc?.oldName && enteredUsername.toLowerCase() === String(hit.acc.oldName).toLowerCase());
                if (!matchesExpected) {
                    await sendAttemptEmbed(ex.claim_attempts_channel, "Claim Attempt Failed", 0xEF4444, expectedName, `Entered wrong username (\`${enteredUsername}\`)`);
                    return safeReply({ content: `You didn't enter the right username for the selected hit!`, ephemeral: true });
                }
            }

            const claimTargetName = hit.embeds ? expectedName : (hit.acc?.newName || hit.acc?.oldName || hit.mcname || expectedName);

            if (hit.embeds) {
                await handleAutosecureHit(client, interaction, hit, guildId, channelId, expectedName, isBotOwner);
                await client.queryParams("DELETE FROM unclaimed WHERE user_id = ? AND LOWER(username) = LOWER(?)", [client.username, expectedName]);
            } else {
                const { acc, uid, mcname } = hit;
                
                if (isBotOwner) {
                    await handleBotOwnerClaim(client, interaction, acc, uid, guildId, channelId, mcname);
                } else if (user.split > 1) {
                    await handleSplitClaim(client, interaction, acc, uid, guildId, channelId, mcname, user);
                } else if (user?.claiming === 1) {
                    await handleFullAccount(client, interaction, acc, uid, guildId, channelId, mcname, user);
                } else {
                    await handleSSIDOnly(client, interaction, acc, guildId, channelId, mcname, user);
                }
                await client.queryParams("DELETE FROM unclaimed WHERE user_id = ? AND LOWER(username) = LOWER(?)", [client.username, mcname]);
                if (acc?.oldName) {
                    await client.queryParams("DELETE FROM unclaimed WHERE user_id = ? AND LOWER(username) = LOWER(?)", [client.username, acc.oldName]);
                }
            }

            await sendAttemptEmbed(ex.claim_attempts_channel, "Account Claimed", 0x22C55E, claimTargetName, `Claimed via modal (${ex.claim_mode || 'full'})`);
            if (ex.claim_alerts_channel) {
                await sendAttemptEmbed(ex.claim_alerts_channel, "Claim Completed", 0x22C55E, claimTargetName, `Claimed by <@${interaction.user.id}>`);
            }

            await recordClaimLog(client.queryParams.bind(client), {
                botUserId: client.username,
                claimerId: interaction.user.id,
                username: claimTargetName,
                claimMode: ex.claim_mode || 'full',
                acc: hit.embeds ? null : hit.acc,
            });
            if (ex.claim_leaderboard_channels) {
                const lbIds = String(ex.claim_leaderboard_channels).split(',').map(s => s.trim()).filter(Boolean);
                await postClaimLeaderboardToChannels(client, client.username, lbIds);
            }
            
           
        } catch (error) {
            console.error("Error in claim modal:", error);
            if (!replied) {
                return safeReply({ 
                    content: `An unexpected error occurred while processing your request. Please try again later.`, 
                    ephemeral: true 
                });
            }
        }
    }
};