const makePrimary = require("../secure/makePrimary")
const addAlias = require("../secure/addAlias")
const removeAlias = require("../secure/removeAlias")
const getAliases = require("../secure/getAliases")
const {
    updateStatus,
    updateExtraInformation,
    logDuration,
    getAcc,
    initializesecure,
    newgamertag,
    generateValidGamertag
} = require("../process/helpers");
const generate = require("../generate")

module.exports = async function aliasses(
    axios,
    canary2,
    uid,
    acc,
    aliases,
    primary,
    settings,
    apicanary,
    cookiedata,
    amsc
) {

    console.log(`Got into alias!`)

    const shouldChangePrimary = settings.changeprimary === true || Number(settings.changeprimary) === 1;

    if (shouldChangePrimary || !canary2 || !apicanary) {
        try {
            const refreshed = await getAliases(axios);
            if (refreshed?.[1]) canary2 = refreshed[1];
            if (Array.isArray(refreshed?.[0]) && refreshed[0].length > 0) aliases = refreshed[0];
            if (refreshed?.[2]) primary = refreshed[2];
            if (refreshed?.[3]) apicanary = refreshed[3];
        } catch (e) {
            console.log(`[ALIASSES] Failed to refresh canary:`, e.message);
        }
    }

    console.log(`Aliasses canary: ${apicanary}`)
    console.log(`Canary 2: ${canary2}`)

    let extra = {};
    try { extra = settings.extra_settings ? JSON.parse(settings.extra_settings) : {}; } catch (_) {}
    const emailMode = extra.email_mode || 'mc_username';
    const swapCount = Number.isFinite(Number(extra.swap_count)) ? Math.max(0, Math.min(2, Number(extra.swap_count))) : 1;
    const customPrefix = String(extra.email_prefix || 'cat').replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'cat';
    const keepOutlook = extra.keep_outlook === true;

    const buildAliasLocal = () => {
        const randDigits = String(Math.floor(100 + Math.random() * 9000));
        if (emailMode === 'mc_username') {
            const mcRaw = String(acc.username || acc.mcname || acc.oldName || acc.newName || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
            if (mcRaw.length >= 2) {
                const base = /^[a-z]/.test(mcRaw) ? mcRaw : `m${mcRaw}`;
                return `${base.slice(0, 14)}${randDigits}`.slice(0, 20);
            }
        } else if (emailMode === 'account_name') {
            const baseRaw = String((acc.email || primary || '').split('@')[0] || acc.name || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
            if (baseRaw.length >= 2) {
                const base = /^[a-z]/.test(baseRaw) ? baseRaw : `u${baseRaw}`;
                return `${base.slice(0, 14)}${randDigits}`.slice(0, 20);
            }
        } else if (emailMode === 'custom_prefix') {
            const base = /^[a-z]/.test(customPrefix) ? customPrefix : `c${customPrefix}`;
            return `${base.slice(0, 14)}${randDigits}`.slice(0, 20);
        }
        const leadingLetter = String.fromCharCode(97 + Math.floor(Math.random() * 26));
        return `${leadingLetter}${generate(15)}`.toLowerCase();
    };

    const shouldRemoveAlias = (alias) => {
        if (!alias || typeof alias !== 'string') return false;
        if (keepOutlook && /@(outlook|hotmail)\./i.test(alias)) return false;
        return true;
    };

    acc.infoSwapMode = extra.info_swap_mode || 'recovery';
    if (extra.auto_register_email && acc.secEmail) {
        try {
            const { queryParams } = require('../../../db/database');
            await queryParams(
                `INSERT OR IGNORE INTO registeredemails (user_id, email) VALUES (?, ?)`,
                [String(settings.user_id || ''), String(acc.secEmail).toLowerCase()]
            ).catch(() => {});
        } catch (_) {}
    }

    if (shouldChangePrimary && swapCount > 0) {
        if (acc.infoSwapMode === 'add_remove' && Array.isArray(aliases) && aliases.length > 1) {
            for (const alias of aliases) {
                if (!shouldRemoveAlias(alias) || alias === primary) continue;
                await removeAlias(axios, alias, canary2).catch(() => {});
            }
        }
        let primaryAlias = buildAliasLocal();
        let isAdded = await addAlias(primaryAlias, canary2, cookiedata?.cookies?.amrp, amsc, axios, settings?.secretKey);
        if (!isAdded) {
            primaryAlias = buildAliasLocal();
            if (emailMode !== 'mc_username') {
                const leadingLetter = String.fromCharCode(97 + Math.floor(Math.random() * 26));
                primaryAlias = `${leadingLetter}${generate(12)}`.toLowerCase();
            }
            isAdded = await addAlias(primaryAlias, canary2, cookiedata?.cookies?.amrp, amsc, axios, settings?.secretKey);
        }

        if (isAdded) {
            console.log(`[✔] Added alias ${primaryAlias}@outlook.com to the Account!`);
            // Refresh apiCanary from /names/manage right before MakePrimary to avoid stale-canary rejection
            try {
                const postAddInfo = await getAliases(axios);
                if (postAddInfo?.[3]) apicanary = postAddInfo[3];
                if (postAddInfo?.[1]) canary2 = postAddInfo[1];
            } catch {}
            let email = primaryAlias + "@outlook.com";
            let isPrimary = await makePrimary(cookiedata, email, apicanary, amsc, 0, axios);
            if (swapCount >= 2) {
                const secondAlias = buildAliasLocal();
                await addAlias(secondAlias, canary2, cookiedata?.cookies?.amrp, amsc, axios, settings?.secretKey).catch(() => {});
            }

            if (isPrimary) {
                acc.email = email;
                await updateStatus(uid, "email", acc.email);
                console.log(`[✔] Set ${primaryAlias}@outlook.com as a Primary Alias for the Account!`);

                await Promise.all((aliases || []).map(async (alias) => {
                    if (!shouldRemoveAlias(alias) || alias.toLowerCase() === email.toLowerCase()) return;
                    await removeAlias(axios, alias, canary2);
                }));
            } else {
                console.log(`[X] Failed to Set ${primaryAlias}@outlook.com as a Primary Alias for the Account!`);
                await Promise.all((aliases || []).map(async (alias) => {
                    if (!shouldRemoveAlias(alias) || (primary && alias.includes(primary))) return;
                    await removeAlias(axios, alias, canary2);
                }));
            }
        } else {
            console.log(`[X] Failed to add ${primaryAlias}@outlook.com as an Alias for the Account!`);
            acc.email = primary || acc.email;
            await updateStatus(uid, "email", acc.email);
            await Promise.all((aliases || []).map(async (alias) => {
                if (!shouldRemoveAlias(alias) || alias === primary) return;
                await removeAlias(axios, alias, canary2);
            }));
        }
    } else {
        console.log(`[*] Removing non-primary aliases as changeprimary is disabled`);
        await Promise.all((aliases || []).map(async (alias) => {
            if (!shouldRemoveAlias(alias) || alias === primary) return;
            await removeAlias(axios, alias, canary2);
        }));
        await updateStatus(uid, "email", acc.email);
    }

    return acc
}
