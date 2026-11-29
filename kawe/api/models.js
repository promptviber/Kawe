/* Vercel serverless entry point for /api/models */
const { handleModels } = require('../server.js');

module.exports = (req, res) => handleModels(req, res);
