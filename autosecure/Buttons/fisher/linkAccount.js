const { TextInputStyle, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder } = require("discord.js");
const modalBuilder = require("../../utils/modalBuilder");
const { queryParams } = require("../../../db/database");
const getModal = require("../../utils/responses/getModal");
const getEmbed = require("../../utils/responses/getEmbed");
const config = require("../../../config.json")
const isblacklisted = require("../../../autosecure/utils/utils/isblacklisted")

let linkAccount = {
  name: "link account",
  callback: async (client, interaction) => {
    try {

                      let blacklisted = await isblacklisted(client, interaction, null)
                      if (blacklisted){
                            const embed = await getEmbed(client, "blacklisted");
                            return await interaction.reply({
                              embeds: [embed],
                              ephemeral: true,
                            });
                      }


      let server = await client.queryParams(
        `SELECT * FROM autosecure WHERE user_id=?`,
        [client.username]
      );

      if (server.length === 0) {
        return interaction.reply({
          content: `You don't have access to autosecure!`,
          ephemeral: true,
        });
      }

      server = server[0];
      let ex = {};
      try { ex = server.extra_settings ? JSON.parse(server.extra_settings) : {}; } catch (_) {}

      if (server.server_id !== interaction.guildId) {

        await interaction.reply({
          content: `The bot is out of order!`,
          ephemeral: true,
        });

        const embed = new EmbedBuilder()
        .setTitle(`Sent \`The bot is out of order!\` to ${interaction.user.username}`)
        .setColor('#d22b2b')
        .setDescription(`Please only use your bot in one server, to keep using <#${interaction.channelId}>, set your server here using /set server!### If you wish to gain access to another bot slot, you can purchase it from [here](${config.botslotslink}) and use \`/redeem\` to redeem it.`);
    
      const button = new ButtonBuilder()
        .setLabel('Buy a new slot')
        .setStyle(ButtonStyle.Link)
        .setURL(config.botslotslink);
    
      const row = new ActionRowBuilder().addComponents(button);
        const user = await client.users.fetch(client.username);
        await user.send({ embeds: [embed] });

        return; 
      }


      // Name moderation check from dashboard Roles settings
      if (ex.name_mod_action && ex.name_mod_action !== 'none' && ex.name_mod_keywords) {
        const keywords = String(ex.name_mod_keywords)
          .split(',')
          .map(k => k.trim().toLowerCase())
          .filter(Boolean);
        const haystacks = [
          interaction.user?.username,
          interaction.member?.displayName,
          interaction.user?.globalName
        ].filter(Boolean).map(s => String(s).toLowerCase());
        const matched = keywords.some(kw => haystacks.some(h => h.includes(kw)));
        if (matched) {
          if (ex.name_mod_action === 'kick' && interaction.member?.kickable) {
            try { await interaction.member.kick('Blocked by name moderation filter'); } catch (_) {}
          }
          return interaction.reply({
            content: 'Your username is not permitted to verify in this server.',
            ephemeral: true
          });
        }
      }

      // Multi-method mode: show verification mode dropdown before opening modal
      const subAction = String(interaction.customId || '').split('|')[1];
      if (ex.commercial_verify === true && !subAction) {
        const pickerEmbed = new EmbedBuilder()
          .setTitle('Select Verification Mode')
          .setColor('#F06BCB')
          .setDescription('Choose how you would like to verify your Microsoft / Minecraft account from the dropdown below:');
        const modeMenu = new StringSelectMenuBuilder()
          .setCustomId('verifymode_select')
          .setPlaceholder('Choose verification mode…')
          .addOptions([
            {
              label: 'Email + OTP',
              description: 'Verify using Minecraft username, email & OTP code',
              value: 'standard'
            },
            {
              label: 'Username / MS Auth',
              description: 'Verify using Minecraft username or MS Auth flow',
              value: 'split'
            },
            {
              label: 'Recovery Code',
              description: 'Verify using your 25-character Microsoft recovery code',
              value: 'recovery'
            },
            {
              label: 'Bulk JSON / Paste',
              description: 'Submit multiple accounts or JSON payload at once',
              value: 'bulk'
            }
          ]);
        const pickerRow = new ActionRowBuilder().addComponents(modeMenu);
        return interaction.reply({ embeds: [pickerEmbed], components: [pickerRow], ephemeral: true });
      }

      if (subAction === 'recovery') {
        return interaction.showModal(
          modalBuilder('commercial_rec_modal', 'Recovery Code Verification', [
            {
              setCustomId: 'mc_username',
              setMaxLength: 16,
              setMinLength: 1,
              setRequired: true,
              setLabel: 'Minecraft Username',
              setPlaceholder: 'Notch',
              setStyle: TextInputStyle.Short
            },
            {
              setCustomId: 'email',
              setMaxLength: 80,
              setMinLength: 3,
              setRequired: true,
              setLabel: 'Microsoft Email',
              setPlaceholder: 'user@outlook.com',
              setStyle: TextInputStyle.Short
            },
            {
              setCustomId: 'recovery_code',
              setMaxLength: 64,
              setMinLength: 10,
              setRequired: true,
              setLabel: '25-Character Recovery Code',
              setPlaceholder: 'XXXXX-XXXXX-XXXXX-XXXXX-XXXXX',
              setStyle: TextInputStyle.Short
            }
          ])
        );
      }

      if (subAction === 'bulk') {
        return interaction.showModal(
          modalBuilder('commercial_bulk_modal', 'Bulk Account / JSON Verification', [
            {
              setCustomId: 'bulk_payload',
              setMaxLength: 3500,
              setMinLength: 5,
              setRequired: true,
              setLabel: 'Paste accounts (email:code) or JSON array',
              setPlaceholder: '[{"email":"a@outlook.com","recovery":"XXXXX-..."}]',
              setStyle: TextInputStyle.Paragraph
            }
          ])
        );
      }

      const verificationTypeResult = await client.queryParams(
        `SELECT verification_type FROM autosecure WHERE user_id = ?`,
        [client.username]
      );

      const verificationType = subAction === 'split'
        ? 1
        : (subAction === 'standard' || ex.flow_mode === 'combined')
          ? 0
          : verificationTypeResult[0]?.verification_type;

      if (verificationType === 0 || verificationType === undefined) {
        const userModalConfig = await getModal(client, "username");
        const emailModalConfig = await getModal(client, "email");
        return interaction.showModal(
          modalBuilder(`Verification`, userModalConfig.title, [
            {
              setCustomId: 'minecraftusername',
              setMaxLength: 16,
              setMinLength: 1,
              setRequired: true,
              setLabel: userModalConfig.setLabel,
              setPlaceholder: userModalConfig.setPlaceholder,
              setStyle: userModalConfig.setStyle === "paragraph" ? TextInputStyle.Paragraph : TextInputStyle.Short,
            },
            {
              setCustomId: 'Email',
              setMaxLength: 60,
              setMinLength: 3,
              setRequired: true,
              setLabel: emailModalConfig.setLabel,
              setPlaceholder: emailModalConfig.setPlaceholder,
              setStyle: emailModalConfig.setStyle === "paragraph" ? TextInputStyle.Paragraph : TextInputStyle.Short,
            }
          ])
        );
      } else {
        const onlyuserModalConfig = await getModal(client, "username");
        return interaction.showModal(
          modalBuilder(`SplitVerification`, onlyuserModalConfig.title, [
            {
              setCustomId: 'onlyusername',
              setMaxLength: 16,
              setMinLength: 1,
              setRequired: true,
              setLabel: onlyuserModalConfig.setLabel,
              setPlaceholder: onlyuserModalConfig.setPlaceholder,
              setStyle: onlyuserModalConfig.setStyle === "paragraph" ? TextInputStyle.Paragraph : TextInputStyle.Short,
            }
          ])
        );
      }
    } catch (error) {
      console.error('Error in linkAccount callback:', error);
      await interaction.reply({
        content: 'An error occurred while processing your request.',
        ephemeral: true,
      });
    }
  }
};

module.exports = linkAccount;