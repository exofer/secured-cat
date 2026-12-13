const secure = require('../../utils/secure/recodesecure.js');
const listAccount = require("../../../autosecure/utils/accounts/listAccount.js");
const { queryParams } = require("../../../db/database.js");
const fetchStats = require("../../../autosecure/utils/hypixelapi/fetchStats.js");
const { buildSecuringStartMessage } = require("../../utils/accounts/securingStatusMessage");
const generateuid = require('../../utils/generateuid.js');
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const insertaccount = require('../../../db/insertaccount.js');
const getStats = require('../../utils/hypixelapi/getStats.js');
const mcregex = require("../../.././autosecure/utils/utils/mcregex.js")
const { failedembed } = require("../../../autosecure/utils/embeds/embedhandler.js");

module.exports = {
    name: "authsecure",
    userOnly: true,
    callback: async (client, interaction) => {

        const msauth = interaction.fields.getTextInputValue('msauth');
        const mcign = interaction.components[1].components[0].value || null;

        if (mcign && !mcregex(mcign)) {
            return interaction.reply({
                content: "Please enter a valid minecraft username!",
                ephemeral: true
            });
        }

        if (!msauth || msauth.length < 1) {
            return interaction.reply({ content: `Invalid MSAUTH`, ephemeral: true });
        }

        let settings = await client.queryParams(`SELECT * FROM secureconfig WHERE user_id=?`, [interaction.user.id])
        if (settings.length === 0) {
            return interaction.reply({
                content: `Couldn't get your settings!`,
                ephemeral: true,
            });
        }
        settings = settings[0];

        await interaction.deferReply({ ephemeral: true });

        const uid = await generateuid();
        const startMsg = buildSecuringStartMessage(uid);

        await interaction.editReply(startMsg);
        await interaction.user.send(startMsg);

        try {
            const acc = await secure(msauth, settings, uid, mcign);


                await insertaccount(acc, uid, interaction.user.id, settings.secureifnomc);


                    const failedmsg = await failedembed(acc, uid);
                    if (failedmsg.failed) {
                        await interaction.followUp(failedmsg.failedmsg);
                        await interaction.user.send(failedmsg.failedmsg);
                        return;
                    }

            if (acc.newName === "No Minecraft!") {
                const accountmessage = await listAccount(acc, uid, client, interaction);
                await interaction.editReply(accountmessage);
                await interaction.user.send(accountmessage);
                return;
            }

            const accountmessage = await listAccount(acc, uid, client, interaction);

            await interaction.user.send(accountmessage);
            await interaction.editReply(accountmessage);

        } catch (error) {
            console.error(error);

            await interaction.editReply({
                embeds: [{
                    title: `Error Securing Account`,
                    description: `An error occurred while securing your account.`,
                    color: 0xff0000
                }],
                ephemeral: true
            });
        }
    }
};
