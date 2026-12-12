const path = require('node:path');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({
    path: [path.resolve(__dirname, '../../.env'), path.resolve(__dirname, '../.env')],
    quiet: true
});

const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY } = process.env;
const required = { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY };
for (const [name, value] of Object.entries(required)) {
    if (!value || value.startsWith('replace_')) throw new Error(name + ' is required');
}

let url;
try {
    url = new URL(SUPABASE_URL);
    if (url.pathname !== '/' || url.username || url.password || url.search || url.hash) throw new Error();
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && process.env.NODE_ENV !== 'production'
        && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) throw new Error();
} catch {
    throw new Error('SUPABASE_URL must be the project URL with HTTPS (HTTP loopback is allowed in development)');
}

const options = {
    db: { schema: 'hexa' },
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { fetch: (input, init = {}) => fetch(input, {
        ...init,
        signal: init.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(8000)]) : AbortSignal.timeout(8000)
    }) }
};

module.exports = {
    db: createClient(url.origin, SUPABASE_SECRET_KEY, options),
    publicClient: () => createClient(url.origin, SUPABASE_PUBLISHABLE_KEY, options)
};
