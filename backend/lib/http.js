const cors = require('cors');
const express = require('express');
const { db } = require('./supabase');

function fail(status, message) {
    throw Object.assign(new Error(message), { httpStatus: status });
}

function endpoint(handler) {
    return (req, res, next) => Promise.resolve().then(() => handler(req, res, next)).catch(next);
}

function validId(value) {
    const id = Number(value);
    if (!/^\d+$/.test(String(value)) || !Number.isInteger(id) || id < 1 || id > 2147483647) {
        fail(400, 'Invalid ID');
    }
    return id;
}

async function result(query) {
    const { data, error } = await query;
    if (error) {
        const code = /^[A-Z0-9]{5,10}$/.test(error.code || '') ? error.code : 'UPSTREAM_ERROR';
        throw Object.assign(new Error('Database operation failed'), { code });
    }
    return data;
}

async function collect(query) {
    const rows = [];
    const size = 500;
    for (let offset = 0; ; offset += size) {
        const page = await result(query.range(offset, offset + size - 1));
        rows.push(...page);
        if (page.length < size) return rows;
    }
}

function runService(name, defaultPort, table, mount) {
    const app = express();
    const port = Number(process.env.PORT || defaultPort);
    app.disable('x-powered-by');
    if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
    app.use(cors({
        origin: process.env.NODE_ENV === 'production' ? false : ['http://localhost:5173', 'http://127.0.0.1:5173'],
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Order-Receipt']
    }));
    app.use(express.json({ limit: '128kb' }));
    app.get('/live', (req, res) => res.json({ service: name, status: 'healthy' }));
    app.get('/health', async (req, res) => {
        try {
            await result(db.from(table).select('id').limit(1));
            res.json({ service: name, status: 'healthy', port, timestamp: new Date() });
        } catch (error) {
            console.error(JSON.stringify({ service: name, event: 'readiness_failed', code: error.code }));
            res.status(503).json({ service: name, status: 'unavailable' });
        }
    });
    mount(app);
    app.use((error, req, res, next) => {
        if (res.headersSent) return next(error);
        if (error.httpStatus) return res.status(error.httpStatus).json({ error: error.message });
        if (error.code === 'LIMIT_FILE_SIZE' || error.type === 'entity.too.large') {
            return res.status(413).json({ error: 'Request is too large' });
        }
        if (error.name === 'MulterError' || error.type === 'entity.parse.failed' || ['22P02', '23514', '23502'].includes(error.code)) {
            return res.status(400).json({ error: 'Invalid request data' });
        }
        console.error(JSON.stringify({ service: name, event: 'request_failed', method: req.method, code: error.code || 'INTERNAL' }));
        return res.status(error.code === 'UPSTREAM_ERROR' ? 503 : 500).json({ error: 'Service operation failed' });
    });
    const server = app.listen(port, () => console.log(JSON.stringify({ service: name, event: 'listening', port })));
    process.once('SIGTERM', () => server.close());
    process.once('SIGINT', () => server.close());
    return server;
}

module.exports = { endpoint, fail, result, validId, collect, runService };
