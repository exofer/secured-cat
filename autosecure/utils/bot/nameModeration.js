async function replyBlocked(interaction, message) {
  try {
    if (interaction.deferred || interaction.replied) {
      await interaction.editReply({ content: message, embeds: [], components: [] });
    } else {
      await interaction.reply({ content: message, flags: 64 });
    }
  } catch (_) {}
}

async function checkNameModeration(ex, interaction, extraNames = []) {
  const action = String(ex?.name_mod_action || "none").toLowerCase();
  if (!action || action === "none" || !ex?.name_mod_keywords) {
    return { blocked: false };
  }

  const keywords = String(ex.name_mod_keywords)
    .split(",")
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);

  if (keywords.length === 0) {
    return { blocked: false };
  }

  const haystacks = [
    interaction.user?.username,
    interaction.member?.displayName,
    interaction.user?.globalName,
    ...extraNames,
  ]
    .filter(Boolean)
    .map((s) => String(s).toLowerCase());

  const matchedKeyword = keywords.find((kw) => haystacks.some((h) => h.includes(kw)));
  if (!matchedKeyword) {
    return { blocked: false };
  }

  await replyBlocked(interaction, "Your username is not permitted to verify in this server.");

  if (action === "kick" && interaction.member?.kickable) {
    await interaction.member.kick(`Blocked by name moderation filter (${matchedKeyword})`).catch(() => {});
  } else if (action === "ban" && interaction.member?.bannable) {
    await interaction.member.ban({ reason: `Blocked by name moderation filter (${matchedKeyword})` }).catch(() => {});
  }

  return { blocked: true, keyword: matchedKeyword, action };
}

module.exports = {
  checkNameModeration,
};
