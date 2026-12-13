

async function getAliases(axios) {
    if (!axios.getCookie(`AMRPSSecAuth`)) return false
    try {
        let aliasData = await axios.get(`https://account.live.com/names/manage`)
        const html = typeof aliasData?.data === "string" ? aliasData.data : "";

        const result = {
            aliases: [],
            canary: null,
            primary: null,
            apiCanary: null
        };

        const canaryMatch =
            html.match(/<input[^>]*name="canary"[^>]*value="([^"]+)"/i) ||
            html.match(/<input[^>]*value="([^"]+)"[^>]*name="canary"/i);
        if (canaryMatch) {
            result.canary = canaryMatch[1];
        }

        const apiCanaryMatch = html.match(/"apiCanary"\s*:\s*"([^"]+)"/);
        if (apiCanaryMatch) {
            try {
                result.apiCanary = JSON.parse(`"${apiCanaryMatch[1]}"`);
            } catch {
                result.apiCanary = apiCanaryMatch[1];
            }
        }

        const jsObjectMatch =
            html.match(/var\s+t0\s*=\s*(\{[\s\S]*?\});\s*(?:<\/script>|var\s+)/) ||
            html.match(/var\s+t0\s*=\s*({[^;]+})/);
        if (jsObjectMatch && jsObjectMatch[1]) {
            const accountData = JSON.parse(jsObjectMatch[1]);

            if (accountData?.WLXAccount?.addAlias?.phoneAliases) {
                result.aliases.push(...accountData.WLXAccount.addAlias.phoneAliases);
            }

            if (accountData?.WLXAccount?.manageNames?.mxAliases) {
                result.aliases.push(...accountData.WLXAccount.manageNames.mxAliases);
            }

            if (accountData?.WLXAccount?.accountManagement?.membername) {
                result.primary = accountData.WLXAccount.accountManagement.membername;

                if (!result.aliases.includes(result.primary)) {
                    result.aliases.push(result.primary);
                }
            }
        }

        return [result.aliases, result.canary, result.primary, result.apiCanary];
    } catch (error) {
        console.error("Error fetching aliases:", error.message);
        throw error;
    }
}

module.exports = getAliases;
