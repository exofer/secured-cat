const { xblhelper } = require('./xblhelper');
const https = require('https');
const http = require('http');
const { URL } = require('url');
const solveTotpChallenge = require('../secure/solveTotpChallenge');

module.exports = async (loginCookie, secretKey = null) => {
    try {
        console.log(`Got loginCookie: ${loginCookie}`)
        return await xbldata(loginCookie, 0, secretKey);
    } catch (e) {
        return null;
    }
};

async function makeRequest(url, options = {}) {
    return new Promise((resolve, reject) => {
        const urlObj = new URL(url);
        const isHttps = urlObj.protocol === 'https:';
        const client = isHttps ? https : http;
        
        const requestOptions = {
            hostname: urlObj.hostname,
            port: urlObj.port || (isHttps ? 443 : 80),
            path: urlObj.pathname + urlObj.search,
            method: options.method || 'GET',
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                ...options.headers
            },
            maxHeaderSize: 32768,
            timeout: 30000
        };
        
        const req = client.request(requestOptions, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                resolve({
                    statusCode: res.statusCode,
                    headers: res.headers,
                    body: data
                });
            });
        });
        
        req.on('error', reject);
        req.on('timeout', () => {
            req.destroy();
            reject(new Error('Request timeout'));
        });
        
        if (options.body) {
            req.write(options.body);
        }
        
        req.end();
    });
}

function base64Decode(str) {
    const padding = '='.repeat((4 - str.length % 4) % 4);
    const paddedStr = str + padding;
    return Buffer.from(paddedStr, 'base64').toString('utf-8');
}

async function processData(data) {
    const host = data.host;
    const loginRedirectUrl = "https://sisu.xboxlive.com/connect/XboxLive/?state=login&cobrandId=8058f65d-ce06-4c30-9559-473c9275a65d&tid=896928775&ru=https://www.minecraft.net/en-us/login&aid=1142970254";
    
    try {
        const loginResponse = await makeRequest(loginRedirectUrl);
        if (loginResponse.statusCode !== 302) {
            return { error: "Initial login redirect did not return a 302 status." };
        }
        
        const location1 = loginResponse.headers.location;
        if (!location1) {
            return { error: "No location header found after first redirect." };
        }
        
        const cookie = `__Host-MSAAUTH=${host}`;
        const accessTokenRedirect = await makeRequest(location1, {
            headers: { Cookie: cookie }
        });
        
        if (accessTokenRedirect.statusCode !== 302) {
            return { error: "Second access token redirect did not return a 302 status." };
        }
        
        const location2 = accessTokenRedirect.headers.location;
        if (!location2) {
            return { error: "No location header found for final redirect." };
        }
        
        let thirdHeaders = {};
        try {
            const loc2Host = new URL(location2).hostname;
            if (loc2Host.endsWith("live.com") || loc2Host.endsWith("microsoft.com")) {
                thirdHeaders.Cookie = cookie;
            } else if (Array.isArray(loginResponse.headers['set-cookie']) && loginResponse.headers['set-cookie'].length > 0) {
                thirdHeaders.Cookie = loginResponse.headers['set-cookie'].map(c => c.split(';')[0]).join('; ');
            }
        } catch {}

        let thirdRedirect = await makeRequest(location2, { headers: thirdHeaders });
        if (thirdRedirect.statusCode === 200 && typeof thirdRedirect.body === "string") {
            const cookieJar = { "__Host-MSAAUTH": host };
            const mergeSetCookies = (resp) => {
                if (Array.isArray(resp?.headers?.['set-cookie'])) {
                    for (const c of resp.headers['set-cookie']) {
                        const [n, ...vs] = c.split("=");
                        const k = n?.trim();
                        const v = vs.join("=").split(";").shift();
                        if (k) cookieJar[k] = v;
                    }
                }
            };
            mergeSetCookies(accessTokenRedirect);
            mergeSetCookies(thirdRedirect);
            const buildCookieHeader = () => Object.entries(cookieJar).map(([k, v]) => `${k}=${v}`).join("; ");
            const followRedirectHops = async (startResp) => {
                let resp = startResp;
                mergeSetCookies(resp);
                for (let hop = 0; hop < 3 && resp?.statusCode === 302 && resp?.headers?.location && !resp.headers.location.includes("accessToken="); hop++) {
                    const nextLoc = resp.headers.location.startsWith("http") ? resp.headers.location : `https://login.live.com${resp.headers.location}`;
                    let nextHeaders = {};
                    try {
                        const nextHost = new URL(nextLoc).hostname;
                        if (nextHost.endsWith("live.com") || nextHost.endsWith("microsoft.com")) {
                            nextHeaders.Cookie = buildCookieHeader();
                        } else if (Array.isArray(loginResponse.headers['set-cookie']) && loginResponse.headers['set-cookie'].length > 0) {
                            nextHeaders.Cookie = loginResponse.headers['set-cookie'].map(c => c.split(';')[0]).join('; ');
                        }
                    } catch {}
                    resp = await makeRequest(nextLoc, { headers: nextHeaders });
                    mergeSetCookies(resp);
                }
                return resp;
            };

            const postForm = async (urlPost, body, referer) => makeRequest(urlPost, {
                method: "POST",
                headers: {
                    "Content-Type": "application/x-www-form-urlencoded",
                    "Origin": "https://login.live.com",
                    "Referer": referer,
                    "Cookie": buildCookieHeader()
                },
                body
            });

            if (data.secretKey && thirdRedirect.body.includes("Help us protect your account")) {
                console.log(`[XBL] Solving TOTP challenge on thirdRedirect...`);
                const solved = await solveTotpChallenge(thirdRedirect.body, data.secretKey, location2, postForm);
                if (solved?.response) {
                    let resp = await followRedirectHops(solved.response);
                    if (resp?.statusCode === 200 && typeof resp.body === "string" && resp.body.includes("sFT") && resp.body.includes("urlPost")) {
                        console.log(`[XBL] Solving post-TOTP KMSI interstitial...`);
                        const kmsi = await solveTotpChallenge.solveKmsi(resp.body, solved.urlPost || location2, postForm);
                        if (kmsi?.response) {
                            resp = await followRedirectHops(kmsi.response);
                        }
                    }
                    thirdRedirect = resp;
                }
            } else if (!thirdRedirect.body.includes("Help us protect your account") && thirdRedirect.body.includes("sFT") && thirdRedirect.body.includes("urlPost")) {
                console.log(`[XBL] Solving KMSI interstitial on thirdRedirect...`);
                const kmsi = await solveTotpChallenge.solveKmsi(thirdRedirect.body, location2, postForm);
                if (kmsi?.response) {
                    thirdRedirect = await followRedirectHops(kmsi.response);
                }
            }
        }
        if (thirdRedirect.statusCode !== 302) {
            let loc2Host = "";
            try { loc2Host = new URL(location2).hostname; } catch {}
            const bodyStr = typeof thirdRedirect.body === "string" ? thirdRedirect.body : "";
            const title = bodyStr.match(/<title>([^<]+)<\/title>/i)?.[1]?.trim() || "none";
            const errTxt = bodyStr.match(/"sErrTxt"\s*:\s*"([^"]*)"/)?.[1] || "none";
            console.log(`[XBL] thirdRedirect status=${thirdRedirect.statusCode} host=${loc2Host} title=${title} err=${errTxt}`);
            return { error: "Third access token redirect did not return a 302 status." };
        }
        
        let location3 = thirdRedirect.headers.location;
        if (!location3) {
            return { error: "No location header found after second access token redirect." };
        }

        // Follow up to 2 extra hops if location3 is still on sisu.xboxlive.com or login.live.com without accessToken
        for (let extraHop = 0; extraHop < 2 && !location3.includes("accessToken=") && (location3.includes("sisu.xboxlive.com") || location3.includes("login.live.com")); extraHop++) {
            let extraHeaders = {};
            try {
                const h = new URL(location3).hostname;
                if (h.endsWith("live.com") || h.endsWith("microsoft.com")) {
                    extraHeaders.Cookie = cookie;
                } else if (Array.isArray(loginResponse.headers['set-cookie']) && loginResponse.headers['set-cookie'].length > 0) {
                    extraHeaders.Cookie = loginResponse.headers['set-cookie'].map(c => c.split(';')[0]).join('; ');
                }
            } catch {}
            const extraResp = await makeRequest(location3, { headers: extraHeaders });
            if (extraResp.statusCode === 302 && extraResp.headers?.location) {
                location3 = extraResp.headers.location;
            } else {
                break;
            }
        }
        
        const match = location3.match(/accessToken=([A-Za-z0-9\-_]+)/);
        if (!match) {
            console.log(`[XBL] location3 without accessToken: ${location3}`);
            return { error: "Access token not found in location URL." };
        }
        
        const accessToken = match[1];
        
        try {
            const decodedData = base64Decode(accessToken);
            const jsonData = JSON.parse(decodedData);
            
            const uhs = jsonData[0]?.Item2?.DisplayClaims?.xui?.[0]?.uhs;
            if (!uhs) {
                return { error: "Failed to extract 'uhs' from access token." };
            }
            
            let xsts = "";
            for (const item of jsonData) {
                if (item.Item1 === "rp://api.minecraftservices.com/") {
                    xsts = item.Item2?.Token || '';
                    break;
                }
            }
            
            if (!xsts) {
                return { error: "Failed to extract 'xsts' token." };
            }
            
            return { xbl: `XBL3.0 x=${uhs};${xsts}`, jsonData: jsonData, uhs: uhs };
            
        } catch (e) {
            return { error: `Error decoding access token: ${e.message}` };
        }
        
    } catch (e) {
        return { error: `Error processing data: ${e.message}` };
    }
}

async function xbldata(loginCookie, retryCount, secretKey = null) {
    console.log(`Trying to get XBL! Retry: ${retryCount}`);
    const maxRetries = 1;
    
    try {
        const data = { host: loginCookie, secretKey };
        const result = await processData(data);
        
        if (result && result.xbl) {
            console.log(`Got accesstoken!`)
            const json = result.jsonData;
            const uhs = result.uhs;
            
            let xsts = "";
            let playfabxbl = null;
            let gtg = null;
            let xuid = null;
            let purchasetoken = null;
            
            for (const item of Object.values(json)) {
                if (item?.Item1 === "rp://api.minecraftservices.com/") {
                    xsts = item?.Item2?.Token;
                }
                if (item?.Item1 === "http://xboxlive.com" && item?.Item2?.DisplayClaims?.xui?.length > 0) {
                    gtg = item.Item2.DisplayClaims.xui[0]?.gtg;
                    xuid = item.Item2.DisplayClaims.xui[0]?.xid;
                }
                if (item?.Item1 === "http://playfab.xboxlive.com/") {
                    const secondtoken = item?.Item2?.Token;
                    playfabxbl = `XBL3.0 x=${uhs};${secondtoken}`;
                }
                if (item?.Item1 === "http://mp.microsoft.com/") {
                    const thirdtoken = item?.Item2?.Token;
                    purchasetoken = `XBL3.0 x=${uhs};${thirdtoken}`;
                }
            }
            
            if (!xsts) return false;
            
            console.log(`XBL: XBL3.0 x=${uhs};${xsts}`);
            
            return {
                XBL: `XBL3.0 x=${uhs};${xsts}`,
                gtg: gtg,
                xuid: xuid,
                playxbl: playfabxbl,
                purchasingtoken: purchasetoken
            };
        } else if (result && result.error) {
            console.log(`Error: ${result.error}`)
            if (retryCount < maxRetries) {
                return await xbldata(loginCookie, retryCount + 1, secretKey);
            } else {
                return null;
            }
        } else {
            console.log(`Didn't get accesstoken!`)
            if (retryCount < maxRetries) {
                return await xbldata(loginCookie, retryCount + 1, secretKey);
            } else {
                return null;
            }
        }
    } catch (e) {
        if (retryCount < maxRetries) {
            return await xbldata(loginCookie, retryCount + 1, secretKey);
        } else {
            return "tfa";
        }
    }
}

function validatedstatus(status) {
    return status >= 200 && status < 400;
}