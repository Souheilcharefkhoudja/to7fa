// GET /api/stock — current quantities, read live from GitHub (cached a few seconds at the edge).
const { readStock } = require('./_gh');

module.exports = async function handler(req, res) {
  try {
    const { data } = await readStock();
    res.setHeader('Cache-Control', 's-maxage=10, stale-while-revalidate=50');
    res.status(200).json(data);
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(e.status || 500).json({ error: e.message });
  }
};
