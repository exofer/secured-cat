

function extractBalancedJson(str, startIdx) {
    if (startIdx < 0 || str[startIdx] !== "{") return null;
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = startIdx; i < str.length; i++) {
        const ch = str[i];
        if (inString) {
            if (escaped) {
                escaped = false;
            } else if (ch === "\\") {
                escaped = true;
            } else if (ch === "\"") {
                inString = false;
            }
            continue;
        }
        if (ch === "\"") {
            inString = true;
        } else if (ch === "{") {
            depth++;
        } else if (ch === "}") {
            depth--;
            if (depth === 0) {
                return str.slice(startIdx, i + 1);
            }
        }
    }
    return null;
}

function parseT0(html) {
    if (typeof html !== "string") return null;
    const t0Start = html.search(/var\s+t0\s*=\s*\{/);
    if (t0Start === -1) return null;
    const braceIdx = html.indexOf("{", t0Start);
    const t0Json = extractBalancedJson(html, braceIdx);
    if (!t0Json) return null;
    try {
        return JSON.parse(t0Json);
    } catch {
        return null;
    }
}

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

        let accountData = null;
        const t0Start = html.search(/var\s+t0\s*=\s*\{/);
        if (t0Start !== -1) {
            const braceIdx = html.indexOf("{", t0Start);
            const t0Json = extractBalancedJson(html, braceIdx);
            if (t0Json) {
                try {
                    accountData = JSON.parse(t0Json);
                } catch (parseErr) {
                    console.error("[getAliases] Failed to parse t0 JSON:", parseErr.message);
                }
            }
        }

        if (accountData) {
            if (Array.isArray(accountData?.WLXAccount?.addAlias?.phoneAliases)) {
                result.aliases.push(...accountData.WLXAccount.addAlias.phoneAliases);
            }

            if (Array.isArray(accountData?.WLXAccount?.manageNames?.mxAliases)) {
                result.aliases.push(...accountData.WLXAccount.manageNames.mxAliases);
            }

            if (accountData?.WLXAccount?.accountManagement?.membername) {
                result.primary = accountData.WLXAccount.accountManagement.membername;

                if (!result.aliases.includes(result.primary)) {
                    result.aliases.push(result.primary);
                }
            }
        } else {
            const memberMatch = html.match(/"membername"\s*:\s*"([^"]+)"/);
            if (memberMatch) {
                result.primary = memberMatch[1];
                result.aliases.push(result.primary);
            }
        }

        return [result.aliases, result.canary, result.primary, result.apiCanary];
    } catch (error) {
        console.error("Error fetching aliases:", error.message);
        throw error;
    }
}

getAliases.parseT0 = parseT0;
module.exports = getAliases;
