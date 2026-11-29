/* Vercel serverless entry point for /api/pay-webhook (Paystack calls this) */
const { handlePayWebhook } = require('../server.js');

module.exports = (req, res) => handlePayWebhook(req, res);
