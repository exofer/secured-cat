const { buildStatusProgressEmbed } = require("../../utils/accounts/securingStatusMessage");

module.exports = {
    name: "status",
    ownerOnly: true,
    callback: async (client, interaction) => {
        await interaction.deferReply({ flags: 64 });
        try {
            const uid = interaction.customId.split("|")[1];
            const results = await client.queryParams("SELECT * FROM status WHERE uid = ?", [uid]);
            const statusData = results && results.length > 0 ? results[0] : null;
            const embed = buildStatusProgressEmbed(uid, statusData);

            await interaction.editReply({
                embeds: [embed],
            });
        } catch (error) {
            console.error('Error fetching status:', error);
            await interaction.editReply({
                content: 'An error occurred while fetching the status.',
            }).catch(() => {});
        }
    },
};
