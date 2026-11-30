const router = require('express').Router();
const { query, route } = require('../../../lib/db');

const sortColumns = {
    price_asc: 'price ASC NULLS FIRST, id ASC',
    price_desc: 'price DESC NULLS LAST, id ASC',
    year_desc: 'year DESC NULLS LAST, id ASC',
    year_asc: 'year ASC NULLS FIRST, id ASC'
};

router.get('/search', route(async (req, res) => {
    let { make, model, minPrice, maxPrice, priceRange, q, search, sort } = req.query;
    const searchTerm = q || search;
    const conditions = [];
    const params = [];
    function param(value) {
        params.push(value);
        return '$' + params.length;
    }

    if (typeof searchTerm === 'string' && searchTerm.trim()) {
        const term = param('%' + searchTerm.trim() + '%');
        conditions.push('(make ILIKE ' + term + ' OR model ILIKE ' + term + ' OR engine ILIKE ' + term +
            ' OR exterior_color ILIKE ' + term + ' OR interior_color ILIKE ' + term + ' OR year::text ILIKE ' + term + ')');
    }
    if (typeof make === 'string' && make && make !== 'All' && make !== 'Select Make') {
        conditions.push('LOWER(make) = LOWER(' + param(make.trim()) + ')');
    }
    if (typeof model === 'string' && model && model !== 'All' && model !== 'Select Model') {
        conditions.push('model ILIKE ' + param('%' + model.trim() + '%'));
    }

    if (priceRange === '$100k - $200k' || priceRange === '100k-200k') {
        minPrice = 100000;
        maxPrice = 200000;
    } else if (priceRange === '$200k - $500k' || priceRange === '200k-500k') {
        minPrice = 200000;
        maxPrice = 500000;
    } else if (priceRange === '$500k+' || priceRange === '500k+') {
        minPrice = 500000;
    }

    if (minPrice !== undefined && minPrice !== '' && Number.isFinite(Number(minPrice))) {
        conditions.push('price >= ' + param(Number(minPrice)));
    }
    if (maxPrice !== undefined && maxPrice !== '' && Number.isFinite(Number(maxPrice))) {
        conditions.push('price <= ' + param(Number(maxPrice)));
    }

    const where = conditions.length ? ' WHERE ' + conditions.join(' AND ') : '';
    const order = Object.hasOwn(sortColumns, sort) ? sortColumns[sort] : 'id ASC';
    const { rows } = await query('SELECT * FROM hexa.cars' + where + ' ORDER BY ' + order, params);
    res.json({
        message: 'success',
        total: rows.length,
        filters: { make, model, minPrice, maxPrice, priceRange, searchTerm },
        data: rows
    });
}));

router.get('/search/filters', route(async (req, res) => {
    const [{ rows: makes }, { rows: models }, { rows: [stats] }] = await Promise.all([
        query('SELECT DISTINCT make FROM hexa.cars ORDER BY make ASC'),
        query('SELECT DISTINCT make, model FROM hexa.cars ORDER BY make, model ASC'),
        query('SELECT MIN(price) AS "minPrice", MAX(price) AS "maxPrice", COUNT(*)::int AS "totalCars" FROM hexa.cars')
    ]);
    const modelsByMake = Object.create(null);
    for (const { make, model } of models) {
        (modelsByMake[make] ??= []).push(model);
    }
    res.json({ makes: makes.map(row => row.make), modelsByMake, stats });
}));

module.exports = router;
