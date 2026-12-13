const axios = require("axios")
module.exports = async () => {
  try {
    let cookies = ""
    const data = await axios({
      method: "GET",
      url: "https://login.live.com/login.srf?wa=wsignin1.0&rpsnv=16&ct=1700000000&rver=7.3.6963.0&wp=MBI_SSL&wreply=https%3a%2f%2faccount.microsoft.com%2fauth%2fcomplete-signin&lc=1033&id=292666",
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
      }
    })
    
    let c = data.headers["set-cookie"];
    if (c) {
      for (let co of c) {
        cookies += co.split(";")[0] + "; "
      }
    }
    
    const linkRegex = /https:\/\/login\.live\.com\/ppsecure\/post\.srf\?[^"'\\<\s]+/;
    let ppft = null;
    let loginLink = null;
    
    try {
      const serverDataMatch = data.data.match(/var ServerData = ({.*?});/s);
      if (serverDataMatch) {
        const serverData = JSON.parse(serverDataMatch[1]);
        if (serverData.sFTTag) {
          const ppftMatch = serverData.sFTTag.match(/value="([^"]*)"/);
          if (ppftMatch) {
            ppft = ppftMatch[1];
          }
        }
        if (serverData.urlPost) {
          loginLink = String(serverData.urlPost).replace(/\\u0026/g, '&').replace(/&amp;/g, '&');
        }
      }
      if (!ppft) {
        const ppftRegex = /name="PPFT"[^>]*value="([^"]*)"/;
        const ppftMatch = data.data.match(ppftRegex);
        if (ppftMatch) {
          ppft = ppftMatch[1];
        }
      }
      if (!ppft) {
        const ppftRegex2 = /value="([^"]*)"[^>]*name="PPFT"/;
        const ppftMatch2 = data.data.match(ppftRegex2);
        if (ppftMatch2) {
          ppft = ppftMatch2[1];
        }
      }
      const linkMatch = data.data.match(linkRegex);
      if (linkMatch) {
        loginLink = linkMatch[0];
      }
      
    } catch (error) {
      console.error('Error parsing Microsoft login data:', error.message);
      const ppftRegex = /value="([^"]*)"/
      const ppftMatch = data.data.match(ppftRegex);
      if (ppftMatch) {
        ppft = ppftMatch[1];
      }
      
      const linkMatch = data.data.match(linkRegex);
      if (linkMatch) {
        loginLink = linkMatch[0];
      }
    }

    if (!ppft) {
      console.error('Failed to extract PPFT from Microsoft login page');
      return null;
    }

    return {
      loginLink: loginLink,
      ppft: ppft,
      cookies: cookies
    }
  } catch (error) {
    console.error('Failed to get live data:', error.message);
    return null;
  }
}