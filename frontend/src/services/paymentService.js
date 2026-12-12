import { API_URLS, request } from './api';

const BASE = API_URLS.PAYMENT_SERVICE;

export const paymentService = {
  // POST /api/send-order-email
  async sendOrderEmail(orderId) {
    return request(`${BASE}/api/send-order-email`, {
      method: 'POST',
      body: JSON.stringify({ orderId }),
    });
  },

  // POST /api/checkout
  async checkout(orderData, requestId) {
    return request(`${BASE}/api/checkout`, {
      method: 'POST',
      headers: requestId ? { 'Idempotency-Key': requestId } : {},
      body: JSON.stringify(orderData),
    });
  },

  // GET /api/orders/:id
  async getOrder(orderId, receipt) {
    const options = receipt ? { headers: { 'X-Order-Receipt': receipt } } : {};
    return request(`${BASE}/api/orders/${orderId}`, options);
  }
};
