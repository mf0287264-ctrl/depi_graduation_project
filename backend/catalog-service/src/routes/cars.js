const { Router } = require('express');
const { db } = require('../../../lib/supabase');
const { endpoint, fail, result, collect, validId } = require('../../../lib/http');
const { authenticate, requireAdmin } = require('../../../lib/session');

const router = Router();
const specs = ['engine', 'horsepower', 'zero_to_sixty', 'top_speed', 'transmission', 'mileage', 'exterior_color', 'interior_color'];

function fields(body) {
    const data = {};
    for (const field of ['make', 'model', 'image_url', ...specs]) {
        if (body[field] == null) continue;
        if (typeof body[field] !== 'string' || body[field].length > 2048) fail(400, 'Invalid ' + field);
        data[field] = body[field].trim();
        if ((field === 'make' || field === 'model') && !data[field]) fail(400, field + ' is required');
    }
    if (body.year != null) {
        data.year = Number(body.year);
        if (!Number.isInteger(data.year) || data.year < 1886 || data.year > 2200) fail(400, 'Invalid year');
    }
    if (body.price != null) {
        data.price = Number(body.price);
        if (!Number.isFinite(data.price) || data.price <= 0 || data.price > 9999999999.99) fail(400, 'Invalid price');
    }
    if (body.gallery != null) {
        let gallery = body.gallery;
        try {
            if (typeof gallery === 'string') gallery = JSON.parse(gallery);
        } catch {
            fail(400, 'Invalid gallery');
        }
        if (!Array.isArray(gallery) || gallery.length > 50 ||
            gallery.some(image => typeof image !== 'string' || image.length > 2048)) fail(400, 'Invalid gallery');
        data.gallery = JSON.stringify(gallery);
    }
    return data;
}

router.get('/cars', endpoint(async (req, res) => {
    res.json({ message: 'success', data: await collect(db.from('cars').select('*').order('id')) });
}));

router.get('/cars/:id', endpoint(async (req, res) => {
    const car = await result(db.from('cars').select('*').eq('id', validId(req.params.id)).maybeSingle());
    if (!car) return res.status(404).json({ message: 'Car not found' });
    res.json({ message: 'success', data: car });
}));

router.post('/cars', authenticate, requireAdmin, endpoint(async (req, res) => {
    const data = fields(req.body);
    if (!data.make || !data.model || !data.price) fail(400, 'Make, model, and price are required.');
    const car = await result(db.from('cars').insert({
        year: new Date().getFullYear(),
        image_url: '/assets/hero2.jpg',
        gallery: '[]',
        ...Object.fromEntries(specs.map(field => [field, ''])),
        ...data
    }).select('id').single());
    res.status(201).json({ message: 'Car added successfully', id: car.id });
}));

router.put('/cars/:id', authenticate, requireAdmin, endpoint(async (req, res) => {
    const id = validId(req.params.id);
    const data = fields(req.body);
    const query = Object.keys(data).length ? db.from('cars').update(data) : db.from('cars');
    const car = await result(query.select('id').eq('id', id).maybeSingle());
    if (!car) fail(404, 'Car not found');
    res.json({ message: 'Car updated successfully' });
}));

router.delete('/cars/:id', authenticate, requireAdmin, endpoint(async (req, res) => {
    const car = await result(db.from('cars').delete().eq('id', validId(req.params.id)).select('id').maybeSingle());
    if (!car) fail(404, 'Car not found');
    res.json({ message: 'Car deleted successfully' });
}));

module.exports = router;
