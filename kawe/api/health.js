/* Vercel serverless entry point for /api/health */
const { handleHealth } = require('../server.js');

module.exports = (req, res) => handleHealth(req, res);
