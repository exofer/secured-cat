const getLiveData = require("./getLiveData")
const axios = require("axios");
const getCredentials = require("../info/getCredentials");
const { getEmailDescription } = require("../utils/getEmailDescription");
const sendott = require('./sendott');

module.exports = async function login(obj, creds) {
/*
Login
- OTP
- OTP Non Phisher (security code)
- Non-Password OTP
- Auth
- Password & Secretkey
*/

    let host = null;
    let passwordhost = null;
    let mspok = null;
    let oparams = null;
    let nopassword = false;

    let data = await getLiveData();

    if (!obj?.email) {
        console.log(`Missing email, how tf?`);
        return null;
    }

    if (!data) {
        console.log(`Failed to get live data`);
        return null;
    }

    if (!creds){
        creds = await getCredentials(obj.email)
    }

    if (!creds) {
        console.log(`Failed to get credentials for ${obj.email}`);
        return null;
    }

    if (creds?.Credentials?.HasPassword === 0) {
        nopassword = true;
    }
    console.log(`Nopassword: ${nopassword}`);

    const cookies = data.cookies.split(";").reduce((acc, cookie) => {
        const [name, ...valueParts] = cookie.trim().split("=");
        acc[name] = valueParts.join("=");
        return acc;
    }, {});

    const uaid = cookies["uaid"] || "";
    const mspRequ = cookies["MSPRequ"] || "";
    const mscc = cookies["MSCC"] || "";

    try {
        let loginData = null;

        if (obj.email && obj.id && obj.code) {
            if (nopassword) {
                console.log(`No password!`)
                loginData = await axios({
                    method: "POST",
                    url: "https://login.live.com/ppsecure/post.srf",
                    headers: {
                        "Content-Type": "application/x-www-form-urlencoded",
                        Cookie: data.cookies,
                    },
                    data: `SentProofIDE=${obj.id}&ProofType=1&npotc=${obj.code}&ps=3&psRNGCDefaultType=&psRNGCEntropy=&psRNGCSLK=&canary=&ctx=&hpgrequestid=&PPFT=${data.ppft}&PPSX=Pass&NewUser=1&FoundMSAs=&fspost=0&i21=0&CookieDisclosure=0&IsFidoSupported=1&isSignupPost=0&isRecoveryAttemptPost=0&i13=0&login=${obj.email}&loginfmt=${obj.email}&type=24&LoginOptions=3&lrt=&lrtPartition=&hisRegion=&hisScaleUnit=`,
                });
            } else {
                loginData = await axios({
                    method: "POST",
                    url: "https://login.live.com/ppsecure/post.srf",
                    headers: {
                        "Content-Type": "application/x-www-form-urlencoded",
                        Cookie: data.cookies,
                    },
                    data: `login=${obj.email}&loginfmt=${obj.email}&type=27&SentProofIDE=${obj.id}&otc=${obj.code}&PPFT=${data.ppft}`,
                });
            }

        } else if (obj.slk && obj.email) {
            loginData = await axios({
                method: "POST",
                url: "https://login.live.com/ppsecure/post.srf",
                headers: {
                    "Content-Type": "application/x-www-form-urlencoded",
                    Cookie: data.cookies,
                },
                data: `login=${obj.email}&loginfmt=${obj.email}&slk=${obj.slk}&psRNGCSLK=${obj.slk}&type=21&PPFT=${data.ppft}`,
            });

        } else if ((obj.otp || obj.secretKey) && obj.email && (obj.pw || obj.password)) {
            const rawPw = obj.pw || obj.password;
            const loginPostUrl = data.loginLink || "https://login.live.com/ppsecure/post.srf";
            const encEmail = encodeURIComponent(obj.email);
            const encPw = encodeURIComponent(rawPw);
            const encPpft = encodeURIComponent(data.ppft);

            const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
            const loginpassword = await axios({
                method: "POST",
                url: loginPostUrl,
                headers: {
                    "Content-Type": "application/x-www-form-urlencoded",
                    "User-Agent": ua,
                    "Origin": "https://login.live.com",
                    "Referer": "https://login.live.com/",
                    Cookie: data.cookies,
                },
                maxRedirects: 0,
                validateStatus: (s) => s >= 200 && s < 400,
                data: `ps=2&psRNGCDefaultType=&psRNGCEntropy=&psRNGCSLK=&canary=&ctx=&hpgrequestid=&PPFT=${encPpft}&PPSX=PassportRN&NewUser=1&FoundMSAs=&fspost=0&i21=0&CookieDisclosure=0&IsFidoSupported=1&isSignupPost=0&isRecoveryAttemptPost=0&i13=0&login=${encEmail}&loginfmt=${encEmail}&type=11&LoginOptions=3&lrt=&lrtPartition=&hisRegion=&hisScaleUnit=&passwd=${encPw}`,
            });

            if (loginpassword.status < 200 || loginpassword.status >= 400) {
                console.log(`[LOGIN-TOTP] Password POST failed with status ${loginpassword.status}`);
                return null;
            }

            const bodyStr = typeof loginpassword.data === "string"
                ? loginpassword.data
                : JSON.stringify(loginpassword.data || {});

            const errTxtMatch = bodyStr.match(/"sErrTxt"\s*:\s*"([^"]+)"/);
            const realErrTxt = errTxtMatch?.[1]?.trim() || "";

            let id = null;
            const regex = /(?<="data":")[^"]+(?=","type":10)/;
            const match = bodyStr.match(regex) || bodyStr.match(/"type":10[^}]*"data":"([^"]+)"/);

            if (match) {
                id = match[1] || match[0];
            } else {
                try {
                    let proofs = loginpassword.data?.arrUserProofs;
                    if (!proofs && typeof loginpassword.data === "string") {
                        const sdMatch = loginpassword.data.match(/var ServerData = ({.*?});/s);
                        if (sdMatch) {
                            const parsedSd = JSON.parse(sdMatch[1]);
                            proofs = parsedSd?.arrUserProofs;
                        }
                    }
                    if (Array.isArray(proofs)) {
                        const totpProof = proofs.find(
                            proof => proof.type === 10 || proof.authMethodId === "PhoneAppOTP" || proof.type === "Totp"
                        );
                        if (totpProof?.data) {
                            id = totpProof.data;
                        }
                    }
                } catch (error) {
                    console.error("Error extracting TOTP:", error);
                    return null;
                }
            }

            const updatedCookies = { ...cookies };
            if (loginpassword.headers["set-cookie"]) {
                loginpassword.headers["set-cookie"].forEach(cookie => {
                    const [name, ...values] = cookie.split("=");
                    const value = values.join("=").split(";").shift();
                    if (name) updatedCookies[name.trim()] = value;
                    if (name === "__Host-MSAAUTH") passwordhost = value;
                    if (name === "MSPOK") mspok = value;
                    if (name === "OParams") oparams = value;
                });
            }

            if (!id) {
                console.log(`[LOGIN-TOTP] No TOTP proof ID found. status=${loginpassword.status} hasPwHost=${Boolean(passwordhost)} errTxt=${realErrTxt || 'none'}`);
                if (passwordhost && !realErrTxt) {
                    return passwordhost;
                }
                if (realErrTxt || /your account or password is incorrect|incorrect password/i.test(bodyStr)) {
                    return null;
                }
                return "tfa";
            }

            let secondppft = null;
            if (typeof loginpassword.data === "string") {
                try {
                    const serverDataMatch = loginpassword.data.match(/var ServerData = ({.*?});/s);
                    if (serverDataMatch) {
                        const serverData = JSON.parse(serverDataMatch[1]);
                        if (serverData.sFTTag) {
                            const ppftMatch = serverData.sFTTag.match(/value="([^"]*)"/);
                            if (ppftMatch) {
                                secondppft = ppftMatch[1];
                            }
                        }
                    }
                } catch (error) {
                    console.error("Error parsing ServerData for secondary PPFT:", error);
                }
            }
            if (!secondppft) {
                const pattern = /sFTTag['"]:['"]([^'"]*)['"]/g;
                const tokens = [...bodyStr.matchAll(pattern)].map(m => m[1]);
                secondppft = tokens.length > 0 ? tokens[0] : null;
                if (secondppft && secondppft.includes('value=')) {
                    const tagVal = secondppft.match(/value=\\?"([^"\\]*)\\?"/);
                    if (tagVal) secondppft = tagVal[1];
                }
            }
            if (!secondppft && typeof loginpassword.data === "string") {
                const ppftMatch = loginpassword.data.match(/name="PPFT"[^>]*value="([^"]*)"/)
                    || loginpassword.data.match(/value="([^"]*)"[^>]*name="PPFT"/);
                if (ppftMatch) {
                    secondppft = ppftMatch[1];
                }
            }

            if (!passwordhost && !mspok && !Object.keys(updatedCookies).length) {
                return null;
            }

            const cookieHeader = Object.entries(updatedCookies)
                .filter(([, v]) => v !== undefined && v !== null && v !== "")
                .map(([k, v]) => `${k}=${v}`)
                .join("; ");

            let freshOtp = obj.otp;
            if (obj.secretKey) {
                const generateotp = require('./codefromsecret');
                const gen = await generateotp(obj.secretKey);
                if (gen?.otp) freshOtp = gen.otp;
            }

            const urlPostMatch = bodyStr.match(/"urlPost"\s*:\s*"([^"]+)"/);
            let totpPostUrl = urlPostMatch?.[1] ? urlPostMatch[1].replace(/\\u0026/g, '&').replace(/&amp;/g, '&') : loginPostUrl;
            if (totpPostUrl.startsWith('/')) totpPostUrl = `https://login.live.com${totpPostUrl}`;
            if (!totpPostUrl.includes('?') && loginPostUrl.includes('?')) totpPostUrl = loginPostUrl;
            const ctxMatch = bodyStr.match(/"sCtx"\s*:\s*"([^"]*)"/) || bodyStr.match(/name="ctx"[^>]*value="([^"]*)"/i);
            const ctxVal = ctxMatch?.[1] || "";

            loginData = await axios({
                method: "POST",
                url: totpPostUrl,
                headers: {
                    "Content-Type": "application/x-www-form-urlencoded",
                    "User-Agent": ua,
                    "Origin": "https://login.live.com",
                    "Referer": loginPostUrl,
                    Cookie: cookieHeader,
                },
                maxRedirects: 0,
                validateStatus: (s) => s >= 200 && s < 400,
                data: `otc=${encodeURIComponent(freshOtp)}&AddTD=true&SentProofIDE=${encodeURIComponent(id)}&GeneralVerify=false&PPFT=${encodeURIComponent(secondppft || data.ppft)}&canary=&ctx=${encodeURIComponent(ctxVal)}&sacxt=1&hpgrequestid=&hideSmsInMfaProofs=false&type=19&login=${encEmail}`,
            });
            console.log(`[LOGIN-TOTP] TOTP POST status=${loginData.status} setCookieCount=${loginData.headers?.["set-cookie"]?.length || 0} cookies=${(loginData.headers?.["set-cookie"] || []).map(c => c.split("=")[0].trim()).join(",")}`);

            // Follow 302 redirects manually (max 4 hops) if __Host-MSAAUTH wasn't set on the first 302
            const totpCookies = { ...updatedCookies };
            const mergeAndCheckHost = (resp) => {
                if (!resp?.headers?.["set-cookie"]) return null;
                let found = null;
                for (const c of resp.headers["set-cookie"]) {
                    const [n, ...vs] = c.split("=");
                    const k = n?.trim();
                    const v = vs.join("=").split(";").shift();
                    if (k) totpCookies[k] = v;
                    if (k === "__Host-MSAAUTH" && v) found = v;
                }
                return found;
            };
            let foundHost = mergeAndCheckHost(loginData);
            let hopResp = loginData;
            for (let hop = 0; !foundHost && hop < 4 && hopResp?.status >= 300 && hopResp?.status < 400 && hopResp?.headers?.location; hop++) {
                const nextLoc = hopResp.headers.location.startsWith("http")
                    ? hopResp.headers.location
                    : `https://login.live.com${hopResp.headers.location}`;
                const hopCookieHdr = Object.entries(totpCookies)
                    .filter(([, v]) => v !== undefined && v !== null && v !== "")
                    .map(([k, v]) => `${k}=${v}`)
                    .join("; ");
                hopResp = await axios({
                    method: "GET",
                    url: nextLoc,
                    headers: { "User-Agent": ua, Cookie: hopCookieHdr },
                    maxRedirects: 0,
                    validateStatus: (s) => s >= 200 && s < 400,
                });
                console.log(`[LOGIN-TOTP] Redirect hop ${hop + 1} host=${(() => { try { return new URL(nextLoc).hostname; } catch { return 'rel'; } })()} status=${hopResp.status} cookies=${(hopResp.headers?.["set-cookie"] || []).map(c => c.split("=")[0].trim()).join(",")}`);
                foundHost = mergeAndCheckHost(hopResp);
            }
            if (!foundHost && loginData.status >= 300 && loginData.status < 400) {
                try {
                    const checkCookieHdr = Object.entries(totpCookies)
                        .filter(([, v]) => v !== undefined && v !== null && v !== "")
                        .map(([k, v]) => `${k}=${v}`)
                        .join("; ");
                    const amrpProbe = await axios({
                        method: "GET",
                        url: "https://login.live.com/login.srf?wa=wsignin1.0&rpsnv=21&ct=1708978285&rver=7.5.2156.0&wp=SA_20MIN&wreply=https://account.live.com/proofs/Add?apt=2&lc=1033&id=38936&mkt=en-US",
                        headers: { "User-Agent": ua, Cookie: checkCookieHdr },
                        maxRedirects: 0,
                        validateStatus: (s) => s >= 200 && s < 400,
                    });
                    const hasT = typeof amrpProbe.data === "string" && /name="t"\s+id="t"/i.test(amrpProbe.data);
                    console.log(`[LOGIN-TOTP] AMRP probe status=${amrpProbe.status} hasT=${hasT} cookies=${(amrpProbe.headers?.["set-cookie"] || []).map(c => c.split("=")[0].trim()).join(",")}`);
                    foundHost = mergeAndCheckHost(amrpProbe) || foundHost;
                } catch (e) {
                    console.log(`[LOGIN-TOTP] AMRP probe err=${e.message}`);
                }
            }
            if (foundHost) {
                host = foundHost;
            } else if (loginData.status >= 300 && loginData.status < 400 && passwordhost) {
                host = passwordhost;
                console.log(`[LOGIN-TOTP] TOTP 302 succeeded (${totpCookies.amcanary ? 'amcanary set' : 'redirected'}); using upgraded login.live.com __Host-MSAAUTH`);
            }

            // If Microsoft returned 200 with no Set-Cookie, check for KMSI / interstitial form or error
            if (loginData.status === 200 && !(loginData.headers?.["set-cookie"] || []).some(c => c.includes("__Host-MSAAUTH"))) {
                const respStr = typeof loginData.data === "string" ? loginData.data : JSON.stringify(loginData.data || "");
                const errMatch = respStr.match(/"sErrTxt"\s*:\s*"([^"]+)"/) || respStr.match(/sErrTxt['"]?\s*[:=]\s*['"]([^'"]+)['"]/);
                const errCodeMatch = respStr.match(/"iErrorCode"\s*:\s*(\d+)/) || respStr.match(/"error"\s*:\s*\{\s*"code"\s*:\s*"([^"]+)"/);
                const nextUrlMatch = respStr.match(/"urlPost"\s*:\s*"([^"]+)"/) || respStr.match(/action="([^"]+)"/i);
                const nextPpftMatch = respStr.match(/name="PPFT"[^>]*value="([^"]*)"/) || respStr.match(/value="([^"]*)"[^>]*name="PPFT"/);
                const titleMatch = respStr.match(/<title[^>]*>([^<]+)<\/title>/i);
                const bodyTextSnippet = respStr.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 260);
                console.log(`[LOGIN-TOTP] 200 body check: errTxt=${errMatch?.[1] || 'none'} errCode=${errCodeMatch?.[1] || 'none'} nextUrl=${nextUrlMatch?.[1] ? 'yes' : 'no'} hasPpft=${Boolean(nextPpftMatch)} title=${titleMatch?.[1] || 'none'} snippet=${bodyTextSnippet}`);

                // If it's a KMSI / interstitial page (no error text, has nextUrl + PPFT), auto-submit KMSI
                if (!errMatch?.[1] && nextUrlMatch?.[1] && nextPpftMatch?.[1]) {
                    const kmsiUrl = nextUrlMatch[1].replace(/\\u0026/g, '&').replace(/&amp;/g, '&');
                    const kmsiCookies = { ...updatedCookies };
                    if (loginData.headers?.["set-cookie"]) {
                        loginData.headers["set-cookie"].forEach(cookie => {
                            const [n, ...vs] = cookie.split("=");
                            if (n) kmsiCookies[n.trim()] = vs.join("=").split(";").shift();
                        });
                    }
                    const kmsiCookieHeader = Object.entries(kmsiCookies)
                        .filter(([, v]) => v !== undefined && v !== null && v !== "")
                        .map(([k, v]) => `${k}=${v}`)
                        .join("; ");
                    loginData = await axios({
                        method: "POST",
                        url: kmsiUrl.startsWith("http") ? kmsiUrl : `https://login.live.com${kmsiUrl}`,
                        headers: {
                            "Content-Type": "application/x-www-form-urlencoded",
                            "User-Agent": ua,
                            "Origin": "https://login.live.com",
                            "Referer": totpPostUrl,
                            Cookie: kmsiCookieHeader,
                        },
                        maxRedirects: 0,
                        validateStatus: (s) => s >= 200 && s < 400,
                        data: `LoginOptions=1&type=28&ctx=&hpgrequestid=&PPFT=${encodeURIComponent(nextPpftMatch[1])}&canary=&i19=1234`,
                    });
                    console.log(`[LOGIN-TOTP] KMSI POST status=${loginData.status} setCookieCount=${loginData.headers?.["set-cookie"]?.length || 0}`);
                }
            }

        /// Second OTP Method (for no OTP sent)
        // TD: Fix
        } else if (obj.email && (obj.password || obj.pw) && (obj.secId || obj.ssecid) && (obj.secEmail || obj.ssecemail)) {
            obj.pw = obj.pw || obj.password;
            obj.ssecid = obj.ssecid || obj.secId;
            obj.ssecemail = obj.ssecemail || obj.secEmail;
            obj.secid = obj.secid || obj.ssecid;
            obj.secemail = obj.secemail || obj.ssecemail;
            console.log(`Email: ${obj.email}, Pw: ${obj.pw}, Sec ID: ${obj.ssecid}, Security Email: ${obj.ssecemail}`)
            const loginpassword = await axios({
                method: "POST",
                url: "https://login.live.com/ppsecure/post.srf",
                headers: {
                    "Content-Type": "application/x-www-form-urlencoded",
                    Cookie: data.cookies,
                },
                data: `ps=2&psRNGCDefaultType=&psRNGCEntropy=&psRNGCSLK=&canary=&ctx=&hpgrequestid=&PPFT=${data.ppft}&PPSX=PassportRN&NewUser=1&FoundMSAs=&fspost=0&i21=0&CookieDisclosure=0&IsFidoSupported=1&isSignupPost=0&isRecoveryAttemptPost=0&i13=0&login=${obj.email}&loginfmt=${obj.email}&type=11&LoginOptions=3&lrt=&lrtPartition=&hisRegion=&hisScaleUnit=&passwd=${obj.pw}`,
            });

            const pattern = /sFTTag['"]:['"]([^'"]*)['"]/g;
            const tokens = [...loginpassword.data.matchAll(pattern)].map(match => match[1]);
            let secondppft = tokens.length > 0 ? tokens[0] : null;

            // Enhanced PPFT extraction with multiple fallback methods
            if (!secondppft) {
                try {
                    const serverDataMatch = loginpassword.data.match(/var ServerData = ({.*?});/s);
                    if (serverDataMatch) {
                        const serverData = JSON.parse(serverDataMatch[1]);
                        if (serverData.sFTTag) {
                            const ppftMatch = serverData.sFTTag.match(/value="([^"]*)"/);
                            if (ppftMatch) {
                                secondppft = ppftMatch[1];
                            }
                        }
                    }
                    if (!secondppft) {
                        const ppftRegex = /name="PPFT"[^>]*value="([^"]*)"/;
                        const ppftMatch = loginpassword.data.match(ppftRegex);
                        if (ppftMatch) {
                            secondppft = ppftMatch[1];
                        }
                    }
                    if (!secondppft) {
                        const ppftRegex2 = /value="([^"]*)"[^>]*name="PPFT"/;
                        const ppftMatch2 = loginpassword.data.match(ppftRegex2);
                        if (ppftMatch2) {
                            secondppft = ppftMatch2[1];
                        }
                    }
                    if (!secondppft) {
                        // Additional fallback for various sFT/sFTTag patterns
                        const sFTPatterns = [
                            /["']sFTTag["']\s*:\s*["']([^"']+)["']/g,
                            /["']sFT["']\s*:\s*["']([^"']+)["']/g,
                            /sFTTag=([^&\s]+)/g,
                            /sFT=([^&\s]+)/g,
                            /name=["']?sFTTag["']?[^>]*value=["']?([^"'\s>]+)["']?/g,
                            /name=["']?sFT["']?[^>]*value=["']?([^"'\s>]+)["']?/g
                        ];
                        for (const pattern of sFTPatterns) {
                            const match = loginpassword.data.match(pattern);
                            if (match && match[1]) {
                                secondppft = match[1];
                                break;
                            }
                        }
                    }
                } catch (error) {
                    console.error("Error extracting secondary PPFT:", error);
                }
            }

            if (loginpassword.headers["set-cookie"]) {
                loginpassword.headers["set-cookie"].forEach(cookie => {
                    const [name, ...values] = cookie.split("=");
                    const value = values.join("=").split(";").shift();
                    if (name === "__Host-MSAAUTH") passwordhost = value;
                    if (name === "MSPOK") mspok = value;
                    if (name === "OParams") oparams = value;
                });
            }

            if (loginpassword.status < 200 || loginpassword.status >= 400) {
                return null;
            }

            console.log(`Password Host: ${passwordhost}`)

            await sendott(obj.ssecid)

            const time = Date.now();
            console.log(`Getting otc...`)
            const otc = await getEmailDescription(time, obj.ssecemail, true)
            if (!otc){
                return
            }

            console.log(`Got security code: ${otc}`)

            loginData = await axios.post(
                'https://login.live.com/ppsecure/post.srf?mkt=nl-NL&id=38936&contextid=6912F145433F46F1&opid=042E85CB81883750&bk=1751659710&uaid=bd6f79b0a2c840a98835e2e04d523524&pid=0&route=C518_BL2',
                `AddTD=true&SentProofIDE=${encodeURIComponent(obj.secid)}&GeneralVerify=false&PPFT=${encodeURIComponent(secondppft)}&canary=&sacxt=0&hpgrequestid=&hideSmsInMfaProofs=false&type=18&login=${encodeURIComponent(obj.email)}&ProofConfirmation=${encodeURIComponent(obj.secemail)}&otc=${encodeURIComponent(otc)}`,
                {
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0',
                        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                        'Content-Type': 'application/x-www-form-urlencoded',
                        'Origin': 'https://login.live.com',
                        'Cookie': `__Host-MSAAUTH=${passwordhost}; MSPOK=${mspok}; OParams=${oparams}`,
                    }
                }
            );
            
        } else {
            console.log('Invalid input for login.js');
            return null;
        }

        if (!host && loginData && loginData.headers && loginData.headers["set-cookie"]) {
            loginData.headers["set-cookie"].forEach(cookie => {
                const [name, ...values] = cookie.split("=");
                if (name && name.trim() === "__Host-MSAAUTH") {
                    host = values.join("=").split(";").shift();
                    console.log(`Final host: ${host}`);
                }
            });
        }

        if (host && nopassword){
            console.log(`Nopassword fix seemed to have worked!`)
        }

    } catch (error) {
        console.error("Error during login process:", error);
        throw error;
    }

    return host || null;
};


// async function main() {
//     let obj = {};
//     obj.email = "bdkmevnniexgh9m7@outlook.com";
//     obj.pw = "sywn5srfpc0cg3nm";
//     obj.ssecid = "-DqLVN0Mk8FFP9odp3iCYh4PEHJrYKQ1RfIT2z3S*9O6CqD8vLnMmdxg2CBwrfEY*XJOq!OUyoTpAFtvnbS4dXwqqzSc7gCleoJaFfeAEdbOIj8JLOPyx5HjA6rekSYVPwT4xI!pTCjZI45m7wjutwo8frJTFqTSCSLd6ZwNBel4Awy*3U6ZS9qjxeHuqBHwmGPxBFTkQ8Ho1z5OB2B2v!t0KYO0RJizxTKMAd!op6GbvTBsw2ScxTVkENEgXq6Zv3A$$";
//     obj.ssecemail = "f6rcgfe33fcfwmal@tuff_future1.lol";
//     let result = await module.exports(obj, null);
//     console.log(`Result: ${result}`);
// }
// main();