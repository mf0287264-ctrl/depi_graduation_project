const express = require('express');
const path = require('node:path');
const { runService } = require('../../lib/http');
const cars = require('./routes/cars');

runService('catalog-service', 4002, 'cars', app => {
    app.use('/assets', express.static(path.resolve(__dirname, '../../../frontend/public/assets')));
    app.use('/assets', express.static(path.resolve(__dirname, '../../data/assets')));
    app.use('/api', cars);
    app.use('/', cars);
});
