const { runService } = require('../../lib/http');
const search = require('./routes/search');

runService('search-service', 4003, 'cars', app => {
    app.use('/api', search);
    app.use('/', search);
    app.use('/api/cars', search);
});
