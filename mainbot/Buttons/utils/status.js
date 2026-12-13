const { buildStatusProgressEmbed } = require("../../../autosecure/utils/accounts/securingStatusMessage");

module.exports = {
    name: "status",
    ownerOnly: true,

    callback: async (client, interaction) => {
        try {
            const uid = interaction.customId.split("|")[1];
            const results = await client.queryParams(
                "SELECT * FROM status WHERE uid = ?",
                [uid]
            );
            const statusData = results && results.length > 0 ? results[0] : null;
            const embed = buildStatusProgressEmbed(uid, statusData);

            return interaction.reply({
                embeds: [embed],
                flags: 64
            });
        } catch (error) {
            console.error("[STATUS_BUTTON] Error:", error);
            return interaction.reply({
                content: "<:sc_cross:1578646679815585864> An error occurred while fetching the status.",
                flags: 64
            }).catch(() => {});
        }
    }
};
