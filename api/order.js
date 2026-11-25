// POST /api/order — subtract the quantities of a placed order from stock.json.
// Body: { orderId: "12345", items: [{ id: 3, color: "Noir", qty: 1 }, ...] }
// Only colors that have a tracked quantity are touched; untracked colors are ignored.
const { readStock, writeStock } = require('./_gh');

const recent = new Map(); // best-effort rate limit per IP (resets when the function cold-starts)

function parseBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch { return {}; }
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  const now = Date.now(), last = recent.get(ip) || [];
  const window = last.filter(t => now - t < 10 * 60 * 1000);
  if (window.length >= 6) return res.status(429).json({ error: 'Too many orders, try again later' });
  window.push(now); recent.set(ip, window);

  const body = parseBody(req);
  const items = Array.isArray(body.items) ? body.items.slice(0, 20) : [];
  const want = new Map();
  for (const it of items) {
    const id = Number(it.id), color = String(it.color || '').slice(0, 60), qty = Math.floor(Number(it.qty));
    if (!Number.isFinite(id) || !color || !(qty >= 1 && qty <= 10)) continue;
    const k = `${id}|${color}`;
    want.set(k, (want.get(k) || 0) + qty);
  }
  if (!want.size) return res.status(400).json({ error: 'No valid items' });
  const orderId = String(body.orderId || '').replace(/[^\w#-]/g, '').slice(0, 20) || 'web';

  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const { data, sha } = await readStock();
      const changes = [];
      for (const [k, q] of want) {
        if (typeof data.stock[k] !== 'number') continue;           // not tracked
        const before = data.stock[k], after = Math.max(0, before - q);
        if (after !== before) { data.stock[k] = after; changes.push(`${k.split('|')[1]} ${before}→${after}`); }
      }
      if (!changes.length) return res.status(200).json({ ok: true, changed: 0, stock: data.stock });
      data.updated = new Date().toISOString();
      await writeStock(data, sha, `Stock : commande ${orderId} (${changes.join(', ')})`);
      return res.status(200).json({ ok: true, changed: changes.length, stock: data.stock });
    } catch (e) {
      if (e.status === 409 && attempt < 3) { await new Promise(r => setTimeout(r, 300 + Math.random() * 500)); continue; }
      return res.status(e.status || 500).json({ error: e.message });
    }
  }
};
