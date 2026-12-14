const { SMTPServer } = require('smtp-server');
const { simpleParser } = require('mailparser');
const { queryParams } = require("../../db/database");
const embedWrapper = require("../utils/emails/embedWrapper");
const { ignoreEmails } = require("../../config.json");
const EventEmitter = require('events');
const config = require('../../config.json');

// --- Config ---
const SMTP_PORT = Number(process.env.SMTP_PORT || config.smtpPort) || 2525;
const SMTP_HOST = config.smtpHost || '0.0.0.0'; // Listen on all interfaces
const emailWatchers = new Map();
let client = null; // Discord client (set via initialize)

let cachedAllowedDomains = null;
let cachedDomainsAt = 0;

async function getAllowedDomains() {
    if (cachedAllowedDomains && Date.now() - cachedDomainsAt < 60_000) {
        return cachedAllowedDomains;
    }
    const set = new Set(
        (Array.isArray(config.domains) ? config.domains : [])
            .map(d => String(d || '').trim().toLowerCase())
            .filter(Boolean)
    );
    try {
        const rows = await queryParams(`SELECT DISTINCT LOWER(domain) AS d FROM autosecure WHERE domain IS NOT NULL AND TRIM(domain) != ''`);
        for (const r of rows || []) {
            if (r?.d) set.add(String(r.d).trim().toLowerCase());
        }
    } catch (_) {}
    cachedAllowedDomains = set;
    cachedDomainsAt = Date.now();
    return set;
}

async function isAllowedRecipient(address) {
    const email = String(address || '').trim().toLowerCase();
    const at = email.lastIndexOf('@');
    if (at <= 0) return false;
    const domain = email.slice(at + 1);
    const allowed = await getAllowedDomains();
    if (allowed.size === 0) return true;
    return allowed.has(domain);
}

// --- SMTP Server Setup ---
const smtpServer = new SMTPServer({
    logger: true, // Enable logging
    disabledCommands: ['AUTH'], // Disable authentication (if not needed)
    onRcptTo(address, session, callback) {
        isAllowedRecipient(address?.address)
            .then(ok => {
                if (!ok) {
                    console.log(`⛔ Rejected relay attempt to ${address?.address} from ${session?.remoteAddress}`);
                    return callback(new Error('550 Relay access denied'));
                }
                callback();
            })
            .catch(() => callback());
    },
    onData(stream, session, callback) {
        simpleParser(stream)
            .then(parsed => processIncomingEmail(parsed, session))
            .then(() => callback())
            .catch(err => {
                console.error('Error processing email:', err);
                callback(err);
            });
    },
    onConnect(session, callback) {
        console.log(`New SMTP connection from ${session.remoteAddress}`);
        callback(); // Accept the connection
    },
});

// --- Functions ---
function initialize(discordClient) {
    client = discordClient;
    console.log('?? Email handler initialized with Discord client');
    startSMTPServer();
}

function startSMTPServer() {
    smtpServer.listen(SMTP_PORT, SMTP_HOST, () => {
        console.log(`? SMTP server running on ${SMTP_HOST}:${SMTP_PORT}`);
    });

    smtpServer.once('error', (err) => {
        console.error('? SMTP server error:', err.message);
        smtpServer.close(() => {
            setTimeout(startSMTPServer, 5000); // Reconnect after 5s
        });
    });
}

async function processIncomingEmail(parsed, session) {
    const { from, to, subject, text, html, date } = parsed;
    const rawRecipient = to?.value?.[0]?.address || session?.envelope?.rcptTo?.[0]?.address || "unknown@unknown";
    const recipient = String(rawRecipient).toLowerCase().trim();
    const sender = String(from?.value?.[0]?.address || session?.envelope?.mailFrom?.address || "unknown@unknown").toLowerCase().trim();
    const bodyText = (text && text.trim()) ? text : (html ? String(html).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : "");

    if (ignoreEmails.includes(sender)) {
        console.log(`?? Ignoring email from ${sender} (in ignore list)`);
        return;
    }

    if (!(await isAllowedRecipient(recipient))) {
        console.log(`⛔ Dropping external relay email to ${recipient} from ${sender}`);
        return;
    }

    const code = extractVerificationCode(bodyText);
    console.log(`?? New email: ${sender} -> ${recipient}${code ? ` (code: ${code})` : ''}`);

    // Notify watchers (if any)
    if (emailWatchers.has(recipient)) {
        emailWatchers.get(recipient)({
            text: bodyText,
            time: date ? new Date(date).getTime() : Date.now(),
        });
    }

    // Store in DB
    await storeEmail(recipient, sender, subject || "(no subject)", bodyText, date ? new Date(date).getTime() : Date.now(), session?.remoteAddress || null);

    // Send Discord notifications (if client is available)
    if (client) {
        await sendNotifications(recipient, { ...parsed, text: bodyText });
    }
}

function extractVerificationCode(text) {
    const codeMatch = text.match(/\b\d{6,7}\b/); // Match 6-7 digit codes
    return codeMatch ? codeMatch[0] : null;
}

async function storeEmail(email, from, subject, text, time, ip = null) {
    try {
        await queryParams(
            `INSERT INTO emails(receiver, sender, subject, description, time, ip) VALUES(?, ?, ?, ?, ?, ?)`,
            [email, from, subject, text, time, ip]
        );
    } catch (err) {
        console.error('Failed to store email:', err);
    }
}

async function sendNotifications(email, parsed) {
    try {
        const subscribers = await queryParams(
            `SELECT user_id FROM email_notifier WHERE email = ?`,
            [email]
        );

        if (!subscribers?.length) return;

        for (const sub of subscribers) {
            try {
                const discordUser = await client.users.fetch(sub.user_id);
                if (discordUser) {
                    await discordUser.send({
                        content: `?? New email to **${email}**`,
                        embeds: [embedWrapper(parsed.subject || "(no subject)", parsed.text || "")],
                    });
                }
            } catch (err) {
                console.error(`Failed to DM user ${sub.user_id}:`, err.message);
            }
        }
    } catch (err) {
        console.error('Error sending notifications:', err);
    }
}

function watchForEmail(email, callback, timeout = 30000) {
    emailWatchers.set(email, callback);
    setTimeout(() => emailWatchers.delete(email), timeout);
}

function shutdown() {
    console.log('?? Shutting down SMTP server...');
    smtpServer.close();
}

module.exports = {
    initialize,
    watchForEmail,
    storeEmail,
    sendNotifications,
    shutdown,
};
