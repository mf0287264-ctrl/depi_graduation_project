const router = require('express').Router();
const path = require('node:path');
const fs = require('node:fs');
const multer = require('multer');
const { query, route, transaction } = require('../../../lib/db');
const { hashPassword, verifyPassword } = require('../../../lib/passwords');

const assetsDir = path.resolve(__dirname, '../../../../frontend/public/assets');
fs.mkdirSync(assetsDir, { recursive: true });
const storage = multer.diskStorage({
    destination: (req, file, callback) => callback(null, assetsDir),
    filename: (req, file, callback) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
        callback(null, 'avatar-' + uniqueSuffix + path.extname(file.originalname));
    }
});
const upload = multer({ storage });
const profileFields = 'id, username, email, phone, profile_image';

router.post('/signup', route(async (req, res) => {
    let { username, email, password } = req.body;
    if (![username, email, password].every(field => typeof field === 'string' && field.trim())) {
        return res.status(400).json({ error: 'All fields are required' });
    }
    username = username.trim();
    email = email.trim();
    password = password.trim();

    const passwordHash = await hashPassword(password);
    const { rows: [user] } = await query(
        'INSERT INTO hexa.users (username, email, password) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING id, username, email',
        [username, email, passwordHash]
    );
    if (!user) return res.status(400).json({ error: 'Username or Email already exists.' });
    res.json({ message: 'User registered successfully', id: user.id, user });
}));

router.post('/login', route(async (req, res) => {
    const { username, password } = req.body;
    if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
        return res.status(400).json({ error: 'Missing data' });
    }

    const { rows: [row] } = await query(
        'SELECT ' + profileFields + ', password FROM hexa.users WHERE username = $1 OR email = $1 ORDER BY id LIMIT 1',
        [username.trim()]
    );
    if (!row || !await verifyPassword(password.trim(), row.password)) {
        return res.status(401).json({ message: 'Invalid username or password' });
    }

    const { password: storedHash, ...user } = row;
    res.json({ success: true, message: 'Login success', userId: user.id, user });
}));

router.get('/user/:id', route(async (req, res) => {
    const { rows: [user] } = await query(
        'SELECT ' + profileFields + ' FROM hexa.users WHERE id = $1', [req.params.id]
    );
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
}));

router.get('/me', route(async (req, res) => {
    const userId = req.headers['x-user-id'] || req.query.userId;
    if (!userId) return res.status(401).json({ error: 'Not authenticated' });
    const { rows: [user] } = await query(
        'SELECT ' + profileFields + ' FROM hexa.users WHERE id = $1', [userId]
    );
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ user });
}));

router.post('/logout', (req, res) => {
    res.json({ success: true, message: 'Logged out successfully' });
});

router.post('/upload-avatar/:id', upload.single('avatar'), route(async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    const imageUrl = '/assets/' + req.file.filename;
    await query('UPDATE hexa.users SET profile_image = $1 WHERE id = $2', [imageUrl, req.params.id]);
    res.json({ message: 'Image uploaded successfully', imageUrl });
}));

router.put('/update-user/:id', route(async (req, res) => {
    const { username, phone } = req.body;
    try {
        await query('UPDATE hexa.users SET username = $1, phone = $2 WHERE id = $3',
            [username, phone, req.params.id]);
    } catch (err) {
        if (err.code === '23505') return res.status(400).json({ error: 'Username already exists.' });
        throw err;
    }
    res.json({ message: 'User updated successfully' });
}));

router.delete('/delete-account/:id', route(async (req, res) => {
    await transaction(async client => {
        await client.query('DELETE FROM hexa.wishlist WHERE user_id = $1', [req.params.id]);
        await client.query('DELETE FROM hexa.users WHERE id = $1', [req.params.id]);
    });
    res.json({ message: 'Account deleted successfully' });
}));

module.exports = router;
