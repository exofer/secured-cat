const codefromsecret = require("./codefromsecret");

function extractPostFields(raw) {
    const ppft =
        raw.match(/"sFT"\s*:\s*"([^"]+)"/)?.[1] ||
        raw.match(/<input[^>]*name=["']PPFT["'][^>]*value=["']([^"']+)["']/i)?.[1] ||
        raw.match(/<input[^>]*value=["']([^"']+)["'][^>]*name=["']PPFT["']/i)?.[1];
    let urlPost = raw.match(/"urlPost"\s*:\s*"([^"]+)"/)?.[1] || raw.match(/action=["']([^"']+)["']/i)?.[1];
    if (urlPost) {
        urlPost = urlPost.replace(/\\u0026/g, "&").replace(/&amp;/g, "&");
        if (urlPost.startsWith("/")) urlPost = `https://login.live.com${urlPost}`;
        else if (!urlPost.startsWith("http")) urlPost = `https://login.live.com/${urlPost}`;
    }
    const ctxVal =
        raw.match(/"sCtx"\s*:\s*"([^"]*)"/)?.[1] ||
        raw.match(/name=["']ctx["'][^>]*value=["']([^"']*)["']/i)?.[1] ||
        "";
    return { ppft, urlPost, ctxVal };
}

/**
 * Solve Microsoft's "Help us protect your account" TOTP challenge (type=19)
 * when a secretKey is available.
 *
 * @param {string} html - Raw HTML from login.live.com challenge page
 * @param {string} secretKey - User's TOTP secret key (Base32 or otpauth URI)
 * @param {string} pageUrl - URL of the challenge page (used for Referer & relative urlPost)
 * @param {(url: string, body: string, referer: string) => Promise<any>} postFn
 */
async function solveTotpChallenge(html, secretKey, pageUrl, postFn) {
    if (!html || !secretKey || typeof postFn !== "function") return null;

    const raw = typeof html === "string" ? html : JSON.stringify(html);
    const { ppft, urlPost, ctxVal } = extractPostFields(raw);
    if (!ppft || !urlPost) return null;

    let proofId = null;
    const proofsMatch = raw.match(/"arrUserProofs"\s*:\s*(\[[\s\S]*?\])/);
    if (proofsMatch) {
        try {
            const proofs = JSON.parse(proofsMatch[1]);
            const totpProof = proofs.find((p) => p && (p.type === 10 || p.type === "10" || p.type === "TOTP"));
            proofId = totpProof?.data || totpProof?.id || null;
        } catch {}
    }
    if (!proofId) {
        proofId =
            raw.match(/"type"\s*:\s*10\b[^}]*"data"\s*:\s*"([^"]+)"/)?.[1] ||
            raw.match(/"data"\s*:\s*"([^"]+)"[^}]*"type"\s*:\s*10\b/)?.[1];
    }
    if (!proofId) return null;

    const loginVal =
        raw.match(/"sPOST_Username"\s*:\s*"([^"]*)"/)?.[1] ||
        raw.match(/"sLogin"\s*:\s*"([^"]*)"/)?.[1] ||
        "";

    const otpResult = await codefromsecret(secretKey);
    const freshOtp = otpResult?.otp;
    if (!freshOtp) return null;

    const body =
        `otc=${encodeURIComponent(freshOtp)}` +
        `&AddTD=true` +
        `&SentProofIDE=${encodeURIComponent(proofId)}` +
        `&GeneralVerify=false` +
        `&PPFT=${encodeURIComponent(ppft)}` +
        `&canary=` +
        `&ctx=${encodeURIComponent(ctxVal)}` +
        `&sacxt=1` +
        `&hpgrequestid=` +
        `&hideSmsInMfaProofs=false` +
        `&type=19` +
        `&login=${encodeURIComponent(loginVal)}`;

    const response = await postFn(urlPost, body, pageUrl || urlPost);
    return { ok: true, response, urlPost };
}

/**
 * Solve Microsoft's KMSI ("Stay signed in?") interstitial page (type=28).
 */
async function solveKmsi(html, pageUrl, postFn) {
    if (!html || typeof postFn !== "function") return null;
    const raw = typeof html === "string" ? html : JSON.stringify(html);
    if (/"sErrTxt"\s*:\s*"[^"]+"/.test(raw) && !/"sErrTxt"\s*:\s*""/.test(raw)) return null;
    const { ppft, urlPost, ctxVal } = extractPostFields(raw);
    if (!ppft || !urlPost) return null;

    const body =
        `LoginOptions=1` +
        `&type=28` +
        `&ctx=${encodeURIComponent(ctxVal)}` +
        `&hpgrequestid=` +
        `&PPFT=${encodeURIComponent(ppft)}` +
        `&canary=` +
        `&i19=1234`;

    const response = await postFn(urlPost, body, pageUrl || urlPost);
    return { ok: true, response, urlPost };
}

solveTotpChallenge.solveKmsi = solveKmsi;
module.exports = solveTotpChallenge;
