const { randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');

const derive = promisify(scrypt);

async function hashPassword(password) {
    const salt = randomBytes(16);
    const key = await derive(password, salt, 64);
    return `scrypt:${salt.toString('hex')}:${key.toString('hex')}`;
}

async function verifyPassword(password, stored) {
    const [, salt, hash] = /^scrypt:([a-f0-9]{32}):([a-f0-9]{128})$/.exec(stored ?? '') ?? [];
    if (!hash) return false;
    const expected = Buffer.from(hash, 'hex');
    const actual = await derive(password, Buffer.from(salt, 'hex'), expected.length);
    return timingSafeEqual(actual, expected);
}

module.exports = { hashPassword, verifyPassword };
