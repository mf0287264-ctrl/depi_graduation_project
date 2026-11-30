const fs = require('node:fs');
const path = require('node:path');
const postgres = require('postgres');

const envFile = path.resolve(__dirname, '../../.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
    throw new Error('DATABASE_URL is required. Configure the backend connection in .env.');
}

const url = new URL(connectionString);
const ssl = { rejectUnauthorized: true };
if (process.env.DATABASE_CA_CERT) {
    ssl.ca = process.env.DATABASE_CA_CERT.replace(/\\n/g, '\n');
}
for (const option of ['sslmode', 'sslcert', 'sslkey', 'sslrootcert']) {
    url.searchParams.delete(option);
}

const sql = postgres(url.toString(), {
    ssl,
    max: 3,
    connect_timeout: 5,
    idle_timeout: 30,
    prepare: false,
    transform: { undefined: null }
});

async function query(statement, values = []) {
    const rows = await sql.unsafe(statement, values);
    return { rows, rowCount: rows.count };
}

function route(handler) {
    return async (req, res) => {
        try {
            await handler(req, res);
        } catch (err) {
            if (err.code === '22P02' || err.code === '22003') {
                return res.status(400).json({ error: 'Invalid numeric value' });
            }
            console.error('Database request failed:', err.code || err.name);
            if (!res.headersSent) res.status(500).json({ error: 'Database request failed' });
        }
    };
}

function health(service, table, port) {
    return async (req, res) => {
        try {
            await query(`SELECT 1 FROM hexa.${table} LIMIT 1`);
            res.json({ service, status: 'healthy', port, timestamp: new Date() });
        } catch (err) {
            console.error('Database readiness check failed:', err.code || err.name);
            res.status(503).json({ service, status: 'unavailable', dependency: 'postgres' });
        }
    };
}

function transaction(work) {
    return sql.begin(client => work({ query: client.unsafe }));
}

module.exports = { query, route, health, transaction };
