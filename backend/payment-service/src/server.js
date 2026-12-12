const { runService } = require('../../lib/http');
const payment = require('./routes/payment');

runService('payment-service', 4004, 'orders', app => {
    app.use('/api', payment);
    app.use('/', payment);
});
