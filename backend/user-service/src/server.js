const express = require('express');
const path = require('node:path');
const { runService } = require('../../lib/http');
const auth = require('./routes/auth');
const wishlist = require('./routes/wishlist');

runService('user-service', 4001, 'users', app => {
    app.use('/assets', express.static(path.resolve(__dirname, '../../../frontend/public/assets')));
    app.use('/assets', express.static(path.resolve(__dirname, '../../data/assets')));
    app.use('/api', auth);
    app.use('/', auth);
    app.use('/api', wishlist);
    app.use('/', wishlist);
});
