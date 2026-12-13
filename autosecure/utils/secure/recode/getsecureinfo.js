const crypto = require("crypto");
const generate = require("../../generate");
const { domains } = require("../../../../config.json");

function generateStrongPassword(length = 16) {
    const upper = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const lower = "abcdefghijklmnopqrstuvwxyz";
    const digits = "0123456789";
    const symbols = "!@#$%^&*";
    const all = upper + lower + digits + symbols;
    const chars = [
        upper[crypto.randomInt(upper.length)],
        lower[crypto.randomInt(lower.length)],
        digits[crypto.randomInt(digits.length)],
        symbols[crypto.randomInt(symbols.length)],
    ];
    while (chars.length < length) {
        chars.push(all[crypto.randomInt(all.length)]);
    }
    for (let i = chars.length - 1; i > 0; i--) {
        const j = crypto.randomInt(i + 1);
        [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join("");
}

module.exports = async function getsecureinfo(settings) {
    const prefix = settings?.prefix || "cat";
    const domain = settings?.domain || domains[0];
    const secEmail = `${prefix}${generate(12)}@${domain}`;
    const password = generateStrongPassword(16);
    return { secEmail, password };
};
