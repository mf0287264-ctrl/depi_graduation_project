const router = require('express').Router();
const { query, route } = require('../../../lib/db');

router.get('/cars', route(async (req, res) => {
    const { rows } = await query('SELECT * FROM hexa.cars ORDER BY id');
    res.json({ message: 'success', data: rows });
}));

router.get('/cars/:id', route(async (req, res) => {
    const { rows: [car] } = await query('SELECT * FROM hexa.cars WHERE id = $1', [req.params.id]);
    if (!car) return res.status(404).json({ error: 'Car not found' });
    res.json({ message: 'success', data: car });
}));

router.post('/cars', route(async (req, res) => {
    const {
        make, model, year, price, image_url, gallery,
        engine, horsepower, zero_to_sixty, top_speed,
        transmission, mileage, exterior_color, interior_color
    } = req.body;
    if (!make || !model || !price) {
        return res.status(400).json({ error: 'Make, model, and price are required.' });
    }

    const galleryJson = typeof gallery === 'string' ? gallery : JSON.stringify(gallery || []);
    const { rows: [car] } = await query(
        'INSERT INTO hexa.cars (make, model, year, price, image_url, gallery, engine, horsepower, zero_to_sixty, top_speed, transmission, mileage, exterior_color, interior_color) ' +
        'VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING id',
        [make, model, year || new Date().getFullYear(), price, image_url || '/assets/hero2.jpg',
            galleryJson, engine || '', horsepower || '', zero_to_sixty || '', top_speed || '',
            transmission || '', mileage || '', exterior_color || '', interior_color || '']
    );
    res.status(201).json({ message: 'Car added successfully', id: car.id });
}));

router.put('/cars/:id', route(async (req, res) => {
    const {
        make, model, year, price, image_url, gallery,
        engine, horsepower, zero_to_sixty, top_speed,
        transmission, mileage, exterior_color, interior_color
    } = req.body;
    const galleryJson = gallery === undefined || typeof gallery === 'string' ? gallery : JSON.stringify(gallery);
    await query(
        'UPDATE hexa.cars SET ' +
        'make = COALESCE($1, make), model = COALESCE($2, model), year = COALESCE($3, year), ' +
        'price = COALESCE($4, price), image_url = COALESCE($5, image_url), gallery = COALESCE($6, gallery), ' +
        'engine = COALESCE($7, engine), horsepower = COALESCE($8, horsepower), zero_to_sixty = COALESCE($9, zero_to_sixty), ' +
        'top_speed = COALESCE($10, top_speed), transmission = COALESCE($11, transmission), mileage = COALESCE($12, mileage), ' +
        'exterior_color = COALESCE($13, exterior_color), interior_color = COALESCE($14, interior_color) WHERE id = $15',
        [make, model, year, price, image_url, galleryJson, engine, horsepower, zero_to_sixty, top_speed,
            transmission, mileage, exterior_color, interior_color, req.params.id]
    );
    res.json({ message: 'Car updated successfully' });
}));

router.delete('/cars/:id', route(async (req, res) => {
    await query('DELETE FROM hexa.cars WHERE id = $1', [req.params.id]);
    res.json({ message: 'Car deleted successfully' });
}));

module.exports = router;
