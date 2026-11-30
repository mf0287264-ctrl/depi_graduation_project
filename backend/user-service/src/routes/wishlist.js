const router = require('express').Router();
const { query, route } = require('../../../lib/db');

router.post('/wishlist/add', route(async (req, res) => {
    const { userId, carId } = req.body;
    if (!userId || !carId) return res.status(400).json({ error: 'User ID and Car ID required' });

    const { rows: [item] } = await query(
        'INSERT INTO hexa.wishlist (user_id, car_id) VALUES ($1, $2) ON CONFLICT (user_id, car_id) DO NOTHING RETURNING id',
        [userId, carId]
    );
    if (!item) return res.json({ message: 'Car already in wishlist', inWishlist: true });
    res.json({ message: 'Car added to wishlist', inWishlist: true, id: item.id });
}));

router.post('/wishlist/remove', route(async (req, res) => {
    const { userId, carId } = req.body;
    if (!userId || !carId) return res.status(400).json({ error: 'User ID and Car ID required' });

    await query('DELETE FROM hexa.wishlist WHERE user_id = $1 AND car_id = $2', [userId, carId]);
    res.json({ message: 'Car removed from wishlist', inWishlist: false });
}));

router.get('/wishlist/:userId', route(async (req, res) => {
    const { rows } = await query(
        'SELECT cars.* FROM hexa.wishlist JOIN hexa.cars ON wishlist.car_id = cars.id WHERE wishlist.user_id = $1',
        [req.params.userId]
    );
    res.json({ message: 'success', data: rows });
}));

router.get('/wishlist/check/:userId/:carId', route(async (req, res) => {
    const { userId, carId } = req.params;
    const { rowCount } = await query(
        'SELECT id FROM hexa.wishlist WHERE user_id = $1 AND car_id = $2', [userId, carId]
    );
    res.json({ inWishlist: rowCount > 0 });
}));

module.exports = router;
