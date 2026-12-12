const { Router } = require('express');
const { rateLimit } = require('express-rate-limit');
const multer = require('multer');
const { db } = require('../../../lib/supabase');
const { endpoint, fail, result } = require('../../../lib/http');
const { hashPassword, verifyPassword } = require('../../../lib/passwords');
const { USER_FIELDS, createSession, authenticate, requireOwner } = require('../../../lib/session');

const router = Router();
const limit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 25, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Too many sign-in attempts. Try again later.' } });
const upload = multer({ storage: multer.memoryStorage(), limits: { files: 1, fileSize: 2 * 1024 * 1024, fields: 0 } });
const avatarId = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const clean = (value, max) => typeof value === 'string' && value.trim().length <= max ? value.trim() : '';

router.post('/signup', limit, endpoint(async (req, res) => {
    const username = clean(req.body.username, 100);
    const email = clean(req.body.email, 254);
    const password = clean(req.body.password, 256);
    if (!username || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8) {
        fail(400, 'Enter a username, valid email, and password with at least 8 characters');
    }

    try {
        const user = await result(db.from('users').insert({
            username, email, password: await hashPassword(password)
        }).select('id,username,email').single());
        res.json({ message: 'User registered successfully', id: user.id, user });
    } catch (error) {
        if (error.code === '23505') fail(400, 'Username or Email already exists.');
        throw error;
    }
}));

router.post('/login', limit, endpoint(async (req, res) => {
    const username = clean(req.body.username, 254);
    const password = clean(req.body.password, 256);
    if (!username || !password) fail(400, 'Missing data');
    const fields = USER_FIELDS + ',password';
    const row = await result(db.from('users').select(fields).eq('username', username).maybeSingle())
        || await result(db.from('users').select(fields).eq('email', username).maybeSingle());
    const valid = await verifyPassword(password, row?.password);
    if (!row || !valid) return res.status(401).json({ message: 'Invalid username or password' });
    const { password: storedHash, ...user } = row;
    const sessionToken = await createSession(user.id);
    res.set('Cache-Control', 'no-store').json({
        success: true, message: 'Login success', userId: user.id, user, sessionToken
    });
}));

async function getUser(id) {
    const user = await result(db.from('users').select(USER_FIELDS).eq('id', id).maybeSingle());
    if (!user) fail(404, 'User not found');
    return user;
}

router.get('/user/:id', authenticate, endpoint(async (req, res) => {
    res.set('Cache-Control', 'no-store').json(await getUser(requireOwner(req, req.params.id)));
}));

router.get('/me', authenticate, endpoint(async (req, res) => {
    res.set('Cache-Control', 'no-store').json({ user: await getUser(req.account.id) });
}));

router.post('/logout', authenticate, endpoint(async (req, res) => {
    await result(db.from('sessions').delete().eq('token_hash', req.account.hash));
    res.json({ success: true, message: 'Logged out successfully' });
}));

function imageType(image) {
    if (image.subarray(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg';
    if (image.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'image/png';
    if (image.toString('ascii', 0, 4) === 'RIFF' && image.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
    if (['GIF87a', 'GIF89a'].includes(image.toString('ascii', 0, 6))) return 'image/gif';
    fail(400, 'Upload a JPEG, PNG, WebP, or GIF image');
}

router.post('/upload-avatar/:id', authenticate, endpoint((req, res, next) => {
    requireOwner(req, req.params.id);
    next();
}), upload.single('avatar'), endpoint(async (req, res) => {
    if (!req.file) fail(400, 'No file uploaded');
    const imageUrl = await result(db.rpc('save_avatar', {
        account_id: req.account.id,
        mime: imageType(req.file.buffer),
        encoded: req.file.buffer.toString('base64')
    }));
    res.json({ message: 'Image uploaded successfully', imageUrl });
}));

router.get('/avatars/:id', endpoint(async (req, res) => {
    if (!avatarId.test(req.params.id)) fail(404, 'Image not found');
    const image = await result(db.from('avatars').select('content_type,content_base64').eq('id', req.params.id).maybeSingle());
    if (!image) fail(404, 'Image not found');
    res.set('X-Content-Type-Options', 'nosniff').set('Cache-Control', 'private, max-age=60')
        .type(image.content_type).send(Buffer.from(image.content_base64, 'base64'));
}));

router.put('/update-user/:id', authenticate, endpoint(async (req, res) => {
    const id = requireOwner(req, req.params.id);
    const username = clean(req.body.username, 100);
    const phone = clean(req.body.phone, 40);
    if (!username) fail(400, 'Username is required');
    try {
        const user = await result(db.from('users').update({ username, phone }).eq('id', id).select('id').maybeSingle());
        if (!user) fail(404, 'User not found');
    } catch (error) {
        if (error.code === '23505') fail(400, 'Username or Email already exists.');
        throw error;
    }
    res.json({ message: 'User updated successfully' });
}));

router.delete('/delete-account/:id', authenticate, endpoint(async (req, res) => {
    await result(db.from('users').delete().eq('id', requireOwner(req, req.params.id)));
    res.json({ message: 'Account deleted successfully' });
}));

module.exports = router;
