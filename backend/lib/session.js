const { createHash, randomBytes } = require('node:crypto');
const { db } = require('./supabase');
const { endpoint, fail, result, validId } = require('./http');

const USER_FIELDS = 'id,username,email,phone,profile_image';
const tokenHash = token => createHash('sha256').update(token).digest('hex');

async function createSession(userId) {
    const token = randomBytes(32).toString('base64url');
    await result(db.from('sessions').insert({ token_hash: tokenHash(token), user_id: userId }));
    return token;
}

async function readSession(req) {
    const auth = req.get('Authorization');
    if (!auth) return null;
    const match = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(auth);
    if (!match) fail(401, 'Not authenticated');
    const session = await result(db.from('sessions')
        .select('user_id,users(email,is_admin)')
        .eq('token_hash', tokenHash(match[1]))
        .gt('expires_at', new Date().toISOString())
        .maybeSingle());
    if (!session) fail(401, 'Not authenticated');
    return { id: session.user_id, email: session.users.email, admin: session.users.is_admin, hash: tokenHash(match[1]) };
}

const authenticate = endpoint(async (req, res, next) => {
    req.account = await readSession(req);
    if (!req.account) fail(401, 'Not authenticated');
    next();
});

function requireOwner(req, id) {
    if (req.account.id !== validId(id)) fail(403, 'Access denied');
    return req.account.id;
}

function requireAdmin(req, res, next) {
    if (!req.account.admin) return res.status(403).json({ error: 'Administrator access required' });
    next();
}

module.exports = { USER_FIELDS, tokenHash, createSession, readSession, authenticate, requireOwner, requireAdmin };
