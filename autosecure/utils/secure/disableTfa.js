const getAliases = require("./getAliases");

async function fetchManageProofsCanary(axios) {
    try {
        const res = await axios.get("https://account.live.com/proofs/manage/additional", {
            headers: { "X-Requested-With": "XMLHttpRequest" }
        });
        const t0 = getAliases.parseT0(res?.data);
        if (t0?.apiCanary) return t0.apiCanary;
        const raw = typeof res?.data === "string" ? res.data : "";
        const m = raw.match(/"apiCanary"\s*:\s*"([^"]+)"/);
        if (m) {
            try { return JSON.parse(`"${m[1]}"`); } catch { return m[1]; }
        }
    } catch {}
    return null;
}

module.exports = async (axios, apiCanary = null) => {
    let canary = apiCanary || await fetchManageProofsCanary(axios);

    const attemptDisable = async (c) => {
        const headers = {
            "X-Requested-With": "XMLHttpRequest",
            "Content-Type": "application/json; charset=utf-8",
            "Origin": "https://account.live.com",
            "Referer": "https://account.live.com/proofs/manage/additional",
        };
        if (c) headers.canary = c;
        const { data } = await axios.post(
            "https://account.live.com/API/Proofs/DisableTfa",
            JSON.stringify({ uiflvr: 1001, uaid: "9b699236f4e94df58a700330b45a9b6b", scid: 100109, hpgid: 201030 }),
            { headers }
        );
        return data;
    };

    let data = await attemptDisable(canary);
    if (!data?.apiCanary) {
        const freshCanary = await fetchManageProofsCanary(axios);
        if (freshCanary && freshCanary !== canary) {
            data = await attemptDisable(freshCanary);
        }
    }

    if (data?.apiCanary) {
        console.log("[DISABLETFA] Successfully disabled 2FA");
        return true;
    }
    console.log(`[DISABLETFA] Failed: ${JSON.stringify(data?.error || data || "no response")}`);
    return false;
};
