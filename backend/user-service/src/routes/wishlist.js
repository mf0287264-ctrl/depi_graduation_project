const { Router } = require('express');
const { db } = require('../../../lib/supabase');
const { endpoint, fail, result, collect, validId } = require('../../../lib/http');
const { authenticate, requireOwner } = require('../../../lib/session');

const router = Router();

router.post('/wishlist/add', authenticate, endpoint(async (req, res) => {
    const userId = requireOwner(req, req.body.userId);
    const carId = validId(req.body.carId);
    try {
        const item = await result(db.from('wishlist').insert({ user_id: userId, car_id: carId }).select('id').single());
        res.json({ message: 'Car added to wishlist', inWishlist: true, id: item.id });
    } catch (error) {
        if (error.code === '23505') return res.json({ message: 'Car already in wishlist', inWishlist: true });
        if (error.code === '23503') fail(404, 'Car or user not found');
        throw error;
    }
}));

router.post('/wishlist/remove', authenticate, endpoint(async (req, res) => {
    await result(db.from('wishlist').delete()
        .eq('user_id', requireOwner(req, req.body.userId)).eq('car_id', validId(req.body.carId)));
    res.json({ message: 'Car removed from wishlist', inWishlist: false });
}));

router.get('/wishlist/:userId', authenticate, endpoint(async (req, res) => {
    const items = await collect(db.from('wishlist').select('cars!inner(*)')
        .eq('user_id', requireOwner(req, req.params.userId)).order('id'));
    res.json({ message: 'success', data: items.map(item => item.cars) });
}));

router.get('/wishlist/check/:userId/:carId', authenticate, endpoint(async (req, res) => {
    const item = await result(db.from('wishlist').select('id')
        .eq('user_id', requireOwner(req, req.params.userId)).eq('car_id', validId(req.params.carId)).maybeSingle());
    res.json({ inWishlist: Boolean(item) });
}));

module.exports = router;
