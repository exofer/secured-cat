const defaultAxios = require("axios");
const getAliases = require("./getAliases");
const solveTotpChallenge = require("./solveTotpChallenge");

async function completeMfaRedirect(client, authUrl, secretKey = null) {
  try {
    const followHops = async (startResp, baseUrl) => {
      let resp = startResp;
      let curUrl = baseUrl;
      for (let hop = 0; hop < 6 && resp?.status >= 300 && resp?.status < 400 && resp?.headers?.location; hop++) {
        const loc = resp.headers.location;
        curUrl = loc.startsWith("http") ? loc : `${new URL(curUrl).origin}${loc.startsWith("/") ? loc : `/${loc}`}`;
        resp = await client.get(curUrl, {
          maxRedirects: 0,
          validateStatus: (s) => s >= 200 && s < 400,
        });
      }
      return { resp, curUrl };
    };

    const initialResp = await client.get(authUrl, {
      maxRedirects: 0,
      validateStatus: (s) => s >= 200 && s < 400,
    });
    let { resp, curUrl: url } = await followHops(initialResp, authUrl);

    let html = typeof resp?.data === "string" ? resp.data : "";
    const postForm = async (urlPost, body, referer) => client.post(urlPost, body, {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Origin: "https://login.live.com",
        Referer: referer,
      },
      maxRedirects: 0,
      validateStatus: (s) => s >= 200 && s < 400,
    });

    if (resp?.status === 200 && secretKey && html.includes("Help us protect your account")) {
      const solved = await solveTotpChallenge(html, secretKey, url, postForm);
      if (solved?.response) {
        ({ resp, curUrl: url } = await followHops(solved.response, solved.urlPost || url));
        html = typeof resp?.data === "string" ? resp.data : "";
      }
    }

    if (resp?.status === 200 && !html.includes("account.live.com/auth/redirect") && !html.includes("Help us protect your account") && html.includes("sFT") && html.includes("urlPost") && !html.includes("Sign in to your Microsoft account")) {
      const kmsi = await solveTotpChallenge.solveKmsi(html, url, postForm);
      if (kmsi?.response) {
        ({ resp, curUrl: url } = await followHops(kmsi.response, kmsi.urlPost || url));
        html = typeof resp?.data === "string" ? resp.data : "";
      }
    }
    const formAction = html.match(/<form[^>]*action=["']([^"']*account\.live\.com\/auth\/redirect[^"']*)["']/i)?.[1];
    if (!formAction) {
      const title = html.match(/<title>([^<]+)<\/title>/i)?.[1]?.trim() || "none";
      let host = "";
      try { host = new URL(url).hostname; } catch {}
      console.log(`[ADDALIAS] MFA redirect ended at status=${resp?.status} host=${host} title=${title}`);
      return false;
    }

    const params = new URLSearchParams();
    const inputRegex = /<input[^>]+>/gi;
    let m;
    while ((m = inputRegex.exec(html)) !== null) {
      const tag = m[0];
      const name = tag.match(/name=["']([^"']+)["']/i)?.[1];
      const value = tag.match(/value=["']([^"']*)["']/i)?.[1] ?? "";
      if (name) {
        params.append(name, value.replace(/&amp;/g, "&").replace(/&#x2F;/gi, "/").replace(/&#39;/g, "'").replace(/&quot;/g, '"'));
      }
    }

    const postAction = formAction.replace(/&amp;/g, "&");
    let redirectPost = await client.post(postAction, params.toString(), {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Origin: "https://login.microsoftonline.com",
        Referer: url,
      },
      maxRedirects: 0,
      validateStatus: (s) => s >= 200 && s < 500,
    });
    console.log(`[ADDALIAS] Completed MFA auth/redirect (status=${redirectPost?.status})`);
    if (redirectPost?.status >= 300 && redirectPost?.status < 400 && redirectPost?.headers?.location) {
      ({ resp: redirectPost } = await followHops(redirectPost, postAction));
    }
    return redirectPost?.status >= 200 && redirectPost?.status < 400;
  } catch (err) {
    console.log(`[ADDALIAS] MFA redirect error: ${err.message}`);
    return false;
  }
}

async function fetchAddAssocCanary(client, headers, secretKey = null) {
  try {
    let page = await client.get("https://account.live.com/AddAssocId", {
      headers: headers.Cookie ? { Cookie: headers.Cookie } : undefined,
      maxRedirects: 0,
      validateStatus: (s) => s >= 200 && s < 500,
    });
    if (page?.status >= 300 && page?.status < 400 && page?.headers?.location?.includes("login.microsoftonline.com")) {
      const ok = await completeMfaRedirect(client, page.headers.location, secretKey);
      if (ok) {
        page = await client.get("https://account.live.com/AddAssocId", {
          headers: headers.Cookie ? { Cookie: headers.Cookie } : undefined,
          maxRedirects: 0,
          validateStatus: (s) => s >= 200 && s < 500,
        });
      }
    }
    if (page?.status >= 400) {
      console.log(`[ADDALIAS] GET /AddAssocId returned status=${page.status}`);
      return null;
    }
    const html = typeof page?.data === "string" ? page.data : "";
    const m =
      html.match(/<input[^>]*name="canary"[^>]*value="([^"]+)"/i) ||
      html.match(/<input[^>]*value="([^"]+)"[^>]*name="canary"/i);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

module.exports = async (name, canary2, amrp, amsc, httpClient = null, secretKey = null) => {
  try {
    const client = httpClient || defaultAxios;
    const headers = {
      "Content-Type": "application/x-www-form-urlencoded",
      "Referer": "https://account.live.com/AddAssocId",
      "Origin": "https://account.live.com",
    };
    if (!httpClient) {
      headers.Cookie = `AMRPSSecAuth=${amrp}; amsc=${amsc};`;
    }

    let formCanary = canary2;
    if (!formCanary) {
      formCanary = await fetchAddAssocCanary(client, headers, secretKey);
    }

    const attemptAdd = async (c) => {
      const res = await client.post(
        "https://account.live.com/AddAssocId",
        `canary=${encodeURIComponent(c || "")}&PostOption=NONE&SingleDomain=outlook.com&UpSell=&AddAssocIdOptions=LIVE&AssociatedIdLive=${encodeURIComponent(name)}`,
        {
          headers,
          maxRedirects: 0,
          validateStatus: (status) => status >= 200 && status < 500,
        }
      );
      const data = typeof res?.data === "string" ? res.data : JSON.stringify(res?.data || "");
      const location = res?.headers?.location || "";
      return { res, data, location };
    };

    let { res, data, location } = await attemptAdd(formCanary);

    if (data.includes("We limit how frequently you can change your primary alias.") || data.includes('code="1213"')) {
      console.log("[ADDALIAS] Alias changes are rate-limited by Microsoft.");
      return false;
    }

    const isOk = (d, loc) => {
      const match = d.match(/alias=.+?(;)/);
      return Boolean((match && match[0]) || loc.includes("Note_AssociatedIdAdded") || d.includes("Note_AssociatedIdAdded"));
    };

    if (isOk(data, location)) {
      console.log(`[ADDALIAS] Added ${name}@outlook.com!`);
      return true;
    }

    if (res?.status === 302 && location.includes("login.microsoftonline.com")) {
      console.log(`[ADDALIAS] Handling MFA OIDC redirect before retrying...`);
      const mfaOk = await completeMfaRedirect(client, location, secretKey);
      if (mfaOk) {
        const postMfaCanary = await fetchAddAssocCanary(client, headers, secretKey);
        ({ res, data, location } = await attemptAdd(postMfaCanary || formCanary));
        if (isOk(data, location)) {
          console.log(`[ADDALIAS] Added ${name}@outlook.com after MFA OIDC redirect!`);
          return true;
        }
      }
    }

    // Retry once with a fresh canary directly from GET /AddAssocId
    const freshCanary = await fetchAddAssocCanary(client, headers, secretKey);
    if (freshCanary && freshCanary !== formCanary) {
      ({ res, data, location } = await attemptAdd(freshCanary));
      if (isOk(data, location)) {
        console.log(`[ADDALIAS] Added ${name}@outlook.com on retry with fresh canary!`);
        return true;
      }
    }

    // Fallback: verify via /names/manage if session client is available
    if (httpClient) {
      try {
        const check = await getAliases(httpClient);
        const target = `${name}@outlook.com`.toLowerCase();
        if (Array.isArray(check?.[0]) && check[0].some((a) => String(a).toLowerCase() === target)) {
          console.log(`[ADDALIAS] Verified ${target} on /names/manage!`);
          return true;
        }
      } catch {}
    }

    const pageTitle = data.match(/<title>([^<]+)<\/title>/i)?.[1]?.trim() || "none";
    const errSnippet =
      data.match(/class=["'][^"']*alert-error[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1]?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() ||
      data.match(/id=["']iAssociatedIdLiveError["'][^>]*>([\s\S]*?)<\/div>/i)?.[1]?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() ||
      data.match(/"sErrTxt"\s*:\s*"([^"]+)"/)?.[1] ||
      data.match(/code=["'](\d+)["']/)?.[1] ||
      "none";
    console.log(`[ADDALIAS] Failed (status=${res?.status}, location=${location || "none"}, title=${pageTitle}, err=${errSnippet})`);
    return false;
  } catch (error) {
    console.log(`[ADDALIAS] Error during addAlias: ${error.message} (status=${error.response?.status || "none"})`);
    return false;
  }
};
