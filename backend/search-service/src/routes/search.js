const { Router } = require('express');
const { db } = require('../../../lib/supabase');
const { endpoint, result, collect } = require('../../../lib/http');

const router = Router();
const presets = {
    '$100k - $200k': [100000, 200000], '100k-200k': [100000, 200000],
    '$200k - $500k': [200000, 500000], '200k-500k': [200000, 500000],
    '$500k+': [500000], '500k+': [500000]
};

function clean(value) {
    return typeof value === 'string' ? value.trim().slice(0, 200) : undefined;
}
function amount(value) {
    return value !== undefined && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
}
function chosen(value) {
    return value && !['All', 'Select Make', 'Select Model'].includes(value) ? value : null;
}

router.get('/search', endpoint(async (req, res) => {
    const make = clean(req.query.make);
    const model = clean(req.query.model);
    const searchTerm = clean(req.query.q) || clean(req.query.search);
    const priceRange = clean(req.query.priceRange);
    const sort = clean(req.query.sort);
    let minPrice = clean(req.query.minPrice);
    let maxPrice = clean(req.query.maxPrice);
    if (Object.hasOwn(presets, priceRange)) {
        minPrice = presets[priceRange][0];
        maxPrice = presets[priceRange][1] ?? maxPrice;
    }

    const query = db.rpc('search_cars', {
        make_filter: chosen(make), model_filter: chosen(model), term: searchTerm || null,
        min_price: amount(minPrice), max_price: amount(maxPrice)
    });
    if (['price_asc', 'price_desc', 'year_asc', 'year_desc'].includes(sort)) {
        const [column, direction] = sort.split('_');
        query.order(column, { ascending: direction === 'asc' });
    }
    const data = await collect(query.order('id'));
    res.json({ message: 'success', total: data.length, filters: { make, model, minPrice, maxPrice, priceRange, searchTerm }, data });
}));

router.get('/search/filters', endpoint(async (req, res) => {
    res.json(await result(db.rpc('car_filters')));
}));

module.exports = router;
