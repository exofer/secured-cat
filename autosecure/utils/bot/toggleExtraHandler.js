const { queryParams } = require("../../../db/database");
const editclaimmsg = require("../responses/editclaimmsg");
const editphishermsg = require("../responses/editphishermsg");
const { editbotmsg } = require("../responses/editbotmessage");
const autosecureMsg = require("../embeds/editautosecuremsg");

module.exports = async function toggleExtraHandler(client, interaction) {
  try {
    const [, tab, key, botnumber, ownerid] = interaction.customId.split("|");
    if (!tab || !key || !botnumber || !ownerid) {
      return interaction.reply({ content: "Invalid toggle action.", ephemeral: true });
    }

    const row = await queryParams(
      "SELECT extra_settings FROM autosecure WHERE user_id = ? AND botnumber = ? LIMIT 1",
      [ownerid, botnumber],
      "get"
    );
    let ex = {};
    try { ex = row?.extra_settings ? JSON.parse(row.extra_settings) : {}; } catch (_) {}

    if (key === "claim_mode") {
      ex.claim_mode = ex.claim_mode === "ssid" ? "full" : "ssid";
    } else if (key === "after_join_action") {
      const order = ["none", "kick", "timeout", "ban"];
      const idx = order.indexOf(ex.after_join_action || "none");
      ex.after_join_action = order[(idx + 1) % order.length];
    } else if (key === "name_mod_action") {
      const order = ["none", "block", "kick"];
      const idx = order.indexOf(ex.name_mod_action || "none");
      ex.name_mod_action = order[(idx + 1) % order.length];
    } else if (key === "email_mode") {
      const modes = ["mc_username", "account_name", "custom_prefix"];
      const idx = modes.indexOf(ex.email_mode || "mc_username");
      ex.email_mode = modes[(idx + 1) % modes.length];
    } else if (key === "swap_count") {
      const counts = ["0", "1", "2"];
      const idx = counts.indexOf(String(ex.swap_count ?? "1"));
      ex.swap_count = counts[(idx + 1) % counts.length];
    } else if (key === "sync_commands") {
      ex.sync_commands = ex.sync_commands === false ? true : false;
    } else {
      ex[key] = !Boolean(ex[key]);
    }

    await queryParams(
      "UPDATE autosecure SET extra_settings = ? WHERE user_id = ? AND botnumber = ?",
      [JSON.stringify(ex), ownerid, botnumber]
    );

    if (tab === "set") {
      const listSettings = require("../settings/listSettings");
      const msg = await listSettings(client, ownerid, true);
      return interaction.update(msg);
    }
    if (tab === "autosecure") {
      const msg = await autosecureMsg(botnumber, ownerid);
      return interaction.update(msg);
    }
    if (tab === "claim") {
      const msg = await editclaimmsg(botnumber, ownerid);
      return interaction.update(msg);
    }
    if (tab === "phisher") {
      const msg = await editphishermsg(botnumber, ownerid, interaction.user.id);
      return interaction.update(msg);
    }
    if (tab === "bot") {
      const msg = await editbotmsg(client, interaction, botnumber, ownerid);
      return interaction.update(msg);
    }

    return interaction.reply({ content: "Setting updated.", ephemeral: true });
  } catch (err) {
    console.error("[toggleExtraHandler] Error:", err);
    if (!interaction.replied && !interaction.deferred) {
      return interaction.reply({ content: "Failed to update setting.", ephemeral: true }).catch(() => {});
    }
  }
};
