/* Vercel serverless entry point for /api/pay-init */
const { handlePayInit } = require('../server.js');

module.exports = (req, res) => handlePayInit(req, res);
