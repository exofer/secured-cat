const { ApplicationCommandOptionType, ChannelType } = require("discord.js");
const { buildClaimLeaderboardEmbed } = require("../../utils/bot/claimLeaderboard");

module.exports = {
  name: "claimleaderboard",
  description: "Post the claim leaderboard (most claims & highest total value)",
  enabled: true,
  userOnly: true,
  options: [
    {
      name: "channel",
      description: "Optional channel to post the leaderboard to (defaults to current channel)",
      type: ApplicationCommandOptionType.Channel,
      channel_types: [ChannelType.GuildText, ChannelType.GuildAnnouncement],
      required: false,
    },
  ],
  callback: async (client, interaction) => {
    try {
      const targetChannel = interaction.options?.getChannel("channel") || null;
      const { embed } = await buildClaimLeaderboardEmbed(
        client.queryParams.bind(client),
        client.username
      );

      if (targetChannel) {
        await targetChannel.send({ embeds: [embed] });
        return interaction.reply({
          content: `<:sc_check:1578646668742754443> Posted the Claim Leaderboard to <#${targetChannel.id}>.`,
          flags: 64,
        });
      }

      return interaction.reply({ embeds: [embed] });
    } catch (error) {
      console.error("[CLAIMLEADERBOARD] Error:", error);
      return interaction.reply({
        content: `<:sc_cross:1578646679815585864> Failed to post claim leaderboard: ${error.message}`,
        flags: 64,
      }).catch(() => {});
    }
  },
};
