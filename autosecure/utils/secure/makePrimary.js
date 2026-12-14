const HttpClient = require("../process/HttpClient");
const getAliases = require("./getAliases");

module.exports = async (cookiedata, alias, apicanary, amsc, retryCount = 0, httpClient = null) => {
    let axios = httpClient || new HttpClient();
    let amrp = cookiedata?.cookies?.amrp;
    let setPrimaryStatus = { success: false, message: "nothing" };
    let data;
    const maxRetries = 2;

    try {
        console.log(`[MAKEPRIMARY] Attempting to set ${alias} as primary (attempt ${retryCount + 1}/${maxRetries + 1})`);
        const headers = {
            canary: apicanary,
            "Content-Type": "application/json; charset=utf-8",
            "Accept": "application/json",
            "X-Requested-With": "XMLHttpRequest",
            "Referer": "https://account.live.com/names/manage",
            "Origin": "https://account.live.com",
        };
        if (!httpClient && amrp) {
            headers.Cookie = `AMRPSSecAuth=${amrp}; amsc=${amsc}`;
        }

        data = await axios.post(
            "https://account.live.com/API/MakePrimary",
            {
                aliasName: alias,
                emailChecked: true,
                removeOldPrimary: false
            },
            { headers, timeout: 20000 }
        );
    } catch (error) {
        console.log(`[MAKEPRIMARY] Network error: ${error.message}`);
        if (retryCount < maxRetries && (error.code === 'ECONNRESET' || error.code === 'ETIMEDOUT' || error.message.includes('timeout'))) {
            console.log(`[MAKEPRIMARY] Retrying in 2 seconds...`);
            await new Promise(resolve => setTimeout(resolve, 2000));
            return await module.exports(cookiedata, alias, apicanary, amsc, retryCount + 1, httpClient);
        }
        setPrimaryStatus.message = `Got Error ${error.message} while trying to set alias as primary`;
        setPrimaryStatus.success = false;
        console.log(setPrimaryStatus.message);
        return setPrimaryStatus.success;
    }

    console.log("makePrimary data:", data?.data);

    if (data?.data?.apiCanary) {
        setPrimaryStatus.message = `Set Alias ${alias} as your primary alias`;
        setPrimaryStatus.success = true;
        console.log(setPrimaryStatus.message);
        return setPrimaryStatus.success;
    }

    const errorCode = data?.data?.error?.code;
    if (errorCode === "1282") {
        setPrimaryStatus.message = "Rate limited from setting primary aliases";
    } else if (errorCode === "1178" || !apicanary) {
        if (retryCount < 1) {
            let nextCanary = apicanary;
            if (httpClient) {
                try {
                    const refreshed = await getAliases(httpClient);
                    if (refreshed?.[3]) nextCanary = refreshed[3];
                } catch {}
            }
            await new Promise(resolve => setTimeout(resolve, 1500));
            return await module.exports(cookiedata, alias, nextCanary, amsc, retryCount + 1, httpClient);
        }
        setPrimaryStatus.message = "Microsoft rejected the request, please try again later";
    } else if (errorCode === "500" && data?.data?.error?.telemetryContext) {
        let nextCanary = apicanary;
        if (httpClient) {
            try {
                const check = await getAliases(httpClient);
                if (check?.[2] && String(check[2]).toLowerCase() === String(alias).toLowerCase()) {
                    setPrimaryStatus.message = `Verified ${alias} as primary alias`;
                    setPrimaryStatus.success = true;
                    console.log(setPrimaryStatus.message);
                    return true;
                }
                if (check?.[3]) nextCanary = check[3];
            } catch {}
        }
        if (retryCount < maxRetries) {
            console.log(`[MAKEPRIMARY] Got 500 error, retrying in 3 seconds...`);
            await new Promise(resolve => setTimeout(resolve, 3000));
            return await module.exports(cookiedata, alias, nextCanary, amsc, retryCount + 1, httpClient);
        }
        setPrimaryStatus.message = "Microsoft returned 500 and primary alias did not update";
        setPrimaryStatus.success = false;
        console.log(setPrimaryStatus.message);
        return false;
    } else if (httpClient) {
        try {
            const check = await getAliases(httpClient);
            if (check?.[2] && String(check[2]).toLowerCase() === String(alias).toLowerCase()) {
                setPrimaryStatus.message = `Verified ${alias} as primary alias`;
                setPrimaryStatus.success = true;
                console.log(setPrimaryStatus.message);
                return true;
            }
        } catch {}
        setPrimaryStatus.message = "Microsoft rejected the request, please try again later";
    } else if (data?.data?.error?.telemetryContext) {
        setPrimaryStatus.message = "Microsoft rejected the request, please try again later";
    } else {
        setPrimaryStatus.message = "Failed to set the alias as primary, due to an unknown error";
    }

    setPrimaryStatus.success = false;
    console.log(setPrimaryStatus.message);
    return setPrimaryStatus.success;
};
