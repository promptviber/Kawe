/* Vercel serverless entry point for /api/generate */
const { handleGenerateRequest } = require('../server.js');

module.exports = (req, res) => handleGenerateRequest(req, res);
