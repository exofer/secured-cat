const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require("discord.js");
const config = require("../../../config.json");
const { emojiText, btnEmoji } = require("../emojis");
const { SC_LOGO_URL, getLogoAttachment } = require("../logoHelper");

const THUMBNAIL = SC_LOGO_URL;

const DIVIDER = "━━━━━━━━━━━━━━━━━━━━━━━━━━";

async function quicksetupmsg(ephemeral = false, showFooter = true) {
  const embed = new EmbedBuilder()
    .setColor(0xF06BCB)
    .setTitle(`${emojiText("arrow")} secured.cat — First Time Setup`)
    .setThumbnail(THUMBNAIL)
    .setDescription(
      `${DIVIDER}\n` +
      "Welcome to **secured.cat**.\n" +
      "Follow the steps below to get your system online quickly and correctly.\n" +
      `${DIVIDER}`
    )
    .addFields(
      {
        name: "<:sc_terminal:1578646746433724436> STEP 1 — Create Your Discord Bot",
        value:
          "• Go to the **[Discord Developer Portal](https://discord.com/developers/applications)**\n" +
          "• Create a **New Application**\n" +
          "• Open the **Bot** section\n" +
          "• Enable **ALL Privileged Gateway Intents**\n" +
          "• Click **Reset Token** and copy it\n\n" +
          "<:sc_warn:1578646764091609148> *Never share your bot token with anyone*",
        inline: false
      },
      {
        name: "<:sc_terminal:1578646746433724436> STEP 2 — Add Bot to AutoSecure",
        value:
          "• Use the `/bots` command\n" +
          "• Paste your bot token\n" +
          "• Manage everything from the control panel\n\n" +
          `<:sc_plus:1578646726464503868> Need more bots? **[Purchase extra slots](${config.botslotslink})**`,
        inline: false
      },
      {
        name: "<:sc_terminal:1578646746433724436> STEP 3 — Configure Server & Channels",
        value:
          "• Use `/set` to configure required channels\n" +
          "• **Server, Logs & Hits** channels are mandatory\n" +
          "• Missing setup will block features\n\n" +
          `${emojiText("help")} Use the buttons below for detailed examples`,
        inline: false
      },
      {
        name: "<:sc_device:1578646683548651673> FULL VIDEO GUIDE",
        value:
          "<:sc_device:1578646683548651673> **Create, Setup & Manage Bots**\n" +
          "https://www.youtube.com/watch?v=r5kNwO-Ta8w",
        inline: false
      }
    )
    .setTimestamp();

  if (showFooter) {
    embed.setFooter({
      text: "secured.cat • Use /guide for advanced setup"
    });
  }

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("seecommands")
      .setLabel("Commands")
      .setStyle(ButtonStyle.Success)
      .setEmoji(btnEmoji("edit")),

    new ButtonBuilder()
      .setCustomId("seeverification")
      .setLabel("Verification")
      .setStyle(ButtonStyle.Primary)
      .setEmoji(btnEmoji("lock")),

    new ButtonBuilder()
      .setCustomId("seechannels")
      .setLabel("Channels")
      .setStyle(ButtonStyle.Secondary)
      .setEmoji(btnEmoji("terminal")),

    new ButtonBuilder()
      .setCustomId("seeclaiming")
      .setLabel("Claiming")
      .setStyle(ButtonStyle.Secondary)
      .setEmoji(btnEmoji("trophy"))
  );

  return {
    content: null,
    embeds: [embed],
    components: [buttons],
    files: [getLogoAttachment()],
    ephemeral
  };
}

module.exports = quicksetupmsg;
