const { Router } = require('express');
const { createHmac, randomUUID } = require('node:crypto');
const nodemailer = require('nodemailer');
const { db } = require('../../../lib/supabase');
const { endpoint, fail, result, validId } = require('../../../lib/http');
const { readSession, tokenHash } = require('../../../lib/session');

const router = Router();
const orderFields = 'id,user_id,user_email,car_id,car_model,base_price,luxury_tax,doc_fee,total_price,payment_method,card_last4,cardholder_name,status,created_at';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const mail = process.env.EMAIL_USER && process.env.EMAIL_PASS ? nodemailer.createTransport({
    service: 'gmail',
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 10000
}) : null;

router.post('/checkout', endpoint(async (req, res) => {
    const account = await readSession(req);
    const carId = validId(req.body.carId);
    const method = req.body.paymentMethod || 'Credit Card';
    if (!['Credit Card', 'PayPal'].includes(method)) fail(400, 'Invalid payment method');
    const last4 = method === 'Credit Card' && /^\d{4}$/.test(req.body.cardLast4 || '') ? req.body.cardLast4 : 'N/A';
    const cardholder = method === 'Credit Card' && typeof req.body.cardholderName === 'string'
        ? req.body.cardholderName.trim().slice(0, 100) : '';
    const requestId = (req.get('Idempotency-Key') || randomUUID()).toLowerCase();
    if (!uuid.test(requestId)) fail(400, 'Invalid idempotency key');
    const receipt = account ? null : createHmac('sha256', process.env.SUPABASE_SECRET_KEY)
        .update('hexa/guest-order-receipt/v1:' + requestId).digest('base64url');

    let order;
    try {
        order = await result(db.rpc('place_order', {
            request_id: requestId, account_id: account?.id ?? null, vehicle_id: carId,
            method, last4, cardholder, receipt_digest: receipt ? tokenHash(receipt) : null
        }).single());
    } catch (error) {
        if (error.code === 'P0002') fail(404, 'Car or account not found');
        if (error.code === '23505') fail(409, 'This checkout request has already been used');
        throw error;
    }

    res.set('Cache-Control', 'no-store').status(201).json({
        success: true,
        message: 'Order placed successfully!',
        orderId: order.id,
        order: { id: order.id, carModel: order.car_model, totalPrice: order.total_price,
            basePrice: order.base_price, luxuryTax: order.luxury_tax, docFee: order.doc_fee, cardLast4: order.card_last4 },
        ...(receipt ? { orderReceipt: receipt } : {})
    });
}));

router.get('/orders/:id', endpoint(async (req, res) => {
    const account = await readSession(req);
    const receipt = req.get('X-Order-Receipt');
    const query = db.from('orders').select(orderFields).eq('id', validId(req.params.id));
    if (account) query.eq('user_id', account.id);
    else if (/^[A-Za-z0-9_-]{43}$/.test(receipt || '')) query.is('user_id', null).eq('receipt_hash', tokenHash(receipt));
    else fail(401, 'Not authenticated');
    const order = await result(query.maybeSingle());
    if (!order) return res.status(404).json({ message: 'Order not found' });
    res.set('Cache-Control', 'no-store').json({ message: 'success', data: order });
}));

router.post('/send-order-email', endpoint(async (req, res) => {
    const account = await readSession(req);
    if (!account) fail(401, 'Not authenticated');
    const id = validId(req.body.orderId);
    if (!mail) return res.json({ success: false, message: 'Order email is unavailable' });
    const order = await result(db.from('orders').update({ email_claimed_at: new Date().toISOString() })
        .eq('id', id).eq('user_id', account.id).is('email_claimed_at', null)
        .select('car_model,total_price').maybeSingle());
    if (!order) return res.json({ success: false, message: 'Order email has already been requested or the order is unavailable' });

    try {
        const total = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(order.total_price);
        await mail.sendMail({
            from: { name: 'HEXA XOTICS', address: process.env.EMAIL_USER },
            to: account.email,
            subject: 'Order Confirmation - HEXA XOTICS',
            text: `Thank you for choosing HEXA XOTICS. We have recorded your reservation.\n\nCar: ${order.car_model}\nOrder total: ${total}\n\nOur concierge team will reach out to schedule delivery.`
        });
        return res.json({ success: true, message: 'Email sent successfully' });
    } catch {
        // Preserve the claim because SMTP can fail after the provider accepts a message.
        console.error(JSON.stringify({ service: 'payment-service', event: 'order_email_failed' }));
        return res.json({ success: false, message: 'Order saved. Email confirmation was unavailable' });
    }
}));

module.exports = router;
