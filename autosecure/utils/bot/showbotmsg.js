const { queryParams } = require("../../../db/database");
const { autosecureMap } = require("../../../mainbot/handlers/botHandler");
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder
} = require("discord.js");
const generate = require("../utils/generate");
const { emojiText, btnEmoji } = require("../emojis");

module.exports = async function showbotmsg(userid, botnumber, id, client) {
  let hidebuttons = false;

  const result = await queryParams(
    "SELECT * FROM autosecure WHERE user_id = ? AND botnumber = ?",
    [id, botnumber]
  );

  if (!result || result.length === 0) {
    return {
      content: "<:sc_cross:1578646679815585864> Bot not found in database. Please report this issue.",
      ephemeral: true
    };
  }

  const mapKey = `${id}|${botnumber}`;
  const c = autosecureMap.get(mapKey);
  if (client.isuserbot) hidebuttons = true;

  /* ───────── BOT NAMES ───────── */
  let currentName = "Unknown";
  let oldName = "Unknown";

  if (c) {
    currentName = c.user.tag;
    await queryParams(
      "UPDATE autosecure SET lastsavedname = ? WHERE user_id = ? AND botnumber = ?",
      [currentName, id, botnumber]
    );
  }

  const oldNameRes = await queryParams(
    "SELECT lastsavedname FROM autosecure WHERE user_id = ? AND botnumber = ?",
    [id, botnumber]
  );
  if (oldNameRes.length && oldNameRes[0].lastsavedname) {
    oldName = oldNameRes[0].lastsavedname;
  }

  const row = result[0];
  let ex = {};
  try { ex = row.extra_settings ? JSON.parse(row.extra_settings) : {}; } catch (_) {}

  /* ───────── TIME & STATUS ───────── */
  const createdAt = row.creationdate ? new Date(row.creationdate * 1000) : null;
  const createdUnix = row.creationdate ? Math.floor(Number(row.creationdate)) : null;
  const sessionStart = c ? Math.floor((Date.now() - c.uptime) / 1000) : null;

  const avatar = c?.user?.displayAvatarURL({ size: 256 }) || null;
  const checkIcon = "<:sc_check:1578646668742754443>";
  const crossIcon = "<:sc_cross:1578646679815585864>";
  const statusText = c ? `${checkIcon} **Online**` : `${crossIcon} **Offline**`;
  const statusColor = c ? 0xF06BCB : 0xEF4444;
  const displayName = currentName !== "Unknown" ? currentName : (oldName !== "Unknown" ? oldName : `Bot #${botnumber}`);

  /* ───────── CLEAN BRANDED EMBED ───────── */
  const embed = new EmbedBuilder()
    .setColor(statusColor)
    .setTitle(`${emojiText("terminal")} ${displayName}`)
    .setDescription(`${statusText}  ·  **Slot #${botnumber}**  ·  Owner <@${id}>`)
    .addFields(
      {
        name: `${emojiText("shield")} Identity`,
        value: `Tag: \`${currentName}\`\nSaved: \`${oldName}\``,
        inline: true
      },
      {
        name: `${emojiText("globe")} Session`,
        value: c
          ? `Uptime: <t:${sessionStart}:R>\nServers: **${c.guilds?.cache?.size ?? 0}**`
          : `State: **Offline**\n${createdUnix ? `Created: <t:${createdUnix}:d>` : ""}`,
        inline: true
      },
      {
        name: `${emojiText("device")} Modules`,
        value: `AutoSecure: ${row.auto_secure ? checkIcon : crossIcon}\nClaiming: ${row.claiming ? checkIcon : crossIcon}\nMulti-Method: ${ex.commercial_verify ? checkIcon : crossIcon}`,
        inline: true
      }
    )
    .setFooter({ text: "secured.cat • Bot Manager" })
    .setTimestamp();

  if (avatar) {
    embed.setThumbnail(avatar);
  }

  if (!c) {
    embed.addFields({
      name: "Bot Offline",
      value: "Use **Edit Bot** to restart this bot or rotate its token.",
      inline: false
    });
  }

  /* ───────── ACTION TRACKING ───────── */
  const actionId = generate(32);
  await queryParams(
    "INSERT INTO actions (id, action) VALUES (?, ?)",
    [actionId, `restart|${id}|${botnumber}|${result[0].token}|${c ? "offline" : "online"}`]
  );

  const inviteLink = c
    ? `https://discord.com/oauth2/authorize?client_id=${c.user.id}&permissions=8&scope=bot+applications.commands`
    : null;

  /* ───────── BUTTON ROWS ───────── */
  const row1 = new ActionRowBuilder();
  if (userid === id) {
    row1.addComponents(
      new ButtonBuilder()
        .setLabel("Invite Bot")
        .setStyle(ButtonStyle.Link)
        .setURL(inviteLink || "https://discord.com")
        .setEmoji(btnEmoji("arrow"))
        .setDisabled(!c)
    );
  }

  row1.addComponents(
    new ButtonBuilder().setLabel("Edit Bot").setStyle(ButtonStyle.Primary).setCustomId(`editbot|${botnumber}|${id}|${hidebuttons ? 1 : 0}`).setEmoji(btnEmoji("edit")),
    new ButtonBuilder().setLabel("Autosecure").setStyle(ButtonStyle.Primary).setCustomId(`editautosecure|${botnumber}|${id}`).setEmoji(btnEmoji("shield")),
    new ButtonBuilder().setLabel("Phisher").setStyle(ButtonStyle.Primary).setCustomId(`editphisher|${botnumber}|${id}`).setEmoji(btnEmoji("globe")),
    new ButtonBuilder().setLabel("Claim").setStyle(ButtonStyle.Primary).setCustomId(`claimusers|${botnumber}|${id}`).setEmoji(btnEmoji("user"))
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setLabel("Edit Embeds").setStyle(ButtonStyle.Secondary).setCustomId(`editembeds|${botnumber}|${id}`).setEmoji(btnEmoji("card")),
    new ButtonBuilder().setLabel("Edit Buttons").setStyle(ButtonStyle.Secondary).setCustomId(`editbuttons|${botnumber}|${id}`).setEmoji(btnEmoji("device")),
    new ButtonBuilder().setLabel("Edit Modals").setStyle(ButtonStyle.Secondary).setCustomId(`editmodals|${botnumber}|${id}`).setEmoji(btnEmoji("terminal")),
    new ButtonBuilder().setLabel("Edit Presets").setStyle(ButtonStyle.Secondary).setCustomId(`editpresets|${botnumber}|${id}`).setEmoji(btnEmoji("key"))
  );

  const row3 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setLabel("Blacklisted Users").setStyle(ButtonStyle.Secondary).setCustomId(`blacklistedusers|${botnumber}|${id}`).setEmoji(btnEmoji("cross")),
    new ButtonBuilder().setLabel("Blacklisted Emails").setStyle(ButtonStyle.Secondary).setCustomId(`blacklistedemails|${botnumber}|${id}`).setEmoji(btnEmoji("mail"))
  );

  if (!hidebuttons) {
    row3.addComponents(
      new ButtonBuilder().setLabel("Download Config").setStyle(ButtonStyle.Secondary).setCustomId(`botsconfig|${botnumber}|${id}`).setEmoji(btnEmoji("download"))
    );
  }

  return {
    embeds: [embed],
    components: [row1, row2, row3],
    ephemeral: true
  };
};
