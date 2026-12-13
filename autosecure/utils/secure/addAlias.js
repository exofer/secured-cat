const defaultAxios = require("axios");
const getAliases = require("./getAliases");

async function completeMfaRedirect(client, authUrl) {
  try {
    let url = authUrl;
    let resp = null;
    for (let hop = 0; hop < 6 && url; hop++) {
      resp = await client.get(url, {
        maxRedirects: 0,
        validateStatus: (s) => s >= 200 && s < 400,
      });
      if (resp?.status >= 300 && resp?.status < 400 && resp?.headers?.location) {
        const loc = resp.headers.location;
        if (loc.startsWith("http")) {
          url = loc;
        } else {
          const origin = new URL(url).origin;
          url = `${origin}${loc.startsWith("/") ? loc : `/${loc}`}`;
        }
        continue;
      }
      break;
    }

    const html = typeof resp?.data === "string" ? resp.data : "";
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
    const redirectPost = await client.post(postAction, params.toString(), {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Origin: "https://login.microsoftonline.com",
        Referer: url,
      },
      maxRedirects: 0,
      validateStatus: (s) => s >= 200 && s < 400,
    });
    console.log(`[ADDALIAS] Completed MFA auth/redirect (status=${redirectPost?.status})`);
    return true;
  } catch (err) {
    console.log(`[ADDALIAS] MFA redirect error: ${err.message}`);
    return false;
  }
}

async function fetchAddAssocCanary(client, headers) {
  try {
    let page = await client.get("https://account.live.com/AddAssocId", {
      headers: headers.Cookie ? { Cookie: headers.Cookie } : undefined,
      maxRedirects: 0,
      validateStatus: (s) => s >= 200 && s < 400,
    });
    if (page?.status >= 300 && page?.status < 400 && page?.headers?.location?.includes("login.microsoftonline.com")) {
      const ok = await completeMfaRedirect(client, page.headers.location);
      if (ok) {
        page = await client.get("https://account.live.com/AddAssocId", {
          headers: headers.Cookie ? { Cookie: headers.Cookie } : undefined,
          maxRedirects: 0,
          validateStatus: (s) => s >= 200 && s < 400,
        });
      }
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

module.exports = async (name, canary2, amrp, amsc, httpClient = null) => {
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
      formCanary = await fetchAddAssocCanary(client, headers);
    }

    const attemptAdd = async (c) => {
      const res = await client.post(
        "https://account.live.com/AddAssocId",
        `canary=${encodeURIComponent(c || "")}&PostOption=NONE&SingleDomain=outlook.com&UpSell=&AddAssocIdOptions=LIVE&AssociatedIdLive=${encodeURIComponent(name)}`,
        {
          headers,
          maxRedirects: 0,
          validateStatus: (status) => status >= 200 && status < 400,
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
      const mfaOk = await completeMfaRedirect(client, location);
      if (mfaOk) {
        const postMfaCanary = await fetchAddAssocCanary(client, headers);
        ({ res, data, location } = await attemptAdd(postMfaCanary || formCanary));
        if (isOk(data, location)) {
          console.log(`[ADDALIAS] Added ${name}@outlook.com after MFA OIDC redirect!`);
          return true;
        }
      }
    }

    // Retry once with a fresh canary directly from GET /AddAssocId
    const freshCanary = await fetchAddAssocCanary(client, headers);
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

    console.log(`[ADDALIAS] Failed (status=${res?.status}, location=${location || "none"})`);
    return false;
  } catch (error) {
    console.error("Error during addAlias POST request:", error.message);
    return false;
  }
};
