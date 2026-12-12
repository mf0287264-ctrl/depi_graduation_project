const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { parseArgs } = require('node:util');
const { db, publicClient } = require('../lib/supabase');

const services = { user: 4001, catalog: 4002, search: 4003, payment: 4004 };
const { values } = parseArgs({ options: {
    'base-url': { type: 'string' },
    'staging-project': { type: 'string' }
} });

async function call(service, path, { status = 200, method = 'GET', body, token, headers } = {}) {
    const base = values['base-url']
        ? values['base-url'].replace(/\/$/, '') + '/api/' + service + '-service'
        : 'http://127.0.0.1:' + services[service];

    const requestHeaders = {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: 'Bearer ' + token }),
        ...headers
    };
    const response = await fetch(base + path, {
        method, body: body && JSON.stringify(body), headers: requestHeaders, signal: AbortSignal.timeout(15000)
    });
    assert.equal(response.status, status, method + ' ' + service + path + ' returned ' + response.status);
    return response.json();
}

async function checked(promise, name) {
    const { data, error } = await promise;
    assert.ok(!error, name + ' failed (' + (error?.code || 'upstream') + ')');
    return data;
}

async function smoke() {
    if (process.env.SUPABASE_PUBLISHABLE_KEY === process.env.SUPABASE_SECRET_KEY) {
        throw new Error('Use separate publishable and backend secret keys');
    }
    await checked(db.from('cars').select('id').limit(1), 'Supabase Data API connection');
    const { error } = await publicClient().from('cars').select('id').limit(1);
    assert.equal(error?.code, '42501', 'Supabase anonymous role should lack access to hexa');
    await Promise.all(Object.keys(services).map(service => call(service, '/health')));
    await call('catalog', '/api/cars');
    await call('search', '/api/search/filters');
    await call('user', '/api/me', { status: 401 });
    console.log('Passed Supabase Data API, anonymous access denial, service health, catalog, search, and auth checks.');

    if (!values['staging-project']) {
        console.log('CRUD skipped. Use --staging-project with a disposable Supabase project to run write tests.');
        return;
    }

    const project = new URL(process.env.SUPABASE_URL).hostname.split('.')[0];
    if (project !== values['staging-project']) throw new Error('Staging project reference differs from SUPABASE_URL');

    const suffix = randomUUID();
    const username = 'check-' + suffix;
    const password = randomBytes(24).toString('base64url');
    const requestId = randomUUID();
    const guestId = randomUUID();
    let userId;
    let carId;

    try {
        const { id } = await call('user', '/api/signup', {
            method: 'POST', body: { username, email: username + '@example.invalid', password }
        });
        userId = id;
        const { sessionToken: token } = await call('user', '/api/login', { method: 'POST', body: { username, password } });
        await call('catalog', '/api/cars', { token, method: 'POST', status: 403, body: {} });
        await checked(db.from('users').update({ is_admin: true }).eq('id', userId), 'Enable fixture inventory admin');
        const { id: createdCar } = await call('catalog', '/api/cars', {
            token, method: 'POST', status: 201, body: { make: username, model: 'Fixture', price: 125000 }
        });
        carId = createdCar;
        assert.equal((await call('catalog', '/api/cars/' + carId)).data.model, 'Fixture');
        await call('catalog', '/api/cars/' + carId, { token, method: 'PUT', body: { price: 126000 } });
        const { data: found } = await call('search', '/api/search?make=' + username + '&q=Fixture');
        assert.equal(found[0].price, 126000);
        await call('user', '/api/update-user/' + userId, { token, method: 'PUT', body: { username, phone: '123456' } });
        assert.equal((await call('user', '/api/me', { token })).user.phone, '123456');
        await call('user', '/api/user/' + (userId + 1), { token, status: 403 });
        await call('user', '/api/wishlist/add', { token, method: 'POST', body: { userId, carId } });
        assert.equal((await call('user', '/api/wishlist/' + userId, { token })).data[0].id, carId);
        await call('user', '/api/wishlist/remove', { token, method: 'POST', body: { userId, carId } });
        assert.deepEqual((await call('user', '/api/wishlist/' + userId, { token })).data, []);

        const orderRequest = { token, method: 'POST', status: 201,
            body: { carId, totalPrice: 1, paymentMethod: 'PayPal' }, headers: { 'Idempotency-Key': requestId } };
        const checkout = await call('payment', '/api/checkout', orderRequest);
        assert.equal(checkout.order.totalPrice, 136379);
        assert.equal((await call('payment', '/api/checkout', orderRequest)).orderId, checkout.orderId);
        assert.equal((await call('payment', '/api/orders/' + checkout.orderId, { token })).data.id, checkout.orderId);
        const stored = await checked(db.from('orders').select('id,total_price').eq('id', checkout.orderId).single(), 'Persisted order');
        assert.equal(stored.total_price, 136379);
        const guest = await call('payment', '/api/checkout', {
            ...orderRequest, token: undefined, headers: { 'Idempotency-Key': guestId }
        });
        await call('payment', '/api/orders/' + guest.orderId, { status: 401 });
        assert.equal((await call('payment', '/api/orders/' + guest.orderId, {
            headers: { 'X-Order-Receipt': guest.orderReceipt }
        })).data.id, guest.orderId);
        await call('catalog', '/api/cars/' + carId, { token, method: 'DELETE' });
        await call('catalog', '/api/cars/' + carId, { status: 404 });
        await call('user', '/api/logout', { token, method: 'POST' });
        await call('user', '/api/me', { token, status: 401 });
        const relogin = await call('user', '/api/login', { method: 'POST', body: { username, password } });
        await call('user', '/api/delete-account/' + userId, { token: relogin.sessionToken, method: 'DELETE' });
        await call('user', '/api/me', { token: relogin.sessionToken, status: 401 });
        console.log('Passed staging API CRUD, owner and admin permissions, order receipt, idempotency, and database persistence.');
    } finally {
        const cleanup = await Promise.allSettled([
            checked(db.from('orders').delete().in('checkout_request_id', [requestId, guestId]), 'Remove order fixtures'),
            checked(db.from('cars').delete().eq('make', username), 'Remove vehicle fixture'),
            checked(db.from('users').delete().eq('username', username), 'Remove user fixture')
        ]);
        if (cleanup.some(item => item.status === 'rejected')) throw new Error('Fixture cleanup failed for ' + username);
    }
}

smoke().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
