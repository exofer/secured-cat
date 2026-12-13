const generate = require("../../generate")
const fs = require("fs")
const path = require("path")
const solveTotpChallenge = require("../solveTotpChallenge")

function extractT(html) {
    const raw = typeof html === "string" ? html : JSON.stringify(html || "");
    return (
        raw.match(/<input[^>]*name=["']t["'][^>]*value=["']([^"']+)["']/i)?.[1] ||
        raw.match(/<input[^>]*value=["']([^"']+)["'][^>]*name=["']t["']/i)?.[1] ||
        raw.match(/"t"\s*:\s*"([^"]+)"/)?.[1] ||
        null
    );
}

/**
 * 
 * Split to getT and add checks
 */
module.exports = async (axios, secretKey = null) => {
    const amrpUrl = `https://login.live.com/login.srf?wa=wsignin1.0&rpsnv=21&ct=1708978285&rver=7.5.2156.0&wp=SA_20MIN&wreply=https://account.live.com/proofs/Add?apt=2&uaid=0637740e739c48f6bf118445d579a786&lc=1033&id=38936&mkt=en-US&uaid=0637740e739c48f6bf118445d579a786`;
    let amrpTRequest = await axios.get(amrpUrl);
    let rawHtml = typeof amrpTRequest.data === "string" ? amrpTRequest.data : JSON.stringify(amrpTRequest.data || "");
    let amrpt = extractT(rawHtml);

    if (!amrpt && secretKey && rawHtml.includes("Help us protect your account")) {
        console.log(`[AMRP] Solving Strong-Auth TOTP challenge...`);
        const solved = await solveTotpChallenge(rawHtml, secretKey, amrpUrl, async (urlPost, body, referer) => {
            return await axios.post(urlPost, body, {
                headers: {
                    "Content-Type": "application/x-www-form-urlencoded",
                    Origin: "https://login.live.com",
                    Referer: referer
                },
                maxRedirects: 0,
                validateStatus: (s) => s >= 200 && s < 400
            });
        });
        if (solved?.response) {
            let resp = solved.response;
            for (let hop = 0; hop < 3 && resp?.status >= 300 && resp?.status < 400 && resp?.headers?.location; hop++) {
                const nextUrl = resp.headers.location.startsWith("http") ? resp.headers.location : `https://login.live.com${resp.headers.location}`;
                resp = await axios.get(nextUrl, { maxRedirects: 0, validateStatus: (s) => s >= 200 && s < 400 });
            }
            if (axios.getCookie("AMRPSSecAuth")) {
                return true;
            }
            amrpTRequest = resp;
            rawHtml = typeof resp?.data === "string" ? resp.data : JSON.stringify(resp?.data || "");
            amrpt = extractT(rawHtml);

            if (!amrpt && rawHtml.includes("sFT") && rawHtml.includes("urlPost")) {
                console.log(`[AMRP] Solving post-TOTP KMSI interstitial...`);
                const kmsi = await solveTotpChallenge.solveKmsi(rawHtml, amrpUrl, async (urlPost, body, referer) => {
                    return await axios.post(urlPost, body, {
                        headers: {
                            "Content-Type": "application/x-www-form-urlencoded",
                            Origin: "https://login.live.com",
                            Referer: referer
                        },
                        maxRedirects: 0,
                        validateStatus: (s) => s >= 200 && s < 400
                    });
                });
                if (kmsi?.response) {
                    let kResp = kmsi.response;
                    for (let hop = 0; hop < 3 && kResp?.status >= 300 && kResp?.status < 400 && kResp?.headers?.location; hop++) {
                        const nextUrl = kResp.headers.location.startsWith("http") ? kResp.headers.location : `https://login.live.com${kResp.headers.location}`;
                        kResp = await axios.get(nextUrl, { maxRedirects: 0, validateStatus: (s) => s >= 200 && s < 400 });
                    }
                    if (axios.getCookie("AMRPSSecAuth")) {
                        return true;
                    }
                    amrpTRequest = kResp;
                    rawHtml = typeof kResp?.data === "string" ? kResp.data : JSON.stringify(kResp?.data || "");
                    amrpt = extractT(rawHtml);
                }
            }
        }
    }

    if (amrpt) {
        await axios.post(`https://account.live.com/proofs/Add?apt=2&wa=wsignin1.0`, `t=${encodeURIComponent(amrpt)}`);

        const amrp = axios.getCookie("AMRPSSecAuth");
        if (amrp) {
            return true;
        } else {
            console.log(`Failed AMRP (With T) | Weird issue`)
            return false;
        }
    } else {
        const title = rawHtml.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || "none";
        const action = rawHtml.match(/action=["']([^"']+)["']/i)?.[1] || "none";
        const errTxt = rawHtml.match(/"sErrTxt"\s*:\s*"([^"]+)"/)?.[1] || "none";
        const urlPost = rawHtml.match(/"urlPost"\s*:\s*"([^"]+)"/)?.[1] || "none";
        const proofTypes = [...rawHtml.matchAll(/"type"\s*:\s*(\d+)/g)].slice(0, 6).map(m => m[1]).join(",");
        console.log(`[DEBUG] Failed AMRP T | title=${title} action=${action} err=${errTxt} urlPost=${urlPost} proofTypes=${proofTypes}`);
        const dirPath = path.join(__dirname, "../../../../debug/amrpt")
        if (!fs.existsSync(dirPath)) {
            fs.mkdirSync(dirPath, { recursive: true })
        }
        const filePath = path.join(dirPath, `${generate(16)}.html`)
        fs.writeFileSync(filePath, amrpTRequest.data, "utf-8")
        return false;
    }
}
