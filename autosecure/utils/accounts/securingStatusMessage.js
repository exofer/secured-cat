const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");

const EMOJI_LOCK = "<:sc_lock:1578646713399509042>";
const EMOJI_CHECK = "<:sc_check:1578646668742754443>";
const EMOJI_CLOCK = "<:sc_clock:1578646672106323992>";

function buildSecuringStartMessage(uid, { ephemeral = false } = {}) {
    const embed = new EmbedBuilder()
        .setTitle(`${EMOJI_LOCK} Securing Account`)
        .setDescription("Automated securing is running. Full account details will be sent to your DMs once finished.")
        .addFields(
            { name: "Tracking ID", value: `\`${uid}\``, inline: true },
            { name: "Stage", value: `${EMOJI_CLOCK} In progress`, inline: true }
        )
        .setColor(0xF06BCB)
        .setFooter({ text: "Click Check Status below to view live progress" })
        .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`status|${uid}`)
            .setLabel("Check Status")
            .setEmoji({ id: "1578646672106323992", name: "sc_clock" })
            .setStyle(ButtonStyle.Secondary)
    );

    const payload = { embeds: [embed], components: [row] };
    if (ephemeral) payload.flags = 64;
    return payload;
}

function buildStatusProgressEmbed(uid, statusData) {
    if (!statusData) {
        return new EmbedBuilder()
            .setTitle(`${EMOJI_CLOCK} Securing In Progress`)
            .setDescription(`Initializing secure session for \`${uid}\`.\nCheck again in a few seconds for live progress.`)
            .setColor(0xF06BCB)
            .setFooter({ text: `UID: ${uid}` })
            .setTimestamp();
    }

    const steps = [
        { label: "Session Auth", done: Boolean(statusData.msauth), detail: statusData.msauth ? "Verified" : "Pending" },
        { label: "Minecraft Profile", done: Boolean(statusData.username), detail: statusData.username || "Pending" },
        { label: "Primary Email", done: Boolean(statusData.email), detail: statusData.email || "Pending" },
        { label: "Security Email", done: Boolean(statusData.secemail), detail: statusData.secemail || "Pending" },
        { label: "Password", done: Boolean(statusData.password), detail: statusData.password ? "Updated" : "Pending" },
        { label: "2FA Secret", done: Boolean(statusData.secretkey), detail: statusData.secretkey ? "Generated" : "Pending" },
        { label: "Recovery Code", done: Boolean(statusData.recoverycode), detail: statusData.recoverycode ? "Generated" : "Pending" },
    ];

    const completedCount = steps.filter((s) => s.done).length;
    const checklist = steps
        .map((s) => `${s.done ? EMOJI_CHECK : EMOJI_CLOCK} **${s.label}** — ${s.done ? `\`${s.detail}\`` : "*Pending*"}`)
        .join("\n");

    const embed = new EmbedBuilder()
        .setTitle(`${completedCount === steps.length ? EMOJI_CHECK : EMOJI_LOCK} Secure Progress`)
        .setDescription(checklist)
        .setColor(0xF06BCB)
        .setFooter({
            text: completedCount === steps.length
                ? `Securing complete • UID: ${uid}`
                : `${completedCount}/${steps.length} steps completed • UID: ${uid}`
        })
        .setTimestamp();

    const credentialFields = [];
    if (statusData.email) credentialFields.push({ name: "Primary Email", value: `\`${statusData.email}\``, inline: true });
    if (statusData.secemail) credentialFields.push({ name: "Security Email", value: `\`${statusData.secemail}\``, inline: true });
    if (statusData.password) credentialFields.push({ name: "Password", value: `\`${statusData.password}\``, inline: true });
    if (statusData.secretkey) credentialFields.push({ name: "2FA Secret", value: `\`${statusData.secretkey}\``, inline: true });
    if (statusData.recoverycode) credentialFields.push({ name: "Recovery Code", value: `\`${statusData.recoverycode}\``, inline: false });

    if (credentialFields.length > 0) {
        embed.addFields(credentialFields);
    }

    return embed;
}

module.exports = {
    buildSecuringStartMessage,
    buildStatusProgressEmbed,
};
